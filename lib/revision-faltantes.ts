// Revisión de la cotización: avisa de ítems que faltan según nuestro diseño estándar de gabinete y
// cableado (bandeja para equipos que no son de rack, 2 patch panels por switch, organizadores,
// patch cords cortos, etc.). Solo sugiere: el usuario confirma (agrega) o descarta cada aviso.
import { RE_SERVICIO } from './avance-obra';

export interface Faltante {
  clave: string;       // identifica el aviso para poder descartarlo
  nombre: string;      // nombre sugerido para la línea
  cantidad: number;    // cantidad que falta
  unidad: string;
  categoria: string;   // categoría sugerida para la línea
  motivo: string;      // por qué se sugiere
  buscar: string;      // texto para buscar el precio de referencia
}

interface MaterialIn { nombre: string; descripcion?: string | null; cantidad: number; unidad?: string | null; categoria?: string | null }
interface PuntoIn { tipo: string; cantidad: number }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Puntos de red del proyecto: los puntos calculados, o los jacks, o la línea de tendido/ponchado. */
export function contarPuntos(puntos: PuntoIn[], materiales: MaterialIn[]): number {
  const calc = puntos.reduce((s, p) => s + (p.tipo === 'datos_voz' ? 2 : 1) * Math.max(0, p.cantidad || 0), 0);
  const deLineas = (re: RegExp, sinServicio: boolean) => materiales
    .filter((m) => re.test(norm(m.nombre)) && (!sinServicio || !RE_SERVICIO.test(norm(m.nombre))))
    .reduce((s, m) => s + Math.round(m.cantidad || 0), 0);
  const jacks = deLineas(/\bjacks?\b/, true);
  const servicio = materiales
    .filter((m) => RE_SERVICIO.test(norm(m.nombre)) && /tendido|ponch|cableado/.test(norm(m.nombre)) && /punto/.test(norm(m.unidad ?? '')))
    .reduce((s, m) => Math.max(s, Math.round(m.cantidad || 0)), 0);
  return Math.max(calc, jacks, servicio);
}

