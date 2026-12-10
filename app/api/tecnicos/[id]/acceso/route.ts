export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import bcrypt from 'bcryptjs';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { normalizarTelefono, pinValido } from '@/lib/avance-obra';

/**
 * Acceso del técnico a /tecnico: { activo, telefono?, pin? }.
 * Activar pide teléfono (10 dígitos) y PIN de 4 a 6 dígitos; un PIN nuevo cierra sus sesiones abiertas.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id;
  if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const t = await prisma.tecnico.findFirst({ where: { id: params.id, userId }, select: { id: true, telefono: true, pinHash: true } });
  if (!t) return NextResponse.json({ error: 'Técnico no encontrado' }, { status: 404 });
  const body = await req.json().catch(() => ({}));

  if (!body?.activo) {
    await prisma.tecnico.update({ where: { id: t.id }, data: { accesoApp: false } });
    return NextResponse.json({ ok: true, accesoApp: false });
  }

  const telefono = normalizarTelefono(body?.telefono ?? t.telefono);
  if (!telefono) return NextResponse.json({ error: 'Pon el celular del técnico (10 dígitos, ej. 809-555-1234).' }, { status: 400 });
  const pin = String(body?.pin ?? '');
  if (pin && !pinValido(pin)) return NextResponse.json({ error: 'El PIN debe tener de 4 a 6 números.' }, { status: 400 });
  if (!pin && !t.pinHash) return NextResponse.json({ error: 'Asigna un PIN de 4 a 6 números.' }, { status: 400 });

  const otro = await prisma.tecnico.findFirst({
    where: { telefonoAcceso: telefono, accesoApp: true, id: { not: t.id } },
    select: { id: true },
  });
  if (otro) return NextResponse.json({ error: 'Ese celular ya tiene acceso con otro técnico.' }, { status: 409 });

  await prisma.tecnico.update({
    where: { id: t.id },
    data: {
      accesoApp: true,
      telefonoAcceso: telefono,
      ...(t.telefono ? {} : { telefono: body?.telefono }),
      ...(pin ? { pinHash: await bcrypt.hash(pin, 10), pinIntentos: 0, pinBloqueadoHasta: null } : {}),
    },
  });
  return NextResponse.json({ ok: true, accesoApp: true, telefonoAcceso: telefono });
}
