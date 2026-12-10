// Sesión de los técnicos en /tecnico (teléfono + PIN). Va aparte de NextAuth: un técnico nunca es
// un usuario de NetPlanner y solo llega a las rutas /api/tecnico/*, que no devuelven precios.
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';

export const COOKIE_TECNICO = 'np_tecnico';
const DURACION_DIAS = 60;
export const MAX_INTENTOS_PIN = 5;
export const MINUTOS_BLOQUEO = 15;

function secreto(): string {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error('NEXTAUTH_SECRET no configurado');
  return `${s}:tecnico`;
}

// Huella del PIN dentro del token: si se cambia el PIN, las sesiones abiertas se cierran.
const huella = (pinHash: string) => pinHash.slice(-10);

export function firmarSesionTecnico(tecnicoId: string, pinHash: string): string {
  return jwt.sign({ tid: tecnicoId, ph: huella(pinHash) }, secreto(), { expiresIn: `${DURACION_DIAS}d` });
}

export function opcionesCookie() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: DURACION_DIAS * 24 * 60 * 60,
  };
}

export interface TecnicoSesion {
  id: string;
  nombre: string;
  userId: string;
}

/**
 * Técnico de la cookie, si sigue con acceso y la empresa tiene el avance de obra encendido.
 * Si le quitan el acceso o cambian el PIN (pinHash distinto) la sesión deja de valer.
 */
export async function tecnicoActual(): Promise<TecnicoSesion | null> {
  const token = cookies().get(COOKIE_TECNICO)?.value;
  if (!token) return null;
  let tid: string | undefined;
  let ph: string | undefined;
  try {
    const p = jwt.verify(token, secreto()) as { tid?: string; ph?: string };
    tid = p.tid;
    ph = p.ph;
  } catch {
    return null;
  }
  if (!tid) return null;
  const t = await prisma.tecnico.findUnique({
    where: { id: tid },
    select: { id: true, nombre: true, userId: true, accesoApp: true, estado: true, pinHash: true },
  });
  if (!t || !t.accesoApp || !t.pinHash || t.estado !== 'activo' || ph !== huella(t.pinHash)) return null;
  const u = await prisma.user.findUnique({ where: { id: t.userId }, select: { avanceObra: true } });
  if (!u?.avanceObra) return null;
  return { id: t.id, nombre: t.nombre, userId: t.userId };
}

/** Proyectos donde el técnico está asignado (asignación activa), del mismo dueño. */
export async function proyectosDelTecnico(t: TecnicoSesion): Promise<string[]> {
  const asig = await prisma.proyectoAsignacion.findMany({
    where: { tecnicoId: t.id, userId: t.userId, estado: 'activo' },
    select: { projectId: true },
  });
  return Array.from(new Set(asig.map((a) => a.projectId)));
}
