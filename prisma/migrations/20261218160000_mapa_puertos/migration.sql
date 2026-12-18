-- Mapa de puertos (patcheo) por proyecto: interruptor por usuario (apagado), filas del rack y una tabla nueva. Solo agrega.
ALTER TABLE "User" ADD COLUMN "mapaPuertos" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Project" ADD COLUMN "mapaRack" JSONB;

-- CreateTable
CREATE TABLE "ObraPuerto" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "etiqueta" TEXT NOT NULL,
    "oficina" TEXT,
    "oficinaNombre" TEXT,
    "ubicacion" TEXT,
    "tipo" TEXT NOT NULL DEFAULT 'data',
    "panel" TEXT,
    "puertoPanel" INTEGER,
    "switchNombre" TEXT,
    "puertoSwitch" INTEGER,
    "colorCord" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'por_hacer',
    "nota" TEXT,
    "plan" JSONB,
    "actualizadoPor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ObraPuerto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ObraPuerto_projectId_idx" ON "ObraPuerto"("projectId");

-- AddForeignKey
ALTER TABLE "ObraPuerto" ADD CONSTRAINT "ObraPuerto_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
