// Avance de obra: lógica sin base de datos (generar el checklist desde la cotización y calcular %).
// Nada aquí maneja precios: el checklist es lo que ven los técnicos.

export const TIPOS_TAREA: { id: string; label: string }[] = [
  { id: 'remover', label: 'Remover cableado' },
  { id: 'canalizacion', label: 'Canalización' },
  { id: 'electricidad', label: 'Electricidad' },
  { id: 'tendido', label: 'Tendido de cable' },
  { id: 'ponchado', label: 'Ponchado' },
  { id: 'patcheo', label: 'Patcheo' },
  { id: 'gabinete', label: 'Montaje de gabinete' },
  { id: 'equipos', label: 'Montaje de equipos' },
  { id: 'certificacion', label: 'Certificación' },
  { id: 'limpieza', label: 'Limpieza y entrega' },
  { id: 'otro', label: 'Otro' },
];

export const ESTADOS_TAREA = ['pendiente', 'en_progreso', 'completada', 'aprobada', 'devuelta'] as const;
export type EstadoTarea = (typeof ESTADOS_TAREA)[number];

export const ESTADO_LABEL: Record<string, string> = {
  pendiente: 'Pendiente',
  en_progreso: 'En progreso',
  completada: 'Completada',
  aprobada: 'Aprobada',
  devuelta: 'Devuelta',
};

export function etiquetaTipo(tipo: string): string {
  return TIPOS_TAREA.find((t) => t.id === tipo)?.label ?? 'Otro';
}

/** Etiqueta del tipo, salvo que el nombre ya la diga (ej. "Tendido de cable" / Tendido de cable). */
export function tipoSiAporta(t: { tipo: string; nombre: string }): string | null {
  const label = etiquetaTipo(t.tipo);
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return t.tipo === 'otro' || norm(t.nombre).startsWith(norm(label)) ? null : label;
}

export interface TareaPropuesta {
  tipo: string;
  nombre: string;
  unidad: string | null;
  cantidadTotal: number;
}

interface PuntoIn { tipo: string; cantidad: number }
interface MaterialIn { categoria?: string | null; nombre: string; descripcion?: string | null; cantidad: number }

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const NOMBRE_PUNTO: Record<string, string> = {
  datos: 'datos',
  voz: 'voz',
  datos_voz: 'datos + voz',
  camara_ip: 'cámaras',
  access_point: 'access points',
  telefono_ip: 'teléfonos IP',
};

/**
 * Propone el checklist según el alcance de la cotización: los puntos (modo calculado) o las
 * líneas (líneas libres). Es una propuesta: en el proyecto se edita, se reparte por zonas, etc.
 */
