-- Lista semanal de actividades (sección "Semana").
CREATE TABLE "Actividad" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "semana" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "area" TEXT NOT NULL DEFAULT 'clientes',
    "dia" INTEGER,
    "prioridad" BOOLEAN NOT NULL DEFAULT false,
    "nota" TEXT,
    "hecha" BOOLEAN NOT NULL DEFAULT false,
    "hechaEn" TIMESTAMP(3),
    "orden" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Actividad_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Actividad_userId_semana_idx" ON "Actividad"("userId", "semana");
