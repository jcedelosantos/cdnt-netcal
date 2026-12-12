export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { duenoDelProyecto } from '@/lib/obra-dueno';

async function periodoDelProyecto(userId: string, projectId: string, periodoId: string) {
  return prisma.periodoPago.findFirst({
    where: { id: periodoId, userId, jornadas: { some: { projectId } }, NOT: { jornadas: { some: { projectId: { not: projectId } } } } },
  });
}

/** Marcar los recibos del proyecto como pagados (o volver a "por pagar"). */
export async function PATCH(req: Request, { params }: { params: { id: string; periodoId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const p = await periodoDelProyecto(d.userId, params.id, params.periodoId);
  if (!p) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const pagado = !!body?.pagado;
  await prisma.periodoPago.update({
    where: { id: p.id },
    data: pagado
      ? { estado: 'pagado', fechaPago: new Date(), metodoPago: String(body?.metodoPago ?? '').trim().slice(0, 60) || p.metodoPago }
      : { estado: 'revision', fechaPago: null },
  });
  return NextResponse.json({ ok: true });
}

/** Borrar los recibos (solo si no están pagados): quita jornadas, detalles y recibos, y devuelve los avances. */
export async function DELETE(_req: Request, { params }: { params: { id: string; periodoId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const p = await periodoDelProyecto(d.userId, params.id, params.periodoId);
  if (!p) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  if (p.estado === 'pagado') return NextResponse.json({ error: 'Ya está pagado; márcalo por pagar antes de borrarlo.' }, { status: 400 });
  await prisma.$transaction([
    prisma.recibo.deleteMany({ where: { periodoPagoId: p.id } }),
    prisma.anticipo.updateMany({ where: { periodoPagoId: p.id }, data: { estado: 'pendiente', periodoPagoId: null } }),
    prisma.jornada.deleteMany({ where: { periodoPagoId: p.id } }),
    prisma.periodoPago.delete({ where: { id: p.id } }),
  ]);
  return NextResponse.json({ ok: true });
}
