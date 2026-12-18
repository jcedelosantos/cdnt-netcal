export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { diaRD, porcentajeAvance } from '@/lib/avance-obra';
import { proyectosDelTecnico, tecnicoActual } from '@/lib/tecnico-auth';
import { CATEGORIAS_PREP } from '@/lib/preparacion-obra';

/** Checklist del proyecto para el técnico. Solo campos de obra: nunca precios ni cotización. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const t = await tecnicoActual();
  if (!t) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 });
  const ids = await proyectosDelTecnico(t);
  if (!ids.includes(params.id)) return NextResponse.json({ error: 'No estás asignado a este proyecto' }, { status: 404 });

  const p = await prisma.project.findFirst({
    where: { id: params.id, userId: t.userId },
    select: {
      id: true, nombre: true, cliente: true, ubicacion: true,
      obraZonas: { select: { id: true, nombre: true }, orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }] },
      obraTareas: {
        select: {
          id: true, zonaId: true, tipo: true, nombre: true, unidad: true, cantidadTotal: true, cantidadHecha: true,
          estado: true, notaRevision: true, tecnicoId: true, tecnico: { select: { nombre: true } },
        },
        orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
      },
      // Preparación antes de salir: sin los materiales de la cotización.
      obraPreparacion: {
        where: { categoria: { in: CATEGORIAS_PREP.filter((c) => c.tecnico).map((c) => c.id) } },
        select: { id: true, categoria: true, nombre: true, cantidad: true, unidad: true, nota: true, listo: true, listoPor: true },
        orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });
  if (!p) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });

  const desde = new Date(Date.now() - 36 * 3600_000);
  const recientes = await prisma.obraAvance.findMany({
    where: { projectId: p.id, tecnicoId: t.id, createdAt: { gte: desde } },
    select: { id: true, tareaId: true, cantidad: true, estado: true, nota: true, createdAt: true, fotoTipo: true },
    orderBy: { createdAt: 'desc' },
  });
  const hoy = diaRD(new Date());
  const [u, cables] = await Promise.all([
    prisma.user.findUnique({ where: { id: t.userId }, select: { mapaPuertos: true } }),
    prisma.obraPuerto.count({ where: { projectId: p.id } }),
  ]);

  return NextResponse.json({
    tecnico: { id: t.id, nombre: t.nombre },
    mapaPuertos: u?.mapaPuertos ? { cables } : null,
    proyecto: { id: p.id, nombre: p.nombre, cliente: p.cliente, ubicacion: p.ubicacion, porcentaje: porcentajeAvance(p.obraTareas) },
    zonas: p.obraZonas,
    preparacion: p.obraPreparacion,
    tareas: p.obraTareas.map(({ tecnico, ...x }) => ({ ...x, responsable: tecnico?.nombre ?? null, mia: x.tecnicoId === t.id })),
    hoy: recientes
      .filter((a) => diaRD(a.createdAt) === hoy)
      .map((a) => ({ ...a, conFoto: !!a.fotoTipo, createdAt: a.createdAt.toISOString() })),
  });
}
