export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { duenoDelProyecto } from '@/lib/obra-dueno';
import { MARCA_TECNICO } from '@/lib/dias-tecnico';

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

  // Ajustar el recibo de un técnico (ej. llevarlo a un total redondo) sin tocar los demás.
  if (body?.ajuste) {
    if (p.estado === 'pagado') return NextResponse.json({ error: 'Ya está pagado; márcalo por pagar antes de ajustar.' }, { status: 400 });
    const det = await prisma.detallePago.findFirst({ where: { periodoPagoId: p.id, tecnicoId: String(body.ajuste.tecnicoId ?? '') } });
    if (!det) return NextResponse.json({ error: 'Recibo no encontrado' }, { status: 404 });
    if (det.estado === 'pagado') return NextResponse.json({ error: 'Ya se le pagó; deshaz el pago antes de ajustar.' }, { status: 400 });
    const bono = Math.round(Number(body.ajuste.bono) * 100) / 100;
    if (!Number.isFinite(bono) || Math.abs(bono) > 1_000_000) return NextResponse.json({ error: 'Monto no válido' }, { status: 400 });
    // Opcional: cambiar la tarifa por día (recalcula sus jornadas y el salario).
    const tarifa = body.ajuste.tarifaDia != null ? Math.round(Number(body.ajuste.tarifaDia) * 100) / 100 : null;
    if (tarifa != null && (!Number.isFinite(tarifa) || tarifa <= 0 || tarifa > 1_000_000)) return NextResponse.json({ error: 'Tarifa no válida' }, { status: 400 });
    const js = tarifa != null ? await prisma.jornada.findMany({ where: { periodoPagoId: p.id, tecnicoId: det.tecnicoId } }) : [];
    // Textos opcionales: qué trabajo hizo (línea de días) y qué es el extra/ajuste.
    const texto = (v: unknown) => (v === undefined ? undefined : String(v ?? '').trim().slice(0, 120) || null);
    const concepto = texto(body.ajuste.concepto);
    const bonoConcepto = texto(body.ajuste.bonoConcepto);
    const salarioDe = (j: { diasTrabajados: number; tipoJornada: string; factor: number }, t: number) =>
      t * (j.diasTrabajados || 1) * (j.tipoJornada === 'media' ? 0.5 : 1) * (j.factor || 1);
    const deltaSalario = js.reduce((s, j) => s + salarioDe(j, tarifa!) - salarioDe(j, j.tarifaDia), 0);
    const delta = deltaSalario + bono - (det.bonificaciones || 0);
    const pagoNeto = det.pagoNeto + delta;
    if (pagoNeto < 0) return NextResponse.json({ error: 'El total no puede quedar negativo' }, { status: 400 });
    await prisma.$transaction([
      ...js.map((j) => prisma.jornada.update({ where: { id: j.id }, data: { tarifaDia: tarifa!, totalJornada: j.totalJornada + salarioDe(j, tarifa!) - salarioDe(j, j.tarifaDia) } })),
      ...(concepto !== undefined ? [prisma.jornada.updateMany({ where: { periodoPagoId: p.id, tecnicoId: det.tecnicoId }, data: { actividades: concepto } })] : []),
      prisma.detallePago.update({ where: { id: det.id }, data: { bonificaciones: bono, ...(bonoConcepto !== undefined ? { bonoConcepto } : {}), salarioBase: det.salarioBase + deltaSalario, pagoBruto: det.pagoBruto + delta, pagoNeto } }),
      prisma.periodoPago.update({ where: { id: p.id }, data: { totalBruto: p.totalBruto + delta, totalNeto: Math.max(0, p.totalNeto + delta) } }),
      // Cambió el monto: el técnico tiene que aprobarlo de nuevo.
      prisma.recibo.updateMany({ where: { periodoPagoId: p.id, tecnicoId: det.tecnicoId }, data: { estado: 'pendiente', firmadoEn: null } }),
    ]);
    return NextResponse.json({ ok: true });
  }

  const pagado = !!body?.pagado;
  const ahora = new Date();
  await prisma.$transaction([
    prisma.periodoPago.update({
      where: { id: p.id },
      data: pagado
        ? { estado: 'pagado', fechaPago: ahora, metodoPago: String(body?.metodoPago ?? '').trim().slice(0, 60) || p.metodoPago }
        : { estado: 'revision', fechaPago: null },
    }),
    // El pago de cada técnico sigue al del período (los ya pagados conservan su fecha y comprobante).
    pagado
      ? prisma.detallePago.updateMany({ where: { periodoPagoId: p.id, estado: { not: 'pagado' } }, data: { estado: 'pagado', fechaPago: ahora } })
      : prisma.detallePago.updateMany({ where: { periodoPagoId: p.id }, data: { estado: 'pendiente', fechaPago: null } }),
  ]);
  return NextResponse.json({ ok: true });
}

/** Borrar los recibos (solo si no están pagados): quita jornadas, detalles y recibos, y devuelve los avances. */
export async function DELETE(_req: Request, { params }: { params: { id: string; periodoId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const p = await periodoDelProyecto(d.userId, params.id, params.periodoId);
  if (!p) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  if (p.estado === 'pagado') return NextResponse.json({ error: 'Ya está pagado; márcalo por pagar antes de borrarlo.' }, { status: 400 });
  if (await prisma.detallePago.count({ where: { periodoPagoId: p.id, estado: 'pagado' } }))
    return NextResponse.json({ error: 'Ya hay técnicos pagados; deshaz esos pagos antes de borrar.' }, { status: 400 });
  await prisma.$transaction([
    prisma.recibo.deleteMany({ where: { periodoPagoId: p.id } }),
    prisma.anticipo.updateMany({ where: { periodoPagoId: p.id }, data: { estado: 'pendiente', periodoPagoId: null } }),
    // Los días que marcó el técnico no se borran: vuelven a "validado" para el próximo recibo.
    prisma.jornada.updateMany({ where: { periodoPagoId: p.id, observaciones: MARCA_TECNICO }, data: { periodoPagoId: null, estado: 'validado', totalJornada: 0 } }),
    prisma.jornada.deleteMany({ where: { periodoPagoId: p.id } }),
    prisma.periodoPago.delete({ where: { id: p.id } }),
  ]);
  return NextResponse.json({ ok: true });
}
