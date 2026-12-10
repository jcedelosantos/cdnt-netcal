import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoriaVisibleTecnico, claveItem, listaEnTexto, proponerPreparacion } from '../lib/preparacion-obra';

test('preparación: kit base + kits por tipo de trabajo, sin repetir', () => {
  const items = proponerPreparacion({ tipos: ['canalizacion', 'tendido', 'ponchado', 'patcheo', 'equipos', 'certificacion', 'gabinete'] });
  const nombres = items.map((i) => i.nombre);
  assert.ok(nombres.includes('Probador portátil de CCTV'));
  assert.ok(nombres.includes('Ponchadora de impacto 110 con cuchilla de repuesto'));
  assert.ok(nombres.includes('Rotomartillo con brocas para concreto'));
  assert.ok(nombres.includes('Cable de consola y adaptador USB'));
  assert.equal(new Set(items.map(claveItem)).size, items.length, 'sin duplicados');
  assert.ok(!items.some((i) => i.categoria === 'material'));
});

test('preparación: materiales de la cotización sin las líneas de mano de obra, y extras por fibra/EMT', () => {
  const items = proponerPreparacion({
    tipos: ['tendido'],
    materiales: [
      { nombre: 'Cable UTP Cat6 Panduit', cantidad: 6, unidad: 'caja' },
      { nombre: 'Tubo EMT 3/4"', cantidad: 30 },
      { nombre: 'Patch cord fibra LC-LC', cantidad: 2 },
      { nombre: 'TENDIDO Y PONCHADO DE CABLE', cantidad: 54, unidad: 'punto' },
    ],
  });
  const mats = items.filter((i) => i.categoria === 'material');
  assert.deepEqual(mats.map((m) => m.nombre), ['Cable UTP Cat6 Panduit', 'Tubo EMT 3/4"', 'Patch cord fibra LC-LC']);
  assert.equal(mats[0].cantidad, 6);
  assert.equal(mats[0].unidad, 'caja');
  assert.ok(items.some((i) => i.nombre === 'Doblador de tubo EMT'));
  assert.ok(items.some((i) => i.nombre === 'Fusionadora de fibra'));
  assert.ok(!items.some((i) => i.nombre === 'Rotomartillo con brocas para concreto'), 'sin canalización no lleva rotomartillo');
});

test('preparación: los técnicos no ven materiales; el texto para WhatsApp los omite', () => {
  assert.equal(categoriaVisibleTecnico('material'), false);
  assert.equal(categoriaVisibleTecnico('herramienta'), true);
  const texto = listaEnTexto('Cariports', [
    { categoria: 'herramienta', nombre: 'Escalera', cantidad: 1, unidad: null, listo: true },
    { categoria: 'material', nombre: 'Cable UTP', cantidad: 6, unidad: 'caja', listo: false },
  ], false);
  assert.match(texto, /✅ Escalera/);
  assert.doesNotMatch(texto, /Cable UTP/);
});
