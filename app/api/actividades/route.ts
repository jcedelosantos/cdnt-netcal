export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { areaPara, esLista, esSemana, ListaId } from '@/lib/semana';

async function usuario() {
  const session = await getServerSession(authOptions);
  return session ? ((session.user as any).id as string) : null;
}

// Actividades de una semana (?semana=AAAA-MM-DD, el lunes).
export async function GET(request: Request) {
  const userId = await usuario();
  if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const semana = q.get('semana');
  const lista = q.get('lista') ?? 'laboral';
  if (!esSemana(semana)) return NextResponse.json({ error: 'Semana inválida' }, { status: 400 });
  if (!esLista(lista)) return NextResponse.json({ error: 'Lista inválida' }, { status: 400 });

  const actividades = await prisma.actividad.findMany({
    where: { userId, semana, lista },
    orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
  });
  return NextResponse.json({ actividades });
}

function limpiar(a: any, lista: ListaId) {
  const texto = typeof a?.texto === 'string' ? a.texto.trim().slice(0, 500) : '';
  if (!texto) return null;
  const dia = Number.isInteger(a?.dia) && a.dia >= 0 && a.dia <= 6 ? a.dia : null;
  return {
    texto,
    area: areaPara(lista, a?.area),
    dia,
    prioridad: a?.prioridad === true,
    nota: typeof a?.nota === 'string' && a.nota.trim() ? a.nota.trim().slice(0, 2000) : null,
  };
}

// Crear una actividad ({semana, lista, texto, area, dia, prioridad, nota})
// o varias ({semana, lista, actividades: [...]}). lista por defecto: laboral.
export async function POST(request: Request) {
  const userId = await usuario();
  if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || !esSemana(body.semana)) return NextResponse.json({ error: 'Semana inválida' }, { status: 400 });
  const lista: ListaId = body.lista === undefined ? 'laboral' : body.lista;
  if (!esLista(lista)) return NextResponse.json({ error: 'Lista inválida' }, { status: 400 });

  const nuevas = (Array.isArray(body.actividades) ? body.actividades : [body]).map((a: any) => limpiar(a, lista)).filter(Boolean) as NonNullable<ReturnType<typeof limpiar>>[];
  if (!nuevas.length) return NextResponse.json({ error: 'Escribe la actividad' }, { status: 400 });
  if (nuevas.length > 100) return NextResponse.json({ error: 'Máximo 100 a la vez' }, { status: 400 });

  const max = await prisma.actividad.aggregate({ where: { userId, semana: body.semana, lista }, _max: { orden: true } });
  let orden = (max._max.orden ?? 0) + 1;
  const creadas = await prisma.$transaction(
    nuevas.map(a => prisma.actividad.create({ data: { ...a, userId, lista, semana: body.semana, orden: orden++ } })),
  );
  return NextResponse.json({ actividades: creadas });
}
