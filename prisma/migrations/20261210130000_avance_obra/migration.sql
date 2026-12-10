-- Avance de obra: checklist por proyecto (zonas, tareas, registros) y acceso de técnicos con teléfono + PIN.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "avanceObra" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Tecnico" ADD COLUMN     "accesoApp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pinBloqueadoHasta" TIMESTAMP(3),
ADD COLUMN     "pinHash" TEXT,
ADD COLUMN     "pinIntentos" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "telefonoAcceso" TEXT;

-- CreateTable
CREATE TABLE "ObraZona" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ObraZona_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObraTarea" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "zonaId" TEXT,
    "tipo" TEXT NOT NULL DEFAULT 'otro',
    "nombre" TEXT NOT NULL,
    "unidad" TEXT,
    "cantidadTotal" INTEGER NOT NULL DEFAULT 1,
    "cantidadHecha" INTEGER NOT NULL DEFAULT 0,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "notaRevision" TEXT,
    "tecnicoId" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ObraTarea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObraAvance" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "tareaId" TEXT NOT NULL,
    "tecnicoId" TEXT,
    "autor" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 0,
    "estado" TEXT NOT NULL,
    "nota" TEXT,
    "foto" BYTEA,
    "fotoTipo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ObraAvance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ObraZona_projectId_idx" ON "ObraZona"("projectId");

-- CreateIndex
CREATE INDEX "ObraTarea_projectId_idx" ON "ObraTarea"("projectId");

-- CreateIndex
CREATE INDEX "ObraTarea_zonaId_idx" ON "ObraTarea"("zonaId");

-- CreateIndex
CREATE INDEX "ObraAvance_projectId_createdAt_idx" ON "ObraAvance"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "ObraAvance_tareaId_idx" ON "ObraAvance"("tareaId");

-- CreateIndex
CREATE INDEX "Tecnico_telefonoAcceso_idx" ON "Tecnico"("telefonoAcceso");

-- AddForeignKey
ALTER TABLE "ObraZona" ADD CONSTRAINT "ObraZona_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObraTarea" ADD CONSTRAINT "ObraTarea_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObraTarea" ADD CONSTRAINT "ObraTarea_zonaId_fkey" FOREIGN KEY ("zonaId") REFERENCES "ObraZona"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObraTarea" ADD CONSTRAINT "ObraTarea_tecnicoId_fkey" FOREIGN KEY ("tecnicoId") REFERENCES "Tecnico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObraAvance" ADD CONSTRAINT "ObraAvance_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObraAvance" ADD CONSTRAINT "ObraAvance_tareaId_fkey" FOREIGN KEY ("tareaId") REFERENCES "ObraTarea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObraAvance" ADD CONSTRAINT "ObraAvance_tecnicoId_fkey" FOREIGN KEY ("tecnicoId") REFERENCES "Tecnico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

