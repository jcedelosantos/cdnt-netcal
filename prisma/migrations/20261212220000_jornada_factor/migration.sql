-- Ajuste de la tarifa por ocasión en la jornada (ej. ×1.5 fuera de la ciudad / jornada extendida). Solo agrega columnas.
ALTER TABLE "Jornada" ADD COLUMN "factor" DOUBLE PRECISION NOT NULL DEFAULT 1,
ADD COLUMN "factorMotivo" TEXT;
