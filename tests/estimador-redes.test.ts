import { test } from 'node:test';
import assert from 'node:assert/strict';
import { materialesRedes, switchesRedes } from '../lib/estimador';

const cant = (puntos: number, distancia: 'corta' | 'media' | 'larga' = 'media', gabinete: 'si' | 'no' = 'no') =>
  Object.fromEntries(materialesRedes({ puntos, distancia, gabinete }).map((m) => [m.nombre, m.cantidad]));

test('switches: 8 puertos hasta 7, uno de 24 hasta 24, bloques de 48 y el resto en uno de 24', () => {
  assert.deepEqual(switchesRedes(7), { s8: 1, s24: 0, s48: 0 });
  assert.deepEqual(switchesRedes(24), { s8: 0, s24: 1, s48: 0 });
  assert.deepEqual(switchesRedes(30), { s8: 0, s24: 0, s48: 1 });
  assert.deepEqual(switchesRedes(54), { s8: 0, s24: 1, s48: 1 });
  assert.deepEqual(switchesRedes(96), { s8: 0, s24: 0, s48: 2 });
});

test('diseño estándar: 2 patch panels por switch y un organizador por panel', () => {
  const c = cant(54, 'corta');
  assert.equal(c['Patch panel modular 24 puertos'], 4);
  assert.equal(c['Organizador de cables horizontal 1U'], 4);
  assert.equal(c['Switch 48 puertos'], 1);
  assert.equal(c['Switch 24 puertos'], 1);
  assert.equal(c['Gabinete de pared 12U abatible'], 1);
});

test('Cariports (54 puntos cortos): 4 cajas, faceplates dobles, patch 0.5 pie y canalización por punto', () => {
  const c = cant(54, 'corta');
  assert.equal(c['Caja cable UTP Cat6 (1000 pies)'], 4);
  assert.equal(c['Faceplate 2 puertos'], 27);
  assert.equal(c['Patch cord Cat6 0.5 pie (gabinete)'], 60);
  assert.equal(c['Patch cord Cat6 7 pies (equipo)'], 27);
  assert.equal(c['Canalización y ferretería por punto'], 54);
});

test('con gabinete existente no se incluye gabinete; pocos puntos: switch de 8 y un panel', () => {
  const c = cant(4, 'corta', 'si');
  assert.equal(c['Gabinete de pared 12U abatible'], undefined);
  assert.equal(c['Switch 8 puertos'], 1);
  assert.equal(c['Patch panel modular 24 puertos'], 1);
});
