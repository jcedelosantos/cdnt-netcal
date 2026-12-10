export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { duenoDelProyecto } from '@/lib/obra-dueno';

/** Foto de un registro de avance (solo la oficina dueña del proyecto). */
export async function GET(_req: Request, { params }: { params: { id: string; avanceId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const a = await prisma.obraAvance.findFirst({ where: { id: params.avanceId, projectId: params.id }, select: { foto: true, fotoTipo: true } });
  if (!a?.foto || !a.fotoTipo) return NextResponse.json({ error: 'Sin foto' }, { status: 404 });
  return new NextResponse(new Uint8Array(a.foto), {
    headers: { 'Content-Type': a.fotoTipo, 'Cache-Control': 'private, max-age=86400' },
  });
}
