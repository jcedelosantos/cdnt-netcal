export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { CATEGORIAS_PREP } from '@/lib/preparacion-obra';
import { duenoDelProyecto } from '@/lib/obra-dueno';

/** Marcar como cargado o editar un artículo de la preparación. */
export async function PATCH(req: Request, { params }: { params: { id: string; itemId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  if (body?.listo !== undefined) {
    data.listo = !!body.listo;
    data.listoPor = body.listo ? d.autor : null;
    data.listoAt = body.listo ? new Date() : null;
  }
  if (body?.nombre !== undefined) {
    const nombre = String(body.nombre).trim().slice(0, 200);
    if (!nombre) return NextResponse.json({ error: 'Escribe qué hay que llevar' }, { status: 400 });
    data.nombre = nombre;
  }
  if (body?.categoria !== undefined) data.categoria = CATEGORIAS_PREP.some((c) => c.id === body.categoria) ? body.categoria : 'otro';
  if (body?.cantidad !== undefined) data.cantidad = Math.min(100000, Math.max(1, Math.floor(Number(body.cantidad) || 1)));
  if (body?.unidad !== undefined) data.unidad = String(body.unidad ?? '').trim().slice(0, 30) || null;
  if (body?.nota !== undefined) data.nota = String(body.nota ?? '').trim().slice(0, 300) || null;
  const r = await prisma.obraPreparacion.updateMany({ where: { id: params.itemId, projectId: params.id }, data });
  if (!r.count) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: { id: string; itemId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const r = await prisma.obraPreparacion.deleteMany({ where: { id: params.itemId, projectId: params.id } });
  if (!r.count) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
