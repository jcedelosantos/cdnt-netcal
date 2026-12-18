// Acceso a la base del mapa de puertos, compartido por la API de la oficina y la del técnico.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { proyectosDelTecnico, tecnicoActual } from '@/lib/tecnico-auth';
import { planDe, validarPuerto, validarRack, leerImportacion, type FilaRack } from '@/lib/mapa-puertos';

const SELECT = {
  id: true, orden: true, etiqueta: true, oficina: true, oficinaNombre: true, ubicacion: true, tipo: true,
  panel: true, puertoPanel: true, switchNombre: true, puertoSwitch: true, colorCord: true, estado: true,
  nota: true, plan: true, actualizadoPor: true, updatedAt: true,
} as const;

export async function mapaActivo(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { mapaPuertos: true } });
  return !!u?.mapaPuertos;
}

export async function obtenerMapa(projectId: string) {
  const [p, puertos] = await Promise.all([
    prisma.project.findUnique({ where: { id: projectId }, select: { mapaRack: true } }),
    prisma.obraPuerto.findMany({ where: { projectId }, select: SELECT, orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }] }),
  ]);
  return {
    rack: (Array.isArray(p?.mapaRack) ? p!.mapaRack : []) as unknown as FilaRack[],
    puertos: puertos.map((x) => ({ ...x, updatedAt: x.updatedAt.toISOString() })),
  };
}

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Acciones con POST. El técnico puede crear cables y ordenar el rack; importar, fijar el plan y
 * vaciar el mapa son solo de la oficina.
 */
export async function accionMapa(projectId: string, autor: string, body: any, oficina: boolean) {
  const accion = String(body?.accion ?? '');

  if (accion === 'crear') {
    const v = validarPuerto(body);
    if ('error' in v) return err(v.error);
    const orden = await prisma.obraPuerto.count({ where: { projectId } });
    const d = v.datos as any;
    // Un cable agregado en obra no tiene plan: el reporte lo muestra como "agregado en obra".
    const nuevo = await prisma.obraPuerto.create({
      data: { ...d, projectId, orden, actualizadoPor: autor, plan: oficina && body?.comoPlan ? planDe(d) : undefined },
      select: { id: true },
    });
    return NextResponse.json({ ok: true, id: nuevo.id });
  }

  if (accion === 'rack') {
    const r = validarRack(body?.rack);
    if ('error' in r) return err(r.error);
    await prisma.project.update({ where: { id: projectId }, data: { mapaRack: r.rack as any } });
    return NextResponse.json({ ok: true });
  }

  if (!oficina) return err('Acción no válida');

  if (accion === 'importar') {
    const leido = leerImportacion(String(body?.texto ?? ''));
    if ('error' in leido) return err(leido.error);
    const reemplazar = !!body?.reemplazar;
    await prisma.$transaction(async (tx) => {
      if (reemplazar) await tx.obraPuerto.deleteMany({ where: { projectId } });
      const base = reemplazar ? 0 : await tx.obraPuerto.count({ where: { projectId } });
      await tx.obraPuerto.createMany({
        data: leido.puertos.map((p, i) => ({
          ...(p as any), projectId, orden: base + i, actualizadoPor: autor, plan: planDe(p),
        })),
      });
      if (leido.rack) await tx.project.update({ where: { id: projectId }, data: { mapaRack: leido.rack as any } });
    });
    return NextResponse.json({ ok: true, importados: leido.puertos.length, rack: !!leido.rack });
  }

  if (accion === 'fijar_plan') {
    // Lo que está ahora pasa a ser el plan (ej. después de corregir el mapa antes de dárselo al técnico).
    const todos = await prisma.obraPuerto.findMany({ where: { projectId } });
    await prisma.$transaction(todos.map((p) => prisma.obraPuerto.update({ where: { id: p.id }, data: { plan: planDe(p as any) } })));
    return NextResponse.json({ ok: true });
  }

  if (accion === 'vaciar') {
    await prisma.obraPuerto.deleteMany({ where: { projectId } });
    return NextResponse.json({ ok: true });
  }

  return err('Acción no válida');
}

export async function editarPuerto(projectId: string, puertoId: string, autor: string, body: any) {
  const p = await prisma.obraPuerto.findFirst({ where: { id: puertoId, projectId }, select: { id: true } });
  if (!p) return err('Cable no encontrado', 404);
  const v = validarPuerto(body, true);
  if ('error' in v) return err(v.error);
  await prisma.obraPuerto.update({ where: { id: puertoId }, data: { ...(v.datos as any), actualizadoPor: autor } });
  return NextResponse.json({ ok: true });
}

export async function borrarPuerto(projectId: string, puertoId: string) {
  const r = await prisma.obraPuerto.deleteMany({ where: { id: puertoId, projectId } });
  if (!r.count) return err('Cable no encontrado', 404);
  return NextResponse.json({ ok: true });
}

/** El técnico asignado al proyecto, con el mapa de puertos encendido. */
export async function tecnicoDelMapa(projectId: string) {
  const t = await tecnicoActual();
  if (!t) return { res: NextResponse.json({ error: 'Sesión vencida' }, { status: 401 }) } as const;
  const ids = await proyectosDelTecnico(t);
  if (!ids.includes(projectId)) return { res: NextResponse.json({ error: 'No estás asignado a este proyecto' }, { status: 404 }) } as const;
  if (!(await mapaActivo(t.userId))) return { res: NextResponse.json({ error: 'El mapa de puertos no está activado' }, { status: 403 }) } as const;
  return { t } as const;
}

