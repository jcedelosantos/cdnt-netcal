import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elegirFicha, normalizarNombre } from '../lib/ficha-cliente';

test('normaliza mayúsculas, acentos y sufijos societarios', () => {
  assert.equal(normalizarNombre('CARIPORTS, S.R.L.'), 'cariports');
  assert.equal(normalizarNombre('Cariports SRL'), 'cariports');
  assert.equal(normalizarNombre('  Construcción  Pérez S.A. '), 'construccion perez');
});

test('elige la ficha solo si hay una que coincide', () => {
  const fichas = [{ id: 'a', nombre: 'Cariports SRL' }, { id: 'b', nombre: 'Club Naco' }];
  assert.equal(elegirFicha(fichas, 'CARIPORTS, S.R.L.')?.id, 'a');
  assert.equal(elegirFicha(fichas, 'Otro'), null);
  assert.equal(elegirFicha(fichas, ''), null);
  assert.equal(elegirFicha([...fichas, { id: 'c', nombre: 'cariports' }], 'Cariports'), null);
});
