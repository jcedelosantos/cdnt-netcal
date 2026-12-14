export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { esTipoPago, hoyRD, proximoPago, sumarMes } from '@/lib/pagos';

async function propio(id: string) {
  const session = await getServerSession(authOptions);
  if (!session) return { error: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) };
  const userId = (session.user as any).id as string;
  const pago = await prisma.pagoRecurrente.findFirst({ where: { id, userId } });
  if (!pago) return { error: NextResponse.json({ error: 'No encontrado' }, { status: 404 }) };
  return { pago };
}

const dia = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 31 ? (v as number) : null);

// Editar, o {pagado: true} marca pagado el próximo pendiente / {pagado: false} lo desmarca.
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { error, pago } = await propio(params.id);
  if (error) return error;
  const b = await request.json().catch(() => ({}));
  const data: Record<string, unknown> = {};

  if (typeof b.nombre === 'string') {
    const n = b.nombre.trim().slice(0, 120);
    if (!n) return NextResponse.json({ error: 'Escribe el nombre' }, { status: 400 });
    data.nombre = n;
  }
  if (b.tipo !== undefined && esTipoPago(b.tipo)) data.tipo = b.tipo;
  if (b.diaPago !== undefined) {
    if (!dia(b.diaPago)) return NextResponse.json({ error: 'Día de pago de 1 a 31' }, { status: 400 });
    data.diaPago = b.diaPago;
  }
  if (b.diaCorte !== undefined) data.diaCorte = dia(b.diaCorte);
  if (Number.isInteger(b.avisarDias) && b.avisarDias >= 0 && b.avisarDias <= 15) data.avisarDias = b.avisarDias;
  if (b.nota !== undefined) data.nota = typeof b.nota === 'string' && b.nota.trim() ? b.nota.trim().slice(0, 500) : null;
  if (b.pagado === true) data.ultimoPagado = proximoPago(pago!, hoyRD()).periodo;
  if (b.pagado === false && pago!.ultimoPagado) data.ultimoPagado = sumarMes(pago!.ultimoPagado, -1);

  const actualizado = await prisma.pagoRecurrente.update({ where: { id: params.id }, data });
  return NextResponse.json({ pago: actualizado });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const { error } = await propio(params.id);
  if (error) return error;
  await prisma.pagoRecurrente.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