export function proponerTareas(input: { puntos?: PuntoIn[]; materiales?: MaterialIn[] }): TareaPropuesta[] {
  const puntos = (input.puntos ?? []).filter((p) => (p?.cantidad ?? 0) > 0);
  const materiales = (input.materiales ?? []).filter((m) => m?.nombre);
  const texto = (m: MaterialIn) => sinAcentos(`${m.categoria ?? ''} ${m.nombre} ${m.descripcion ?? ''}`);
  const suma = (re: RegExp, excluir?: RegExp) =>
    materiales
      .filter((m) => re.test(texto(m)) && !(excluir && excluir.test(texto(m))))
      .reduce((s, m) => s + Math.max(0, Math.round(m.cantidad ?? 0)), 0);
  const hay = (re: RegExp) => materiales.some((m) => re.test(texto(m)));

  // Puntos de red: los del modo calculado, o los jacks de las líneas libres.
  let totalPuntos = puntos.reduce((s, p) => s + (p.tipo === 'datos_voz' ? 2 : 1) * p.cantidad, 0);
  if (totalPuntos === 0) totalPuntos = suma(/\bjacks?\b|keystone/);
  const detallePuntos = puntos.length
    ? ` (${puntos.map((p) => `${p.cantidad} ${NOMBRE_PUNTO[p.tipo] ?? p.tipo}`).join(', ')})`
    : '';

  const tareas: TareaPropuesta[] = [];
  const add = (tipo: string, nombre: string, cantidadTotal = 1, unidad: string | null = null) =>
    tareas.push({ tipo, nombre, unidad: cantidadTotal > 1 || unidad ? unidad : null, cantidadTotal: Math.max(1, cantidadTotal) });

  if (hay(/remov|retir|desmont|desinstal/)) add('remover', 'Remover cableado existente');
  if (hay(/canaliz|\bemt\b|tubo|tuberia|canaleta|bandeja|conduit|condulet|caja de registro|caja 4x4|caja 2x4/))
    add('canalizacion', 'Canalización (tubería / canaleta)');
  if (hay(/electric|tomacorriente|breaker|circuito|regleta|\bpdu\b|polo a tierra|aterriz/))
    add('electricidad', 'Trabajos eléctricos');

  const conCable = totalPuntos > 0 || hay(/\butp\b|cable cat|cat ?6|cat ?5/);
  if (conCable) {
    if (totalPuntos > 0) {
      add('tendido', `Tendido de cable${detallePuntos}`, totalPuntos, 'puntos');
      add('ponchado', 'Ponchado de jacks y faceplates', totalPuntos, 'puntos');
      add('patcheo', 'Ponchado en patch panel y patcheo', totalPuntos, 'puntos');
    } else {
      add('tendido', 'Tendido de cable');
      add('ponchado', 'Ponchado y patcheo');
    }
  }

  const gabinetes = suma(/gabinete|\brack\b/, /organizador|bandeja|tornill|pdu|regleta/);
  if (gabinetes > 0 || (puntos.length > 0 && !materiales.length)) add('gabinete', 'Montaje de gabinete', gabinetes, gabinetes > 1 ? 'und' : null);
  const paneles = suma(/patch ?panel|organizador/, /patch ?cord/);
  if (paneles > 0) add('gabinete', 'Montaje de patch panels y organizadores', paneles, 'und');

  const camaras = suma(/camara/, /\bnvr\b|\bdvr\b|disco|fuente|soporte|caja/);
  const aps = suma(/access ?point|\bap\b|punto de acceso/);
  const switches = suma(/\bswitch/);
  const nvr = suma(/\bnvr\b|\bdvr\b/);
  const ups = suma(/\bups\b/);
  if (switches > 0) add('equipos', 'Montaje y configuración de switches', switches, 'und');
  if (aps > 0) add('equipos', 'Instalación de access points', aps, 'und');
  if (camaras > 0) add('equipos', 'Instalación de cámaras', camaras, 'und');
  if (nvr > 0) add('equipos', 'Montaje y configuración de NVR', nvr, 'und');
  if (ups > 0) add('equipos', 'Instalación de UPS', ups, 'und');

  if (totalPuntos > 0) {
    add('certificacion', 'Certificación y prueba de puntos', totalPuntos, 'puntos');
    add('certificacion', 'Etiquetado de puntos y patch panel', totalPuntos, 'puntos');
  }
  add('limpieza', 'Limpieza del área y entrega');
  return tareas;
}

interface TareaAvance { cantidadTotal: number; cantidadHecha: number; estado: string }

/** Fracción hecha de una tarea (0 a 1). Completada o aprobada cuenta como 100 %. */
export function fraccionTarea(t: TareaAvance): number {
  if (t.estado === 'completada' || t.estado === 'aprobada') return 1;
  const total = Math.max(1, t.cantidadTotal || 1);
  return Math.min(1, Math.max(0, (t.cantidadHecha || 0) / total));
}

/** % de avance (0-100, entero) de un grupo de tareas: cada tarea pesa igual. */
export function porcentajeAvance(tareas: TareaAvance[]): number {
  if (!tareas.length) return 0;
  const s = tareas.reduce((acc, t) => acc + fraccionTarea(t), 0);
  return Math.round((s / tareas.length) * 100);
}

/** Estado que queda después de registrar avance (cantidad nueva y si se marcó completada). */
export function estadoTrasAvance(t: { cantidadTotal: number }, cantidadHecha: number, completada: boolean): EstadoTarea {
  if (completada || cantidadHecha >= Math.max(1, t.cantidadTotal)) return 'completada';
  return cantidadHecha > 0 ? 'en_progreso' : 'pendiente';
}

/** Día (AAAA-MM-DD) en República Dominicana, para agrupar la línea del tiempo. */
export function diaRD(fecha: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha);
}

/** Teléfono a 10 dígitos (809/829/849 + número), para entrar como técnico. */
export function normalizarTelefono(tel: string | null | undefined): string | null {
  const d = String(tel ?? '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) return d.slice(1);
  return d.length === 10 ? d : null;
}

export function pinValido(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}
