import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFINICIONES, materialesCctv, materialesWifi, entradaCctvSchema } from '../lib/estimador';

test('cámaras con cableado existente: solo equipos, sin cable, gabinete ni canalización', () => {
  const nombres = materialesCctv({ camaras: 8, distancia: 'media', instalacion: 'interior', cableado: 'existente' }).map((m) => m.nombre);
  assert.ok(nombres.includes('Cámara IP (PoE)'));
  assert.ok(nombres.includes('NVR (grabador de video en red)'));
  assert.ok(nombres.some((n) => /switch/i.test(n)));
  assert.ok(!nombres.some((n) => /cable utp|patch|jack|faceplate|EMT|gabinete|registro/i.test(n)), nombres.join(', '));
});

test('wifi con cableado existente: solo APs y switch', () => {
  const nombres = materialesWifi({ metros: 400, espacio: 'paredes', personas: '50', cableado: 'existente' }).map((m) => m.nombre);
  assert.deepEqual(nombres, ['Access point Wi-Fi 6', 'Switch PoE 8 puertos']);
});

test('sin el campo cableado se asume cableado nuevo (formulario anterior)', () => {
  const e = entradaCctvSchema.parse({ camaras: 4, distancia: 'corta', instalacion: 'interior' });
  assert.equal(e.cableado, 'nuevo');
  assert.ok(materialesCctv(e).some((m) => m.nombre.startsWith('Cable UTP')));
});

test('mano de obra reducida solo con cableado existente', () => {
  assert.equal(DEFINICIONES.cctv.factorManoObra!({ cableado: 'existente' }), 0.5);
  assert.equal(DEFINICIONES.cctv.factorManoObra!({ cableado: 'nuevo' }), 1);
  assert.equal(DEFINICIONES.wifi.factorManoObra!({ cableado: 'existente' }), 0.7);
});
