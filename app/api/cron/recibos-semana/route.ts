export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { diaRD, generarRecibosSemana } from '@/lib/dias-tecnico';

// Lo llama el cron el viernes a las 6 p. m. (RD): recibos con los días validados de la semana.
export async function POST(request: Request) {
  const secret = request.headers.get('x-cron-secret')?.trim();
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected || secret !== expected) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const hoy = diaRD();
  const esViernes = new Date(`${hoy}T12:00:00Z`).getUTCDay() === 5;
  if (!esViernes && new URL(request.url).searchParams.get('forzar') !== '1') return NextResponse.json({ ok: true, omitido: 'Hoy no es viernes' });
  const users = await prisma.user.findMany({ where: { avanceObra: true }, select: { id: true } });
  const out = { proyectos: 0, recibos: 0, sinTarifa: 0 };
  for (const u of users) {
    const r = await generarRecibosSemana(u.id, hoy);
    out.proyectos += r.proyectos; out.recibos += r.recibos; out.sinTarifa += r.sinTarifa.length;
  }
  return NextResponse.json({ ok: true, viernes: hoy, ...out });
}
