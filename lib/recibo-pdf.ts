// PDF de recibos de pago de técnicos (jsPDF). Compartido por Técnicos > Pagos y el proyecto.
// Formateador de fechas limpio para jsPDF (sin toLocaleDateString)
const MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const fmtD  = (s: string) => { const d = new Date(s + 'T12:00:00'); return `${d.getDate()} ${MESES[d.getMonth()]}`; };
const fmtDY = (s: string) => { const d = new Date(s + 'T12:00:00'); return `${d.getDate()}/${MESES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`; };
const fmtHoy = () => { const d = new Date(); return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`; };
const fmtRango = (start: string, end: string) => {
  if (start === end) return fmtD(start);
  const d1 = new Date(start + 'T12:00:00'), d2 = new Date(end + 'T12:00:00');
  return d1.getMonth() === d2.getMonth() && d1.getFullYear() === d2.getFullYear()
    ? `${d1.getDate()}–${d2.getDate()} ${MESES[d1.getMonth()]} ${d1.getFullYear()}`
    : `${fmtD(start)} – ${fmtD(end)} ${d2.getFullYear()}`;
};


export const diasConMedias = (js: any[]) => js.reduce((s: number, j: any) => s + (j.diasTrabajados ?? 1) * (j.tipoJornada === 'media' ? 0.5 : 1), 0);

export async function buildHeaderPDF(doc: any, pageW: number, empresa: any) {
    const PRI: [number, number, number] = [21, 100, 175];
    let logoH = 0;
    if (empresa.empresaLogo) {
      try {
        const ext = empresa.empresaLogo.startsWith('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(empresa.empresaLogo, ext, 14, 10, 26, 26);
        logoH = 28;
      } catch (_) {}
    }
    const textX = empresa.empresaLogo ? 44 : 14;
    doc.setFontSize(14); doc.setTextColor(...PRI); doc.setFont('helvetica', 'bold');
    doc.text(empresa.empresaNombre || 'Mi Empresa', textX, 18);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(80);
    let y = 24;
    if (empresa.empresaRNC)       { doc.text(`RNC: ${empresa.empresaRNC}`, textX, y); y += 4.5; }
    if (empresa.empresaTelefono)  { doc.text(`Tel: ${empresa.empresaTelefono}`, textX, y); y += 4.5; }
    if (empresa.empresaDireccion) { doc.text(empresa.empresaDireccion, textX, y); y += 4.5; }
    if (empresa.empresaEmail)     { doc.text(empresa.empresaEmail, textX, y); y += 4.5; }
    const headerH = Math.max(logoH, y) + 2;
    doc.setDrawColor(...PRI); doc.setLineWidth(0.7);
    doc.line(14, headerH, pageW - 14, headerH);
    return headerH;
  }

/**
 * Recibo individual de pago en PDF (logo y datos de la empresa, ficha del técnico, jornadas,
 * desglose y firma/sello). Lo usan Técnicos > Pagos y la sección de recibos del proyecto.
 */
export async function generarReciboTecnicoPDF({ empresa, tec, p, d, jornadasTec }: { empresa: any; tec: any; p: any; d: any; jornadasTec: any[] }) {
    const { default: jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const PRI: [number, number, number] = [21, 100, 175];
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();


    // Encabezado empresa
    const headerH = await buildHeaderPDF(doc, pageW, empresa);

    // Título
    const titleY = headerH + 10;
    doc.setFontSize(13); doc.setTextColor(...PRI); doc.setFont('helvetica', 'bold');
    doc.text('RECIBO INDIVIDUAL DE PAGO', 14, titleY);

    // Número de recibo (si existe)
    doc.setFontSize(9); doc.setTextColor(100); doc.setFont('helvetica', 'normal');
    doc.text(`Período: ${p.nombre}`, pageW - 14, titleY - 5, { align: 'right' });
    doc.text(fmtRango(p.fechaInicio.split('T')[0], p.fechaFin.split('T')[0]), pageW - 14, titleY + 1, { align: 'right' });
    doc.text(`Emisión: ${fmtHoy()}`, pageW - 14, titleY + 7, { align: 'right' });

    doc.setDrawColor(220); doc.setLineWidth(0.3);
    doc.line(14, titleY + 11, pageW - 14, titleY + 11);

    // ── Ficha del técnico ───────────────────────────────────────────
    const fichaY = titleY + 17;
    doc.setFillColor(247, 249, 252);
    doc.roundedRect(14, fichaY, pageW - 28, 24, 2, 2, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...PRI);
    doc.text(tec?.nombre ?? '—', 20, fichaY + 8);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(80);
    doc.text(`Rol: ${tec?.rol?.nombre ?? tec?.tipoContratacion ?? '—'}`, 20, fichaY + 14);
    if (tec?.cedula) doc.text(`Cédula: ${tec.cedula}`, 20, fichaY + 19);
    if (tec?.telefono) doc.text(`Tel: ${tec.telefono}`, 80, fichaY + 14);
    // Días trabajados badge
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...PRI);
    doc.text(`${(diasConMedias(jornadasTec) || d.diasTrabajados || 1).toLocaleString('es-DO')}`, pageW - 40, fichaY + 10, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(120);
    doc.text('días trabajados', pageW - 40, fichaY + 16, { align: 'center' });

    // ── Tabla de jornadas ───────────────────────────────────────────
    const tableY = fichaY + 30;
    const jorRows = jornadasTec.map((j: any) => {
      const start = j.fecha?.split('T')[0];
      const end = j.fechaFin ? j.fechaFin.split('T')[0] : start;
      const periodo = fmtRango(start, end);
      return [
        periodo,
        String(j.diasTrabajados ?? 1),
        j.project?.nombre ?? '—',
        (j.tipoJornada?.replace('_', ' ') ?? '—') + (j.factor && j.factor !== 1 ? ` ×${j.factor}` : ''),
        `RD$ ${(j.tarifaDia || 0).toLocaleString()}`,
        j.horasExtra > 0 ? `${j.horasExtra}h` : '—',
        `RD$ ${(j.totalJornada || 0).toLocaleString()}`,
      ];
    });

    autoTable(doc, {
      startY: tableY,
      head: [['Período', 'Días', 'Proyecto', 'Tipo jornada', 'Tarifa/día', 'H. Extra', 'Total']],
      body: jorRows,
      styles: { fontSize: 8.5, cellPadding: 3 },
      headStyles: { fillColor: PRI, textColor: 255, fontStyle: 'bold', fontSize: 8 },
      alternateRowStyles: { fillColor: [247, 249, 252] },
      columnStyles: {
        0: { cellWidth: 36 },
        1: { cellWidth: 12, halign: 'center' },
        2: { cellWidth: 42 },
        3: { cellWidth: 26 },
        4: { cellWidth: 24, halign: 'right' },
        5: { cellWidth: 16, halign: 'center' },
        6: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
      },
    });

    // ── Desglose de pago ────────────────────────────────────────────
    let sumY = (doc as any).lastAutoTable.finalY + 8;
    // Motivo del ajuste de tarifa (ej. ×1.5 fuera de la ciudad / jornada extendida)
    const motivos = Array.from(new Set(jornadasTec.filter((j: any) => j.factor && j.factor !== 1).map((j: any) => `×${j.factor}${j.factorMotivo ? `: ${j.factorMotivo}` : ''}`)));
    if (motivos.length) {
      doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(110);
      doc.text(`Ajuste de tarifa ${motivos.join(' · ')}`, 14, sumY - 2);
      sumY += 6;
    }
    const colL = 110;

    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(80);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(80);
    // La reposición de compras se muestra aparte del salario.
    // Salario aparte de la reposición de compras y de las bonificaciones/ajustes (cada uno en su línea).
    // Concepto del trabajo (lo que hizo en esos días), si se puso.
    const concepto = String(jornadasTec.find((j: any) => j.actividades)?.actividades ?? '').slice(0, 40);
    doc.text(concepto ? `${concepto}:` : 'Salario:', colL, sumY);
    doc.text(`RD$ ${((d.pagoBruto || 0) - (d.otrosIngresos || 0) - (d.bonificaciones || 0) - (d.viaticos || 0) - (d.transporte || 0) - (d.alimentacion || 0)).toLocaleString()}`, pageW - 14, sumY, { align: 'right' });
    let offsetY = 6;
    if (d.viaticos > 0) {
      doc.text('Viáticos:', colL, sumY + offsetY);
      doc.text(`+ RD$ ${d.viaticos.toLocaleString()}`, pageW - 14, sumY + offsetY, { align: 'right' });
      offsetY += 6;
    }
    if (d.transporte > 0) {
      doc.text('Transporte:', colL, sumY + offsetY);
      doc.text(`+ RD$ ${d.transporte.toLocaleString()}`, pageW - 14, sumY + offsetY, { align: 'right' });
      offsetY += 6;
    }
    if (d.alimentacion > 0) {
      doc.text('Alimentación:', colL, sumY + offsetY);
      doc.text(`+ RD$ ${d.alimentacion.toLocaleString()}`, pageW - 14, sumY + offsetY, { align: 'right' });
      offsetY += 6;
    }
    if (d.otrosIngresos > 0) {
      doc.text('Reposición de compras:', colL, sumY + offsetY);
      doc.text(`+ RD$ ${d.otrosIngresos.toLocaleString()}`, pageW - 14, sumY + offsetY, { align: 'right' });
      offsetY += 6;
    }
    if (d.bonificaciones) {
      doc.text(`${String(d.bonoConcepto || 'Bonificación / ajuste').slice(0, 40)}:`, colL, sumY + offsetY);
      doc.text(`${d.bonificaciones > 0 ? '+' : '-'} RD$ ${Math.abs(d.bonificaciones).toLocaleString()}`, pageW - 14, sumY + offsetY, { align: 'right' });
      offsetY += 6;
    }
    if (d.anticipos > 0) {
      doc.text('Anticipos descontados:', colL, sumY + offsetY);
      doc.text(`- RD$ ${d.anticipos.toLocaleString()}`, pageW - 14, sumY + offsetY, { align: 'right' });
      offsetY += 6;
    }
    if (d.descuentos > 0) {
      doc.text('Otros descuentos:', colL, sumY + offsetY);
      doc.text(`- RD$ ${d.descuentos.toLocaleString()}`, pageW - 14, sumY + offsetY, { align: 'right' });
      offsetY += 6;
    }
    // Caja neto
    const netoBoxY = sumY + offsetY + 2;
    doc.setFillColor(...PRI);
    doc.roundedRect(colL - 4, netoBoxY - 5, pageW - 14 - colL + 4, 12, 2, 2, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(255);
    doc.text('NETO A PAGAR:', colL, netoBoxY + 2);
    doc.text(`RD$ ${(d.pagoNeto || 0).toLocaleString()}`, pageW - 17, netoBoxY + 2, { align: 'right' });

    // ── Firma y sello empresa ────────────────────────────────────────
    const firmaY = netoBoxY + 20;
    // Cargar imagen de firma/sello y remover fondo negro
    let firmaDataUrl: string | null = null;
    try {
      const firmaImg = new Image();
      firmaImg.src = '/firma-sello.png';
      await new Promise<void>((res, rej) => { firmaImg.onload = () => res(); firmaImg.onerror = rej; });
      const cv = document.createElement('canvas');
      cv.width = firmaImg.width; cv.height = firmaImg.height;
      const cx = cv.getContext('2d')!;
      cx.drawImage(firmaImg, 0, 0);
      const id = cx.getImageData(0, 0, cv.width, cv.height);
      const px = id.data;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] < 60 && px[i+1] < 60 && px[i+2] < 60) px[i+3] = 0;
      }
      cx.putImageData(id, 0, 0);
      firmaDataUrl = cv.toDataURL('image/png');
    } catch (_) {}

    // Líneas de firma
    doc.setDrawColor(150); doc.setLineWidth(0.4);
    doc.line(14, firmaY + 22, 85, firmaY + 22);
    doc.line(pageW - 85, firmaY + 22, pageW - 14, firmaY + 22);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(120);
    doc.text('Firma del técnico', 49, firmaY + 28, { align: 'center' });
    doc.text(tec?.nombre ?? '', 49, firmaY + 33, { align: 'center' });
    doc.text('Autorizado por empresa', pageW - 49, firmaY + 28, { align: 'center' });
    doc.text(empresa.empresaNombre || '', pageW - 49, firmaY + 33, { align: 'center' });
    // Firma/sello sobre la línea derecha
    if (firmaDataUrl) {
      const selloW = 45, selloH = 30;
      doc.addImage(firmaDataUrl, 'PNG', pageW - 14 - selloW, firmaY - 6, selloW, selloH);
    }

    // ── Pie ─────────────────────────────────────────────────────────
    doc.setDrawColor(200); doc.setLineWidth(0.3);
    doc.line(14, pageH - 14, pageW - 14, pageH - 14);
    doc.setFontSize(7.5); doc.setTextColor(150);
    doc.text(empresa.empresaNombre || '', 14, pageH - 8);
    doc.text(`Generado con NetPlanner · ${fmtHoy()}`, pageW - 14, pageH - 8, { align: 'right' });

    const nombre = (tec?.nombre ?? 'tecnico').replace(/\s+/g, '-').toLowerCase();
    doc.save(`recibo-${nombre}-${p.nombre.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}.pdf`);
  }
