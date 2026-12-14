// Pagos recurrentes (tarjetas, DGII, TSS...): fechas del mes y avisos.
// Fechas como 'AAAA-MM-DD' y periodos como 'AAAA-MM', en hora de RD.

export const TIPOS_PAGO = [
  { id: 'tarjeta', nombre: 'Tarjeta' },
  { id: 'impuesto', nombre: 'DGII / TSS' },
  { id: 'otro', nombre: 'Otro' },
] as const;

export type TipoPago = (typeof TIPOS_PAGO)[number]['id'];

export function esTipoPago(v: unknown): v is TipoPago {
  return typeof v === 'string' && TIPOS_PAGO.some(t => t.id === v);
}

export type PagoBase = { diaPago: number; diaCorte: number | null; avisarDias: number; ultimoPagado: string | null };

function dos(n: number) { return String(n).padStart(2, '0'); }

/** Hoy en República Dominicana (UTC-4, sin horario de verano). */
export function hoyRD(ahora: Date = new Date()): string {
  const d = new Date(ahora.getTime() - 4 * 3600_000);
  return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}`;
}

export function sumarMes(periodo: string, n: number): string {
  const [a, m] = periodo.split('-').map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${dos((t % 12) + 1)}`;
}

/** Fecha del día dado en ese periodo; si el mes es corto, el último día (31 → 28 en febrero). */
export function fechaEn(periodo: string, dia: number): string {
  const [a, m] = periodo.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${periodo}-${dos(Math.min(dia, ultimo))}`;
}

export function diasEntre(desde: string, hasta: string): number {
  const f = (s: string) => { const [a, m, d] = s.split('-').map(Number); return Date.UTC(a, m - 1, d); };
  return Math.round((f(hasta) - f(desde)) / 86400_000);
}

/** Periodo anterior al primer vencimiento desde hoy: se guarda al crear, para que el primero pendiente sea el próximo. */
export function ultimoPagadoInicial(diaPago: number, hoy: string): string {
  const actual = hoy.slice(0, 7);
  return fechaEn(actual, diaPago) >= hoy ? sumarMes(actual, -1) : actual;
}

/** Próximo pago pendiente: el mes siguiente al último marcado como pagado. */
export function proximoPago(p: PagoBase, hoy: string) {
  const periodo = sumarMes(p.ultimoPagado ?? ultimoPagadoInicial(p.diaPago, hoy), 1);
  const fecha = fechaEn(periodo, p.diaPago);
  const dias = diasEntre(hoy, fecha);
  const estado = dias < 0 ? 'vencido' : dias <= p.avisarDias ? 'pronto' : 'ok';
  return { periodo, fecha, dias, estado } as const;
}

/** Próximo corte (hoy incluido). */
export function proximoCorte(diaCorte: number, hoy: string) {
  let fecha = fechaEn(hoy.slice(0, 7), diaCorte);
  if (fecha < hoy) fecha = fechaEn(sumarMes(hoy.slice(0, 7), 1), diaCorte);
  return { fecha, periodo: fecha.slice(0, 7), dias: diasEntre(hoy, fecha) };
}

export type Aviso = { clave: string; titulo: string; descripcion: string; severidad: 'info' | 'warning' | 'critical' };

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function fechaCorta(f: string) {
  const [, m, d] = f.split('-').map(Number);
  return `${d} ${MESES[m - 1]}`;
}

function cuando(dias: number) {
  return dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;
}

/** Avisos que tocan hoy para un pago. La clave evita repetir el mismo aviso. */
export function avisosDe(p: PagoBase & { id: string; nombre: string }, hoy: string): Aviso[] {
  const out: Aviso[] = [];
  const pago = proximoPago(p, hoy);
  if (pago.estado === 'vencido') {
    out.push({
      clave: `pago:${p.id}:${pago.periodo}:vencido`,
      titulo: `Vencido: ${p.nombre}`,
      descripcion: `El pago de ${p.nombre} venció el ${fechaCorta(pago.fecha)} y no está marcado como pagado.`,
      severidad: 'critical',
    });
  } else if (pago.estado === 'pronto') {
    out.push({
      clave: `pago:${p.id}:${pago.periodo}`,
      titulo: `Pagar ${p.nombre} ${cuando(pago.dias)}`,
      descripcion: `Fecha límite de pago de ${p.nombre}: ${fechaCorta(pago.fecha)}.`,
      severidad: pago.dias <= 1 ? 'critical' : 'warning',
    });
  }
  if (p.diaCorte) {
    const corte = proximoCorte(p.diaCorte, hoy);
    if (corte.dias <= p.avisarDias) {
      out.push({
        clave: `corte:${p.id}:${corte.periodo}`,
        titulo: `${p.nombre} corta ${cuando(corte.dias)}`,
        descripcion: `Fecha de corte de ${p.nombre}: ${fechaCorta(corte.fecha)}.`,
        severidad: 'info',
      });
    }
  }
  return out;
}
