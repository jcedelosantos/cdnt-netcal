-- Reportes de entrega: archivos aparte de las propuestas y envíos por correo de esos reportes.
ALTER TABLE "ProjectArchivo" ADD COLUMN "categoria" TEXT NOT NULL DEFAULT 'propuesta';
ALTER TABLE "EnvioCotizacion" ADD COLUMN "tipo" TEXT NOT NULL DEFAULT 'cotizacion';
