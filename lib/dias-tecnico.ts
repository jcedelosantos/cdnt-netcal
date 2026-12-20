// Días trabajados que marca el técnico desde su celular y que la oficina valida.
// Semana de pago: se paga el viernes. El técnico puede marcar hasta el viernes a las 5:00 p. m.
// (hora de RD) y a las 6:00 p. m. se generan solos los recibos con los días VALIDADOS.
// Un sábado o domingo trabajado entra en la semana siguiente (la del viernes que viene).
import { prisma } from '@/lib/prisma';

export const MARCA_TECNICO = 'Marcado por el técnico';
export const ESTADO_MARCADO = 'marcado'; // lo marcó el técnico, falta validar
export const ESTADO_VALIDADO = 'validado'; // validado por la oficina, entra en el próximo recibo
const TZ = 'America/Santo_Domingo';
const OFFSET = '-04:00'; // RD no cambia de horario

/** AAAA-MM-DD de hoy (o de una fecha) en RD. */
export function diaRD(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
}

const sumarDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Viernes en que se paga ese día: el mismo viernes, o el siguiente si es sábado o domingo. */
export function viernesDePago(dia: string): string {
  const dow = new Date(`${dia}T12:00:00Z`).getUTCDay(); // 0 dom … 6 sáb
  return sumarDias(dia, (5 - dow + 7) % 7);
}

/** Hora límite para marcar o quitar ese día: su viernes de pago a las 5:00 p. m. de RD. */
export function limiteParaMarcar(dia: string): Date {
  return new Date(`${viernesDePago(dia)}T17:00:00${OFFSET}`);
}

/** Lunes de la semana de pago de ese viernes (el sábado anterior también cuenta). */
export function rangoSemana(viernes: string) {
  return { desde: sumarDias(viernes, -6), hasta: viernes };
}

export const fechaJornada = (dia: string) => new Date(`${dia}T12:00:00Z`);

/** El técnico puede marcar hoy y hasta 13 días atrás, mientras no haya pasado el viernes 5 p. m. */
export function puedeMarcar(dia: string, ahora = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return 'Fecha no válida';
  const hoy = diaRD(ahora);
  if (dia > hoy) return 'No puedes marcar días que todavía no han pasado';
  if (dia < sumarDias(hoy, -13)) return 'Ese día ya es muy viejo; avísale a la oficina';
  if (ahora >= limiteParaMarcar(dia)) return 'Ya cerró esa semana (viernes 5:00 p. m.); avísale a la oficina';
  return null;
}

/** Tarifa por día para un técnico en un proyecto: la del último recibo de ese proyecto, la de la asignación o la de su ficha. */
export async function tarifaPara(userId: string, tecnicoId: string, projectId: string) {
  const ultima = await prisma.jornada.findFirst({
    where: { userId, tecnicoId, projectId, periodoPagoId: { not: null }, tarifaDia: { gt: 0 } },
    orderBy: { fecha: 'desc' },
    select: { tarifaDia: true, factor: true, factorMotivo: true },
  });
  if (ultima) return { tarifa: ultima.tarifaDia, factor: ultima.factor || 1, factorMotivo: ultima.factorMotivo };
  const asig = await prisma.proyectoAsignacion.findFirst({ where: { userId, tecnicoId, projectId, tarifaDiaria: { gt: 0 } }, select: { tarifaDiaria: true } });
  if (asig) return { tarifa: asig.tarifaDiaria, factor: 1, factorMotivo: null };
  const t = await prisma.tecnico.findUnique({ where: { id: tecnicoId }, select: { tarifaDiaria: true } });
  return { tarifa: t?.tarifaDiaria ?? 0, factor: 1, factorMotivo: null };
}

const diasDe = (j: { tipoJornada: string }) => (j.tipoJornada === 'media' ? 0.5 : 1);

/**
 * Crea los recibos de un proyecto con los días VALIDADOS (sin recibo) hasta ese viernes.
 * Un período por proyecto; un recibo por técnico; aplica los avances pendientes del proyecto.
 * Devuelve cuántos recibos creó y los técnicos sin tarifa (esos se quedan pendientes).
 */
