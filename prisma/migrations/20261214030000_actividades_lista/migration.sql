-- Mi semana: listas separadas (laboral, personal). Las existentes quedan en laboral.
ALTER TABLE "Actividad" ADD COLUMN "lista" TEXT NOT NULL DEFAULT 'laboral';
CREATE INDEX "Actividad_userId_lista_semana_idx" ON "Actividad"("userId", "lista", "semana");
