export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { duenoDelProyecto } from '@/lib/obra-dueno';

export async function PATCH(req: Request, { params }: { params: { id: string; zonaId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const body = await req.json().catch(() => ({}));
  const nombre = String(body?.nombre ?? '').trim().slice(0, 120);
  if (!nombre) return NextResponse.json({ error: 'Escribe el nombre de la zona' }, { status: 400 });
  const r = await prisma.obraZona.updateMany({ where: { id: params.zonaId, projectId: params.id }, data: { nombre } });
  if (!r.count) return NextResponse.json({ error: 'Zona no encontrada' }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** Borra la zona y sus tareas (con su historial). */
export async function DELETE(_req: Request, { params }: { params: { id: string; zonaId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const zona = await prisma.obraZona.findFirst({ where: { id: params.zonaId, projectId: params.id }, select: { id: true } });
  if (!zona) return NextResponse.json({ error: 'Zona no encontrada' }, { status: 404 });
  await prisma.$transaction([
    prisma.obraTarea.deleteMany({ where: { zonaId: zona.id, projectId: params.id } }),
    prisma.obraZona.delete({ where: { id: zona.id } }),
  ]);
  return NextResponse.json({ ok: true });
}
