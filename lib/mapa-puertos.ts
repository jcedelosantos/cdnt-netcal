// Mapa de puertos (patcheo) de la obra: reglas puras compartidas por la oficina, el técnico (/tecnico),
// la API y el PDF del reporte de entrega. Sin precios ni nada de la cotización.

export const ESTADOS_PUERTO = [
  { id: 'por_hacer', label: 'Por hacer', corto: 'Por hacer' },
  { id: 'patcheado', label: 'Patcheado (conectado al switch)', corto: 'Patcheado' },
  { id: 'sin_patch', label: 'En el panel, sin patch al switch', corto: 'Sin patch' },
  { id: 'fuera_panel', label: 'No va al panel', corto: 'Fuera del panel' },
] as const;
export type EstadoPuerto = (typeof ESTADOS_PUERTO)[number]['id'];

export const TIPOS_PUERTO = [
  { id: 'data', label: 'Data' },
  { id: 'ap', label: 'Access point / repetidor' },
  { id: 'enlace', label: 'Enlace al switch (uplink)' },
  { id: 'camara', label: 'Cámara' },
  { id: 'telefono', label: 'Teléfono' },
  { id: 'reserva', label: 'Reserva' },
  { id: 'otro', label: 'Otro' },
] as const;

export const COLORES_CORD = ['Blanco', 'Negro', 'Azul', 'Amarillo', 'Rojo', 'Verde', 'Gris', 'Naranja', 'Morado'] as const;

/** Color para dibujar el patch cord (CSS / PDF). */
export const HEX_CORD: Record<string, string> = {
  Blanco: '#f8fafc', Negro: '#111827', Azul: '#2563eb', Amarillo: '#facc15', Rojo: '#dc2626',
  Verde: '#16a34a', Gris: '#9ca3af', Naranja: '#f97316', Morado: '#7c3aed',
};

export interface FilaRack {
  id: string;
  tipo: 'panel' | 'switch' | 'otro';
  nombre: string;
  puertos: number; // 0 en "otro"
  nota?: string | null;
}

/** Campos que forman el plan y que se comparan para ver cambios hechos en obra. */
export const CAMPOS_PLAN = ['etiqueta', 'panel', 'puertoPanel', 'switchNombre', 'puertoSwitch', 'colorCord', 'estado'] as const;
type CampoPlan = (typeof CAMPOS_PLAN)[number];

export interface PuertoDatos {
  etiqueta: string;
  oficina: string | null;
  oficinaNombre: string | null;
  ubicacion: string | null;
  tipo: string;
  panel: string | null;
  puertoPanel: number | null;
  switchNombre: string | null;
  puertoSwitch: number | null;
  colorCord: string | null;
  estado: string;
  nota: string | null;
}

export interface Puerto extends PuertoDatos {
  id: string;
  orden: number;
  plan: Partial<Record<CampoPlan, string | number | null>> | null;
  actualizadoPor: string | null;
  updatedAt: string;
}

const LIM = { etiqueta: 40, oficina: 20, oficinaNombre: 80, ubicacion: 120, panel: 20, switchNombre: 20, colorCord: 20, nota: 300 };

const texto = (v: unknown, max: number): string | null => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim().slice(0, max);
  return s || null;
};
const entero = (v: unknown): number | null | 'error' => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 96) return 'error';
  return n;
};

/**
 * Valida los campos editables de un cable. `parcial` = solo los que vienen (para editar).
 * Devuelve { error } si algo no sirve.
 */
export function validarPuerto(body: any, parcial = false): { datos: Partial<PuertoDatos> } | { error: string } {
  const out: Partial<PuertoDatos> = {};
  const viene = (k: string) => !parcial || (body && body[k] !== undefined);
  if (viene('etiqueta')) {
    const e = texto(body?.etiqueta, LIM.etiqueta);
    if (!e) return { error: 'Escribe la etiqueta del cable' };
    out.etiqueta = e;
  }
  for (const k of ['oficina', 'oficinaNombre', 'ubicacion', 'panel', 'switchNombre', 'colorCord', 'nota'] as const) {
    if (viene(k)) out[k] = texto(body?.[k], LIM[k]);
  }
  if (out.panel) out.panel = out.panel.toUpperCase();
  if (out.switchNombre) out.switchNombre = out.switchNombre.toUpperCase();
  for (const k of ['puertoPanel', 'puertoSwitch'] as const) {
    if (viene(k)) {
      const n = entero(body?.[k]);
      if (n === 'error') return { error: `${k === 'puertoPanel' ? 'Puerto del panel' : 'Puerto del switch'} debe ser un número de 1 a 96` };
      out[k] = n;
    }
  }
  if (viene('tipo')) out.tipo = TIPOS_PUERTO.some((t) => t.id === body?.tipo) ? body.tipo : 'data';
  if (viene('estado')) out.estado = ESTADOS_PUERTO.some((e) => e.id === body?.estado) ? body.estado : 'por_hacer';
  return { datos: out };
}

