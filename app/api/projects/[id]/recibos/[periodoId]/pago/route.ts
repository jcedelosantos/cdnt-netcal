export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { duenoDelProyecto } from '@/lib/obra-dueno';

// Pago de UN técnico dentro de los recibos del proyecto: marcarlo pagado, subir el comprobante
// (foto o PDF de la transferencia), verlo y deshacerlo. Cuando todos quedan pagados, el período
// completo pasa a "pagado".

const MAX = 8 * 1024 * 1024;
const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

async function detalleDe(userId: string, projectId: string, periodoId: string, tecnicoId: string) {
  const p = await prisma.periodoPago.findFirst({
    where: { id: periodoId, userId, jornadas: { some: { projectId } }, NOT: { jornadas: { some: { projectId: { not: projectId } } } } },
  });
  if (!p) return null;
  const det = await prisma.detallePago.findFirst({ where: { periodoPagoId: p.id, tecnicoId } });
  return det ? { p, det } : null;
}

async function sincronizarPeriodo(periodoId: string) {
  const dets = await prisma.detallePago.findMany({ where: { periodoPagoId: periodoId }, select: { estado: true, fechaPago: true, metodoPago: true } });
  const todos = dets.length > 0 && dets.every((x) => x.estado === 'pagado');
  const ultima = dets.map((x) => x.fechaPago).filter(Boolean).sort((a, b) => +b! - +a!)[0] ?? new Date();
  await prisma.periodoPago.update({
    where: { id: periodoId },
    data: todos ? { estado: 'pagado', fechaPago: ultima } : { estado: 'revision', fechaPago: null },
  });
}

/** Ver el comprobante: GET ?tecnicoId= */
export async function GET(req: Request, { params }: { params: { id: string; periodoId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const tecnicoId = new URL(req.url).searchParams.get('tecnicoId') ?? '';
  const x = await detalleDe(d.userId, params.id, params.periodoId, tecnicoId);
  if (!x) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const det = await prisma.detallePago.findUnique({ where: { id: x.det.id }, select: { comprobante: true, comprobanteTipo: true, comprobanteNombre: true } });
  if (!det?.comprobante) return NextResponse.json({ error: 'Sin comprobante' }, { status: 404 });
  const nombre = (det.comprobanteNombre || 'comprobante').replace(/[^\w.\- ]/g, '_');
  return new NextResponse(Buffer.from(det.comprobante), {
    headers: {
      'Content-Type': det.comprobanteTipo || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${nombre}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}

/** Marcar pagado (multipart: tecnicoId, metodoPago, referencia, fecha, archivo opcional). */
export async function POST(req: Request, { params }: { params: { id: string; periodoId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'Datos no válidos' }, { status: 400 });
  const x = await detalleDe(d.userId, params.id, params.periodoId, String(form.get('tecnicoId') ?? ''));
  if (!x) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });

  const archivo = form.get('archivo');
  let comprobante: { comprobante: Buffer; comprobanteTipo: string; comprobanteNombre: string } | null = null;
  if (archivo && typeof archivo !== 'string' && archivo.size > 0) {
    if (archivo.size > MAX) return NextResponse.json({ error: 'El archivo pasa de 8 MB' }, { status: 400 });
    const tipo = archivo.type || 'application/octet-stream';
    if (!TIPOS.includes(tipo)) return NextResponse.json({ error: 'Sube una foto o un PDF' }, { status: 400 });
    comprobante = { comprobante: Buffer.from(await archivo.arrayBuffer()), comprobanteTipo: tipo, comprobanteNombre: archivo.name.slice(0, 150) };
  }
  const fechaTxt = String(form.get('fecha') ?? '').slice(0, 10);
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaTxt) ? new Date(`${fechaTxt}T12:00:00Z`) : new Date();

  await prisma.detallePago.update({
    where: { id: x.det.id },
    data: {
      estado: 'pagado',
      fechaPago: fecha,
      metodoPago: String(form.get('metodoPago') ?? '').trim().slice(0, 60) || null,
      referencia: String(form.get('referencia') ?? '').trim().slice(0, 120) || null,
      ...(comprobante ?? {}),
    },
  });
  await sincronizarPeriodo(x.p.id);
  return NextResponse.json({ ok: true });
}

/** Deshacer el pago de un técnico: DELETE ?tecnicoId= (también quita el comprobante). */
export async function DELETE(req: Request, { params }: { params: { id: string; periodoId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const tecnicoId = new URL(req.url).searchParams.get('tecnicoId') ?? '';
  const x = await detalleDe(d.userId, params.id, params.periodoId, tecnicoId);
  if (!x) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  await prisma.detallePago.update({
    where: { id: x.det.id },
    data: { estado: 'pendiente', fechaPago: null, metodoPago: null, referencia: null, comprobante: null, comprobanteTipo: null, comprobanteNombre: null },
  });
  await sincronizarPeriodo(x.p.id);
  return NextResponse.json({ ok: true });
}
