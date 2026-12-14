import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoPagoProyecto, lineasCotizacion, totalesProyecto } from '../lib/cotizacion-lineas';

// Proyecto Cartisa (líneas libres): 3 × 4,237.29, descuento 46.6667%, ITBIS 18%. La factura
// E310000000010 salió por RD$ 8,000.00; la lista mostraba 15,000.01 porque ignoraba el descuento.
const cartisa = {
  materiales: [{ nombre: 'Servicio', cantidad: 3, precioUnit: 4237.29 }],
  margenGanancia: 0,
  itbis: 18,
  descuentoPct: 46.6667,
};

test('Cartisa: el total aplica el descuento antes del ITBIS y da 8,000.00', () => {
  const t = totalesProyecto(cartisa);
  assert.equal(t.subtotalCents, 1271187);
  assert.equal(t.descuentoCents, 593221);
  assert.equal(t.baseCents, 677966);
  assert.equal(t.itbisCents, 122034);
  assert.equal(t.totalCents, 800000);
});

test('el total de la lista es el mismo que el de la cotización/factura', () => {
  assert.equal(totalesProyecto(cartisa).totalCents, lineasCotizacion(cartisa.materiales, cartisa).totalCents);
});

test('Cartisa pagado con 8,000.00 queda "pagado", no "parcial"', () => {
  const { totalCents } = totalesProyecto(cartisa);
  assert.equal(estadoPagoProyecto(totalCents, [{ monto: 8000 }]), 'pagado');
  assert.equal(estadoPagoProyecto(totalCents, [{ monto: 5000 }, { monto: 3000 }]), 'pagado');
  assert.equal(estadoPagoProyecto(totalCents, [{ monto: 4000 }]), 'parcial');
  assert.equal(estadoPagoProyecto(totalCents, []), 'pendiente');
});

test('sin descuento el total no cambia (margen + servicios + ITBIS por línea)', () => {
  const t = totalesProyecto({
    materiales: [{ nombre: 'Cable', cantidad: 2, precioUnit: 100 }],
    margenGanancia: 10,
    costoManoObra: 50,
    itbis: 18,
  });
  // 2 × 110 = 220 + 50 = 270; ITBIS 39.60 + 9.00 = 48.60
  assert.equal(t.totalCents, 31860);
});

test('los pagos se comparan en centavos (sin errores de coma flotante)', () => {
  assert.equal(estadoPagoProyecto(30, [{ monto: 0.1 }, { monto: 0.2 }]), 'pagado');
});

import { anticiposDe } from '../lib/integ-facturacion';
test('los pagos del proyecto van a INTEG como anticipos en centavos', () => {
  const a = anticiposDe([
    { concepto: 'Anticipo 60%', monto: 307638.79, fecha: new Date('2026-12-08T12:00:00Z') },
    { concepto: '', monto: 0, fecha: '2026-12-09' },
  ]);
  assert.deepEqual(a, [{ date: '2026-12-08T12:00:00.000Z', amountCents: 30763879, concept: 'Anticipo 60%' }]);
});
