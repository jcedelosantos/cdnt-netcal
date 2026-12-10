-- Preparación antes de salir a la obra (herramientas y materiales a llevar). Solo agrega una tabla.
-- CreateTable
CREATE TABLE "ObraPreparacion" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "categoria" TEXT NOT NULL DEFAULT 'herramienta',
    "nombre" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL DEFAULT 1,
    "unidad" TEXT,
    "nota" TEXT,
    "listo" BOOLEAN NOT NULL DEFAULT false,
    "listoPor" TEXT,
    "listoAt" TIMESTAMP(3),
    "orden" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ObraPreparacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ObraPreparacion_projectId_idx" ON "ObraPreparacion"("projectId");

-- AddForeignKey
ALTER TABLE "ObraPreparacion" ADD CONSTRAINT "ObraPreparacion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
