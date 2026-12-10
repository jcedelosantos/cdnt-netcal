export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { estadoTrasAvance } from '@/lib/avance-obra';
import { proyectosDelTecnico, tecnicoActual } from '@/lib/tecnico-auth';

const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FOTO = 6 * 1024 * 1024;

/**
 * El técnico registra avance de una tarea. multipart/form-data:
 *   cantidad (unidades hechas ahora, ≥ 0), completada ("1"), nota, foto (opcional).
 * Una tarea aprobada por la oficina ya no se puede tocar desde aquí.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const t = await tecnicoActual();
  if (!t) return NextResponse.json({ error: 'Sesión vencida' }, { status: 401 });

  const tarea = await prisma.obraTarea.findUnique({
    where: { id: params.id },
    select: { id: true, projectId: true, cantidadTotal: true, cantidadHecha: true, estado: true, project: { select: { userId: true } } },
  });
  if (!tarea || tarea.project.userId !== t.userId) return NextResponse.json({ error: 'Tarea no encontrada' }, { status: 404 });
  const ids = await proyectosDelTecnico(t);
  if (!ids.includes(tarea.projectId)) return NextResponse.json({ error: 'No estás asignado a este proyecto' }, { status: 403 });
  if (tarea.estado === 'aprobada') return NextResponse.json({ error: 'Esta tarea ya fue aprobada.' }, { status: 409 });

  let form: FormData;
  try { form = await req.formData(); } catch { return NextResponse.json({ error: 'No se pudo leer el envío (¿foto muy grande?)' }, { status: 400 }); }

  const cantidad = Math.max(0, Math.floor(Number(form.get('cantidad') ?? 0)) || 0);
  const completada = String(form.get('completada') ?? '') === '1';
  const nota = String(form.get('nota') ?? '').trim().slice(0, 1000) || null;
  let foto: Buffer | null = null;
  let fotoTipo: string | null = null;
  const f = form.get('foto');
  if (f && typeof f !== 'string' && (f as File).size > 0) {
    const archivo = f as File;
    if (!TIPOS_FOTO.includes(archivo.type)) return NextResponse.json({ error: 'La foto debe ser JPG o PNG.' }, { status: 400 });
    if (archivo.size > MAX_FOTO) return NextResponse.json({ error: 'La foto pasa de 6 MB.' }, { status: 400 });
    foto = Buffer.from(await archivo.arrayBuffer());
    fotoTipo = archivo.type;
  }
  if (!cantidad && !completada && !nota && !foto) {
    return NextResponse.json({ error: 'Pon una cantidad, marca completada o escribe una nota.' }, { status: 400 });
  }

  const total = Math.max(1, tarea.cantidadTotal);
  const hecha = completada ? total : Math.min(total, tarea.cantidadHecha + cantidad);
  // Una nota o foto sola no cambia el estado (salvo que la tarea estuviera devuelta y se vuelva a trabajar).
  const estado = cantidad || completada ? estadoTrasAvance(tarea, hecha, completada) : tarea.estado;

  const [, avance] = await prisma.$transaction([
    prisma.obraTarea.update({
      where: { id: tarea.id },
      data: { cantidadHecha: hecha, estado, ...(cantidad || completada ? { notaRevision: null } : {}) },
    }),
    prisma.obraAvance.create({
      data: {
        projectId: tarea.projectId, tareaId: tarea.id, tecnicoId: t.id, autor: t.nombre,
        cantidad: completada ? Math.max(0, total - tarea.cantidadHecha) : hecha - tarea.cantidadHecha,
        estado, nota, foto, fotoTipo,
      },
      select: { id: true },
    }),
  ]);
  return NextResponse.json({ ok: true, avanceId: avance.id, cantidadHecha: hecha, estado });
}
