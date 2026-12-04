-- Propuestas vinculadas al proyecto: PDF subidos a mano y adjuntos de cada envío por correo.
CREATE TABLE "ProjectArchivo" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "contenido" BYTEA NOT NULL,
    "nota" TEXT,
    "enviadoEn" TIMESTAMP(3),
    "envioId" TEXT,
    "subidoPor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProjectArchivo_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProjectArchivo_projectId_idx" ON "ProjectArchivo"("projectId");
CREATE INDEX "ProjectArchivo_envioId_idx" ON "ProjectArchivo"("envioId");

ALTER TABLE "ProjectArchivo" ADD CONSTRAINT "ProjectArchivo_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectArchivo" ADD CONSTRAINT "ProjectArchivo_envioId_fkey" FOREIGN KEY ("envioId") REFERENCES "EnvioCotizacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
