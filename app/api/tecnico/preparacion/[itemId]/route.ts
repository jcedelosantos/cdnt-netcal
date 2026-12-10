export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { categoriaVisibleTecnico } from '@/lib/preparacion-obra';
import { proyectosDelTecnico, tecnicoActual } from '@/lib/tecnico-auth';

/** El técnico marca que un artículo ya va cargado (solo de sus proyectos, nunca materiales). */
export async function PATCH(req: Request, { params }: { params: { itemId: string } }) {
  const t = await tecnicoActual();
  if (!t) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 });
  const item = await prisma.obraPreparacion.findUnique({ where: { id: params.itemId }, select: { id: true, projectId: true, categoria: true } });
  const ids = await proyectosDelTecnico(t);
  if (!item || !ids.includes(item.projectId) || !categoriaVisibleTecnico(item.categoria)) {
    return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  }
  const body = await req.json().catch(() => ({}));
  const listo = !!body?.listo;
  await prisma.obraPreparacion.update({
    where: { id: item.id },
    data: { listo, listoPor: listo ? t.nombre : null, listoAt: listo ? new Date() : null },
  });
  return NextResponse.json({ ok: true });
}
