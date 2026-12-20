export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { proyectosDelTecnico, tecnicoActual } from '@/lib/tecnico-auth';
import { ESTADO_MARCADO, MARCA_TECNICO, diaRD, fechaJornada, limiteParaMarcar, puedeMarcar, viernesDePago } from '@/lib/dias-tecnico';

// Días trabajados que marca el técnico (sin montos). La oficina los valida.

export async function GET() {
  const t = await tecnicoActual();
  if (!t) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 });
  const ids = await proyectosDelTecnico(t);
  const desde = fechaJornada(diaRD(new Date(Date.now() - 20 * 86400_000)));
  const [proyectos, dias] = await Promise.all([
    prisma.project.findMany({ where: { id: { in: ids }, userId: t.userId }, select: { id: true, nombre: true }, orderBy: { updatedAt: 'desc' } }),
    prisma.jornada.findMany({
      where: { tecnicoId: t.id, userId: t.userId, observaciones: MARCA_TECNICO, fecha: { gte: desde } },
      select: { id: true, projectId: true, fecha: true, tipoJornada: true, estado: true, periodoPagoId: true, project: { select: { nombre: true } } },
      orderBy: { fecha: 'desc' },
    }),
  ]);
  const hoy = diaRD();
  return NextResponse.json({
    hoy,
    viernes: viernesDePago(hoy),
    limite: limiteParaMarcar(hoy).toISOString(),
    proyectos,
    dias: dias.map((d) => {
      const dia = d.fecha.toISOString().slice(0, 10);
      return {
        id: d.id, projectId: d.projectId, proyecto: d.project.nombre, fecha: dia, medio: d.tipoJornada === 'media',
        estado: d.periodoPagoId ? 'en_recibo' : d.estado === ESTADO_MARCADO ? 'por_validar' : 'validado',
        puedeQuitar: !d.periodoPagoId && d.estado === ESTADO_MARCADO && !puedeMarcar(dia),
      };
    }),
  });
}

/** Marcar un día: { projectId, fecha (AAAA-MM-DD), medio } */
export async function POST(req: Request) {
  const t = await tecnicoActual();
  if (!t) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const projectId = String(body?.projectId ?? '');
  const fecha = String(body?.fecha ?? '').slice(0, 10);
  if (!(await proyectosDelTecnico(t)).includes(projectId)) return NextResponse.json({ error: 'No estás asignado a ese proyecto' }, { status: 403 });
  const err = puedeMarcar(fecha);
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  const tipoJornada = body?.medio ? 'media' : 'completa';
  const existe = await prisma.jornada.findUnique({ where: { tecnicoId_projectId_fecha: { tecnicoId: t.id, projectId, fecha: fechaJornada(fecha) } } });
  if (existe) {
    if (existe.periodoPagoId || existe.estado !== ESTADO_MARCADO) return NextResponse.json({ error: 'Ese día ya lo validó la oficina' }, { status: 409 });
    await prisma.jornada.update({ where: { id: existe.id }, data: { tipoJornada } });
  } else {
    await prisma.jornada.create({
      data: { userId: t.userId, tecnicoId: t.id, projectId, fecha: fechaJornada(fecha), diasTrabajados: 1, tipoJornada, estado: ESTADO_MARCADO, observaciones: MARCA_TECNICO },
    });
  }
  return NextResponse.json({ ok: true });
}

/** Quitar un día marcado (si la oficina no lo ha validado): ?id= */
export async function DELETE(req: Request) {
  const t = await tecnicoActual();
  if (!t) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 });
  const id = new URL(req.url).searchParams.get('id') ?? '';
  const j = await prisma.jornada.findFirst({ where: { id, tecnicoId: t.id, observaciones: MARCA_TECNICO } });
  if (!j) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  if (j.periodoPagoId || j.estado !== ESTADO_MARCADO) return NextResponse.json({ error: 'Ese día ya lo validó la oficina' }, { status: 409 });
  const err = puedeMarcar(j.fecha.toISOString().slice(0, 10));
  if (err) return NextResponse.json({ error: err }, { status: 400 });
  await prisma.jornada.delete({ where: { id: j.id } });
  return NextResponse.json({ ok: true });
}
