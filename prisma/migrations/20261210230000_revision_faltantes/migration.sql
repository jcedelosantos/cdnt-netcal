-- Revisión de faltantes en la cotización: interruptor por usuario (apagado) y avisos descartados por proyecto. Solo agrega columnas.
ALTER TABLE "User" ADD COLUMN "revisionFaltantes" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Project" ADD COLUMN "faltantesDescartados" TEXT[] DEFAULT ARRAY[]::TEXT[];
