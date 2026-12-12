export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { duenoDelProyecto } from '@/lib/obra-dueno';

const diasDe = (js: { diasTrabajados: number; tipoJornada: string }[]) =>
  js.reduce((s, j) => s + (j.diasTrabajados || 1) * (j.tipoJornada === 'media' ? 0.5 : 1), 0);

/** Recibos de técnicos de este proyecto (períodos de pago cuyas jornadas son de este proyecto). */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const [periodos, asignados, tecnicos] = await Promise.all([
    prisma.periodoPago.findMany({
      where: { userId: d.userId, estado: { not: 'anulado' }, jornadas: { some: { projectId: params.id } } },
      include: {
        detalles: true,
        recibos: { select: { id: true, numero: true, tecnicoId: true, detallePagoId: true, estado: true, firmadoEn: true } },
        jornadas: { select: { tecnicoId: true, projectId: true, actividades: true, diasTrabajados: true, tipoJornada: true, tarifaDia: true, factor: true, factorMotivo: true, fecha: true, fechaFin: true } },
      },
      orderBy: { fechaInicio: 'desc' },
    }),
    prisma.proyectoAsignacion.findMany({ where: { projectId: params.id, userId: d.userId, estado: 'activo' }, select: { tecnicoId: true } }),
    prisma.tecnico.findMany({ where: { userId: d.userId }, select: { id: true, nombre: true, telefono: true, tarifaDiaria: true, estado: true }, orderBy: { nombre: 'asc' } }),
  ]);
  const tecPorId = new Map(tecnicos.map((t) => [t.id, t]));
  return NextResponse.json({
    tecnicos: tecnicos.filter((t) => t.estado === 'activo' || asignados.some((a) => a.tecnicoId === t.id))
      .map((t) => ({ ...t, asignado: asignados.some((a) => a.tecnicoId === t.id) })),
    periodos: periodos.map((p) => ({
      id: p.id, nombre: p.nombre, estado: p.estado, fechaInicio: p.fechaInicio, fechaFin: p.fechaFin, fechaPago: p.fechaPago,
      totalNeto: p.totalNeto,
      // Solo si el período es de este proyecto completo (si mezcla proyectos, se ve en Técnicos > Pagos).
      soloEsteProyecto: p.jornadas.every((j) => j.projectId === params.id),
      recibos: p.detalles.map((det) => {
        const js = p.jornadas.filter((j) => j.tecnicoId === det.tecnicoId);
        const r = p.recibos.find((x) => x.detallePagoId === det.id) ?? p.recibos.find((x) => x.tecnicoId === det.tecnicoId);
        const t = tecPorId.get(det.tecnicoId);
        return {
          reciboId: r?.id ?? null, numero: r?.numero ?? null, aprobado: r?.estado === 'firmado', aprobadoEn: r?.firmadoEn ?? null,
          tecnicoId: det.tecnicoId, nombre: t?.nombre ?? 'Técnico', telefono: t?.telefono ?? null,
          dias: diasDe(js) || det.diasTrabajados, tarifaDia: js[0]?.tarifaDia ?? 0, factor: js[0]?.factor ?? 1, factorMotivo: js[0]?.factorMotivo ?? null,
          bruto: det.pagoBruto, anticipos: det.anticipos, neto: det.pagoNeto, reposicion: det.otrosIngresos, notaReposicion: det.notas, bono: det.bonificaciones, bonoConcepto: det.bonoConcepto,
          concepto: js.find((j) => j.actividades)?.actividades ?? null,
          pagado: det.estado === 'pagado' || p.estado === 'pagado', pagadoEn: det.fechaPago ?? (p.estado === 'pagado' ? p.fechaPago : null),
          metodoPago: det.metodoPago, referencia: det.referencia, tieneComprobante: !!det.comprobanteTipo,
        };
      }),
    })),
  });
}

