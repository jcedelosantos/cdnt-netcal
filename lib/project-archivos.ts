// Propuestas y PDF vinculados a un proyecto (modelo ProjectArchivo).

export const TIPOS_ARCHIVO = ['application/pdf', 'image/png', 'image/jpeg'];
export const MAX_BYTES_ARCHIVOS = 20 * 1024 * 1024;

/** Todo menos el contenido: para listar sin traer los bytes. */
export const ARCHIVO_SIN_CONTENIDO = {
  id: true,
  nombre: true,
  tipo: true,
  tamano: true,
  nota: true,
  enviadoEn: true,
  envioId: true,
  subidoPor: true,
  createdAt: true,
} as const;

export function archivoJson(a: { enviadoEn: Date | null; createdAt: Date } & Record<string, any>) {
  return { ...a, enviadoEn: a.enviadoEn?.toISOString() ?? null, createdAt: a.createdAt.toISOString() };
}