/** Filas del rack validadas (nombres en mayúscula, sin repetir). */
export function validarRack(filas: unknown): { rack: FilaRack[] } | { error: string } {
  if (!Array.isArray(filas)) return { error: 'Rack inválido' };
  if (filas.length > 60) return { error: 'Demasiadas filas en el rack' };
  const out: FilaRack[] = [];
  const nombres = new Set<string>();
  for (const [i, f] of filas.entries()) {
    const tipo = f?.tipo === 'panel' || f?.tipo === 'switch' ? f.tipo : 'otro';
    const nombre = String(f?.nombre ?? '').trim().slice(0, 60);
    if (!nombre) return { error: `La fila ${i + 1} del rack no tiene nombre` };
    const clave = tipo === 'otro' ? nombre : nombre.toUpperCase();
    if (tipo !== 'otro') {
      if (nombres.has(clave)) return { error: `${clave} está repetido en el rack` };
      nombres.add(clave);
    }
    const p = Math.floor(Number(f?.puertos ?? (tipo === 'switch' ? 48 : 24)));
    const puertos = tipo === 'otro' ? 0 : Math.min(96, Math.max(1, Number.isFinite(p) ? p : 24));
    out.push({
      id: String(f?.id || `f${i}-${clave}`).slice(0, 40),
      tipo, nombre: clave, puertos,
      nota: String(f?.nota ?? '').trim().slice(0, 80) || null,
    });
  }
  return { rack: out };
}

/** Plan = foto de los campos clave en este momento. */
export function planDe(p: Partial<PuertoDatos>): Record<CampoPlan, string | number | null> {
  const o = {} as Record<CampoPlan, string | number | null>;
  for (const k of CAMPOS_PLAN) o[k] = (p as any)[k] ?? null;
  return o;
}

const ETIQUETA_CAMPO: Record<CampoPlan, string> = {
  etiqueta: 'Etiqueta', panel: 'Panel', puertoPanel: 'Puerto panel', switchNombre: 'Switch',
  puertoSwitch: 'Puerto switch', colorCord: 'Patch cord', estado: 'Estado',
};

export const estadoCorto = (e: string | null | undefined) => ESTADOS_PUERTO.find((x) => x.id === e)?.corto ?? (e || '—');

/**
 * Cambios de un cable respecto al plan. Pasar de "por hacer" a "patcheado" es avance, no cambio.
 */
export function cambiosVsPlan(p: Pick<Puerto, CampoPlan | 'plan'>): { campo: string; antes: string; ahora: string }[] {
  if (!p.plan) return [];
  const out: { campo: string; antes: string; ahora: string }[] = [];
  for (const k of CAMPOS_PLAN) {
    if (!(k in p.plan)) continue;
    const antes = p.plan[k] ?? null;
    const ahora = (p as any)[k] ?? null;
    if (String(antes ?? '') === String(ahora ?? '')) continue;
    if (k === 'estado' && antes === 'por_hacer' && ahora === 'patcheado') continue;
    const fmt = (v: any) => (v === null || v === '' ? '—' : k === 'estado' ? estadoCorto(v) : String(v));
    out.push({ campo: ETIQUETA_CAMPO[k], antes: fmt(antes), ahora: fmt(ahora) });
  }
  return out;
}

