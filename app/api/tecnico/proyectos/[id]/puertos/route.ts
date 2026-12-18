export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { accionMapa, obtenerMapa, tecnicoDelMapa } from '@/lib/mapa-puertos-server';

/** Mapa de puertos para el técnico: solo datos de obra, nunca precios. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const x = await tecnicoDelMapa(params.id);
  if ('res' in x) return x.res;
  const [mapa, p] = await Promise.all([
    obtenerMapa(params.id),
    prisma.project.findUnique({ where: { id: params.id }, select: { nombre: true, cliente: true, ubicacion: true } }),
  ]);
  return NextResponse.json({ activo: true, proyecto: p, ...mapa });
}

/** Crear un cable o cambiar las filas del rack. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const x = await tecnicoDelMapa(params.id);
  if ('res' in x) return x.res;
  const body = await req.json().catch(() => ({}));
  return accionMapa(params.id, x.t.nombre, body, false);
}
