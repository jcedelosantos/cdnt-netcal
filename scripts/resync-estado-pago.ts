/**
 * Recalcula Project.estadoPago contra el total real (con descuento e ITBIS) para los proyectos cuyo
 * estado guardado quedó calculado con la fórmula vieja (suma de costos de materiales).
 * Por defecto solo MUESTRA lo que cambiaría. Para escribir: --apply.
 *
 *   npx tsx --require dotenv/config scripts/resync-estado-pago.ts [--apply]
 */
import { PrismaClient } from '@prisma/client';
import { estadoPagoProyecto, totalesProyecto } from '../lib/cotizacion-lineas';

const prisma = new PrismaClient();
const aplicar = process.argv.includes('--apply');

async function main() {
  const proyectos = await prisma.project.findMany({ include: { materiales: true, pagos: true } });
  let cambios = 0;
  for (const p of proyectos) {
    if (p.estadoPago === 'anulado') continue;
    const estado = estadoPagoProyecto(totalesProyecto(p).totalCents, p.pagos);
    if (estado === p.estadoPago) continue;
    cambios++;
    console.log(`${p.id}  ${p.nombre}: ${p.estadoPago} → ${estado}`);
    if (aplicar) await prisma.project.update({ where: { id: p.id }, data: { estadoPago: estado } });
  }
  console.log(`${cambios} proyecto(s) ${aplicar ? 'actualizados' : 'cambiarían (sin --apply no se escribe nada)'}.`);
}

main().finally(() => prisma.$disconnect());
