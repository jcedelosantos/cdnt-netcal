// Sin dependencias (se prueba en tests/cotizacion-numero.test.ts).
export function siguienteNumero(prefix: string, usados: (string | null)[]): string {
  let max = 0;
  for (const n of usados) {
    if (!n?.startsWith(prefix)) continue;
    const m = n.slice(prefix.length).match(/^(\d{1,4})$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}
