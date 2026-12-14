export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { generateAllAlerts } from '@/lib/alert-service';
import { generarAvisosPagos } from '@/lib/avisos-pagos';

function isAuthorized(request: Request): boolean {
  // trim: un espacio o salto de línea al copiar la clave en Railway o GitHub no debe romper el cron.
  const secret = request.headers.get('x-cron-secret')?.trim();
  const expected = process.env.CRON_SECRET?.trim();
  return !!expected && secret === expected;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const users = await prisma.user.findMany({ select: { id: true } });

    const totals = { licenseAlerts: 0, maintenanceAlerts: 0, paymentAlerts: 0, total: 0, avisosPagos: 0, correosPagos: 0 };

    for (const user of users) {
      const result = await generateAllAlerts(user.id);
      totals.licenseAlerts += result.licenseAlerts;
      totals.maintenanceAlerts += result.maintenanceAlerts;
      totals.paymentAlerts += result.paymentAlerts;
      totals.total += result.total;
      // Pagos recurrentes (tarjetas, DGII, TSS): un fallo aquí no detiene el resto.
      try {
        const r = await generarAvisosPagos(user.id);
        totals.avisosPagos += r.avisos;
        if (r.correo) totals.correosPagos++;
      } catch (e) {
        console.error('Avisos de pagos:', e);
      }
    }

    return NextResponse.json({
      message: 'Alertas generadas',
      usersProcessed: users.length,
      ...totals,
    });
  } catch (error) {
    console.error('Cron alerts error:', error);
    return NextResponse.json({ error: 'Error generando alertas' }, { status: 500 });
  }
}
