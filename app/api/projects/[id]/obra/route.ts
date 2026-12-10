export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { proponerTareas } from '@/lib/avance-obra';
import { datosTarea, duenoDelProyecto, zonaValida } from '@/lib/obra-dueno';

const DIAS_HISTORIAL = 60;

/** Todo el avance de obra del proyecto para la oficina: zonas, tareas, técnicos y registros recientes. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;

  const [user, zonas, tareas, avances, asignaciones, tecnicos] = await Promise.all([
    prisma.user.findUnique({ where: { id: d.userId }, select: { avanceObra: true } }),
    prisma.obraZona.findMany({ where: { projectId: params.id }, orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }] }),
    prisma.obraTarea.findMany({
      where: { projectId: params.id },
      orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
      include: { tecnico: { select: { nombre: true } } },
    }),
    prisma.obraAvance.findMany({
      where: { projectId: params.id, createdAt: { gte: new Date(Date.now() - DIAS_HISTORIAL * 86400_000) } },
      select: { id: true, tareaId: true, tecnicoId: true, autor: true, cantidad: true, estado: true, nota: true, fotoTipo: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.proyectoAsignacion.findMany({
      where: { projectId: params.id, userId: d.userId, estado: 'activo' },
      select: { id: true, tecnico: { select: { id: true, nombre: true, telefono: true, telefonoAcceso: true, accesoApp: true, estado: true } } },
    }),
    prisma.tecnico.findMany({
      where: { userId: d.userId, estado: 'activo' },
      select: { id: true, nombre: true, telefono: true },
      orderBy: { nombre: 'asc' },
    }),
  ]);

  return NextResponse.json({
    activo: !!user?.avanceObra,
    zonas,
    tareas: tareas.map(({ tecnico, ...t }) => ({ ...t, responsable: tecnico?.nombre ?? null })),
    avances: avances.map(({ fotoTipo, ...a }) => ({ ...a, conFoto: !!fotoTipo })),
    asignados: asignaciones.map((a) => a.tecnico),
    tecnicos,
  });
}

/** Acciones: generar (desde la cotización), zona, tarea, asignar, quitar. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const body = await req.json().catch(() => ({}));
  const accion = String(body?.accion ?? '');

  if (accion === 'generar') {
    const p = await prisma.project.findUnique({
      where: { id: params.id },
      select: {
        puntos: { select: { tipo: true, cantidad: true } },
        materiales: { select: { categoria: true, nombre: true, descripcion: true, cantidad: true, unidad: true } },
      },
    });
    const zonaId = await zonaValida(params.id, body?.zonaId);
    // Regenerar: reemplaza el checklist solo si nadie ha registrado avance todavía.
    if (body?.reemplazar) {
      const avances = await prisma.obraAvance.count({ where: { projectId: params.id } });
      if (avances > 0) return NextResponse.json({ error: 'Ya hay avance registrado; edita las tareas a mano.' }, { status: 409 });
      await prisma.obraTarea.deleteMany({ where: { projectId: params.id } });
    }
    const propuestas = proponerTareas({ puntos: p?.puntos ?? [], materiales: p?.materiales ?? [] });
    const base = await prisma.obraTarea.count({ where: { projectId: params.id } });
    await prisma.obraTarea.createMany({
      data: propuestas.map((t, i) => ({ ...t, projectId: params.id, zonaId, orden: base + i })),
    });
    return NextResponse.json({ ok: true, creadas: propuestas.length });
  }

  if (accion === 'zona') {
    const nombre = String(body?.nombre ?? '').trim().slice(0, 120);
    if (!nombre) return NextResponse.json({ error: 'Escribe el nombre de la zona' }, { status: 400 });
    const orden = await prisma.obraZona.count({ where: { projectId: params.id } });
    const zona = await prisma.obraZona.create({ data: { projectId: params.id, nombre, orden } });
    // Copiar tareas de otra zona (ej. las mismas tareas en cada oficina), con el avance en cero.
    if (body?.copiarDe !== undefined) {
      const origen = body.copiarDe ? await zonaValida(params.id, body.copiarDe) : null;
      const tareas = await prisma.obraTarea.findMany({ where: { projectId: params.id, zonaId: origen }, orderBy: { orden: 'asc' } });
      const base = await prisma.obraTarea.count({ where: { projectId: params.id } });
      await prisma.obraTarea.createMany({
        data: tareas.map((t, i) => ({
          projectId: params.id, zonaId: zona.id, tipo: t.tipo, nombre: t.nombre, unidad: t.unidad,
          cantidadTotal: body?.cantidadesEnUno ? 1 : t.cantidadTotal, tecnicoId: t.tecnicoId, orden: base + i,
        })),
      });
    }
    return NextResponse.json({ ok: true, zona });
  }

  if (accion === 'tarea') {
    const datos = await datosTarea(params.id, d.userId, body);
    if ('error' in datos) return NextResponse.json({ error: datos.error }, { status: 400 });
    if (!datos.nombre) return NextResponse.json({ error: 'Escribe la tarea' }, { status: 400 });
    const orden = await prisma.obraTarea.count({ where: { projectId: params.id } });
    const tarea = await prisma.obraTarea.create({ data: { ...datos, nombre: datos.nombre, projectId: params.id, orden } });
    return NextResponse.json({ ok: true, tarea });
  }

  if (accion === 'asignar' || accion === 'quitar') {
    const tecnico = await prisma.tecnico.findFirst({ where: { id: String(body?.tecnicoId ?? ''), userId: d.userId }, select: { id: true } });
    if (!tecnico) return NextResponse.json({ error: 'Técnico no encontrado' }, { status: 404 });
    const existente = await prisma.proyectoAsignacion.findFirst({
      where: { projectId: params.id, tecnicoId: tecnico.id, userId: d.userId },
      orderBy: { createdAt: 'desc' },
    });
    if (accion === 'quitar') {
      if (existente) await prisma.proyectoAsignacion.updateMany({ where: { projectId: params.id, tecnicoId: tecnico.id, userId: d.userId }, data: { estado: 'finalizado' } });
      return NextResponse.json({ ok: true });
    }
    if (existente) await prisma.proyectoAsignacion.update({ where: { id: existente.id }, data: { estado: 'activo' } });
    else await prisma.proyectoAsignacion.create({ data: { projectId: params.id, tecnicoId: tecnico.id, userId: d.userId, fechaInicio: new Date() } });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
}
