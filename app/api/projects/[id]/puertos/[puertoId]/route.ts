export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { duenoDelProyecto } from '@/lib/obra-dueno';
import { borrarPuerto, editarPuerto, mapaActivo } from '@/lib/mapa-puertos-server';

export async function PATCH(req: Request, { params }: { params: { id: string; puertoId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  if (!(await mapaActivo(d.userId))) return NextResponse.json({ error: 'Activa el mapa de puertos en Configuración' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  return editarPuerto(params.id, params.puertoId, d.autor, body);
}

export async function DELETE(_req: Request, { params }: { params: { id: string; puertoId: string } }) {
  const d = await duenoDelProyecto(params.id);
  if (!d.ok) return d.res;
  return borrarPuerto(params.id, params.puertoId);
}
