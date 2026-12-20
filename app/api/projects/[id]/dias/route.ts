export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { duenoDelProyecto } from '@/lib/obra-dueno';
import { ESTADO_MARCADO, ESTADO_VALIDADO, MARCA_TECNICO, diaRD, generarRecibosProyecto, tarifaPara, viernesDePago } from '@/lib/dias-tecnico';

// Oficina: días que marcaron los técnicos en este proyecto (sin recibo todavía), validarlos y,
// si hace falta, generar el recibo antes del viernes.

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const dias = await prisma.jornada.findMany({
    where: { userId: d.userId, projectId: params.id, observaciones: MARCA_TECNICO, periodoPagoId: null, estado: { in: [ESTADO_MARCADO, ESTADO_VALIDADO] } },
    select: { id: true, tecnicoId: true, fecha: true, tipoJornada: true, estado: true, tecnico: { select: { nombre: true } } },
    orderBy: [{ fecha: 'asc' }],
  });
  const tecIds = Array.from(new Set(dias.map((x) => x.tecnicoId)));
  const tarifas = Object.fromEntries(await Promise.all(tecIds.map(async (tid) => [tid, (await tarifaPara(d.userId, tid, params.id))] as const)));
  return NextResponse.json({
    viernes: viernesDePago(diaRD()),
    dias: dias.map((x) => ({ id: x.id, tecnicoId: x.tecnicoId, nombre: x.tecnico.nombre, fecha: x.fecha.toISOString().slice(0, 10), medio: x.tipoJornada === 'media', validado: x.estado === ESTADO_VALIDADO })),
    tarifas,
  });
}

/** { ids, accion: 'validar' | 'desvalidar' | 'borrar' } */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const body = await req.json().catch(() => ({}));
  const ids = (Array.isArray(body?.ids) ? body.ids : []).map(String).slice(0, 200);
  const where = { id: { in: ids }, userId: d.userId, projectId: params.id, observaciones: MARCA_TECNICO, periodoPagoId: null };
  if (body?.accion === 'validar') await prisma.jornada.updateMany({ where, data: { estado: ESTADO_VALIDADO, aprobadoPor: d.autor ?? null } });
  else if (body?.accion === 'desvalidar') await prisma.jornada.updateMany({ where, data: { estado: ESTADO_MARCADO, aprobadoPor: null } });
  else if (body?.accion === 'borrar') await prisma.jornada.deleteMany({ where });
  else return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
  return NextResponse.json({ ok: true });
}

/** Generar ya el recibo con los días validados (sin esperar al viernes). */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const r = await generarRecibosProyecto(d.userId, params.id, diaRD());
  if (!r.recibos) return NextResponse.json({ error: r.sinTarifa.length ? 'Falta la tarifa por día de ese técnico (ponla en su ficha).' : 'No hay días validados.' }, { status: 400 });
  return NextResponse.json({ ok: true, ...r });
}
