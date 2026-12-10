// Preparación antes de salir a la obra: qué herramientas, equipos de prueba, seguridad, consumibles
// y materiales hay que llevar, según el tipo de trabajo del proyecto. Sin precios.
import { RE_SERVICIO } from './avance-obra';

export const CATEGORIAS_PREP: { id: string; label: string; tecnico: boolean }[] = [
  { id: 'herramienta', label: 'Herramientas', tecnico: true },
  { id: 'medicion', label: 'Prueba y medición', tecnico: true },
  { id: 'equipo', label: 'Laptop y configuración', tecnico: true },
  { id: 'seguridad', label: 'Seguridad', tecnico: true },
  { id: 'consumible', label: 'Consumibles y repuestos', tecnico: true },
  { id: 'documento', label: 'Documentos', tecnico: true },
  { id: 'material', label: 'Materiales de la cotización', tecnico: false },
  { id: 'otro', label: 'Otros', tecnico: true },
];

export const etiquetaCategoria = (id: string) => CATEGORIAS_PREP.find((c) => c.id === id)?.label ?? 'Otros';
/** Los técnicos ven la lista menos los materiales de la cotización. */
export const categoriaVisibleTecnico = (id: string) => CATEGORIAS_PREP.find((c) => c.id === id)?.tecnico ?? true;

export interface ItemPrep { categoria: string; nombre: string; cantidad: number; unidad: string | null; nota?: string | null }
type Kit = [categoria: string, nombre: string, nota?: string][];

// Lo que se lleva a toda obra de cableado.
const KIT_BASE: Kit = [
  ['herramienta', 'Caja de herramientas básica (destornilladores, alicates, llaves)'],
  ['herramienta', 'Taladro inalámbrico con 2 baterías y cargador'],
  ['herramienta', 'Cinta métrica'],
  ['herramienta', 'Nivel'],
  ['herramienta', 'Escalera de tijera'],
  ['herramienta', 'Extensión eléctrica larga y regleta'],
  ['herramienta', 'Linterna o lámpara de cabeza'],
  ['medicion', 'Probador portátil de CCTV', 'Para probar cámaras, video y PoE en sitio'],
  ['medicion', 'Probador de cableado (tester de red)'],
  ['seguridad', 'Casco, lentes y guantes'],
  ['seguridad', 'Chaleco reflectivo y botas de seguridad'],
  ['seguridad', 'Mascarilla para polvo'],
  ['seguridad', 'Botiquín de primeros auxilios'],
  ['consumible', 'Bridas plásticas (amarres)'],
  ['consumible', 'Cinta aislante y masking tape'],
  ['consumible', 'Marcadores y lápiz'],
  ['documento', 'Planos y lista de puntos (impresos o en el celular)'],
  ['documento', 'Contacto del cliente y horario de acceso'],
];

const KITS: Record<string, Kit> = {
  remover: [
    ['herramienta', 'Cortafríos / alicate de corte'],
    ['consumible', 'Bolsas grandes para el cable retirado'],
  ],
  canalizacion: [
    ['herramienta', 'Rotomartillo con brocas para concreto'],
    ['herramienta', 'Juego de brocas para metal y madera'],
    ['herramienta', 'Sierra copa para cajas'],
    ['herramienta', 'Segueta o sierra para tubo / canaleta'],
    ['herramienta', 'Lima o escariador'],
    ['herramienta', 'Escalera alta o andamio (si hay techos altos)'],
    ['consumible', 'Tarugos, tornillos y anclas'],
    ['consumible', 'Brocas de repuesto'],
  ],
  electricidad: [
    ['medicion', 'Probador de voltaje sin contacto'],
    ['medicion', 'Multímetro'],
    ['medicion', 'Pinza amperimétrica'],
    ['herramienta', 'Pelacables eléctrico'],
    ['consumible', 'Conectores de cable (capuchones)'],
  ],
  tendido: [
    ['herramienta', 'Guía pasacables (metálica y de nylon)'],
    ['herramienta', 'Varillas guía'],
    ['herramienta', 'Tijera de electricista'],
    ['herramienta', 'Soporte o dispensador para cajas de cable'],
    ['herramienta', 'Radios o celulares para coordinar el tendido'],
    ['consumible', 'Lubricante para cable'],
    ['consumible', 'Velcro'],
    ['consumible', 'Etiquetas para marcar los cables'],
  ],
  ponchado: [
    ['herramienta', 'Ponchadora de impacto 110 con cuchilla de repuesto'],
    ['herramienta', 'Pelacable UTP'],
    ['herramienta', 'Ponchadora RJ45'],
    ['consumible', 'Conectores RJ45 de repuesto'],
    ['consumible', 'Jacks de repuesto'],
  ],
  patcheo: [
    ['consumible', 'Velcro'],
    ['consumible', 'Patch cords de repuesto'],
  ],
  gabinete: [
    ['herramienta', 'Herramienta para tuercas jaula'],
    ['consumible', 'Tuercas jaula y tornillos de rack de repuesto'],
    ['consumible', 'Tarugos, tornillos y anclas'],
    ['documento', 'Llaves del gabinete'],
  ],
  equipos: [
    ['equipo', 'Laptop cargada con su cargador'],
    ['equipo', 'Cable de consola y adaptador USB'],
    ['equipo', 'Firmware y configuraciones descargadas'],
    ['equipo', 'Inyector PoE para pruebas'],
    ['consumible', 'Patch cords de repuesto'],
    ['documento', 'Plan de IPs y accesos de los equipos'],
  ],
  certificacion: [
    ['medicion', 'Generador de tono y sonda'],
    ['medicion', 'Certificador o tester con baterías cargadas'],
    ['herramienta', 'Etiquetadora con cinta de repuesto'],
    ['equipo', 'Laptop cargada con su cargador'],
  ],
  limpieza: [
    ['herramienta', 'Aspiradora de taller'],
    ['herramienta', 'Escoba y recogedor'],
    ['consumible', 'Bolsas de basura'],
  ],
};

