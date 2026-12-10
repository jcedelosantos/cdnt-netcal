export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';

/** Descartar (o volver a mostrar) un aviso de "ítem que falta" en la cotización del proyecto. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id as string | undefined;
  if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const p = await prisma.project.findFirst({ where: { id: params.id, userId }, select: { faltantesDescartados: true } });
  if (!p) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const clave = String(body?.clave ?? '').trim().slice(0, 60);
  const lista = new Set(p.faltantesDescartados ?? []);
  if (body?.todos === 'restaurar') lista.clear();
  else if (!clave) return NextResponse.json({ error: 'Falta el aviso' }, { status: 400 });
  else if (body?.descartar === false) lista.delete(clave);
  else lista.add(clave);
  const faltantesDescartados = Array.from(lista);
  await prisma.project.update({ where: { id: params.id }, data: { faltantesDescartados } });
  return NextResponse.json({ ok: true, faltantesDescartados });
}
