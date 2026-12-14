import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hoyRD, fechaEn, ultimoPagadoInicial, proximoPago, proximoCorte, avisosDe, sumarMes } from '../lib/pagos';

test('hoy en RD: 1:30 a.m. UTC sigue siendo el día anterior', () => {
  assert.equal(hoyRD(new Date('2026-12-14T01:30:00Z')), '2026-12-13');
  assert.equal(hoyRD(new Date('2026-12-14T09:17:00Z')), '2026-12-14');
});

test('día 31 en febrero cae el 28; sumar mes cruza el año', () => {
  assert.equal(fechaEn('2027-02', 31), '2027-02-28');
  assert.equal(sumarMes('2026-12', 1), '2027-01');
});

test('al crear: si el día ya pasó, el primer pago es el mes que viene', () => {
  assert.equal(ultimoPagadoInicial(10, '2026-12-14'), '2026-12'); // APAP paga el 10: próximo enero
  assert.equal(ultimoPagadoInicial(24, '2026-12-14'), '2026-11'); // Banreservas el 24: este mes
});

test('próximo pago: pronto, vencido y ok', () => {
  const base = { diaCorte: null, avisarDias: 3 };
  assert.deepEqual(proximoPago({ ...base, diaPago: 15, ultimoPagado: '2026-11' }, '2026-12-13'),
    { periodo: '2026-12', fecha: '2026-12-15', dias: 2, estado: 'pronto' });
  assert.equal(proximoPago({ ...base, diaPago: 10, ultimoPagado: '2026-11' }, '2026-12-14').estado, 'vencido');
  assert.equal(proximoPago({ ...base, diaPago: 10, ultimoPagado: '2026-12' }, '2026-12-14').fecha, '2027-01-10');
});

test('corte: hoy cuenta; si ya pasó, el mes que viene', () => {
  assert.equal(proximoCorte(19, '2026-12-19').dias, 0);
  assert.equal(proximoCorte(2, '2026-12-14').fecha, '2027-01-02');
});

test('avisos: pago 3 días antes y corte, con claves únicas', () => {
  const a = avisosDe({ id: 'apap', nombre: 'APAP', diaPago: 10, diaCorte: 19, avisarDias: 3, ultimoPagado: '2026-12' }, '2026-12-17');
  assert.deepEqual(a.map(x => x.clave), ['corte:apap:2026-12']);
  const b = avisosDe({ id: 'apap', nombre: 'APAP', diaPago: 10, diaCorte: 19, avisarDias: 3, ultimoPagado: '2026-12' }, '2027-01-08');
  assert.deepEqual(b.map(x => x.clave), ['pago:apap:2027-01']);
  assert.match(b[0].titulo, /en 2 días/);
});
