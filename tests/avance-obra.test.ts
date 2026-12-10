import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoTrasAvance, normalizarTelefono, pinValido, porcentajeAvance, proponerTareas } from '../lib/avance-obra';

test('cotización calculada: tareas con la cantidad de puntos', () => {
  const t = proponerTareas({
    puntos: [{ tipo: 'datos', cantidad: 20 }, { tipo: 'datos_voz', cantidad: 4 }],
    materiales: [
      { categoria: 'Canalización', nombre: 'Tubo EMT 3/4"', cantidad: 30 },
      { categoria: 'Gabinete/Rack', nombre: 'Gabinete de pared 12U', cantidad: 1 },
      { categoria: 'Gabinete/Rack', nombre: 'Organizador horizontal 1U', cantidad: 2 },
      { categoria: 'Cableado Estructurado', nombre: 'Patch Panel 24 puertos Cat6', cantidad: 2 },
    ],
  });
  const ponchado = t.find((x) => x.tipo === 'ponchado')!;
  assert.equal(ponchado.cantidadTotal, 28);
  assert.equal(ponchado.unidad, 'puntos');
  assert.ok(t.some((x) => x.tipo === 'canalizacion'));
  assert.equal(t.find((x) => x.nombre === 'Montaje de gabinete')?.cantidadTotal, 1);
  assert.equal(t.find((x) => x.nombre.startsWith('Montaje de patch'))?.cantidadTotal, 4);
  assert.equal(t.at(-1)?.tipo, 'limpieza');
});

test('líneas libres: usa los jacks como puntos y detecta equipos', () => {
  const t = proponerTareas({
    materiales: [
      { nombre: 'Caja cable UTP Cat6 Panduit', cantidad: 3 },
      { nombre: 'Jack Cat6', cantidad: 36 },
      { nombre: 'Access Point Aruba Instant On', cantidad: 4 },
      { nombre: 'Switch 24 puertos PoE', cantidad: 1 },
      { nombre: 'Tomacorriente dedicado para gabinete', cantidad: 1 },
    ],
  });
  assert.equal(t.find((x) => x.tipo === 'tendido')?.cantidadTotal, 36);
  assert.equal(t.find((x) => x.nombre === 'Instalación de access points')?.cantidadTotal, 4);
  assert.ok(t.some((x) => x.tipo === 'electricidad'));
});

test('Cariports: las líneas de mano de obra son el checklist (sin leer descripciones)', () => {
  const t = proponerTareas({
    materiales: [
      { nombre: 'CABLE UTP CAT6 CM, CAJA 305 M', descripcion: 'Para los 54 cables.', cantidad: 9, unidad: 'caja' },
      { nombre: 'JACK CAT6 KEYSTONE', cantidad: 48, unidad: 'und' },
      { nombre: 'CONECTOR RJ45 CAT6', descripcion: 'En cámaras, repetidor y puerta.', cantidad: 50, unidad: 'und' },
      { nombre: 'COUPLER CAT6 KEYSTONE', descripcion: 'Para el patch panel modular.', cantidad: 56, unidad: 'und' },
      { nombre: 'PATCH CORD CAT6 1 PIE', descripcion: 'Del patch panel al switch.', cantidad: 54, unidad: 'und' },
      { nombre: 'GABINETE DE PARED 12U ABATIBLE', cantidad: 1, unidad: 'und' },
      { nombre: 'PATCH PANEL MODULAR CAT6 24 PUERTOS', cantidad: 3, unidad: 'und' },
      { nombre: 'SWITCH POE 48 PUERTOS FORTINET', descripcion: 'Alimenta cámaras.', cantidad: 1, unidad: 'und' },
      { nombre: 'TENDIDO Y PONCHADO DE CABLE', descripcion: '45 datos, 8 cámaras y 1 repetidor.', cantidad: 54, unidad: 'punto' },
      { nombre: 'INSTALACIÓN DE CANALIZACIÓN', cantidad: 1, unidad: 'global' },
      { nombre: 'REUBICACIÓN DE TOMACORRIENTE Y DATA', cantidad: 3, unidad: 'oficina' },
      { nombre: 'MONTAJE DEL GABINETE', cantidad: 1, unidad: 'global' },
      { nombre: 'PRUEBA DE CADA PUNTO DE RED', cantidad: 54, unidad: 'punto' },
      { nombre: 'ETIQUETADO ANSI/TIA-606', cantidad: 54, unidad: 'punto' },
      { nombre: 'REPORTE DE PRUEBAS EN PDF', cantidad: 1, unidad: 'global' },
    ],
  });
  const por = (n: string) => t.find((x) => x.nombre === n);
  assert.equal(por('Tendido de cable')?.cantidadTotal, 54);
  assert.equal(por('Tendido de cable')?.unidad, 'puntos');
  assert.equal(por('Ponchado (tomas y patch panel)')?.cantidadTotal, 54);
  assert.equal(por('Instalación de canalización')?.cantidadTotal, 1);
  assert.equal(por('Reubicación de tomacorriente y data')?.cantidadTotal, 3);
  assert.equal(por('Reubicación de tomacorriente y data')?.unidad, 'oficina');
  assert.equal(por('Reubicación de tomacorriente y data')?.tipo, 'electricidad');
  assert.equal(por('Montaje del gabinete')?.tipo, 'gabinete');
  assert.equal(por('Montaje y configuración de switches')?.cantidadTotal, 1);
  assert.equal(por('Patcheo en el gabinete')?.cantidadTotal, 54);
  assert.ok(!t.some((x) => /camara/i.test(x.nombre)));
  assert.equal(t.at(-1)?.tipo, 'limpieza');
});

test('porcentaje: completadas cuentan 100 % y parciales por cantidad', () => {
  assert.equal(porcentajeAvance([]), 0);
  assert.equal(
    porcentajeAvance([
      { cantidadTotal: 1, cantidadHecha: 0, estado: 'completada' },
      { cantidadTotal: 48, cantidadHecha: 24, estado: 'en_progreso' },
    ]),
    75,
  );
});

test('estado tras avance', () => {
  assert.equal(estadoTrasAvance({ cantidadTotal: 10 }, 10, false), 'completada');
  assert.equal(estadoTrasAvance({ cantidadTotal: 10 }, 3, false), 'en_progreso');
  assert.equal(estadoTrasAvance({ cantidadTotal: 1 }, 0, true), 'completada');
});

test('teléfono y PIN', () => {
  assert.equal(normalizarTelefono('(809) 627-9180'), '8096279180');
  assert.equal(normalizarTelefono('+1 829 555 1234'), '8295551234');
  assert.equal(normalizarTelefono('555-1234'), null);
  assert.ok(pinValido('1234'));
  assert.ok(!pinValido('12a4'));
  assert.ok(!pinValido('123'));
});
