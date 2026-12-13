export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { prisma } from '@/lib/prisma';
import { ARCHIVO_SIN_CONTENIDO, MAX_BYTES_ARCHIVOS, TIPOS_ARCHIVO, archivoJson } from '@/lib/project-archivos';

// Reportes de entrega del proyecto (PDF del reporte final, mapa de puertos, fotos): aparte de las
// propuestas, y con su propio historial de envíos al cliente.

async function proyecto(id: string) {
  const session = await getServerSession(authOptions);
  if (!session) return { res: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) } as const;
  const userId = (session.user as any)?.id;
  const p = await prisma.project.findFirst({
    where: { id, userId },
    select: { id: true, nombre: true, cliente: true, inventoryClient: { select: { email: true } } },
  });
  if (!p) return { res: NextResponse.json({ error: 'Proyecto no encontrado' }, { status: 404 }) } as const;
  return { p, email: (session.user as any)?.email ?? null } as const;
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const x = await proyecto(params.id);
  if ('res' in x) return x.res;
  const [archivos, envios, ultimo] = await Promise.all([
    prisma.projectArchivo.findMany({ where: { projectId: x.p.id, categoria: 'reporte' }, select: ARCHIVO_SIN_CONTENIDO, orderBy: { createdAt: 'desc' } }),
    prisma.envioCotizacion.findMany({ where: { projectId: x.p.id, tipo: 'reporte' }, orderBy: { createdAt: 'desc' }, take: 30 }),
    // Para sugerir a quién enviarlo: el último correo al que se le mandó algo de este proyecto.
    prisma.envioCotizacion.findFirst({ where: { projectId: x.p.id, estado: 'enviado' }, orderBy: { createdAt: 'desc' }, select: { para: true } }),
  ]);
  return NextResponse.json({
    proyecto: { nombre: x.p.nombre, cliente: x.p.cliente },
    paraSugerido: ultimo?.para ?? x.p.inventoryClient?.email ?? '',
    archivos: archivos.map(archivoJson),
    envios: envios.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
  });
}

/** Subir uno o más archivos del reporte (multipart: "archivos"). */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const x = await proyecto(params.id);
  if ('res' in x) return x.res;
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'No se pudo leer el archivo (¿muy grande?)' }, { status: 400 });
  const archivos: File[] = [];
  let bytes = 0;
  for (const f of form.getAll('archivos')) {
    if (typeof f === 'string') continue;
    if (!TIPOS_ARCHIVO.includes(f.type)) return NextResponse.json({ error: `${f.name}: solo PDF o imágenes.` }, { status: 400 });
    bytes += f.size;
    if (bytes > MAX_BYTES_ARCHIVOS) return NextResponse.json({ error: 'Los archivos pasan de 20 MB.' }, { status: 400 });
    archivos.push(f);
  }
  if (!archivos.length) return NextResponse.json({ error: 'Elige al menos un archivo.' }, { status: 400 });
  const creados = [];
  for (const a of archivos) {
    const contenido = Buffer.from(await a.arrayBuffer());
    creados.push(await prisma.projectArchivo.create({
      data: { projectId: x.p.id, categoria: 'reporte', nombre: a.name.slice(0, 150), tipo: a.type, tamano: contenido.length, contenido, subidoPor: x.email },
      select: ARCHIVO_SIN_CONTENIDO,
    }));
  }
  return NextResponse.json({ archivos: creados.map(archivoJson) });
}
