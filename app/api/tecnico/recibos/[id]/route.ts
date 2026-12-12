export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { tecnicoActual } from '@/lib/tecnico-auth';
import { recibosDelTecnico } from '@/lib/recibos-tecnico';

/** El técnico confirma que recibió el pago del recibo. */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const t = await tecnicoActual();
  if (!t) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 });
  const [r] = await recibosDelTecnico(t.id, t.userId, params.id);
  if (!r) return NextResponse.json({ error: 'Recibo no encontrado' }, { status: 404 });
  if (!r.confirmado) await prisma.recibo.update({ where: { id: r.id }, data: { estado: 'firmado', firmadoEn: new Date() } });
  return NextResponse.json({ ok: true });
}
