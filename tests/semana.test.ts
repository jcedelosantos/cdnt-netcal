import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaPara, esLista, recurrenteAplica, lunesDe, sumarSemanas, etiquetaSemana, esSemana, diaDeHoy, ordenarActividades } from '../lib/semana';

test('lunes de la semana: domingo pertenece a la semana que empezó el lunes anterior', () => {
  assert.equal(lunesDe(new Date(2026, 11, 14, 9)), '2026-12-14'); // lunes
  assert.equal(lunesDe(new Date(2026, 11, 20, 23)), '2026-12-14'); // domingo
  assert.equal(lunesDe(new Date(2026, 11, 13, 21)), '2026-12-07'); // domingo anterior
});

test('sumar semanas cruza meses y años', () => {
  assert.equal(sumarSemanas('2026-12-28', 1), '2027-01-04');
  assert.equal(sumarSemanas('2026-12-14', -1), '2026-12-07');
});

test('etiqueta de semana en español', () => {
  assert.equal(etiquetaSemana('2026-12-14'), '14 al 20 de diciembre');
  assert.equal(etiquetaSemana('2026-12-28'), '28 de diciembre al 3 de enero');
});

test('solo acepta lunes válidos como semana', () => {
  assert.ok(esSemana('2026-12-14'));
  assert.ok(!esSemana('2026-12-15'));
  assert.ok(!esSemana('2026-13-01'));
  assert.ok(!esSemana('hoy'));
});

test('día de hoy: lunes 0, domingo 6', () => {
  assert.equal(diaDeHoy(new Date(2026, 11, 14)), 0);
  assert.equal(diaDeHoy(new Date(2026, 11, 20)), 6);
});

test('orden: pendientes primero, prioridad, día, sin día al final', () => {
  const t = '2026-12-14T00:00:00Z';
  const l = ordenarActividades([
    { id: 'hecha', hecha: true, prioridad: true, dia: 0, orden: 0, createdAt: t },
    { id: 'sinDia', hecha: false, prioridad: false, dia: null, orden: 0, createdAt: t },
    { id: 'miercoles', hecha: false, prioridad: false, dia: 2, orden: 0, createdAt: t },
    { id: 'urgente', hecha: false, prioridad: true, dia: 4, orden: 0, createdAt: t },
  ]);
  assert.deepEqual(l.map(x => x.id), ['urgente', 'miercoles', 'sinDia', 'hecha']);
});

test('listas: cada una con sus áreas', () => {
  assert.ok(esLista('laboral') && esLista('personal') && !esLista('otra'));
  assert.equal(areaPara('personal', 'salud'), 'salud');
  assert.equal(areaPara('personal', 'clientes'), 'familia');
  assert.equal(areaPara('laboral', undefined), 'clientes');
});

test('recurrente: desde incluida, hasta excluida', () => {
  const r = { desde: '2026-12-14', hasta: null };
  assert.ok(recurrenteAplica(r, '2026-12-14') && recurrenteAplica(r, '2027-03-01'));
  assert.ok(!recurrenteAplica(r, '2026-12-07'));
  assert.ok(!recurrenteAplica({ desde: '2026-12-14', hasta: '2026-12-28' }, '2026-12-28'));
  assert.ok(recurrenteAplica({ desde: '2026-12-14', hasta: '2026-12-28' }, '2026-12-21'));
});