const KIT_FIBRA: Kit = [
  ['herramienta', 'Fusionadora de fibra'],
  ['herramienta', 'Cortadora de precisión (cleaver)'],
  ['herramienta', 'Peladores de fibra'],
  ['medicion', 'Power meter y localizador visual (VFL)'],
  ['consumible', 'Alcohol isopropílico y paños'],
];
const KIT_CAMARAS: Kit = [
  ['equipo', 'Laptop con el software del NVR / cámaras'],
  ['herramienta', 'Escalera alta (cámaras en altura)'],
];
const KIT_EMT: Kit = [['herramienta', 'Doblador de tubo EMT']];

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const clave = (s: string) => sinAcentos(s).replace(/[^a-z0-9]+/g, ' ').trim();

interface MaterialIn { nombre: string; cantidad: number; unidad?: string | null; categoria?: string | null }

/**
 * Propone la lista de preparación: kit base + kit de cada tipo de trabajo (los tipos del checklist de
 * obra) + extras según la cotización (fibra, cámaras, EMT) + los materiales de la cotización.
 * Solo se leen nombres y cantidades, nunca precios.
 */
export function proponerPreparacion(input: { tipos: string[]; materiales?: MaterialIn[] }): ItemPrep[] {
  const materiales = (input.materiales ?? []).filter((m) => m?.nombre);
  const nombres = materiales.map((m) => sinAcentos(`${m.nombre} ${m.categoria ?? ''}`));
  const hay = (re: RegExp) => nombres.some((n) => re.test(n));

  const items: ItemPrep[] = [];
  const vistos = new Set<string>();
  const agregar = (kit: Kit) => {
    for (const [categoria, nombre, nota] of kit) {
      const k = clave(nombre);
      if (vistos.has(k)) continue;
      vistos.add(k);
      items.push({ categoria, nombre, cantidad: 1, unidad: null, nota: nota ?? null });
    }
  };

  agregar(KIT_BASE);
  const tipos = new Set(input.tipos);
  for (const tipo of Object.keys(KITS)) if (tipos.has(tipo)) agregar(KITS[tipo]);
  if (hay(/fibra|optic|pigtail|odf|\bsc\/|\blc\//)) agregar(KIT_FIBRA);
  if (hay(/camara|cctv|\bnvr\b|\bdvr\b/)) agregar(KIT_CAMARAS);
  if (hay(/\bemt\b/)) agregar(KIT_EMT);

  // Materiales de la cotización (no las líneas de mano de obra).
  for (const m of materiales) {
    if (RE_SERVICIO.test(sinAcentos(m.nombre))) continue;
    const k = `material ${clave(m.nombre)}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    const cantidad = Math.max(1, Math.round(m.cantidad ?? 1));
    items.push({ categoria: 'material', nombre: m.nombre.trim().slice(0, 200), cantidad, unidad: m.unidad?.trim() || null });
  }
  return items;
}

/** Clave para no repetir un artículo al volver a generar (categoría material aparte). */
export const claveItem = (i: { categoria: string; nombre: string }) =>
  i.categoria === 'material' ? `material ${clave(i.nombre)}` : clave(i.nombre);

/** Lista en texto (para WhatsApp), sin materiales si es para técnicos. */
export function listaEnTexto(proyecto: string, items: { categoria: string; nombre: string; cantidad: number; unidad: string | null; listo: boolean }[], conMateriales: boolean): string {
  const lineas = [`*Preparación – ${proyecto}*`, 'Revisa que todo vaya en el vehículo antes de salir:'];
  for (const c of CATEGORIAS_PREP) {
    if (c.id === 'material' && !conMateriales) continue;
    const de = items.filter((i) => i.categoria === c.id);
    if (!de.length) continue;
    lineas.push('', `*${c.label}*`);
    for (const i of de) lineas.push(`${i.listo ? '✅' : '⬜'} ${i.nombre}${i.cantidad > 1 ? ` (${i.cantidad}${i.unidad ? ` ${i.unidad}` : ''})` : ''}`);
  }
  return lineas.join('\n');
}
