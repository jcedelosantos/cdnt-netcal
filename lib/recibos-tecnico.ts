// Recibos de pago del técnico (lo que ve en /tecnico/recibos). Solo su propio pago: nunca precios
// de cotizaciones ni pagos de otros técnicos.
import { prisma } from '@/lib/prisma';

export const ESTADOS_PERIODO_VISIBLES = ['revision', 'aprobado', 'parcial', 'pagado'];

export async function recibosDelTecnico(tecnicoId: string, userId: string, reciboId?: string) {
  const recibos = await prisma.recibo.findMany({
    where: {
      tecnicoId, userId, estado: { not: 'anulado' },
      ...(reciboId ? { id: reciboId } : {}),
      periodoPago: { estado: { in: ESTADOS_PERIODO_VISIBLES } },
    },
    include: { periodoPago: { select: { id: true, nombre: true, fechaInicio: true, fechaFin: true, estado: true, fechaPago: true, metodoPago: true } } },
    orderBy: { fechaEmision: 'desc' },
    take: 50,
  });
  const detalleIds = recibos.map((r) => r.detallePagoId).filter(Boolean) as string[];
  const periodoIds = recibos.map((r) => r.periodoPagoId).filter(Boolean) as string[];
  const [detalles, jornadas, empresa] = await Promise.all([
    prisma.detallePago.findMany({ where: { id: { in: detalleIds }, tecnicoId } }),
    prisma.jornada.findMany({
      where: { tecnicoId, periodoPagoId: { in: periodoIds } },
      select: {
        id: true, periodoPagoId: true, fecha: true, fechaFin: true, diasTrabajados: true, tipoJornada: true, factor: true, factorMotivo: true,
        tarifaDia: true, horasExtra: true, bonificacion: true, viaticos: true, transporte: true, alimentacion: true,
        descuento: true, totalJornada: true, actividades: true, project: { select: { nombre: true } },
      },
      orderBy: { fecha: 'asc' },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { empresaNombre: true, empresaRNC: true, empresaTelefono: true } }),
  ]);
  return recibos.map((r) => {
    const d = detalles.find((x) => x.id === r.detallePagoId);
    const js = jornadas.filter((j) => j.periodoPagoId === r.periodoPagoId);
    return {
      id: r.id,
      numero: r.numero,
      fechaEmision: r.fechaEmision,
      confirmado: r.estado === 'firmado',
      confirmadoEn: r.firmadoEn,
      periodo: r.periodoPago,
      pagado: r.periodoPago?.estado === 'pagado' || d?.estado === 'pagado',
      pagadoEn: d?.fechaPago ?? (r.periodoPago?.estado === 'pagado' ? r.periodoPago?.fechaPago ?? null : null),
      // Días con medias jornadas: 4 completas + 1 media = 4.5
      dias: js.reduce((s, j) => s + (j.diasTrabajados || 1) * (j.tipoJornada === 'media' ? 0.5 : 1), 0) || d?.diasTrabajados || 0,
      jornadas: js.map(({ periodoPagoId, project, ...j }) => ({ ...j, proyecto: project?.nombre ?? null })),
      reposicion: d?.otrosIngresos ?? 0,
      bono: d?.bonificaciones ?? 0,
      bonoConcepto: d?.bonoConcepto ?? null,
      concepto: js.find((j) => j.actividades)?.actividades ?? null,
      notaReposicion: d?.notas ?? null,
      bruto: d?.pagoBruto ?? 0,
      anticipos: d?.anticipos ?? 0,
      descuentos: d?.descuentos ?? 0,
      neto: d?.pagoNeto ?? 0,
      empresa,
    };
  });
}
