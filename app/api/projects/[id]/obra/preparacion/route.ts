export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { proponerTareas } from '@/lib/avance-obra';
import { CATEGORIAS_PREP, claveItem, proponerPreparacion } from '@/lib/preparacion-obra';
import { duenoDelProyecto } from '@/lib/obra-dueno';

/** Lista de preparación del proyecto (herramientas y materiales a llevar). */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const items = await prisma.obraPreparacion.findMany({
    where: { projectId: params.id },
    orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
  });
  return NextResponse.json({ items });
}

/** Acciones: generar (agrega lo que falte según el trabajo del proyecto) e item (agregar uno a mano). */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const body = await req.json().catch(() => ({}));
  const accion = String(body?.accion ?? '');
  const base = await prisma.obraPreparacion.count({ where: { projectId: params.id } });

  if (accion === 'generar') {
    const p = await prisma.project.findUnique({
      where: { id: params.id },
      select: {
        puntos: { select: { tipo: true, cantidad: true } },
        materiales: { select: { categoria: true, nombre: true, cantidad: true, unidad: true } },
        obraTareas: { select: { tipo: true } },
      },
    });
    const materiales = p?.materiales ?? [];
    // Tipos de trabajo: los del checklist de obra; si aún no hay checklist, los que propone la cotización.
    const tipos = p?.obraTareas.length
      ? p.obraTareas.map((t) => t.tipo)
      : proponerTareas({ puntos: p?.puntos ?? [], materiales }).map((t) => t.tipo);
    const existentes = await prisma.obraPreparacion.findMany({ where: { projectId: params.id }, select: { categoria: true, nombre: true } });
    const ya = new Set(existentes.map(claveItem));
    const nuevos = proponerPreparacion({ tipos, materiales }).filter((i) => !ya.has(claveItem(i)));
    await prisma.obraPreparacion.createMany({
      data: nuevos.map((i, n) => ({ ...i, projectId: params.id, orden: base + n })),
    });
    return NextResponse.json({ ok: true, creados: nuevos.length });
  }

  if (accion === 'item') {
    const nombre = String(body?.nombre ?? '').trim().slice(0, 200);
    if (!nombre) return NextResponse.json({ error: 'Escribe qué hay que llevar' }, { status: 400 });
    const categoria = CATEGORIAS_PREP.some((c) => c.id === body?.categoria) ? body.categoria : 'herramienta';
    const cantidad = Math.min(100000, Math.max(1, Math.floor(Number(body?.cantidad) || 1)));
    const item = await prisma.obraPreparacion.create({
      data: {
        projectId: params.id, categoria, nombre, cantidad,
        unidad: String(body?.unidad ?? '').trim().slice(0, 30) || null,
        nota: String(body?.nota ?? '').trim().slice(0, 300) || null,
        orden: base,
      },
    });
    return NextResponse.json({ ok: true, item });
  }

  if (accion === 'desmarcar') {
    await prisma.obraPreparacion.updateMany({ where: { projectId: params.id }, data: { listo: false, listoPor: null, listoAt: null } });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
}
