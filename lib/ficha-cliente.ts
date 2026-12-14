/**
 * Ficha del cliente (InventoryClient) de un proyecto, de donde sale el correo al que INTEG manda la
 * factura. Un proyecto creado sin elegir la ficha queda sin enlace (inventoryClientId null) y la
 * factura salía "sin correo" aunque la ficha existiera. Al facturar se busca la ficha por nombre.
 */

import type { PrismaClient } from '@prisma/client';

export function normalizarNombre(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\b(s ?r ?l|s ?a ?s|s ?a|eirl)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// La ficha cuyo nombre coincide con el cliente del proyecto. Solo si hay UNA: con varias iguales no
// se adivina.
export function elegirFicha<T extends { nombre: string }>(fichas: T[], cliente: string | null | undefined): T | null {
  const objetivo = normalizarNombre(cliente);
  if (!objetivo) return null;
  const iguales = fichas.filter((f) => normalizarNombre(f.nombre) === objetivo);
  return iguales.length === 1 ? iguales[0] : null;
}

export type DatosFicha = { email: string | null; telefono: string | null; direccion: string | null };

// Devuelve la ficha enlazada; si no hay, busca una por nombre y la deja enlazada al proyecto.
export async function fichaDelProyecto(
  prisma: PrismaClient,
  proyecto: { id: string; cliente: string | null; inventoryClient?: DatosFicha | null },
  userId: string,
): Promise<DatosFicha | null> {
  if (proyecto.inventoryClient) return proyecto.inventoryClient;
  const fichas = await prisma.inventoryClient.findMany({
    where: { userId },
    select: { id: true, nombre: true, email: true, telefono: true, direccion: true },
  });
  const ficha = elegirFicha(fichas, proyecto.cliente);
  if (!ficha) return null;
  await prisma.project.update({ where: { id: proyecto.id }, data: { inventoryClientId: ficha.id } });
  return { email: ficha.email, telefono: ficha.telefono, direccion: ficha.direccion };
}

export const tieneCorreo = (f: DatosFicha | null | undefined) => /\S+@\S+\.\S+/.test(f?.email ?? '');
