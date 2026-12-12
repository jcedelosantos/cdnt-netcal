export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';

const diasDe = (js: { diasTrabajados: number; tipoJornada: string }[]) =>
  js.reduce((s, j) => s + (j.diasTrabajados || 1) * (j.tipoJornada === 'media' ? 0.5 : 1), 0);

/** Ficha de un técnico: proyectos donde ha trabajado (asignado o con jornadas) y sus recibos de pago. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const userId = (session.user as any).id;

  const tecnico = await prisma.tecnico.findFirst({ where: { id: params.id, userId }, select: { id: true, nombre: true, telefono: true, tarifaDiaria: true } });
  if (!tecnico) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });

  const [asignaciones, jornadas, recibos, detalles] = await Promise.all([
    prisma.proyectoAsignacion.findMany({ where: { tecnicoId: tecnico.id, userId }, select: { projectId: true, estado: true } }),
    prisma.jornada.findMany({
      where: { tecnicoId: tecnico.id, userId },
      select: { projectId: true, periodoPagoId: true, diasTrabajados: true, tipoJornada: true, fecha: true, fechaFin: true, totalJornada: true },
    }),
    prisma.recibo.findMany({
      where: { tecnicoId: tecnico.id, userId, estado: { not: 'anulado' } },
      select: { id: true, numero: true, estado: true, firmadoEn: true, fechaEmision: true, detallePagoId: true, periodoPago: { select: { id: true, nombre: true, estado: true, fechaPago: true, fechaInicio: true, fechaFin: true } } },
      orderBy: { fechaEmision: 'desc' },
    }),
    prisma.detallePago.findMany({ where: { tecnicoId: tecnico.id, userId }, select: { id: true, periodoPagoId: true, pagoNeto: true, estado: true, fechaPago: true } }),
  ]);

  const projIds = Array.from(new Set([...asignaciones.map((a) => a.projectId), ...jornadas.map((j) => j.projectId).filter(Boolean) as string[]]));
  const proyectos = await prisma.project.findMany({ where: { id: { in: projIds }, userId }, select: { id: true, nombre: true, cliente: true } });

  return NextResponse.json({
    tecnico,
    proyectos: proyectos.map((p) => {
      const js = jornadas.filter((j) => j.projectId === p.id);
      const fechas = js.map((j) => +new Date(j.fechaFin ?? j.fecha));
      return {
        id: p.id, nombre: p.nombre, cliente: p.cliente,
        asignado: asignaciones.some((a) => a.projectId === p.id && a.estado === 'activo'),
        dias: diasDe(js),
        ultimaFecha: fechas.length ? new Date(Math.max(...fechas)) : null,
      };
    }).sort((a, b) => +(b.ultimaFecha ?? 0) - +(a.ultimaFecha ?? 0)),
    recibos: recibos.map((r) => {
      const det = detalles.find((d) => d.id === r.detallePagoId) ?? detalles.find((d) => d.periodoPagoId === r.periodoPago?.id);
      const js = jornadas.filter((j) => j.periodoPagoId && j.periodoPagoId === r.periodoPago?.id);
      const projectId = js.find((j) => j.projectId)?.projectId ?? null;
      const pagado = det?.estado === 'pagado' || r.periodoPago?.estado === 'pagado';
      return {
        id: r.id, numero: r.numero, periodo: r.periodoPago?.nombre ?? null, fechaEmision: r.fechaEmision,
        neto: det?.pagoNeto ?? 0, aprobado: r.estado === 'firmado', aprobadoEn: r.firmadoEn,
        pagado, pagadoEn: det?.fechaPago ?? (pagado ? r.periodoPago?.fechaPago ?? null : null),
        projectId, proyecto: proyectos.find((p) => p.id === projectId)?.nombre ?? null,
      };
    }),
  });
}
