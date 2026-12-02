-- Propuestas completas desde NetPlanner: descuento antes del ITBIS, cotización de líneas libres e
-- historial de envíos por correo.
ALTER TABLE "Project" ADD COLUMN "descuentoPct" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "Project" ADD COLUMN "descuentoConcepto" TEXT;
ALTER TABLE "Project" ADD COLUMN "soloLineas" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "EnvioCotizacion" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "enviadoPor" TEXT NOT NULL,
    "para" TEXT NOT NULL,
    "cc" TEXT,
    "asunto" TEXT NOT NULL,
    "mensaje" TEXT,
    "adjuntos" TEXT NOT NULL,
    "numeroCotizacion" TEXT,
    "totalCents" INTEGER,
    "estado" TEXT NOT NULL,
    "error" TEXT,
    "proveedorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EnvioCotizacion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EnvioCotizacion_projectId_idx" ON "EnvioCotizacion"("projectId");

ALTER TABLE "EnvioCotizacion" ADD CONSTRAINT "EnvioCotizacion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
