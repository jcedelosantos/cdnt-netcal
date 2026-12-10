export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { porcentajeAvance } from '@/lib/avance-obra';
import { proyectosDelTecnico, tecnicoActual } from '@/lib/tecnico-auth';

/** Proyectos asignados al técnico, sin montos: nombre, cliente, ubicación y % de avance. */
export async function GET() {
  const t = await tecnicoActual();
  if (!t) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 });
  const ids = await proyectosDelTecnico(t);
  const proyectos = await prisma.project.findMany({
    where: { id: { in: ids }, userId: t.userId },
    select: {
      id: true, nombre: true, cliente: true, ubicacion: true,
      obraTareas: { select: { cantidadTotal: true, cantidadHecha: true, estado: true, tecnicoId: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
  return NextResponse.json({
    tecnico: { nombre: t.nombre },
    proyectos: proyectos.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      cliente: p.cliente,
      ubicacion: p.ubicacion,
      porcentaje: porcentajeAvance(p.obraTareas),
      tareas: p.obraTareas.length,
      pendientes: p.obraTareas.filter((x) => !['completada', 'aprobada'].includes(x.estado)).length,
      mias: p.obraTareas.filter((x) => x.tecnicoId === t.id && !['completada', 'aprobada'].includes(x.estado)).length,
    })),
  });
}
