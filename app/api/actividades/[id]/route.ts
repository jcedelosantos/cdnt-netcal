export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { areaPara, esSemana, ListaId } from '@/lib/semana';

async function propia(id: string) {
  const session = await getServerSession(authOptions);
  if (!session) return { error: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) };
  const userId = (session.user as any).id as string;
  const actividad = await prisma.actividad.findFirst({ where: { id, userId } });
  if (!actividad) return { error: NextResponse.json({ error: 'No encontrada' }, { status: 404 }) };
  return { actividad };
}

// Marcar/desmarcar, editar o mover de semana.
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { error, actividad: actual } = await propia(params.id);
  if (error) return error;
  const b = await request.json().catch(() => ({}));
  const data: Record<string, unknown> = {};

  if (typeof b.texto === 'string') {
    const t = b.texto.trim().slice(0, 500);
    if (!t) return NextResponse.json({ error: 'Escribe la actividad' }, { status: 400 });
    data.texto = t;
  }
  if (b.area !== undefined) {
    if (areaPara(actual!.lista as ListaId, b.area) !== b.area) return NextResponse.json({ error: 'Área inválida' }, { status: 400 });
    data.area = b.area;
  }
  if (b.dia !== undefined) data.dia = Number.isInteger(b.dia) && b.dia >= 0 && b.dia <= 6 ? b.dia : null;
  if (typeof b.prioridad === 'boolean') data.prioridad = b.prioridad;
  if (b.nota !== undefined) data.nota = typeof b.nota === 'string' && b.nota.trim() ? b.nota.trim().slice(0, 2000) : null;
  if (typeof b.hecha === 'boolean') {
    data.hecha = b.hecha;
    data.hechaEn = b.hecha ? new Date() : null;
  }
  if (b.semana !== undefined) {
    if (!esSemana(b.semana)) return NextResponse.json({ error: 'Semana inválida' }, { status: 400 });
    data.semana = b.semana;
  }

  const a = actual!;
  let recurrenteId = a.recurrenteId;
  if (data.semana !== undefined && recurrenteId) {
    return NextResponse.json({ error: 'Esta se repite cada semana: no hace falta moverla' }, { status: 400 });
  }

  // Repetir cada semana: crear/reactivar la plantilla, o dejar de repetir desde la semana siguiente.
  if (b.repetir === true) {
    const plantilla = recurrenteId ? await prisma.actividadRecurrente.findUnique({ where: { id: recurrenteId } }) : null;
    if (plantilla) {
      await prisma.actividadRecurrente.update({ where: { id: plantilla.id }, data: { hasta: null } });
    } else {
      const nueva = await prisma.actividadRecurrente.create({
        data: { userId: a.userId, lista: a.lista, texto: a.texto, area: a.area, dia: a.dia, prioridad: a.prioridad, nota: a.nota, desde: a.semana },
      });
      recurrenteId = data.recurrenteId = nueva.id as any;
    }
  } else if (b.repetir === false && recurrenteId) {
    // Esta semana se queda como actividad normal; la plantilla termina aquí.
    await prisma.actividadRecurrente.update({ where: { id: recurrenteId }, data: { hasta: a.semana } });
    // Las copias futuras que no se han tocado se quitan.
    await prisma.actividad.deleteMany({ where: { recurrenteId, semana: { gt: a.semana }, hecha: false } });
    data.recurrenteId = null;
  }

  const actividad = await prisma.actividad.update({ where: { id: params.id }, data });

  // Cambios de texto, área, día, prioridad o nota también valen para las semanas siguientes.
  if (recurrenteId && b.repetir !== false) {
    const campos: Record<string, unknown> = {};
    for (const k of ['texto', 'area', 'dia', 'prioridad', 'nota']) if (k in data) campos[k] = data[k];
    if (Object.keys(campos).length) await prisma.actividadRecurrente.update({ where: { id: recurrenteId }, data: campos });
  }
  return NextResponse.json({ actividad });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const { error, actividad } = await propia(params.id);
  if (error) return error;
  // Una copia recurrente se oculta (si se borrara, volvería a crearse al abrir la semana).
  if (actividad!.recurrenteId) await prisma.actividad.update({ where: { id: params.id }, data: { oculta: true } });
  else await prisma.actividad.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
