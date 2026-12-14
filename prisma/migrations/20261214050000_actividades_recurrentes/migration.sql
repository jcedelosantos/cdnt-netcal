-- Mi semana: actividades que se repiten cada semana.
ALTER TABLE "Actividad" ADD COLUMN "recurrenteId" TEXT;
ALTER TABLE "Actividad" ADD COLUMN "oculta" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Actividad_recurrenteId_semana_key" ON "Actividad"("recurrenteId", "semana");

CREATE TABLE "ActividadRecurrente" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lista" TEXT NOT NULL DEFAULT 'laboral',
    "texto" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "dia" INTEGER,
    "prioridad" BOOLEAN NOT NULL DEFAULT false,
    "nota" TEXT,
    "desde" TEXT NOT NULL,
    "hasta" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActividadRecurrente_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ActividadRecurrente_userId_lista_idx" ON "ActividadRecurrente"("userId", "lista");
