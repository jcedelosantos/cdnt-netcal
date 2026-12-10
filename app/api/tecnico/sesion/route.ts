export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { normalizarTelefono } from '@/lib/avance-obra';
import { COOKIE_TECNICO, MAX_INTENTOS_PIN, MINUTOS_BLOQUEO, firmarSesionTecnico, opcionesCookie } from '@/lib/tecnico-auth';

const ERROR = 'Teléfono o PIN incorrecto';

/** Entrada del técnico: { telefono, pin }. Tras 5 PIN errados el acceso queda bloqueado 15 minutos. */
export async function POST(req: Request) {
  let body: any = {};
  try { body = await req.json(); } catch { /* vacío */ }
  const telefono = normalizarTelefono(body?.telefono);
  const pin = String(body?.pin ?? '');
  if (!telefono || !pin) return NextResponse.json({ error: ERROR }, { status: 401 });

  const candidatos = await prisma.tecnico.findMany({
    where: { telefonoAcceso: telefono, accesoApp: true, estado: 'activo', pinHash: { not: null } },
    select: { id: true, pinHash: true, pinIntentos: true, pinBloqueadoHasta: true },
  });
  const ahora = new Date();
  const libres = candidatos.filter((c) => !c.pinBloqueadoHasta || c.pinBloqueadoHasta < ahora);
  if (candidatos.length && !libres.length) {
    return NextResponse.json({ error: `Demasiados intentos. Espera ${MINUTOS_BLOQUEO} minutos o pide un PIN nuevo.` }, { status: 429 });
  }

  for (const c of libres) {
    if (c.pinHash && (await bcrypt.compare(pin, c.pinHash))) {
      await prisma.tecnico.update({ where: { id: c.id }, data: { pinIntentos: 0, pinBloqueadoHasta: null } });
      const res = NextResponse.json({ ok: true });
      res.cookies.set(COOKIE_TECNICO, firmarSesionTecnico(c.id, c.pinHash), opcionesCookie());
      return res;
    }
  }

  for (const c of libres) {
    const intentos = c.pinIntentos + 1;
    const bloquear = intentos >= MAX_INTENTOS_PIN;
    await prisma.tecnico.update({
      where: { id: c.id },
      data: {
        pinIntentos: bloquear ? 0 : intentos,
        pinBloqueadoHasta: bloquear ? new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60_000) : null,
      },
    });
  }
  return NextResponse.json({ error: ERROR }, { status: 401 });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_TECNICO, '', { ...opcionesCookie(), maxAge: 0 });
  return res;
}