/**
 * Crea los recibos del proyecto en un solo paso: por cada técnico, sus jornadas (días completos y,
 * si hay medio día, una media jornada), un período de pago del proyecto y el recibo de cada uno.
 * Aplica los avances (anticipos) pendientes del técnico que sean de este proyecto.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const body = await req.json().catch(() => ({}));
  const inicio = new Date(`${String(body?.fechaInicio ?? '').slice(0, 10)}T12:00:00Z`);
  const fin = new Date(`${String(body?.fechaFin ?? body?.fechaInicio ?? '').slice(0, 10)}T12:00:00Z`);
  if (isNaN(inicio.getTime()) || isNaN(fin.getTime()) || fin < inicio) return NextResponse.json({ error: 'Revisa las fechas' }, { status: 400 });
  const factor = Number(body?.factor) >= 0.5 && Number(body?.factor) <= 3 ? Number(body.factor) : 1;
  const factorMotivo = factor !== 1 ? (String(body?.factorMotivo ?? '').trim().slice(0, 120) || null) : null;
  const filas = (Array.isArray(body?.tecnicos) ? body.tecnicos : [])
    .map((x: any) => ({ tecnicoId: String(x?.tecnicoId ?? ''), dias: Math.round(Number(x?.dias) * 2) / 2, tarifa: Number(x?.tarifaDia) || 0, extra: Math.max(0, Number(x?.extra) || 0), reposicion: Math.max(0, Number(x?.reposicion) || 0), notaReposicion: String(x?.notaReposicion ?? '').trim().slice(0, 200), nota: String(x?.nota ?? '').trim().slice(0, 200) }))
    .filter((x: any) => x.tecnicoId && x.dias > 0 && x.tarifa > 0);
  if (!filas.length) return NextResponse.json({ error: 'Pon días y tarifa de al menos un técnico' }, { status: 400 });

  const project = await prisma.project.findUnique({ where: { id: params.id }, select: { nombre: true } });
  const validos = await prisma.tecnico.findMany({ where: { userId: d.userId, id: { in: filas.map((f: any) => f.tecnicoId) } }, select: { id: true } });
  if (validos.length !== new Set(filas.map((f: any) => f.tecnicoId)).size) return NextResponse.json({ error: 'Técnico no encontrado' }, { status: 404 });

  const fmt = (x: Date) => x.toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const nombre = String(body?.nombre ?? '').trim().slice(0, 120) || `${project?.nombre ?? 'Proyecto'} (${fmt(inicio)}${fin > inicio ? ` al ${fmt(fin)}` : ''})`;

  const periodo = await prisma.$transaction(async (tx) => {
    const per = await tx.periodoPago.create({
      data: { userId: d.userId, nombre, tipo: 'proyecto', fechaInicio: inicio, fechaFin: fin, estado: 'revision', notas: factorMotivo },
    });
    let totalBruto = 0, totalAnticipos = 0;
    for (const f of filas) {
      const completos = Math.floor(f.dias);
      const medio = f.dias - completos >= 0.5;
      const base = { userId: d.userId, tecnicoId: f.tecnicoId, projectId: params.id, tarifaDia: f.tarifa, factor, factorMotivo, estado: 'aprobado', periodoPagoId: per.id, actividades: f.nota || null };
      const jornadas: any[] = [];
      if (completos > 0) {
        jornadas.push({ ...base, fecha: inicio, fechaFin: completos > 1 ? new Date(Math.min(fin.getTime(), inicio.getTime() + (completos - 1) * 86400_000)) : null, diasTrabajados: completos, tipoJornada: 'completa', totalJornada: f.tarifa * completos * factor, bonificacion: f.extra });
      }
      if (medio) jornadas.push({ ...base, fecha: fin, diasTrabajados: 1, tipoJornada: 'media', totalJornada: f.tarifa * 0.5 * factor, bonificacion: completos > 0 ? 0 : f.extra });
      jornadas.forEach((j) => { j.totalJornada += j.bonificacion; });
      await tx.jornada.createMany({ data: jornadas });
      const bruto = jornadas.reduce((s, j) => s + j.totalJornada, 0);
      const anticipos = await tx.anticipo.findMany({ where: { userId: d.userId, tecnicoId: f.tecnicoId, projectId: params.id, estado: 'pendiente' } });
      const montoAnt = anticipos.reduce((s, a) => s + a.monto, 0);
      if (anticipos.length) await tx.anticipo.updateMany({ where: { id: { in: anticipos.map((a) => a.id) } }, data: { estado: 'aplicado', periodoPagoId: per.id } });
      // Reposición de compras: lo que el técnico pagó de su bolsillo (materiales), aparte del salario.
      const det = await tx.detallePago.create({
        data: {
          periodoPagoId: per.id, tecnicoId: f.tecnicoId, userId: d.userId, diasTrabajados: Math.ceil(f.dias),
          salarioBase: f.tarifa * f.dias * factor, bonificaciones: f.extra, anticipos: montoAnt,
          otrosIngresos: f.reposicion, notas: f.reposicion > 0 ? `Reposición de compras${f.notaReposicion ? `: ${f.notaReposicion}` : ''}` : null,
          pagoBruto: bruto + f.reposicion, pagoNeto: Math.max(0, bruto + f.reposicion - montoAnt), estado: 'pendiente',
        },
      });
      // Número consecutivo: el mayor REC-xxxxx + 1 (un conteo se repetiría si se borró alguno).
      const ultimo = await tx.recibo.findFirst({ where: { numero: { startsWith: 'REC-' } }, orderBy: { numero: 'desc' }, select: { numero: true } });
      const n = (parseInt(ultimo?.numero.slice(4) ?? '0', 10) || 0) + 1;
      await tx.recibo.create({ data: { numero: `REC-${String(n).padStart(5, '0')}`, periodoPagoId: per.id, detallePagoId: det.id, tecnicoId: f.tecnicoId, userId: d.userId, estado: 'pendiente' } });
      totalBruto += bruto + f.reposicion; totalAnticipos += montoAnt;
    }
    return tx.periodoPago.update({ where: { id: per.id }, data: { totalBruto, totalAnticipos, totalNeto: Math.max(0, totalBruto - totalAnticipos) } });
  });
  return NextResponse.json({ ok: true, periodoId: periodo.id });
}