/** Dos cables en el mismo puerto de panel o de switch. Devuelve ids con su motivo. */
export function conflictos(puertos: Pick<Puerto, 'id' | 'etiqueta' | 'panel' | 'puertoPanel' | 'switchNombre' | 'puertoSwitch' | 'estado'>[]) {
  const res = new Map<string, string[]>();
  const agregar = (id: string, m: string) => res.set(id, [...(res.get(id) ?? []), m]);
  const porPanel = new Map<string, typeof puertos>();
  const porSwitch = new Map<string, typeof puertos>();
  for (const p of puertos) {
    if (p.panel && p.puertoPanel) {
      const k = `${p.panel}-${p.puertoPanel}`;
      porPanel.set(k, [...(porPanel.get(k) ?? []), p]);
    }
    if (p.switchNombre && p.puertoSwitch && p.estado !== 'sin_patch' && p.estado !== 'fuera_panel') {
      const k = `${p.switchNombre} puerto ${p.puertoSwitch}`;
      porSwitch.set(k, [...(porSwitch.get(k) ?? []), p]);
    }
  }
  for (const [k, ps] of porPanel) if (ps.length > 1) ps.forEach((p) => agregar(p.id, `${k} lo comparte con ${ps.filter((x) => x !== p).map((x) => x.etiqueta).join(', ')}`));
  for (const [k, ps] of porSwitch) if (ps.length > 1) ps.forEach((p) => agregar(p.id, `${k} lo comparte con ${ps.filter((x) => x !== p).map((x) => x.etiqueta).join(', ')}`));
  return res;
}

