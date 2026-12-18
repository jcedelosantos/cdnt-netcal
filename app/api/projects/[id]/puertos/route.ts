export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { duenoDelProyecto } from '@/lib/obra-dueno';
import { accionMapa, mapaActivo, obtenerMapa } from '@/lib/mapa-puertos-server';

/** Mapa de puertos del proyecto para la oficina (rack + cables). */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  const [activo, mapa, p] = await Promise.all([
    mapaActivo(d.userId),
    obtenerMapa(params.id),
    prisma.project.findUnique({ where: { id: params.id }, select: { nombre: true, cliente: true, ubicacion: true } }),
  ]);
  return NextResponse.json({ activo, proyecto: p, ...mapa });
}

/** Acciones: crear, rack, importar, fijar_plan, vaciar. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  if (!(await mapaActivo(d.userId))) return NextResponse.json({ error: 'Activa el mapa de puertos en Configuración' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  return accionMapa(params.id, d.autor, body, true);
}
