import { prisma } from '@/lib/prisma';
import { estadoPagoProyecto, totalesProyecto } from '@/lib/cotizacion-lineas';

/**
 * Recalcula y guarda Project.estadoPago contra el total real del proyecto. Se llama cada vez que
 * cambia algo que mueve el total o lo pagado: pagos, materiales, margen, servicios, descuento, ITBIS.
 * Un estado anulado (factura anulada) no se toca.
 */
export async function recalcularEstadoPago(projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { materiales: true, pagos: true },
  });
  if (!project || project.estadoPago === 'anulado') return project?.estadoPago ?? null;
  const estadoPago = estadoPagoProyecto(totalesProyecto(project).totalCents, project.pagos);
  if (estadoPago !== project.estadoPago) {
    await prisma.project.update({ where: { id: projectId }, data: { estadoPago } });
  }
  return estadoPago;
}
