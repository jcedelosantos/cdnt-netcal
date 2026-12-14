export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { withRetry } from '@/lib/db-utils';
import { calcularMateriales, type ConfigProyecto } from '@/lib/calculations';
import { ARCHIVO_SIN_CONTENIDO, archivoJson } from '@/lib/project-archivos';
import { FacturacionError, facturarEnInteg, totalesProyecto } from '@/lib/integ-facturacion';
import { fichaDelProyecto } from '@/lib/ficha-cliente';
import { estadoPagoProyecto } from '@/lib/cotizacion-lineas';
import { recalcularEstadoPago } from '@/lib/estado-pago';

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const userId = (session?.user as any)?.id;
    const id = params?.id;

    const project = await withRetry(() => prisma.project.findFirst({
      where: { id, userId },
      include: {
        puntos: true, materiales: true, pagos: { orderBy: { fecha: 'asc' } },
        envios: { where: { tipo: 'cotizacion' }, orderBy: { createdAt: 'desc' }, take: 50 },
        archivos: { where: { categoria: 'propuesta' }, select: ARCHIVO_SIN_CONTENIDO, orderBy: [{ enviadoEn: 'desc' }, { createdAt: 'desc' }] },
        inventoryClient: { select: { email: true } },
      },
    }));

    if (!project) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });

    // Recalculate
    const config: ConfigProyecto = {
      puntos: (project?.puntos ?? []).map((p: any) => ({
        tipo: p?.tipo ?? 'datos',
        cantidad: p?.cantidad ?? 0,
        distancia: p?.distancia ?? 30,
      })),
      categoriaCable: project?.categoriaCable ?? 'Cat6',
      tipoInstalacion: project?.tipoInstalacion ?? 'expuesta',
      tipoCanalizacion: project?.tipoCanalización ?? 'EMT',
      reservaCable: project?.reservaCable ?? 15,
      reservaMateriales: project?.reservaMateriales ?? 10,
      switchPuertos: project?.switchPuertos ?? 24,
      switchPoE: project?.switchPoE ?? false,
      switchPuertosPoE: project?.switchPuertosPoE ?? 0,
      gabineteRU: project?.gabineteRU ?? 12,
      incluyeUPS: project?.incluyeUPS ?? false,
      distanciaPromedio: project?.distanciaPromedio ?? 30,
      modoAvanzado: project?.modoAvanzado ?? false,
    };
    const calculado = calcularMateriales(config);
    // Líneas libres: sin resumen de cableado ni alertas de puntos.
    const resultado = project.soloLineas
      ? { ...calculado, materiales: [], alertas: [], resumen: { ...calculado.resumen, totalPuntos: 0, totalCajas: 0, totalCableMetros: 0, puntosPoE: 0 } }
      : calculado;

    return NextResponse.json({
      project: {
        ...(project ?? {}),
        fecha: project?.fecha?.toISOString?.() ?? null,
        createdAt: project?.createdAt?.toISOString?.() ?? null,
        updatedAt: project?.updatedAt?.toISOString?.() ?? null,
        aprobadoEn: (project as any)?.aprobadoEn?.toISOString?.() ?? null,
        facturadoEn: (project as any)?.facturadoEn?.toISOString?.() ?? null,
        estadoPago: project.estadoPago === 'anulado'
          ? 'anulado'
          : estadoPagoProyecto(totalesProyecto(project as any).totalCents, (project as any).pagos ?? []),
        puntos: project?.puntos ?? [],
        materiales: project?.materiales ?? [],
        pagos: ((project as any)?.pagos ?? []).map((p: any) => ({
          ...p,
          fecha: p?.fecha?.toISOString?.() ?? null,
          createdAt: p?.createdAt?.toISOString?.() ?? null,
        })),
        envios: ((project as any)?.envios ?? []).map((e: any) => ({
          ...e,
          createdAt: e?.createdAt?.toISOString?.() ?? null,
        })),
        archivos: ((project as any)?.archivos ?? []).map(archivoJson),
      },
      resultado,
    });
  } catch (error: any) {
    console.error('GET project error:', error);
    return NextResponse.json({ error: 'Error al obtener proyecto' }, { status: 500 });
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const userId = (session?.user as any)?.id;
    const id = params?.id;

    const existing = await withRetry(() => prisma.project.findFirst({ where: { id, userId } }));
    if (!existing) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });

    const body = await req.json();
    const { puntos, inventoryClientId, clienteNombre, recalculate = true, ...projectData } = body ?? {};

    // Resolve inventory client
    let resolvedClientId = inventoryClientId !== undefined ? inventoryClientId : undefined;
    if (clienteNombre?.trim()) {
      let ic = await prisma.inventoryClient.findFirst({ where: { userId, nombre: clienteNombre.trim() } });
      if (!ic) ic = await prisma.inventoryClient.create({ data: { userId, nombre: clienteNombre.trim(), activo: true } });
      resolvedClientId = ic.id;
      if (!projectData.cliente) projectData.cliente = ic.nombre;
    } else if (resolvedClientId) {
      const ic = await prisma.inventoryClient.findFirst({ where: { id: resolvedClientId, userId } });
      if (!ic) resolvedClientId = undefined; // ficha de otro usuario o borrada: no se enlaza
      else if (!projectData.cliente) projectData.cliente = ic.nombre;
    }

    // Update project
    const updateData: any = {};
    const fields = ['nombre', 'cliente', 'clienteRNC', 'ubicacion', 'modoAvanzado', 'tipoInstalacion',
      'tipoCanalizaci\u00f3n', 'categoriaCable', 'distanciaPromedio', 'reservaCable',
      'reservaMateriales', 'switchPuertos', 'switchPoE', 'switchPuertosPoE',
      'gabineteRU', 'incluyeUPS', 'incluyeCotizacion', 'margenGanancia',
      'costoManoObra', 'costoTransporte', 'costoConfiguracion', 'costoCertificacion',
      'itbis', 'notas'];

    for (const f of fields) {
      if (projectData[f] !== undefined) updateData[f] = projectData[f];
    }
    if (projectData.fecha) updateData.fecha = new Date(projectData.fecha);
    if (resolvedClientId !== undefined) updateData.inventoryClientId = resolvedClientId;

    const project = await prisma.project.update({
      where: { id },
      data: updateData,
    });

    // Update puntos if provided
    if (Array.isArray(puntos)) {
      await prisma.projectPoint.deleteMany({ where: { projectId: id } });
      if (puntos.length > 0) {
        await prisma.projectPoint.createMany({
          data: puntos.map((p: any) => ({
            projectId: id,
            tipo: p?.tipo ?? 'datos',
            cantidad: p?.cantidad ?? 1,
            distancia: p?.distancia ?? 30,
          })),
        });
      }
    }

    const updatedProject = await prisma.project.findFirst({
      where: { id },
      include: { puntos: true },
    });

    let resultado: any = null;

    // Un proyecto de líneas libres nunca recalcula: borraría y regeneraría materiales automáticos.
    if (recalculate && !existing.soloLineas) {
      const config: ConfigProyecto = {
        puntos: (updatedProject?.puntos ?? []).map((p: any) => ({
          tipo: p?.tipo ?? 'datos',
          cantidad: p?.cantidad ?? 0,
          distancia: p?.distancia ?? 30,
        })),
        categoriaCable: updatedProject?.categoriaCable ?? 'Cat6',
        tipoInstalacion: updatedProject?.tipoInstalacion ?? 'expuesta',
        tipoCanalizacion: updatedProject?.tipoCanalización ?? 'EMT',
        reservaCable: updatedProject?.reservaCable ?? 15,
        reservaMateriales: updatedProject?.reservaMateriales ?? 10,
        switchPuertos: updatedProject?.switchPuertos ?? 24,
        switchPoE: updatedProject?.switchPoE ?? false,
        switchPuertosPoE: updatedProject?.switchPuertosPoE ?? 0,
        gabineteRU: updatedProject?.gabineteRU ?? 12,
        incluyeUPS: updatedProject?.incluyeUPS ?? false,
        distanciaPromedio: updatedProject?.distanciaPromedio ?? 30,
        modoAvanzado: updatedProject?.modoAvanzado ?? false,
      };
      resultado = calcularMateriales(config);

      // Update materiales — conservar los personalizados
      await prisma.projectMaterial.deleteMany({ where: { projectId: id, esPersonalizado: false } });
      if ((resultado?.materiales?.length ?? 0) > 0) {
        await prisma.projectMaterial.createMany({
          data: (resultado?.materiales ?? []).map((m: any) => ({
            projectId: id,
            categoria: m?.categoria ?? '',
            nombre: m?.nombre ?? '',
            cantidad: m?.cantidad ?? 0,
            unidad: m?.unidad ?? 'und',
            precioUnit: m?.precioUnit ?? 0,
            subtotal: m?.subtotal ?? 0,
            esPersonalizado: false,
          })),
        });
      }
    }

    // Margen, servicios, ITBIS o materiales pudieron cambiar el total: el estado de pago lo sigue.
    const estadoPago = await recalcularEstadoPago(id);

    return NextResponse.json({
      project: {
        ...(updatedProject ?? {}),
        estadoPago: estadoPago ?? updatedProject?.estadoPago,
        fecha: updatedProject?.fecha?.toISOString?.() ?? null,
        createdAt: updatedProject?.createdAt?.toISOString?.() ?? null,
        updatedAt: updatedProject?.updatedAt?.toISOString?.() ?? null,
      },
      resultado,
    });
  } catch (error: any) {
    console.error('PUT project error:', error);
    return NextResponse.json({ error: 'Error al actualizar proyecto' }, { status: 500 });
  }
}

