export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { esTipoPago, hoyRD, ultimoPagadoInicial } from '@/lib/pagos';

async function usuario() {
  const session = await getServerSession(authOptions);
  return session ? ((session.user as any).id as string) : null;
}

const dia = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 31 ? (v as number) : null);

function limpiarPago(b: any) {
  const nombre = typeof b?.nombre === 'string' ? b.nombre.trim().slice(0, 120) : '';
  const diaPago = dia(b?.diaPago);
  if (!nombre || !diaPago) return null;
  return {
    nombre,
    tipo: esTipoPago(b?.tipo) ? b.tipo : 'otro',
    diaPago,
    diaCorte: dia(b?.diaCorte),
    avisarDias: Number.isInteger(b?.avisarDias) && b.avisarDias >= 0 && b.avisarDias <= 15 ? b.avisarDias : 3,
    nota: typeof b?.nota === 'string' && b.nota.trim() ? b.nota.trim().slice(0, 500) : null,
  };
}

export async function GET() {
  const userId = await usuario();
  if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const pagos = await prisma.pagoRecurrente.findMany({ where: { userId, activo: true }, orderBy: { diaPago: 'asc' } });
  return NextResponse.json({ pagos, hoy: hoyRD() });
}

// Crear uno ({nombre, tipo, diaPago, diaCorte, avisarDias, nota}) o varios ({pagos: [...]}).
export async function POST(request: Request) {
  const userId = await usuario();
  if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const body = await request.json().catch(() => null);
  const lista = (Array.isArray(body?.pagos) ? body.pagos : [body]).map(limpiarPago);
  if (!lista.length || lista.some((p: unknown) => !p)) {
    return NextResponse.json({ error: 'Falta el nombre o el día de pago (1 a 31)' }, { status: 400 });
  }
  if (lista.length > 50) return NextResponse.json({ error: 'Máximo 50 a la vez' }, { status: 400 });
  const hoy = hoyRD();
  const pagos = await prisma.$transaction(
    lista.map((p: any) => prisma.pagoRecurrente.create({ data: { ...p, userId, ultimoPagado: ultimoPagadoInicial(p.diaPago, hoy) } })),
  );
  return NextResponse.json({ pagos });
}
