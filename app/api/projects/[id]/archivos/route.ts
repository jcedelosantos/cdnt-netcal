export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { withRetry } from '@/lib/db-utils';
import { ARCHIVO_SIN_CONTENIDO, MAX_BYTES_ARCHIVOS, TIPOS_ARCHIVO, archivoJson } from '@/lib/project-archivos';

/**
 * Sube propuestas (PDF o imágenes) al proyecto: las que se le mandaron al cliente por fuera de
 * NetPlanner. multipart/form-data: uno o más "archivos", y opcionales "nota" y "enviadoEn" (AAAA-MM-DD).
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const userId = (session?.user as any)?.id;
  const usuarioEmail = (session?.user as any)?.email ?? null;

  const project = await withRetry(() => prisma.project.findFirst({ where: { id: params?.id, userId }, select: { id: true } }));
  if (!project) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'No se pudo leer el archivo (¿muy grande?)' }, { status: 400 });
  }

  const nota = String(form.get('nota') ?? '').trim().slice(0, 500) || null;
  const fechaTxt = String(form.get('enviadoEn') ?? '').trim();
  let enviadoEn: Date | null = null;
  if (fechaTxt) {
    // Mediodía en RD para que la fecha no cambie de día al mostrarla.
    enviadoEn = /^\d{4}-\d{2}-\d{2}$/.test(fechaTxt) ? new Date(`${fechaTxt}T12:00:00-04:00`) : null;
    if (!enviadoEn || Number.isNaN(enviadoEn.getTime())) return NextResponse.json({ error: 'Fecha de envío inválida' }, { status: 400 });
  }

  const archivos: File[] = [];
  let bytes = 0;
  for (const f of form.getAll('archivos')) {
    if (typeof f === 'string') continue;
    const archivo = f as File;
    if (!TIPOS_ARCHIVO.includes(archivo.type)) {
      return NextResponse.json({ error: `${archivo.name}: solo se pueden subir PDF o imágenes.` }, { status: 400 });
    }
    bytes += archivo.size;
    if (bytes > MAX_BYTES_ARCHIVOS) return NextResponse.json({ error: 'Los archivos pasan de 20 MB.' }, { status: 400 });
    archivos.push(archivo);
  }
  if (archivos.length === 0) return NextResponse.json({ error: 'Elige al menos un archivo.' }, { status: 400 });

  const creados = [];
  for (const a of archivos) {
    const contenido = Buffer.from(await a.arrayBuffer());
    creados.push(
      await prisma.projectArchivo.create({
        data: {
          projectId: project.id,
          nombre: a.name.slice(0, 150),
          tipo: a.type,
          tamano: contenido.length,
          contenido,
          nota,
          enviadoEn,
          subidoPor: usuarioEmail,
        },
        select: ARCHIVO_SIN_CONTENIDO,
      }),
    );
  }
  return NextResponse.json({ archivos: creados.map(archivoJson) });
}
