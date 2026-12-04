export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { withRetry } from '@/lib/db-utils';

type Params = { params: { id: string; archivoId: string } };

async function buscar(userId: string, { id, archivoId }: Params['params'], conContenido: boolean) {
  return withRetry(() =>
    prisma.projectArchivo.findFirst({
      where: { id: archivoId, projectId: id, project: { userId } },
      select: { id: true, nombre: true, tipo: true, ...(conContenido ? { contenido: true } : {}) },
    }),
  );
}

/** Abre el archivo en el navegador (?descargar=1 para bajarlo). */
export async function GET(req: Request, { params }: Params) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const userId = (session?.user as any)?.id;

  const archivo = await buscar(userId, params, true);
  if (!archivo) return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });

  const descargar = new URL(req.url).searchParams.get('descargar') === '1';
  const nombre = encodeURIComponent(archivo.nombre);
  return new NextResponse(Buffer.from((archivo as any).contenido), {
    headers: {
      'Content-Type': archivo.tipo,
      'Content-Disposition': `${descargar ? 'attachment' : 'inline'}; filename*=UTF-8''${nombre}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const userId = (session?.user as any)?.id;

  const archivo = await buscar(userId, params, false);
  if (!archivo) return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
  await prisma.projectArchivo.delete({ where: { id: archivo.id } });
  return NextResponse.json({ ok: true });
}