export function revisarFaltantes(input: { puntos?: PuntoIn[]; materiales?: MaterialIn[] }): Faltante[] {
  const materiales = (input.materiales ?? []).filter((m) => m?.nombre && !RE_SERVICIO.test(norm(m.nombre)));
  const todos = input.materiales ?? [];
  const n = (m: MaterialIn) => norm(m.nombre);
  const cuenta = (re: RegExp, excluir?: RegExp) =>
    materiales.filter((m) => re.test(n(m)) && !(excluir && excluir.test(n(m)))).reduce((s, m) => s + Math.max(0, Math.round(m.cantidad || 0)), 0);
  const hay = (re: RegExp, excluir?: RegExp) => materiales.some((m) => re.test(n(m)) && !(excluir && excluir.test(n(m))));

  const puntos = contarPuntos(input.puntos ?? [], todos);
  const out: Faltante[] = [];
  const add = (f: Faltante) => { if (f.cantidad > 0) out.push(f); };

  const gabinete = hay(/gabinete|\brack\b/, /organizador|bandeja|tornill|tuerca|pdu|regleta|estante|charola|panel/);
  const switches = cuenta(/\bswitch/);
  const patchPanels = cuenta(/patch ?panel/);
  const organizadores = cuenta(/organizador/);
  // Bandeja = estante para el gabinete, no bandeja portacables de canalización.
  const bandejas = cuenta(/bandeja|estante|charola|shelf/, /portacable|porta cable|cable tray|escalerilla|malla|canaliz/);
  // Equipos que no son de rack y van sobre bandeja en el gabinete.
  const sobreBandeja = cuenta(/\bnvr\b|\bdvr\b|\bmodem\b|\bont\b|router|firewall|fortigate|watchguard|mikrotik|\bucm\b|central telefonica|mini ?pc|servidor|\bnas\b/);

  if ((patchPanels > 0 || switches > 0) && !gabinete) {
    add({
      clave: 'gabinete', nombre: 'Gabinete de pared', cantidad: 1, unidad: 'und', categoria: 'Gabinete/Rack',
      motivo: 'Hay switch o patch panels pero no hay gabinete en la cotización.', buscar: 'gabinete',
    });
  }

  if (sobreBandeja > bandejas && (gabinete || switches > 0 || patchPanels > 0)) {
    add({
      clave: 'bandeja', nombre: 'Bandeja para gabinete', cantidad: sobreBandeja - bandejas, unidad: 'und', categoria: 'Gabinete/Rack',
      motivo: `Hay ${sobreBandeja} equipo(s) que no son de rack (NVR, router, módem…) y ${bandejas ? `solo ${bandejas}` : 'ninguna'} bandeja.`,
      buscar: 'bandeja',
    });
  }

  // Diseño estándar: patch panel arriba y abajo de cada switch; nunca menos de 1 por cada 24 puntos.
  const panelesNecesarios = Math.max(switches * 2, Math.ceil(puntos / 24));
  if (panelesNecesarios > patchPanels && (switches > 0 || puntos > 0)) {
    add({
      clave: 'patch-panel', nombre: 'Patch panel 24 puertos', cantidad: panelesNecesarios - patchPanels, unidad: 'und', categoria: 'Cableado Estructurado',
      motivo: switches > 0
        ? `Diseño estándar: 2 patch panels por switch (${switches} switch = ${switches * 2}${puntos ? `; ${puntos} puntos = ${Math.ceil(puntos / 24)}` : ''}). Hay ${patchPanels}.`
        : `${puntos} puntos necesitan ${panelesNecesarios} patch panel(s) de 24. Hay ${patchPanels}.`,
      buscar: 'patch panel',
    });
  }

  const panelesTotal = Math.max(patchPanels, panelesNecesarios);
  if (panelesTotal > organizadores && (gabinete || patchPanels > 0)) {
    add({
      clave: 'organizador', nombre: 'Organizador horizontal 1U', cantidad: panelesTotal - organizadores, unidad: 'und', categoria: 'Gabinete/Rack',
      motivo: `Un organizador por patch panel (${panelesTotal}). Hay ${organizadores}.`, buscar: 'organizador',
    });
  }

  const patchCords = cuenta(/patch ?cord/, /fibra|optic|\blc\b|\bsc\b/);
  if (puntos > patchCords && (switches > 0 || patchPanels > 0)) {
    add({
      clave: 'patch-cord', nombre: 'Patch cord 0.5 pie (gabinete)', cantidad: puntos - patchCords, unidad: 'und', categoria: 'Cableado Estructurado',
      motivo: `Un patch cord corto por punto para patchear en el gabinete (${puntos} puntos). Hay ${patchCords}.`, buscar: 'patch cord',
    });
  }

  const jacks = cuenta(/\bjacks?\b/);
  if (puntos > 0 && jacks > 0 && jacks < puntos) {
    add({
      clave: 'jack', nombre: 'Jack', cantidad: puntos - jacks, unidad: 'und', categoria: 'Cableado Estructurado',
      motivo: `${puntos} puntos y ${jacks} jacks.`, buscar: 'jack',
    });
  }
  if (jacks > 0 && !hay(/face ?plate|tapa|placa|caja.*superficie|surface/)) {
    add({
      clave: 'faceplate', nombre: 'Faceplate', cantidad: Math.ceil(jacks / 2), unidad: 'und', categoria: 'Cableado Estructurado',
      motivo: 'Hay jacks pero no faceplates (calculado a 2 jacks por faceplate; ajústalo).', buscar: 'faceplate',
    });
  }
  if (puntos > 0 && !hay(/\butp\b|cable cat|cat ?6|cat ?5|bobina|caja de cable|cable de red/, /patch|jack|panel/)) {
    add({
      clave: 'cable', nombre: 'Caja de cable UTP (305 m)', cantidad: Math.max(1, Math.ceil((puntos * 30) / 305)), unidad: 'caja', categoria: 'Cableado Estructurado',
      motivo: `Hay ${puntos} puntos pero no hay cable (calculado a 30 m por punto; ajústalo).`, buscar: 'cable utp',
    });
  }

  if (gabinete && !hay(/\bpdu\b|regleta|multitoma|barra de energia|power strip/)) {
    add({
      clave: 'pdu', nombre: 'Regleta / PDU para gabinete', cantidad: 1, unidad: 'und', categoria: 'Gabinete/Rack',
      motivo: 'Hay gabinete pero no regleta para conectar los equipos.', buscar: 'pdu',
    });
  }

  const camaras = cuenta(/\bcamaras?\b/, /instalacion|soporte|caja/);
  if (camaras > 0 && !hay(/\bnvr\b|\bdvr\b/)) {
    add({
      clave: 'nvr', nombre: 'NVR', cantidad: 1, unidad: 'und', categoria: 'Equipos',
      motivo: `Hay ${camaras} cámaras pero no hay NVR (si el cliente ya tiene uno, descártalo).`, buscar: 'nvr',
    });
  }
  if (hay(/\bnvr\b|\bdvr\b/) && !hay(/disco|\bhdd\b|surveillance|purple|skyhawk/)) {
    add({
      clave: 'disco', nombre: 'Disco duro para NVR', cantidad: 1, unidad: 'und', categoria: 'Equipos',
      motivo: 'Hay NVR pero no disco duro para la grabación.', buscar: 'disco',
    });
  }

  return out;
}
