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
interface MaterialIn { categoria?: string | null; nombre: string; descripcion?: string | null; cantidad: number; unidad?: string | null }

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const NOMBRE_PUNTO: Record<string, string> = {
  datos: 'datos',
  voz: 'voz',
  datos_voz: 'datos + voz',
  camara_ip: 'cámaras',
  access_point: 'access points',
  telefono_ip: 'teléfonos IP',
};

// Líneas de mano de obra de la cotización (ej. "TENDIDO Y PONCHADO DE CABLE", 54 punto).
export const RE_SERVICIO = /^(instalacion|montaje|tendido|ponchado|prueba|certificacion|etiquetado|reubicacion|configuracion|programacion|reporte|remocion|remover|retiro|desmonte|desinstalacion|mano de obra|servicio|canalizacion|fusion|levantamiento|puesta en marcha|limpieza)/;
const UNIDADES_GLOBALES = /^(global|gl|servicio|serv|lote|proyecto)$/;

/** Tipo de tarea según el nombre (ya sin acentos y en minúsculas). */
function tipoPorNombre(n: string): string {
  if (/remo|retir|desmont|desinstal/.test(n)) return 'remover';
  if (/canaliz|canaleta|tuberia|bandeja/.test(n)) return 'canalizacion';
  if (/electric|tomacorriente|breaker|circuito/.test(n)) return 'electricidad';
  if (/prueba|certific|reporte/.test(n)) return 'certificacion';
  if (/etiquet/.test(n)) return 'certificacion';
  if (/patcheo|patch/.test(n)) return 'patcheo';
  if (/ponch/.test(n)) return 'ponchado';
  if (/tendido|cableado/.test(n)) return 'tendido';
  if (/gabinete|rack/.test(n)) return 'gabinete';
  if (/switch|camara|access|router|firewall|nvr|ups|equipo|configur|programa/.test(n)) return 'equipos';
  if (/limpieza|entrega/.test(n)) return 'limpieza';
  return 'otro';
}

const oracion = (s: string) => {
  const t = s.trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/**
 * Propone el checklist según el alcance de la cotización. Si la cotización trae líneas de mano de
 * obra (tendido, montaje, prueba…), esas líneas son el checklist. Si no, se deduce de los puntos
 * (modo calculado) o de los materiales. Solo se lee el NOMBRE de cada línea, no la descripción.
 * Es una propuesta: en el proyecto se edita, se reparte por zonas, etc.
 */
export function proponerTareas(input: { puntos?: PuntoIn[]; materiales?: MaterialIn[] }): TareaPropuesta[] {
  const puntos = (input.puntos ?? []).filter((p) => (p?.cantidad ?? 0) > 0);
  const materiales = (input.materiales ?? []).filter((m) => m?.nombre);
  const nombre = (m: MaterialIn) => sinAcentos(m.nombre);
  const cant = (m: MaterialIn) => Math.max(0, Math.round(m.cantidad ?? 0));
  const suma = (re: RegExp, excluir?: RegExp) =>
    materiales
      .filter((m) => re.test(nombre(m)) && !RE_SERVICIO.test(nombre(m)) && !(excluir && excluir.test(nombre(m))))
      .reduce((s, m) => s + cant(m), 0);
  const hay = (re: RegExp) => materiales.some((m) => re.test(nombre(m)) || re.test(sinAcentos(m.categoria ?? '')));

  const tareas: TareaPropuesta[] = [];
  const add = (tipo: string, nombreTarea: string, cantidadTotal = 1, unidad: string | null = null) =>
    tareas.push({ tipo, nombre: nombreTarea, unidad: cantidadTotal > 1 && unidad ? unidad : null, cantidadTotal: Math.max(1, cantidadTotal) });

  const switches = suma(/\bswitch/);
  const aps = suma(/access ?point|\bap\d*\b|punto de acceso/);
  const camaras = suma(/\bcamaras?\b/);
  const nvr = suma(/\bnvr\b|\bdvr\b/);
  const ups = suma(/\bups\b/);
  const equipos = () => {
    if (switches > 0) add('equipos', 'Montaje y configuración de switches', switches, 'und');
    if (aps > 0) add('equipos', 'Instalación de access points', aps, 'und');
    if (camaras > 0) add('equipos', 'Instalación de cámaras', camaras, 'und');
    if (nvr > 0) add('equipos', 'Montaje y configuración de NVR', nvr, 'und');
    if (ups > 0) add('equipos', 'Instalación de UPS', ups, 'und');
  };

  // 1) Cotización con líneas de mano de obra: esas líneas son el checklist.
  const servicios = materiales.filter((m) => RE_SERVICIO.test(nombre(m)));
  if (servicios.length) {
    for (const m of servicios) {
      const n = nombre(m);
      const unidad = sinAcentos(m.unidad ?? '').trim();
      const qty = UNIDADES_GLOBALES.test(unidad) ? 1 : cant(m) || 1;
      const u = qty > 1 ? (unidad === 'punto' ? 'puntos' : unidad || 'und') : null;
      // "Tendido y ponchado" se separa en dos casillas.
      if (/tendido/.test(n) && /ponch/.test(n)) {
        add('tendido', 'Tendido de cable', qty, u);
        add('ponchado', 'Ponchado (tomas y patch panel)', qty, u);
        continue;
      }
      add(tipoPorNombre(n), oracion(m.nombre), qty, u);
    }
    const yaEquipos = servicios.some((m) => /switch|camara|access|equipo|nvr/.test(nombre(m)));
    if (!yaEquipos) equipos();
    if (!servicios.some((m) => /patch/.test(nombre(m))) && hay(/patch ?cord/)) {
      const pts = tareas.find((t) => t.tipo === 'ponchado')?.cantidadTotal ?? 1;
      add('patcheo', 'Patcheo en el gabinete', pts, 'puntos');
    }
    if (!tareas.some((t) => t.tipo === 'limpieza')) add('limpieza', 'Limpieza del área y entrega');
    return tareas;
  }

  // 2) Sin mano de obra en la cotización: se deduce de puntos y materiales.
  let totalPuntos = puntos.reduce((s, p) => s + (p.tipo === 'datos_voz' ? 2 : 1) * p.cantidad, 0);
  if (totalPuntos === 0) totalPuntos = suma(/\bjacks?\b/);
  const detallePuntos = puntos.length
    ? ` (${puntos.map((p) => `${p.cantidad} ${NOMBRE_PUNTO[p.tipo] ?? p.tipo}`).join(', ')})`
    : '';

  if (hay(/remov|retir|desmont|desinstal/)) add('remover', 'Remover cableado existente');
  if (hay(/canaliz|\bemt\b|tubo|tuberia|canaleta|bandeja|conduit|condulet|caja de registro|caja 4x4|caja 2x4/))
    add('canalizacion', 'Canalización (tubería / canaleta)');
  if (hay(/electric|tomacorriente|breaker|circuito|polo a tierra|aterriz/))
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

  const gabinetes = suma(/gabinete|\brack\b/, /organizador|bandeja|tornill|pdu|regleta|estante|charola/);
  if (gabinetes > 0 || (puntos.length > 0 && !materiales.length)) add('gabinete', 'Montaje de gabinete', gabinetes, 'und');
  const paneles = suma(/patch ?panel|organizador/, /patch ?cord/);
  if (paneles > 0) add('gabinete', 'Montaje de patch panels y organizadores', paneles, 'und');
  equipos();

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
