export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { diaRD, porcentajeAvance } from '@/lib/avance-obra';

/** Panel de la oficina: avance de todos los proyectos que tienen checklist. */
export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id;
  if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const proyectos = await prisma.project.findMany({
    where: { userId, obraTareas: { some: {} } },
    select: {
      id: true, nombre: true, cliente: true, ubicacion: true,
      obraZonas: { select: { id: true, nombre: true }, orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }] },
      obraTareas: { select: { id: true, zonaId: true, nombre: true, unidad: true, cantidadTotal: true, cantidadHecha: true, estado: true } },
      asignaciones: { where: { estado: 'activo' }, select: { tecnico: { select: { nombre: true } } } },
    },
  });
  const ids = proyectos.map((p) => p.id);
  const avances = await prisma.obraAvance.findMany({
    where: { projectId: { in: ids }, createdAt: { gte: new Date(Date.now() - 8 * 86400_000) } },
    select: { id: true, projectId: true, tareaId: true, autor: true, cantidad: true, estado: true, nota: true, fotoTipo: true, createdAt: true, tecnicoId: true },
    orderBy: { createdAt: 'desc' },
  });
  const hoy = diaRD(new Date());

  const salida = proyectos.map((p) => {
    const tareaPorId = new Map(p.obraTareas.map((t) => [t.id, t]));
    const propios = avances.filter((a) => a.projectId === p.id);
    const deHoy = propios.filter((a) => diaRD(a.createdAt) === hoy);
    const zonas = [
      ...(p.obraTareas.some((t) => !t.zonaId) ? [{ id: null as string | null, nombre: p.obraZonas.length ? 'General' : 'Tareas' }] : []),
      ...p.obraZonas,
    ].map((z) => {
      const ts = p.obraTareas.filter((t) => (z.id ? t.zonaId === z.id : !t.zonaId));
      return { nombre: z.nombre, porcentaje: porcentajeAvance(ts), tareas: ts.length };
    }).filter((z) => z.tareas > 0);
    return {
      id: p.id,
      nombre: p.nombre,
      cliente: p.cliente,
      ubicacion: p.ubicacion,
      porcentaje: porcentajeAvance(p.obraTareas),
      tareas: p.obraTareas.length,
      completas: p.obraTareas.filter((t) => ['completada', 'aprobada'].includes(t.estado)).length,
      porRevisar: p.obraTareas.filter((t) => t.estado === 'completada').length,
      devueltas: p.obraTareas.filter((t) => t.estado === 'devuelta').length,
      tecnicos: p.asignaciones.map((a) => a.tecnico.nombre),
      zonas,
      ultimo: propios[0]?.createdAt.toISOString() ?? null,
      hoy: deHoy.map((a) => {
        const t = tareaPorId.get(a.tareaId);
        return {
          id: a.id, autor: a.autor, cantidad: a.cantidad, estado: a.estado, nota: a.nota, conFoto: !!a.fotoTipo,
          deTecnico: !!a.tecnicoId, createdAt: a.createdAt.toISOString(),
          tarea: t?.nombre ?? 'Tarea borrada', unidad: t?.unidad ?? null, tareaTotal: t?.cantidadTotal ?? 1,
        };
      }),
    };
  });
  salida.sort((a, b) => (b.ultimo ?? '').localeCompare(a.ultimo ?? '') || a.nombre.localeCompare(b.nombre));
  return NextResponse.json({ hoy, proyectos: salida });
}
