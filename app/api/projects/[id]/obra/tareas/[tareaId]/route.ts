export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { estadoTrasAvance } from '@/lib/avance-obra';
import { datosTarea, duenoDelProyecto } from '@/lib/obra-dueno';

/**
 * Editar una tarea, o revisarla: { accion: 'aprobar' | 'devolver' (con nota) | 'reabrir' }
 * o fijar el avance a mano { cantidadHecha }. Cada revisión queda en la línea del tiempo.
 */
export async function PATCH(req: Request, { params }: { params: { id: string; tareaId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const tarea = await prisma.obraTarea.findFirst({ where: { id: params.tareaId, projectId: params.id } });
  if (!tarea) return NextResponse.json({ error: 'Tarea no encontrada' }, { status: 404 });
  const body = await req.json().catch(() => ({}));

  const accion = String(body?.accion ?? '');
  if (accion) {
    const nota = String(body?.nota ?? '').trim().slice(0, 1000) || null;
    let data: { estado: string; notaRevision?: string | null; cantidadHecha?: number };
    if (accion === 'aprobar') data = { estado: 'aprobada', notaRevision: null, cantidadHecha: tarea.cantidadTotal };
    else if (accion === 'devolver') {
      if (!nota) return NextResponse.json({ error: 'Escribe qué hay que corregir' }, { status: 400 });
      // Una tarea de sí/no devuelta vuelve a 0 %; en las de cantidad se conserva lo hecho.
      data = { estado: 'devuelta', notaRevision: nota, ...(tarea.cantidadTotal <= 1 ? { cantidadHecha: 0 } : {}) };
    } else if (accion === 'reabrir') data = { estado: estadoTrasAvance(tarea, tarea.cantidadHecha >= tarea.cantidadTotal ? 0 : tarea.cantidadHecha, false), notaRevision: null, ...(tarea.cantidadHecha >= tarea.cantidadTotal ? { cantidadHecha: 0 } : {}) };
    else return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
    await prisma.$transaction([
      prisma.obraTarea.update({ where: { id: tarea.id }, data }),
      prisma.obraAvance.create({ data: { projectId: params.id, tareaId: tarea.id, autor: d.autor, estado: data.estado, nota, cantidad: 0 } }),
    ]);
    return NextResponse.json({ ok: true });
  }

  const datos = await datosTarea(params.id, d.userId, body);
  if ('error' in datos) return NextResponse.json({ error: datos.error }, { status: 400 });
  if (datos.nombre === '') delete datos.nombre;
  const total = datos.cantidadTotal ?? tarea.cantidadTotal;
  let extra: { cantidadHecha?: number; estado?: string } = {};
  if (body?.cantidadHecha !== undefined) {
    const hecha = Math.min(total, Math.max(0, Math.floor(Number(body.cantidadHecha)) || 0));
    extra = { cantidadHecha: hecha, estado: estadoTrasAvance({ cantidadTotal: total }, hecha, false) };
  } else if (datos.cantidadTotal !== undefined && tarea.cantidadHecha > total) {
    extra = { cantidadHecha: total };
  }
  const actualizada = await prisma.obraTarea.update({ where: { id: tarea.id }, data: { ...datos, ...extra } });
  if (extra.cantidadHecha !== undefined && body?.cantidadHecha !== undefined && extra.cantidadHecha !== tarea.cantidadHecha) {
    await prisma.obraAvance.create({
      data: { projectId: params.id, tareaId: tarea.id, autor: d.autor, estado: actualizada.estado, cantidad: extra.cantidadHecha - tarea.cantidadHecha, nota: 'Ajuste desde la oficina' },
    });
  }
  return NextResponse.json({ ok: true, tarea: actualizada });
}

export async function DELETE(_req: Request, { params }: { params: { id: string; tareaId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const r = await prisma.obraTarea.deleteMany({ where: { id: params.tareaId, projectId: params.id } });
  if (!r.count) return NextResponse.json({ error: 'Tarea no encontrada' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
