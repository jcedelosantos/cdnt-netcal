-- Pagos recurrentes (tarjetas, DGII, TSS) con aviso por correo.
CREATE TABLE "PagoRecurrente" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'tarjeta',
    "diaPago" INTEGER NOT NULL,
    "diaCorte" INTEGER,
    "avisarDias" INTEGER NOT NULL DEFAULT 3,
    "nota" TEXT,
    "ultimoPagado" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PagoRecurrente_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PagoRecurrente_userId_idx" ON "PagoRecurrente"("userId");
