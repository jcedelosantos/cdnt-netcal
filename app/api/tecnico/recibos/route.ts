export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { tecnicoActual } from '@/lib/tecnico-auth';
import { recibosDelTecnico } from '@/lib/recibos-tecnico';

/** Recibos de pago del técnico que entró (solo los suyos). */
export async function GET() {
  const t = await tecnicoActual();
  if (!t) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 });
  return NextResponse.json({ tecnico: { nombre: t.nombre }, recibos: await recibosDelTecnico(t.id, t.userId) });
}
