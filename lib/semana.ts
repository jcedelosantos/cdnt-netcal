// Lista semanal de actividades: utilidades de semana (lunes a domingo).
// Una semana se identifica por la fecha de su lunes, 'AAAA-MM-DD', en hora local.

export const AREAS = [
  // Lista laboral
  { id: 'clientes', nombre: 'Clientes y obras' },
  { id: 'facturacion', nombre: 'Facturación y DGII' },
  { id: 'ventas', nombre: 'Hey! y ventas' },
  { id: 'sistemas', nombre: 'Sistemas' },
  { id: 'personal', nombre: 'Otros' },
  // Lista personal
  { id: 'familia', nombre: 'Familia' },
  { id: 'salud', nombre: 'Salud' },
  { id: 'casa', nombre: 'Casa y diligencias' },
  { id: 'otros', nombre: 'Otros' },
] as const;

export type AreaId = (typeof AREAS)[number]['id'];

/** Listas separadas (cada una con sus áreas). Solo las ve el dueño de la cuenta. */
export const LISTAS = [
  { id: 'laboral', nombre: 'Laboral', areas: ['clientes', 'facturacion', 'ventas', 'sistemas', 'personal'] as AreaId[] },
  { id: 'personal', nombre: 'Personal', areas: ['familia', 'salud', 'casa', 'otros'] as AreaId[] },
] as const;

export type ListaId = (typeof LISTAS)[number]['id'];

export function esLista(v: unknown): v is ListaId {
  return typeof v === 'string' && LISTAS.some(l => l.id === v);
}

export function areasDe(lista: ListaId) {
  const ids = LISTAS.find(l => l.id === lista)!.areas;
  return ids.map(id => AREAS.find(a => a.id === id)!);
}

/** Área válida para la lista; si no, la primera de esa lista. */
export function areaPara(lista: ListaId, area: unknown): AreaId {
  const ids = LISTAS.find(l => l.id === lista)!.areas;
  return typeof area === 'string' && (ids as string[]).includes(area) ? (area as AreaId) : ids[0];
}

export const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function esArea(v: unknown): v is AreaId {
  return typeof v === 'string' && AREAS.some(a => a.id === v);
}

export function esSemana(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = aFecha(v);
  return !isNaN(d.getTime()) && claveFecha(d) === v && d.getDay() === 1;
}

function dos(n: number) { return String(n).padStart(2, '0'); }

/** 'AAAA-MM-DD' de una fecha, en hora local. */
export function claveFecha(d: Date): string {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Fecha local (mediodía, para no cruzar de día con cambios de hora). */
export function aFecha(clave: string): Date {
  const [a, m, d] = clave.split('-').map(Number);
  return new Date(a, m - 1, d, 12);
}

/** Lunes de la semana de la fecha dada. */
export function lunesDe(fecha: Date = new Date()): string {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), 12);
  const desdeLunes = (d.getDay() + 6) % 7; // lunes 0 ... domingo 6
  d.setDate(d.getDate() - desdeLunes);
  return claveFecha(d);
}

export function sumarSemanas(semana: string, n: number): string {
  const d = aFecha(semana);
  d.setDate(d.getDate() + 7 * n);
  return claveFecha(d);
}

/** Día de la semana de hoy: 0 lunes ... 6 domingo. */
export function diaDeHoy(fecha: Date = new Date()): number {
  return (fecha.getDay() + 6) % 7;
}

/** "14 al 20 de diciembre", "28 de diciembre al 3 de enero". */
export function etiquetaSemana(semana: string): string {
  const ini = aFecha(semana);
  const fin = aFecha(sumarSemanas(semana, 1));
  fin.setDate(fin.getDate() - 1);
  if (ini.getMonth() === fin.getMonth()) {
    return `${ini.getDate()} al ${fin.getDate()} de ${MESES[fin.getMonth()]}`;
  }
  return `${ini.getDate()} de ${MESES[ini.getMonth()]} al ${fin.getDate()} de ${MESES[fin.getMonth()]}`;
}

export type ActividadOrden = { hecha: boolean; prioridad: boolean; dia: number | null; orden: number; createdAt: string | Date };

/** Pendientes primero; luego prioridad, día (sin día al final), orden y fecha de creación. */
export function ordenarActividades<T extends ActividadOrden>(lista: T[]): T[] {
  return [...lista].sort((a, b) =>
    Number(a.hecha) - Number(b.hecha) ||
    Number(b.prioridad) - Number(a.prioridad) ||
    (a.dia ?? 9) - (b.dia ?? 9) ||
    a.orden - b.orden ||
    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

/** ¿La actividad recurrente toca en esa semana? (desde incluida, hasta excluida) */
export function recurrenteAplica(r: { desde: string; hasta: string | null }, semana: string): boolean {
  return r.desde <= semana && (r.hasta === null || semana < r.hasta);
}