// Actualización ligera de campos simples (ej. estado "aprobado") sin recalcular materiales
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const userId = (session?.user as any)?.id;
    const id = params?.id;

    const existing = await withRetry(() => prisma.project.findFirst({ where: { id, userId } }));
    if (!existing) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });

    const body = await req.json();
    const data: any = {};
    let envioError: string | null = null;
    if (typeof body?.aprobado === 'boolean') {
      data.aprobado = body.aprobado;
      // Registrar/limpiar la fecha de aprobación
      data.aprobadoEn = body.aprobado ? new Date() : null;
    }

    // Facturar: la factura (y su NCF) la emite INTEG, de la secuencia única de Cedanet — ver
    // lib/integ-facturacion.ts. Solo una vez por proyecto.
    if (body?.facturar === true) {
      if (!(existing as any).numeroFactura) {
        const proyecto = await withRetry(() =>
          prisma.project.findFirst({
            where: { id, userId },
            include: { materiales: { select: { nombre: true, descripcion: true, cantidad: true, unidad: true, precioUnit: true } }, inventoryClient: { select: { email: true, telefono: true, direccion: true } }, pagos: { select: { concepto: true, monto: true, fecha: true }, orderBy: { fecha: 'asc' } } },
          })
        );
        if (!proyecto) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });
        // La pantalla manda el total que le mostró al usuario: si hay cambios sin guardar, la
        // factura saldría por otro monto.
        const esperado = Number(body?.totalEsperadoCents);
        if (Number.isFinite(esperado) && Math.abs(totalesProyecto(proyecto as any).totalCents - esperado) > 1) {
          return NextResponse.json({ error: 'El total en pantalla no coincide con el guardado. Guarda los cambios del proyecto y vuelve a facturar.' }, { status: 409 });
        }
        try {
          const ficha = await fichaDelProyecto(prisma, proyecto as any, userId);
          const factura = await facturarEnInteg({ ...(proyecto as any), inventoryClient: ficha }, body?.enviar !== false, body?.regimenEspecial === true);
          envioError = factura.sendError ?? null;
          data.numeroFactura = factura.ncf;
          data.facturadoEn = new Date(factura.issuedAt);
          data.integFacturaId = factura.id;
        } catch (err) {
          if (err instanceof FacturacionError) return NextResponse.json({ error: err.message }, { status: err.status });
          throw err;
        }
      }
    } else if (body?.facturar === false) {
      // Un NCF de INTEG ya se usó: no se puede "desfacturar" desde acá (haría falta una nota de crédito).
      if ((existing as any).integFacturaId) {
        return NextResponse.json({ error: 'Esta factura se emitió en INTEG con NCF y no se puede anular desde NetPlanner. Para anularla hace falta una nota de crédito.' }, { status: 409 });
      }
      // Revertir facturación (facturas viejas, numeradas en NetPlanner)
      data.numeroFactura = null;
      data.facturadoEn = null;
    }

    // Edición directa del número de factura (solo facturas viejas, numeradas en NetPlanner)
    if (typeof body?.numeroFactura === 'string') {
      if ((existing as any).integFacturaId) {
        return NextResponse.json({ error: 'El NCF de una factura emitida en INTEG no se puede editar.' }, { status: 409 });
      }
      data.numeroFactura = body.numeroFactura;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Nada que actualizar' }, { status: 400 });
    }

    const project = await withRetry(() => prisma.project.update({ where: { id }, data }));
    return NextResponse.json({
      success: true,
      aprobado: project.aprobado,
      aprobadoEn: project.aprobadoEn?.toISOString?.() ?? null,
      numeroFactura: (project as any).numeroFactura ?? null,
      facturadoEn: (project as any).facturadoEn?.toISOString?.() ?? null,
      integFacturaId: (project as any).integFacturaId ?? null,
      envioError,
    });
  } catch (error: any) {
    console.error('PATCH project error:', error);
    return NextResponse.json({ error: 'Error al actualizar proyecto' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const userId = (session?.user as any)?.id;
    const id = params?.id;

    const existing = await prisma.project.findFirst({ where: { id, userId } });
    if (!existing) return NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 });

    await prisma.project.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('DELETE project error:', error);
    return NextResponse.json({ error: 'Error al eliminar proyecto' }, { status: 500 });
  }
}
