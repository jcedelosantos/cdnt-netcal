// Reporte de entrega del mapa de puertos en PDF (jsPDF): rack como quedó, cables por oficina,
// cambios hechos en obra respecto al plan y lo que quedó pendiente. Sin precios.
import { buildHeaderPDF } from '@/lib/recibo-pdf';
import {
  cambiosVsPlan, compararOficina, estadoCorto, etiquetaCorta, HEX_CORD, ocupacion, posicionSwitch, resumen,
  TIPOS_PUERTO, type FilaRack, type Puerto,
} from '@/lib/mapa-puertos';

const PRI: [number, number, number] = [21, 100, 175];
const rgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const tipoLabel = (t: string) => TIPOS_PUERTO.find((x) => x.id === t)?.label ?? t;

export async function generarMapaPuertosPDF({ empresa, proyecto, rack, puertos }: {
  empresa: any;
  proyecto: { nombre: string; cliente: string | null; ubicacion: string | null };
  rack: FilaRack[];
  puertos: Puerto[];
}): Promise<Blob> {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: 'landscape' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;

  const headerH = await buildHeaderPDF(doc, W, empresa);
  let y = headerH + 8;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...PRI);
  doc.text('REPORTE DE ENTREGA · MAPA DE PUERTOS', M, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(60);
  const hoy = new Date().toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Santo_Domingo' });
  doc.text(`Fecha: ${hoy}`, W - M, y, { align: 'right' });
  y += 5.5;
  doc.text([proyecto.cliente, proyecto.nombre, proyecto.ubicacion].filter(Boolean).join(' · '), M, y);
  y += 5;
  const r = resumen(puertos);
  doc.text(
    `${r.total} cables · ${r.patcheado} patcheados · ${r.sin_patch} en el panel sin patch al switch · ${r.fuera_panel} fuera del panel` +
      (r.por_hacer ? ` · ${r.por_hacer} por hacer` : ''),
    M, y,
  );
  y += 6;

  // ---- Rack (vista de frente)
  const occ = ocupacion(puertos);
  const labelW = 30;
  const x0 = M + labelW;
  const anchoUtil = W - M - x0;
  const alturaFila = (f: FilaRack) => {
    if (f.tipo === 'otro') return 5.5;
    if (f.tipo === 'switch') return 11.5;
    return 10.5 * Math.ceil(f.puertos / 24);
  };
  if (rack.length) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...PRI);
    doc.text('Rack como quedó (vista de frente)', M, y + 3);
    y += 6;
    for (const f of rack) {
      const h = alturaFila(f);
      if (y + h > H - 12) { doc.addPage(); y = 16; }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(20);
      doc.setFontSize(f.nombre.length > 14 ? 6.5 : 8);
      doc.text(doc.splitTextToSize(f.nombre, labelW - 2)[0], M, y + 3.5);
      if (f.nota) { doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(90); doc.text(doc.splitTextToSize(f.nota, labelW - 2)[0], M, y + 6.5); }
      if (f.tipo === 'otro') {
        doc.setFillColor(156, 163, 175); doc.rect(x0, y, anchoUtil, h - 1, 'F');
        doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(7);
        doc.text(f.nombre, x0 + 2, y + 3.4);
      } else if (f.tipo === 'panel') {
        const cw = anchoUtil / 24;
        for (let n = 1; n <= f.puertos; n++) {
          const c = (n - 1) % 24, fila = Math.floor((n - 1) / 24);
          const cx = x0 + c * cw, cy = y + fila * 10.5;
          const cab = occ.panel.get(`${f.nombre}#${n}`) ?? [];
          const p = cab[0];
          let fill: [number, number, number] = [229, 231, 235];
          if (p) fill = p.estado === 'sin_patch' ? [254, 226, 226] : p.estado === 'por_hacer' ? [254, 243, 199] : p.tipo === 'ap' ? [237, 233, 254] : [255, 255, 255];
          if (cab.length > 1) fill = [253, 186, 116];
          doc.setFillColor(...fill); doc.setDrawColor(60); doc.setLineWidth(0.2);
          doc.rect(cx + 0.3, cy, cw - 0.6, 9.6, 'FD');
          if (p?.colorCord && HEX_CORD[p.colorCord] && p.estado === 'patcheado') {
            doc.setFillColor(...rgb(HEX_CORD[p.colorCord])); doc.rect(cx + 0.3, cy + 8.2, cw - 0.6, 1.4, 'FD');
          }
          doc.setTextColor(p ? 20 : 140); doc.setFont('helvetica', 'bold'); doc.setFontSize(6);
          doc.text(String(n).padStart(2, '0'), cx + cw / 2, cy + 3, { align: 'center' });
          doc.setFont('helvetica', 'normal'); doc.setFontSize(5.2);
          doc.text(p ? etiquetaCorta(p) : 'libre', cx + cw / 2, cy + 6.6, { align: 'center' });
        }
      } else {
        const cols = Math.ceil(f.puertos / 2);
        const cw = anchoUtil / Math.max(cols, 12);
        doc.setFillColor(21, 101, 192); doc.rect(x0, y, cols * cw, h - 1, 'F');
        for (let n = 1; n <= f.puertos; n++) {
          const { col, fila } = posicionSwitch(n);
          const cx = x0 + col * cw, cy = y + 0.6 + fila * 5.4;
          const p = (occ.sw.get(`${f.nombre}#${n}`) ?? [])[0];
          const hex = p?.colorCord && HEX_CORD[p.colorCord] ? HEX_CORD[p.colorCord] : null;
          doc.setFillColor(...(p ? (hex ? rgb(hex) : ([255, 255, 255] as [number, number, number])) : ([227, 242, 253] as [number, number, number])));
          doc.setDrawColor(13, 71, 161); doc.rect(cx + 0.4, cy, cw - 0.8, 4.8, 'FD');
          const oscuro = !!hex && ['Negro', 'Azul', 'Rojo', 'Verde', 'Morado'].includes(p!.colorCord!);
          doc.setTextColor(oscuro ? 255 : 13, oscuro ? 255 : 71, oscuro ? 255 : 161);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(4.8);
          doc.text(p ? `${n} ${etiquetaCorta(p)}` : String(n), cx + cw / 2, cy + 3.3, { align: 'center' });
        }
      }
      y += h + 1;
    }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(90);
    doc.text('Puerto del panel: blanco = patcheado (franja = color del patch cord) · rojo claro = en el panel sin patch al switch · amarillo = por hacer · morado = access point · gris = libre.', M, y + 2);
    y += 6;
  }

  // ---- Cables por oficina
  const orden = [...puertos].sort((a, b) => compararOficina(a.oficina, b.oficina) || a.etiqueta.localeCompare(b.etiqueta, 'es', { numeric: true }));
  autoTable(doc, {
    startY: y + 2,
    head: [['Etiqueta', 'Oficina', 'Ubicación', 'Tipo', 'Panel', 'Switch', 'Patch cord', 'Estado', 'Nota']],
    body: orden.map((p) => [
      p.etiqueta,
      [p.oficina, p.oficinaNombre].filter(Boolean).join(' '),
      p.ubicacion ?? '',
      tipoLabel(p.tipo),
      p.panel && p.puertoPanel ? `${p.panel}-${String(p.puertoPanel).padStart(2, '0')}` : '—',
      p.switchNombre && p.puertoSwitch && p.estado !== 'sin_patch' ? `${p.switchNombre} p${p.puertoSwitch}` : '—',
      p.estado === 'patcheado' || p.estado === 'por_hacer' ? p.colorCord ?? '' : '',
      estadoCorto(p.estado),
      p.nota ?? '',
    ]),
    styles: { fontSize: 7, cellPadding: 1.2 },
    headStyles: { fillColor: PRI, fontSize: 7.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 26 }, 3: { cellWidth: 22 }, 4: { cellWidth: 17 }, 5: { cellWidth: 19 }, 6: { cellWidth: 16 }, 7: { cellWidth: 20 } },
    margin: { left: M, right: M },
  });

  // ---- Cambios hechos en obra
  // Una fila por cable con todo lo que cambió, para que el reporte no se alargue.
  const cambios = orden
    .map((p) => ({ p, cs: cambiosVsPlan(p) }))
    .filter((x) => x.cs.length)
    .map(({ p, cs }) => [
      p.etiqueta,
      cs.map((c) => c.campo).join(', '),
      cs.map((c) => `${c.campo}: ${c.antes}`).join('\n'),
      cs.map((c) => `${c.campo}: ${c.ahora}`).join('\n') + (p.nota ? `\n${p.nota}` : ''),
      p.actualizadoPor ?? '',
    ]);
  const agregados = orden.filter((p) => !p.plan);
  let yy = (doc as any).lastAutoTable.finalY + 8;
  if (yy > H - 30) { doc.addPage(); yy = 16; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...PRI);
  doc.text('Cambios hechos en obra respecto al plan', M, yy);
  if (!cambios.length && !agregados.length) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(60);
    doc.text('Sin cambios: todo quedó como se planificó.', M, yy + 5);
    yy += 10;
  } else {
    autoTable(doc, {
      startY: yy + 2,
      head: [['Cable', 'Qué cambió', 'Plan', 'Quedó', 'Registró']],
      body: [
        ...cambios,
        ...agregados.map((p) => [p.etiqueta, 'Cable agregado en obra', '—', [p.panel && p.puertoPanel ? `${p.panel}-${p.puertoPanel}` : null, estadoCorto(p.estado)].filter(Boolean).join(' · '), p.actualizadoPor ?? '']),
      ],
      styles: { fontSize: 7.5, cellPadding: 1.2 },
      headStyles: { fillColor: [180, 83, 9], fontSize: 7.5 },
      margin: { left: M, right: M },
    });
    yy = (doc as any).lastAutoTable.finalY + 8;
  }

  // ---- Pendientes
  const pend = orden.filter((p) => p.estado === 'sin_patch' || p.estado === 'por_hacer');
  if (pend.length) {
    if (yy > H - 30) { doc.addPage(); yy = 16; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...PRI);
    doc.text('Quedaron en el panel sin conectar al switch o por hacer', M, yy);
    autoTable(doc, {
      startY: yy + 2,
      head: [['Cable', 'Oficina', 'Ubicación', 'Panel', 'Estado', 'Nota']],
      body: pend.map((p) => [p.etiqueta, [p.oficina, p.oficinaNombre].filter(Boolean).join(' '), p.ubicacion ?? '', p.panel && p.puertoPanel ? `${p.panel}-${p.puertoPanel}` : '—', estadoCorto(p.estado), p.nota ?? '']),
      styles: { fontSize: 7.5, cellPadding: 1.2 },
      headStyles: { fillColor: [100, 116, 139], fontSize: 7.5 },
      margin: { left: M, right: M },
    });
  }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(140);
    doc.text(`${proyecto.nombre} · Mapa de puertos · Página ${i} de ${paginas}`, W / 2, H - 6, { align: 'center' });
  }
  return doc.output('blob');
}