/** Etiqueta según nuestra regla: panel + oficina + puerto (ej. PPA-O01-05). */
export function sugerirEtiqueta(p: Pick<PuertoDatos, 'panel' | 'oficina' | 'puertoPanel' | 'etiqueta'>): string {
  if (!p.panel || !p.puertoPanel) return p.etiqueta;
  const of = (p.oficina || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return [p.panel, of || null, String(p.puertoPanel).padStart(2, '0')].filter(Boolean).join('-');
}

export function resumen(puertos: Pick<Puerto, 'estado'>[]) {
  const r: Record<string, number> = { total: puertos.length, por_hacer: 0, patcheado: 0, sin_patch: 0, fuera_panel: 0 };
  for (const p of puertos) r[p.estado] = (r[p.estado] ?? 0) + 1;
  return r;
}

/** Orden natural de oficinas: O-01, O-02… y luego el resto. */
export function compararOficina(a: string | null, b: string | null) {
  return (a ?? '~').localeCompare(b ?? '~', 'es', { numeric: true });
}

// ---------------------------------------------------------------------------------------------
// Importar (oficina): JSON { rack?, puertos } o CSV con encabezados.

const ALIAS: Record<string, keyof PuertoDatos> = {
  etiqueta: 'etiqueta', label: 'etiqueta', et: 'etiqueta',
  oficina: 'oficina', of: 'oficina', oficinanombre: 'oficinaNombre', nombreoficina: 'oficinaNombre', ofn: 'oficinaNombre',
  ubicacion: 'ubicacion', 'ubicación': 'ubicacion', ub: 'ubicacion',
  tipo: 'tipo', panel: 'panel', pp: 'panel', puertopanel: 'puertoPanel',
  switch: 'switchNombre', switchnombre: 'switchNombre', sw: 'switchNombre', puertoswitch: 'puertoSwitch',
  cord: 'colorCord', colorcord: 'colorCord', color: 'colorCord', estado: 'estado', nota: 'nota',
};

function partirCsv(linea: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '', q = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (q) {
      if (c === '"' && linea[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Lee lo pegado o subido por la oficina. No toca la base de datos. */
export function leerImportacion(texto: string): { rack: FilaRack[] | null; puertos: Partial<PuertoDatos>[] } | { error: string } {
  const t = texto.trim().replace(/^\uFEFF/, '');
  if (!t) return { error: 'No hay nada que importar' };
  let filas: any[] = [];
  let rack: FilaRack[] | null = null;
  if (t.startsWith('{') || t.startsWith('[')) {
    let j: any;
    try { j = JSON.parse(t); } catch { return { error: 'El JSON no es válido' }; }
    filas = Array.isArray(j) ? j : Array.isArray(j?.puertos) ? j.puertos : [];
    if (!Array.isArray(j) && j?.rack) {
      const r = validarRack(j.rack);
      if ('error' in r) return r;
      rack = r.rack;
    }
  } else {
    const lineas = t.split(/\r?\n/).filter((l) => l.trim());
    const sep = (lineas[0].match(/;/g)?.length ?? 0) > (lineas[0].match(/,/g)?.length ?? 0) ? ';' : lineas[0].includes('\t') ? '\t' : ',';
    const cab = partirCsv(lineas[0], sep).map((h) => ALIAS[h.toLowerCase().replace(/[\s_-]/g, '')] ?? null);
    if (!cab.includes('etiqueta')) return { error: 'La primera fila debe tener los encabezados (al menos "etiqueta")' };
    filas = lineas.slice(1).map((l) => {
      const v = partirCsv(l, sep);
      const o: any = {};
      cab.forEach((k, i) => { if (k && v[i] !== undefined && v[i] !== '') o[k] = v[i]; });
      return o;
    });
  }
  if (!filas.length) return { error: 'No se encontraron cables' };
  if (filas.length > 2000) return { error: 'Máximo 2,000 cables por importación' };
  const puertos: Partial<PuertoDatos>[] = [];
  for (const [i, f] of filas.entries()) {
    const norm: any = {};
    for (const [k, v] of Object.entries(f ?? {})) {
      const dest = ALIAS[k.toLowerCase().replace(/[\s_-]/g, '')] ?? (k as keyof PuertoDatos);
      norm[dest] = v;
    }
    if (typeof norm.estado === 'string') norm.estado = norm.estado.toLowerCase().replace(/\s+/g, '_');
    if (typeof norm.colorCord === 'string' && norm.colorCord) norm.colorCord = norm.colorCord[0].toUpperCase() + norm.colorCord.slice(1).toLowerCase();
    const v = validarPuerto(norm);
    if ('error' in v) return { error: `Fila ${i + 1}: ${v.error}` };
    puertos.push(v.datos);
  }
  return { rack, puertos };
}

/** CSV para descargar o editar en Excel. */
export function aCsv(puertos: PuertoDatos[]): string {
  const cab = ['etiqueta', 'oficina', 'oficinaNombre', 'ubicacion', 'tipo', 'panel', 'puertoPanel', 'switch', 'puertoSwitch', 'cord', 'estado', 'nota'];
  const q = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const filas = puertos.map((p) => [p.etiqueta, p.oficina, p.oficinaNombre, p.ubicacion, p.tipo, p.panel, p.puertoPanel, p.switchNombre, p.puertoSwitch, p.colorCord, p.estado, p.nota].map(q).join(','));
  return [cab.join(','), ...filas].join('\n');
}

// ---------------------------------------------------------------------------------------------
// Ocupación del rack (para dibujarlo en pantalla y en el PDF).

type ParaRack = Pick<Puerto, 'panel' | 'puertoPanel' | 'switchNombre' | 'puertoSwitch' | 'estado'>;

/** Qué cables hay en cada puerto: claves "PPA#5" (panel) y "SW1#9" (switch, solo los conectados). */
export function ocupacion<T extends ParaRack>(puertos: T[]) {
  const panel = new Map<string, T[]>();
  const sw = new Map<string, T[]>();
  for (const p of puertos) {
    if (p.panel && p.puertoPanel) {
      const k = `${p.panel}#${p.puertoPanel}`;
      panel.set(k, [...(panel.get(k) ?? []), p]);
    }
    if (p.switchNombre && p.puertoSwitch && p.estado !== 'sin_patch' && p.estado !== 'fuera_panel') {
      const k = `${p.switchNombre}#${p.puertoSwitch}`;
      sw.set(k, [...(sw.get(k) ?? []), p]);
    }
  }
  return { panel, sw };
}

/** Texto corto para el cuadrito del puerto: "O01" de PPA-O01-05, o la oficina. */
export function etiquetaCorta(p: Pick<PuertoDatos, 'etiqueta' | 'oficina' | 'panel'>): string {
  const partes = p.etiqueta.split('-');
  if (partes.length === 3 && p.panel && partes[0].toUpperCase() === p.panel) return partes[1].slice(0, 6);
  if (p.oficina) return p.oficina.replace(/[^A-Za-z0-9]/g, '').slice(0, 6);
  return p.etiqueta.slice(0, 6);
}

/** Puerto del switch en dos filas (impares arriba, pares abajo), como en Cisco/Aruba. */
export function posicionSwitch(n: number): { col: number; fila: 0 | 1 } {
  return { col: Math.ceil(n / 2) - 1, fila: n % 2 === 1 ? 0 : 1 };
}
