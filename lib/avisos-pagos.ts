import { prisma } from './prisma';
import { avisosDe, hoyRD } from './pagos';
import { sendEmail } from './email-service';

function esc(s: string) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

/**
 * Avisos de pagos recurrentes (corte y fecha límite). Crea una alerta por aviso
 * (sin repetir la misma clave) y manda un solo correo con los avisos nuevos del día.
 */
export async function generarAvisosPagos(userId: string, ahora = new Date()) {
  const hoy = hoyRD(ahora);
  const pagos = await prisma.pagoRecurrente.findMany({ where: { userId, activo: true } });
  const nuevos: { titulo: string; descripcion: string }[] = [];

  for (const p of pagos) {
    for (const a of avisosDe(p, hoy)) {
      const ya = await prisma.alert.findFirst({ where: { userId, tipo: 'pago_recurrente', referenceId: a.clave } });
      if (ya) continue;
      await prisma.alert.create({
        data: {
          userId, tipo: 'pago_recurrente', titulo: a.titulo, descripcion: a.descripcion,
          severidad: a.severidad, referenceId: a.clave, referenceType: 'pago_recurrente',
        },
      });
      nuevos.push(a);
    }
  }

  let correo = false;
  if (nuevos.length) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (user?.email) {
      const filas = nuevos.map(n => `<li style="margin:0 0 10px"><strong>${esc(n.titulo)}</strong><br>${esc(n.descripcion)}</li>`).join('');
      const html = `<!DOCTYPE html><html><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#222;max-width:560px;margin:0 auto;padding:16px">
<h2 style="margin:0 0 12px">Pagos y cortes próximos</h2><ul style="padding-left:18px">${filas}</ul>
<p style="color:#666;font-size:13px">Cuando pagues, márcalo en NetPlanner &gt; Mi semana &gt; Pagos.</p></body></html>`;
      const asunto = nuevos.length === 1 ? nuevos[0].titulo : `${nuevos.length} pagos y cortes próximos`;
      correo = await sendEmail(user.email, asunto, html, userId);
    }
  }
  return { avisos: nuevos.length, correo };
}
