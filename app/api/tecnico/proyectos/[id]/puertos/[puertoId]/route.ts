export const dynamic = 'force-dynamic';

import { editarPuerto, tecnicoDelMapa } from '@/lib/mapa-puertos-server';

export async function PATCH(req: Request, { params }: { params: { id: string; puertoId: string } }) {
  const x = await tecnicoDelMapa(params.id);
  if ('res' in x) return x.res;
  const body = await req.json().catch(() => ({}));
  return editarPuerto(params.id, params.puertoId, x.t.nombre, body);
}
