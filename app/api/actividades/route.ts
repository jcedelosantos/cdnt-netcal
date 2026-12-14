export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { esArea, esSemana } from '@/lib/semana';

async function usuario() {
  const session = await getServerSession(authOptions);
  return session ? ((session.user as any).id as string) : null;
}

// Actividades de una semana (?semana=AAAA-MM-DD, el lunes).
export async function GET(request: Request) {
  const userId = await usuario();
  if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const semana = new URL(request.url).searchParams.get('semana');
  if (!esSemana(semana)) return NextResponse.json({ error: 'Semana inválida' }, { status: 400 });

  const actividades = await prisma.actividad.findMany({
    where: { userId, semana },
    orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
  });
  return NextResponse.json({ actividades });
}

function limpiar(a: any) {
  const texto = typeof a?.texto === 'string' ? a.texto.trim().slice(0, 500) : '';
  if (!texto) return null;
  const dia = Number.isInteger(a?.dia) && a.dia >= 0 && a.dia <= 6 ? a.dia : null;
  return {
    texto,
    area: esArea(a?.area) ? a.area : 'clientes',
    dia,
    prioridad: a?.prioridad === true,
    nota: typeof a?.nota === 'string' && a.nota.trim() ? a.nota.trim().slice(0, 2000) : null,
  };
}

// Crear una actividad ({semana, texto, area, dia, prioridad, nota})
// o varias ({semana, actividades: [...]}).
export async function POST(request: Request) {
  const userId = await usuario();
  if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || !esSemana(body.semana)) return NextResponse.json({ error: 'Semana inválida' }, { status: 400 });

  const lista = (Array.isArray(body.actividades) ? body.actividades : [body]).map(limpiar).filter(Boolean) as NonNullable<ReturnType<typeof limpiar>>[];
  if (!lista.length) return NextResponse.json({ error: 'Escribe la actividad' }, { status: 400 });
  if (lista.length > 100) return NextResponse.json({ error: 'Máximo 100 a la vez' }, { status: 400 });

  const max = await prisma.actividad.aggregate({ where: { userId, semana: body.semana }, _max: { orden: true } });
  let orden = (max._max.orden ?? 0) + 1;
  const creadas = await prisma.$transaction(
    lista.map(a => prisma.actividad.create({ data: { ...a, userId, semana: body.semana, orden: orden++ } })),
  );
  return NextResponse.json({ actividades: creadas });
}
