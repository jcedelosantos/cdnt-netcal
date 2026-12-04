export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { withRetry } from '@/lib/db-utils';
import { lineasCotizacion } from '@/lib/cotizacion-lineas';
import { ARCHIVO_SIN_CONTENIDO, archivoJson } from '@/lib/project-archivos';
import { CorreoError, enviarCorreo, listaCorreos, mensajeHtml, type Adjunto } from '@/lib/correo-cotizacion';

// Resend acepta hasta 40 MB por correo (con base64); dejamos margen.
const MAX_BYTES = 20 * 1024 * 1024;
const TIPOS = ['application/pdf', 'image/png', 'image/jpeg'];

/**
 * Envía la cotización por correo con sus PDF adjuntos (la cotización que genera el navegador y, si
 * se elige, la propuesta) y deja el envío en el historial del proyecto, salga bien o mal.
 *
 * multipart/form-data: para, cc, asunto, mensaje, totalCents (el total que se ve en pantalla) y
 * uno o más archivos en "adjuntos".
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const userId = (session?.user as any)?.id;
  const usuarioEmail = (session?.user as any)?.email ?? '';
  const id = params?.id;

  const project = await withRetry(() => prisma.project.findFirst({ where: { id, userId }, include: { materiales: true } }));
  if (!project) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'No se pudo leer el envío (¿adjuntos muy grandes?)' }, { status: 400 });
  }

  let para: string[];
  let cc: string[];
  try {
    para = listaCorreos(form.get('para'));
    cc = listaCorreos(form.get('cc')).filter((x) => !para.includes(x));
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
  if (para.length === 0) return NextResponse.json({ error: 'Escribe el correo del cliente.' }, { status: 400 });
  if (para.length + cc.length > 10) return NextResponse.json({ error: 'Máximo 10 destinatarios.' }, { status: 400 });

  const asunto = String(form.get('asunto') ?? '').trim().slice(0, 200);
  const mensaje = String(form.get('mensaje') ?? '').trim().slice(0, 5000);
  if (!asunto) return NextResponse.json({ error: 'Falta el asunto.' }, { status: 400 });

  // Lo que se manda tiene que ser lo guardado: si el total en pantalla no es el de la base, hay
  // cambios sin guardar y el historial quedaría con otro monto.
  const { totalCents } = lineasCotizacion(project.materiales, project);
  const enPantalla = Number(form.get('totalCents'));
  if (Number.isFinite(enPantalla) && enPantalla > 0 && Math.abs(enPantalla - totalCents) > 1) {
    return NextResponse.json({ error: 'Hay cambios sin guardar en la cotización. Guarda los precios antes de enviarla.' }, { status: 409 });
  }

  const adjuntos: Adjunto[] = [];
  const tipos: string[] = [];
  let bytes = 0;
  for (const f of form.getAll('adjuntos')) {
    if (typeof f === 'string') continue;
    const archivo = f as File;
    if (!TIPOS.includes(archivo.type)) {
      return NextResponse.json({ error: `${archivo.name}: solo se pueden adjuntar PDF o imágenes.` }, { status: 400 });
    }
    bytes += archivo.size;
    if (bytes > MAX_BYTES) return NextResponse.json({ error: 'Los adjuntos pasan de 20 MB.' }, { status: 400 });
    adjuntos.push({ nombre: archivo.name.slice(0, 150), contenido: Buffer.from(await archivo.arrayBuffer()) });
    tipos.push(archivo.type);
  }
  if (adjuntos.length === 0) return NextResponse.json({ error: 'Falta adjuntar la cotización.' }, { status: 400 });

  const empresa = await prisma.user.findUnique({
    where: { id: userId },
    select: { empresaNombre: true, empresaTelefono: true, empresaEmail: true },
  });
  const responderA = empresa?.empresaEmail?.trim() || usuarioEmail || undefined;

  const registro = {
    projectId: project.id,
    enviadoPor: usuarioEmail || userId,
    para: para.join(', '),
    cc: cc.length ? cc.join(', ') : null,
    asunto,
    mensaje: mensaje || null,
    adjuntos: adjuntos.map((a) => a.nombre).join(' | '),
    numeroCotizacion: project.numeroCotizacion,
    totalCents,
  };

  try {
    const proveedorId = await enviarCorreo({
      para,
      cc,
      responderA,
      asunto,
      html: mensajeHtml(mensaje, { nombre: empresa?.empresaNombre, telefono: empresa?.empresaTelefono, email: responderA }),
      texto: mensaje,
      adjuntos,
    });
    const envio = await prisma.envioCotizacion.create({ data: { ...registro, estado: 'enviado', proveedorId } });
    // Lo que se le mandó queda guardado en las propuestas del proyecto. Si falla, el correo ya salió:
    // no se reporta como error del envío.
    const archivos = await prisma
      .$transaction(
        adjuntos.map((a, i) =>
          prisma.projectArchivo.create({
            data: {
              projectId: project.id,
              nombre: a.nombre,
              tipo: tipos[i],
              tamano: a.contenido.length,
              contenido: a.contenido,
              enviadoEn: envio.createdAt,
              envioId: envio.id,
              subidoPor: registro.enviadoPor,
            },
            select: ARCHIVO_SIN_CONTENIDO,
          }),
        ),
      )
      .catch((e) => {
        console.error('Guardar adjuntos del envío:', e);
        return [];
      });
    return NextResponse.json({ envio: { ...envio, createdAt: envio.createdAt.toISOString() }, archivos: archivos.map(archivoJson) });
  } catch (e: any) {
    const error = e instanceof CorreoError ? e.message : 'Error al enviar el correo';
    if (!(e instanceof CorreoError)) console.error('Enviar cotización error:', e);
    const envio = await prisma.envioCotizacion
      .create({ data: { ...registro, estado: 'error', error: error.slice(0, 500) } })
      .catch(() => null);
    const status = e instanceof CorreoError ? e.status : 500;
    return NextResponse.json({ error, envio: envio ? { ...envio, createdAt: envio.createdAt.toISOString() } : null }, { status });
  }
}
