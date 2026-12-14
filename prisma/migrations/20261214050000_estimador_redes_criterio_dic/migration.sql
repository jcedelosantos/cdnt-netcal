-- Datos: estimador de redes con el criterio de diciembre 2026 (Cariports, Sherwin 2do nivel, ICG).
-- Costos sin ITBIS: Panduit de Cablecomm (cotización 00092697, 30 nov. 2026, a RD$63/USD), gabinete 12U abatible
-- y organizador 1U a costo promedio del usuario, canalización y ferretería RD$450 por punto (RD$530 con ITBIS).
-- Si ya existe un precio con el mismo nombre, se respeta el existente.
INSERT INTO "PrecioReferencia" ("id", "userId", "nombre", "categoria", "suplidor", "marca", "precio", "unidad", "fuente", "fecha", "notas", "createdAt", "updatedAt")
SELECT 'refrd2' || substr(md5(random()::text || v.nombre), 1, 19), t."userId", v.nombre, v.categoria, v.suplidor, v.marca, v.precio::double precision, v.unidad, 'cotizacion', NOW(),
       v.notas, NOW(), NOW()
FROM "EstimadorConfig" t
CROSS JOIN (VALUES
  ('Panduit cable UTP Cat6 NetKey CM gris caja 1000 pies (NUC6CR04IG)', 'Cable', 'Cablecomm', 'Panduit', 8944.11, 'caja', 'Cablecomm 00092697: US$141.97 a 63, sin ITBIS'),
  ('Panduit jack NetKey Cat6 (NK688MBU)', 'Cableado', 'Cablecomm', 'Panduit', 308.70, 'und', 'Cablecomm 00092697: US$4.90 a 63, sin ITBIS'),
  ('Panduit faceplate NetKey 2 puertos (NK2FIWY)', 'Cableado', 'Cablecomm', 'Panduit', 96.39, 'und', 'Cablecomm 00092697: US$1.53 a 63 (mismo precio que 1 puerto), sin ITBIS'),
  ('Panduit patch cord Cat6 0.5 pie (UTP28SP6INBU)', 'Cableado', 'Cablecomm', 'Panduit', 427.77, 'und', 'Cablecomm 00092697: US$6.79 a 63, sin ITBIS'),
  ('Panduit patch cord Cat6 7 pies (NK6PC7BUY)', 'Cableado', 'Cablecomm', 'Panduit', 400.68, 'und', 'Cablecomm 00092697: US$6.36 a 63, sin ITBIS'),
  ('Panduit patch panel modular 24 puertos (NKFP24Y)', 'Cableado', 'Cablecomm', 'Panduit', 2036.79, 'und', 'Cablecomm 00092697: US$32.33 a 63, sin ITBIS'),
  ('Organizador horizontal 1U (costo promedio)', 'Rack/Gabinete', NULL, NULL, 1500, 'und', 'Costo promedio del usuario, 2 dic. 2026'),
  ('Gabinete de pared 12U abatible (costo promedio)', 'Rack/Gabinete', NULL, NULL, 15000, 'und', 'Costo promedio del usuario, 2 dic. 2026 (Cariports: SZS 12U 600 mm)'),
  ('Canalización y ferretería por punto (promedio)', 'Canalización', 'Almacenes Unidos', NULL, 450, 'punto', 'RD$500-550 por punto con ITBIS; Cariports real ≈ 454 por punto')
) AS v(nombre, categoria, suplidor, marca, precio, unidad, notas)
WHERE t."area" = 'redes'
  AND NOT EXISTS (
    SELECT 1 FROM "PrecioReferencia" p WHERE p."userId" = t."userId" AND lower(p."nombre") = lower(v.nombre)
  );

-- Materiales nuevos o renombrados del estimador de redes y su precio de referencia
INSERT INTO "EstimadorMaterial" ("id", "configId", "materialNombre", "referenciaNombre", "incluir")
SELECT 'matrd2' || substr(md5(random()::text || v.material), 1, 19), t."id", v.material, v.referencia, true
FROM "EstimadorConfig" t
CROSS JOIN (VALUES
  ('Caja cable UTP Cat6 (1000 pies)',        'Panduit cable UTP Cat6 NetKey CM gris caja 1000 pies (NUC6CR04IG)'),
  ('Jack keystone Cat6',                     'Panduit jack NetKey Cat6 (NK688MBU)'),
  ('Faceplate 2 puertos',                    'Panduit faceplate NetKey 2 puertos (NK2FIWY)'),
  ('Patch cord Cat6 0.5 pie (gabinete)',     'Panduit patch cord Cat6 0.5 pie (UTP28SP6INBU)'),
  ('Patch cord Cat6 7 pies (equipo)',        'Panduit patch cord Cat6 7 pies (NK6PC7BUY)'),
  ('Patch panel modular 24 puertos',         'Panduit patch panel modular 24 puertos (NKFP24Y)'),
  ('Organizador de cables horizontal 1U',    'Organizador horizontal 1U (costo promedio)'),
  ('Canalización y ferretería por punto',    'Canalización y ferretería por punto (promedio)'),
  ('Switch 48 puertos',                      'Aruba ION 1930 48G 4SFP+ 370W JL686B'),
  ('Gabinete de pared 12U abatible',         'Gabinete de pared 12U abatible (costo promedio)')
) AS v(material, referencia)
WHERE t."area" = 'redes'
ON CONFLICT ("configId", "materialNombre") DO UPDATE SET "referenciaNombre" = EXCLUDED."referenciaNombre";

-- Mano de obra: RD$2,500 por punto (tendido y ponchado 2,000 + prueba y etiquetado 500) y RD$10,000 fijos
-- (montaje del gabinete 6,000 + reporte de pruebas 3,500 + traslado). Solo si sigue con los valores de octubre.
UPDATE "EstimadorConfig"
SET "manoObraPorCamara" = 2500, "costoFijo" = 10000, "updatedAt" = NOW()
WHERE "area" = 'redes' AND "manoObraPorCamara" = 2000 AND "costoFijo" = 5000;
