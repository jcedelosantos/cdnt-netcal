export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { CorreoError, enviarCorreo, listaCorreos, mensajeHtml } from '@/lib/correo-cotizacion';

const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Envía al cliente los archivos del reporte de entrega que ya están guardados en el proyecto (sin la
 * cotización), con su propio texto. Queda en el historial de envíos del reporte, salga bien o mal.
 * JSON: { archivoIds, para, cc, asunto, mensaje }
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const userId = (session.user as any)?.id;
  const usuarioEmail = (session.user as any)?.email ?? '';
  const project = await prisma.project.findFirst({ where: { id: params.id, userId }, select: { id: true, numeroCotizacion: true } });
  if (!project) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  let para: string[]; let cc: string[];
  try {
    para = listaCorreos(body?.para);
    cc = listaCorreos(body?.cc).filter((c) => !para.includes(c));
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
  if (!para.length) return NextResponse.json({ error: 'Escribe el correo del cliente.' }, { status: 400 });
  if (para.length + cc.length > 10) return NextResponse.json({ error: 'Máximo 10 destinatarios.' }, { status: 400 });
  const asunto = String(body?.asunto ?? '').trim().slice(0, 200);
  const mensaje = String(body?.mensaje ?? '').trim().slice(0, 5000);
  if (!asunto) return NextResponse.json({ error: 'Falta el asunto.' }, { status: 400 });

  const ids = (Array.isArray(body?.archivoIds) ? body.archivoIds : []).map(String).slice(0, 20);
  const archivos = await prisma.projectArchivo.findMany({
    where: { id: { in: ids }, projectId: project.id, categoria: 'reporte' },
    select: { id: true, nombre: true, contenido: true, tamano: true },
  });
  if (!archivos.length) return NextResponse.json({ error: 'Elige el reporte a enviar.' }, { status: 400 });
  if (archivos.reduce((s, a) => s + a.tamano, 0) > MAX_BYTES) return NextResponse.json({ error: 'Los adjuntos pasan de 20 MB.' }, { status: 400 });

  const empresa = await prisma.user.findUnique({ where: { id: userId }, select: { empresaNombre: true, empresaTelefono: true, empresaEmail: true } });
  const responderA = empresa?.empresaEmail?.trim() || usuarioEmail || undefined;
  const registro = {
    projectId: project.id, tipo: 'reporte', enviadoPor: usuarioEmail || userId, para: para.join(', '), cc: cc.length ? cc.join(', ') : null,
    asunto, mensaje: mensaje || null, adjuntos: archivos.map((a) => a.nombre).join(' | '), numeroCotizacion: project.numeroCotizacion,
  };
  try {
    const proveedorId = await enviarCorreo({
      para, cc, responderA, asunto,
      html: mensajeHtml(mensaje, { nombre: empresa?.empresaNombre, telefono: empresa?.empresaTelefono, email: responderA }),
      texto: mensaje,
      adjuntos: archivos.map((a) => ({ nombre: a.nombre, contenido: Buffer.from(a.contenido) })),
    });
    const envio = await prisma.envioCotizacion.create({ data: { ...registro, estado: 'enviado', proveedorId } });
    await prisma.projectArchivo.updateMany({ where: { id: { in: archivos.map((a) => a.id) } }, data: { enviadoEn: envio.createdAt } });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    const error = e instanceof CorreoError ? e.message : 'Error al enviar el correo';
    if (!(e instanceof CorreoError)) console.error('Enviar reporte error:', e);
    await prisma.envioCotizacion.create({ data: { ...registro, estado: 'error', error: error.slice(0, 500) } }).catch(() => null);
    return NextResponse.json({ error }, { status: e instanceof CorreoError ? e.status : 500 });
  }
}
