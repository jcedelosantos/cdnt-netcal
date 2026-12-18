import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cambiosVsPlan, conflictos, leerImportacion, planDe, sugerirEtiqueta, validarPuerto, validarRack, etiquetaCorta, posicionSwitch, aCsv, ocupacion,
} from '../lib/mapa-puertos';

const base = {
  etiqueta: 'PPA-O01-05', oficina: 'O-01', oficinaNombre: 'Dir. Comercial', ubicacion: 'Escritorio', tipo: 'data',
  panel: 'PPA', puertoPanel: 5, switchNombre: 'SW1', puertoSwitch: 9, colorCord: 'Blanco', estado: 'por_hacer', nota: null,
};

test('etiqueta sugerida = panel + oficina + puerto', () => {
  assert.equal(sugerirEtiqueta({ panel: 'PPB', oficina: 'O-14', puertoPanel: 7, etiqueta: 'x' }), 'PPB-O14-07');
  assert.equal(sugerirEtiqueta({ panel: null, oficina: 'O-14', puertoPanel: 7, etiqueta: 'x' }), 'x');
});

test('pasar de por hacer a patcheado es avance, no cambio', () => {
  const p = { ...base, plan: planDe(base) };
  assert.deepEqual(cambiosVsPlan({ ...p, estado: 'patcheado' }), []);
  const c = cambiosVsPlan({ ...p, estado: 'patcheado', puertoPanel: 7, etiqueta: 'PPA-O01-07' });
  assert.deepEqual(c.map((x) => x.campo).sort(), ['Etiqueta', 'Puerto panel']);
  assert.equal(c.find((x) => x.campo === 'Puerto panel')!.antes, '5');
  // sin patch -> patcheado sí es cambio (se usó un puerto que no estaba planificado)
  const sp = { ...base, estado: 'sin_patch' };
  assert.equal(cambiosVsPlan({ ...sp, plan: planDe(sp), estado: 'patcheado' }).length, 1);
});

test('choques en el mismo puerto del panel o del switch', () => {
  const ps = [
    { id: 'a', etiqueta: 'A', panel: 'PPA', puertoPanel: 1, switchNombre: 'SW1', puertoSwitch: 1, estado: 'patcheado' },
    { id: 'b', etiqueta: 'B', panel: 'PPA', puertoPanel: 1, switchNombre: 'SW1', puertoSwitch: 3, estado: 'patcheado' },
    { id: 'c', etiqueta: 'C', panel: 'PPB', puertoPanel: 1, switchNombre: 'SW1', puertoSwitch: 3, estado: 'sin_patch' },
  ];
  const r = conflictos(ps);
  assert.deepEqual([...r.keys()].sort(), ['a', 'b']);
});

test('validar: puertos fuera de rango y nombres en mayúscula', () => {
  assert.ok('error' in validarPuerto({ etiqueta: 'x', puertoPanel: 0 }));
  assert.ok('error' in validarPuerto({ etiqueta: '' }));
  const v = validarPuerto({ etiqueta: 'x', panel: 'ppa', estado: 'raro' });
  assert.ok(!('error' in v) && v.datos.panel === 'PPA' && v.datos.estado === 'por_hacer');
  const parcial = validarPuerto({ estado: 'patcheado' }, true);
  assert.ok(!('error' in parcial) && Object.keys(parcial.datos).join() === 'estado');
});

test('rack: no repite nombres', () => {
  assert.ok('error' in validarRack([{ tipo: 'panel', nombre: 'PPA' }, { tipo: 'panel', nombre: 'ppa' }]));
  const r = validarRack([{ tipo: 'panel', nombre: 'ppa' }, { tipo: 'switch', nombre: 'sw1' }, { tipo: 'otro', nombre: 'Firewall' }]);
  assert.ok(!('error' in r));
  if (!('error' in r)) assert.deepEqual(r.rack.map((f) => [f.nombre, f.puertos]), [['PPA', 24], ['SW1', 48], ['Firewall', 0]]);
});

test('importar CSV (ida y vuelta) y JSON con rack', () => {
  const csv = aCsv([base as any, { ...base, etiqueta: 'PPB-O01-05', panel: 'PPB', puertoSwitch: 10, colorCord: 'Negro', nota: 'respaldo, "doble"' } as any]);
  const r = leerImportacion(csv);
  assert.ok(!('error' in r));
  if (!('error' in r)) {
    assert.equal(r.puertos.length, 2);
    assert.equal(r.puertos[1].nota, 'respaldo, "doble"');
    assert.equal(r.puertos[1].puertoSwitch, 10);
  }
  const j = leerImportacion(JSON.stringify({ rack: [{ tipo: 'panel', nombre: 'PPA' }], puertos: [{ et: 'X', pp: 'ppa', puertoPanel: '3', cord: 'blanco' }] }));
  assert.ok(!('error' in j));
  if (!('error' in j)) { assert.equal(j.rack?.[0].nombre, 'PPA'); assert.equal(j.puertos[0].panel, 'PPA'); assert.equal(j.puertos[0].colorCord, 'Blanco'); }
  assert.ok('error' in leerImportacion('a,b\n1,2'));
});

test('rack: texto corto, posición en el switch y ocupación', () => {
  assert.equal(etiquetaCorta({ etiqueta: 'PPA-AP01-24', panel: 'PPA', oficina: 'O-01' }), 'AP01');
  assert.equal(etiquetaCorta({ etiqueta: 'CAM-01', panel: null, oficina: 'PAS' }), 'PAS');
  assert.deepEqual(posicionSwitch(1), { col: 0, fila: 0 });
  assert.deepEqual(posicionSwitch(10), { col: 4, fila: 1 });
  const o = ocupacion([{ ...base, estado: 'sin_patch' }]);
  assert.equal(o.panel.size, 1); assert.equal(o.sw.size, 0);
});
