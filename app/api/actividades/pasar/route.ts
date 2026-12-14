export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { esLista, esSemana } from '@/lib/semana';

// Pasa las actividades PENDIENTES de una semana a otra ({desde, hasta, lista}).
// Las hechas se quedan en su semana como historial. Las que se repiten no se mueven: ya tienen su copia.
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const userId = (session.user as any).id as string;
  const b = await request.json().catch(() => ({}));
  if (!esSemana(b.desde) || !esSemana(b.hasta) || b.desde === b.hasta) {
    return NextResponse.json({ error: 'Semanas inválidas' }, { status: 400 });
  }
  const lista = b.lista ?? 'laboral';
  if (!esLista(lista)) return NextResponse.json({ error: 'Lista inválida' }, { status: 400 });
  const r = await prisma.actividad.updateMany({
    where: { userId, lista, semana: b.desde, hecha: false, recurrenteId: null, oculta: false },
    data: { semana: b.hasta, dia: null },
  });
  return NextResponse.json({ movidas: r.count });
}
