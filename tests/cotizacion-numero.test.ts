import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siguienteNumero } from '../lib/cotizacion-numero';

const P = 'COT-2026-';

test('toma el mayor número, no la cantidad (2026-12-10: ICG y Reverse salieron COT-2026-012)', () => {
  const usados = ['COT-2026-006', 'COT-2026-007', 'COT-2026-008', 'COT-2026-009', 'COT-2026-010', 'COT-2026-012'];
  assert.equal(siguienteNumero(P, usados), 'COT-2026-013');
});

test('ignora números manuales con fecha (COT-AAAAMMDD) y nulos', () => {
  assert.equal(siguienteNumero(P, ['COT-20261130', 'COT-20261116-R1', null, 'COT-2026-004']), 'COT-2026-005');
});

test('primer número del año', () => {
  assert.equal(siguienteNumero(P, []), 'COT-2026-001');
});
