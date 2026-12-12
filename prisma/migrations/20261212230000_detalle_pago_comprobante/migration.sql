-- Pago por técnico: fecha y comprobante (foto o PDF).
ALTER TABLE "DetallePago" ADD COLUMN "fechaPago" TIMESTAMP(3),
ADD COLUMN "comprobante" BYTEA,
ADD COLUMN "comprobanteTipo" TEXT,
ADD COLUMN "comprobanteNombre" TEXT;
