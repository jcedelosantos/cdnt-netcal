import { prisma } from '@/lib/prisma';
import { siguienteNumero } from '@/lib/cotizacion-numero';

// Siguiente COT-AAAA-NNN. Se toma el MAYOR número usado en el año (no la cantidad de proyectos):
// con números manuales (COT-AAAAMMDD) o proyectos borrados, contar repetía números ya asignados
// (2026-12-10: ICG y Reverse salieron ambos COT-2026-012).
export async function generarNumeroCotizacion(userId: string): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `COT-${year}-`;
  const usados = await prisma.project.findMany({
    where: { userId, numeroCotizacion: { startsWith: prefix } },
    select: { numeroCotizacion: true },
  });
  return siguienteNumero(prefix, usados.map((p) => p.numeroCotizacion));
}

export function calcularEstadoPago(totalCotizado: number, totalPagado: number): string {
  if (totalPagado <= 0) return 'pendiente';
  if (totalPagado >= totalCotizado) return 'pagado';
  return 'parcial';
}