export async function generarRecibosProyecto(userId: string, projectId: string, viernes: string) {
  const jornadas = await prisma.jornada.findMany({
    where: { userId, projectId, estado: ESTADO_VALIDADO, periodoPagoId: null, fecha: { lte: fechaJornada(viernes) } },
    orderBy: { fecha: 'asc' },
  });
  if (!jornadas.length) return { recibos: 0, sinTarifa: [] as string[] };
  const porTecnico = new Map<string, typeof jornadas>();
  for (const j of jornadas) porTecnico.set(j.tecnicoId, [...(porTecnico.get(j.tecnicoId) ?? []), j]);

  const tarifas = new Map<string, Awaited<ReturnType<typeof tarifaPara>>>();
  const sinTarifa: string[] = [];
  for (const tid of Array.from(porTecnico.keys())) {
    const t = await tarifaPara(userId, tid, projectId);
    if (t.tarifa > 0) tarifas.set(tid, t);
    else { sinTarifa.push(tid); porTecnico.delete(tid); }
  }
  if (!porTecnico.size) return { recibos: 0, sinTarifa };

  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { nombre: true } });
  const todas = Array.from(porTecnico.values()).flat();
  const inicio = todas[0].fecha;
  const fin = todas[todas.length - 1].fecha;
  const fmt = (x: Date) => x.toLocaleDateString('es-DO', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const nombre = `${project?.nombre ?? 'Proyecto'} (${fmt(inicio)}${+fin > +inicio ? ` al ${fmt(fin)}` : ''})`;

  let creados = 0;
  await prisma.$transaction(async (tx) => {
    const per = await tx.periodoPago.create({
      data: { userId, nombre, tipo: 'proyecto', fechaInicio: inicio, fechaFin: fin, estado: 'revision', notas: 'Generado el viernes con los días validados' },
    });
    let totalBruto = 0, totalAnticipos = 0;
    for (const [tid, js] of Array.from(porTecnico.entries())) {
      const { tarifa, factor, factorMotivo } = tarifas.get(tid)!;
      for (const j of js) {
        await tx.jornada.update({
          where: { id: j.id },
          data: { tarifaDia: tarifa, factor, factorMotivo, totalJornada: tarifa * diasDe(j) * factor, periodoPagoId: per.id },
        });
      }
      const dias = js.reduce((s, j) => s + diasDe(j), 0);
      const bruto = tarifa * dias * factor;
      const anticipos = await tx.anticipo.findMany({ where: { userId, tecnicoId: tid, projectId, estado: 'pendiente' } });
      const montoAnt = anticipos.reduce((s, a) => s + a.monto, 0);
      if (anticipos.length) await tx.anticipo.updateMany({ where: { id: { in: anticipos.map((a) => a.id) } }, data: { estado: 'aplicado', periodoPagoId: per.id } });
      const det = await tx.detallePago.create({
        data: {
          periodoPagoId: per.id, tecnicoId: tid, userId, diasTrabajados: Math.ceil(dias), salarioBase: bruto, anticipos: montoAnt,
          pagoBruto: bruto, pagoNeto: Math.max(0, bruto - montoAnt), estado: 'pendiente',
        },
      });
      const ultimo = await tx.recibo.findFirst({ where: { numero: { startsWith: 'REC-' } }, orderBy: { numero: 'desc' }, select: { numero: true } });
      const n = (parseInt(ultimo?.numero.slice(4) ?? '0', 10) || 0) + 1;
      await tx.recibo.create({ data: { numero: `REC-${String(n).padStart(5, '0')}`, periodoPagoId: per.id, detallePagoId: det.id, tecnicoId: tid, userId, estado: 'pendiente' } });
      totalBruto += bruto; totalAnticipos += montoAnt; creados++;
    }
    await tx.periodoPago.update({ where: { id: per.id }, data: { totalBruto, totalAnticipos, totalNeto: Math.max(0, totalBruto - totalAnticipos) } });
  });
  return { recibos: creados, sinTarifa };
}

/** Todos los proyectos de un dueño con días validados sin recibo hasta ese viernes. */
export async function generarRecibosSemana(userId: string, viernes: string) {
  const proyectos = await prisma.jornada.findMany({
    where: { userId, estado: ESTADO_VALIDADO, periodoPagoId: null, fecha: { lte: fechaJornada(viernes) } },
    distinct: ['projectId'], select: { projectId: true },
  });
  let recibos = 0; const sinTarifa: string[] = [];
  for (const { projectId } of proyectos) {
    const r = await generarRecibosProyecto(userId, projectId, viernes);
    recibos += r.recibos; sinTarifa.push(...r.sinTarifa);
  }
  return { proyectos: proyectos.length, recibos, sinTarifa };
}
