export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { withRetry } from '@/lib/db-utils';
import { FacturacionError, anticiposDe, enviarFacturaInteg } from '@/lib/integ-facturacion';
import { fichaDelProyecto, tieneCorreo } from '@/lib/ficha-cliente';

// Envía (o reenvía) al cliente la factura ya emitida en INTEG, al correo de la ficha del cliente.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const userId = (session?.user as any)?.id;
    const proyecto = await withRetry(() =>
      prisma.project.findFirst({
        where: { id: params?.id, userId },
        include: { inventoryClient: { select: { email: true, telefono: true, direccion: true } }, pagos: { select: { concepto: true, monto: true, fecha: true }, orderBy: { fecha: 'asc' } } },
      })
    );
    if (!proyecto) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
    if (!(proyecto as any).integFacturaId) return NextResponse.json({ error: 'Este proyecto no se facturó desde INTEG' }, { status: 404 });

    const ficha = await fichaDelProyecto(prisma, proyecto as any, userId);
    if (!tieneCorreo(ficha)) {
      return NextResponse.json({ error: 'El cliente no tiene correo: agrégalo en su ficha (Clientes) o enlaza la ficha en Editar proyecto.' }, { status: 400 });
    }
    // Los pagos del proyecto van como anticipos: el correo dice el saldo pendiente real.
    const factura = await enviarFacturaInteg(proyecto.id, ficha!.email!.trim(), anticiposDe((proyecto as any).pagos));
    if (factura.sendError) return NextResponse.json({ error: `No se envió: ${factura.sendError}` }, { status: 502 });
    return NextResponse.json({ success: true, sentAt: factura.sentAt, enviadoA: ficha!.email });
  } catch (error: any) {
    if (error instanceof FacturacionError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('POST factura-enviar error:', error);
    return NextResponse.json({ error: 'No se pudo enviar la factura' }, { status: 500 });
  }
}
