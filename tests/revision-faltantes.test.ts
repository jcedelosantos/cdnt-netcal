import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contarPuntos, revisarFaltantes } from '../lib/revision-faltantes';

const claves = (f: { clave: string }[]) => f.map((x) => x.clave).sort();

test('gabinete con NVR y router sin bandeja: avisa la bandeja', () => {
  const f = revisarFaltantes({
    materiales: [
      { nombre: 'Gabinete de pared 12U swing-out', cantidad: 1 },
      { nombre: 'Switch 24 puertos PoE', cantidad: 1 },
      { nombre: 'Patch panel 24 puertos Cat6', cantidad: 2 },
      { nombre: 'Organizador horizontal 1U', cantidad: 2 },
      { nombre: 'Patch cord Cat6 0.5 pie', cantidad: 24 },
      { nombre: 'NVR 16 canales', cantidad: 1 },
      { nombre: 'Disco duro 4TB surveillance', cantidad: 1 },
      { nombre: 'Router Mikrotik', cantidad: 1 },
      { nombre: 'Regleta para rack', cantidad: 1 },
    ],
  });
  const b = f.find((x) => x.clave === 'bandeja');
  assert.equal(b?.cantidad, 2);
  assert.deepEqual(claves(f), ['bandeja']);
});

test('bandeja portacables de canalización no cuenta como bandeja del gabinete', () => {
  const f = revisarFaltantes({
    materiales: [
      { nombre: 'Gabinete 12U', cantidad: 1 },
      { nombre: 'Bandeja portacables tipo malla', cantidad: 10 },
      { nombre: 'NVR 8 canales', cantidad: 1 },
    ],
  });
  assert.ok(f.some((x) => x.clave === 'bandeja'));
});

test('Cariports (líneas libres): 54 puntos por la línea de servicio; 2 patch panels por switch, organizadores y patch cords', () => {
  const materiales = [
    { nombre: 'TENDIDO Y PONCHADO DE CABLE', cantidad: 54, unidad: 'punto' },
    { nombre: 'Caja de cable UTP Cat6 Panduit', cantidad: 6, unidad: 'caja' },
    { nombre: 'Jack Cat6', cantidad: 54 },
    { nombre: 'Faceplate 2 puertos', cantidad: 27 },
    { nombre: 'Gabinete de pared 12U', cantidad: 1 },
    { nombre: 'Switch 48 puertos', cantidad: 2 },
    { nombre: 'Patch panel 24 puertos', cantidad: 3 },
    { nombre: 'Organizador horizontal 1U', cantidad: 2 },
    { nombre: 'Patch cord 1 pie', cantidad: 48 },
    { nombre: 'PDU 8 tomas', cantidad: 1 },
  ];
  assert.equal(contarPuntos([], materiales), 54);
  const f = revisarFaltantes({ materiales });
  assert.equal(f.find((x) => x.clave === 'patch-panel')?.cantidad, 1); // 2 switches = 4, hay 3
  assert.equal(f.find((x) => x.clave === 'organizador')?.cantidad, 2); // 4 paneles, hay 2
  assert.equal(f.find((x) => x.clave === 'patch-cord')?.cantidad, 6); // 54 puntos, hay 48
  assert.deepEqual(claves(f), ['organizador', 'patch-cord', 'patch-panel']);
});

test('cámaras sin NVR, jacks sin faceplate y puntos sin cable', () => {
  const f = revisarFaltantes({
    puntos: [{ tipo: 'datos', cantidad: 10 }],
    materiales: [{ nombre: 'Cámara IP domo 4MP', cantidad: 4 }, { nombre: 'Jack Cat6', cantidad: 10 }],
  });
  assert.deepEqual(claves(f), ['cable', 'faceplate', 'nvr', 'patch-panel']);
  assert.equal(f.find((x) => x.clave === 'faceplate')?.cantidad, 5);
});

test('cotización sin red (solo servicios u otros): no inventa avisos', () => {
  assert.deepEqual(revisarFaltantes({ materiales: [{ nombre: 'Configuración de firewall', cantidad: 1 }, { nombre: 'Licencia antivirus', cantidad: 5 }] }), []);
});
