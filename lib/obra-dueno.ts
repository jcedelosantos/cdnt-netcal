// Acceso de la oficina (usuario de NetPlanner) al avance de obra de uno de sus proyectos.
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { TIPOS_TAREA } from '@/lib/avance-obra';

export async function duenoDelProyecto(projectId: string): Promise<
  { ok: true; userId: string; autor: string } | { ok: false; res: NextResponse }
> {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id as string | undefined;
  if (!userId) return { ok: false, res: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) };
  const p = await prisma.project.findFirst({ where: { id: projectId, userId }, select: { id: true } });
  if (!p) return { ok: false, res: NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 }) };
  const autor = (session?.user as any)?.name || (session?.user as any)?.email || 'Oficina';
  return { ok: true, userId, autor };
}

export async function zonaValida(projectId: string, zonaId: unknown): Promise<string | null> {
  if (!zonaId) return null;
  const z = await prisma.obraZona.findFirst({ where: { id: String(zonaId), projectId }, select: { id: true } });
  return z?.id ?? null;
}

/** Campos editables de una tarea, validados (crear y editar). */
export async function datosTarea(projectId: string, userId: string, body: any) {
  const out: {
    nombre?: string; tipo?: string; zonaId?: string | null; unidad?: string | null;
    cantidadTotal?: number; tecnicoId?: string | null;
  } = {};
  if (body?.nombre !== undefined) out.nombre = String(body.nombre).trim().slice(0, 200);
  if (body?.tipo !== undefined) out.tipo = TIPOS_TAREA.some((t) => t.id === body.tipo) ? body.tipo : 'otro';
  if (body?.zonaId !== undefined) out.zonaId = await zonaValida(projectId, body.zonaId);
  if (body?.unidad !== undefined) out.unidad = String(body.unidad ?? '').trim().slice(0, 30) || null;
  if (body?.cantidadTotal !== undefined) {
    const n = Math.floor(Number(body.cantidadTotal));
    if (!Number.isFinite(n) || n < 1 || n > 100000) return { error: 'La cantidad debe ser 1 o más' } as const;
    out.cantidadTotal = n;
  }
  if (body?.tecnicoId !== undefined) {
    if (!body.tecnicoId) out.tecnicoId = null;
    else {
      const t = await prisma.tecnico.findFirst({ where: { id: String(body.tecnicoId), userId }, select: { id: true } });
      if (!t) return { error: 'Técnico no encontrado' } as const;
      out.tecnicoId = t.id;
    }
  }
  return out;
}
