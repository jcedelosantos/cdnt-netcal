import { prisma } from './prisma';
import { recurrenteAplica } from './semana';

/** Crea las copias que falten de las actividades recurrentes en esa semana. */
export async function asegurarCopias(userId: string, lista: string, semana: string) {
  const plantillas = (await prisma.actividadRecurrente.findMany({ where: { userId, lista, desde: { lte: semana } } }))
    .filter(r => recurrenteAplica(r, semana));
  if (!plantillas.length) return;
  const ya = await prisma.actividad.findMany({
    where: { semana, recurrenteId: { in: plantillas.map(p => p.id) } }, select: { recurrenteId: true },
  });
  const tienen = new Set(ya.map(a => a.recurrenteId));
  const faltan = plantillas.filter(p => !tienen.has(p.id));
  if (!faltan.length) return;
  await prisma.actividad.createMany({
    data: faltan.map(p => ({
      userId, lista, semana, recurrenteId: p.id, texto: p.texto, area: p.area,
      dia: p.dia, prioridad: p.prioridad, nota: p.nota, orden: 0,
    })),
    skipDuplicates: true, // otra pestaña pudo crearla al mismo tiempo
  });
}
