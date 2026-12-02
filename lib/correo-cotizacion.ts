/**
 * Envío de la cotización (y la propuesta) por correo, con los PDF adjuntos.
 *
 * Railway bloquea el SMTP saliente en el plan Hobby, así que se usa la API HTTP de Resend, igual que
 * cedanet.net (cdnt-web, lib/email.ts). Si no hay RESEND_API_KEY se intenta SMTP (SMTP_HOST...).
 *
 * Variables (Railway, servicio de NetPlanner):
 *   RESEND_API_KEY      la misma de cedanet.net (dominio cedanet.net ya verificado en Resend)
 *   COTIZACIONES_FROM   opcional; por defecto "Cedanet Solutions <cotizaciones@cedanet.net>"
 */
import nodemailer from 'nodemailer';

export type Adjunto = { nombre: string; contenido: Buffer };

export type Correo = {
  para: string[];
  cc: string[];
  responderA?: string;
  asunto: string;
  html: string;
  texto: string;
  adjuntos: Adjunto[];
};

export class CorreoError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

/** "a@x.com, b@y.com; c@z.com" -> lista validada (lanza si alguna no es un correo). */
export function listaCorreos(valor: unknown): string[] {
  if (typeof valor !== 'string') return [];
  const lista = valor.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  const malos = lista.filter((x) => !EMAIL_RE.test(x));
  if (malos.length > 0) throw new CorreoError(`Correo no válido: ${malos.join(', ')}`, 400);
  return Array.from(new Set(lista.map((x) => x.toLowerCase())));
}

export function correoConfigurado(): boolean {
  return !!process.env.RESEND_API_KEY?.trim() || !!(process.env.SMTP_HOST && process.env.SMTP_USER);
}

const remitente = () => process.env.COTIZACIONES_FROM?.trim() || 'Cedanet Solutions <cotizaciones@cedanet.net>';

/** Envía el correo; devuelve el id del proveedor (Resend) si lo hay. */
export async function enviarCorreo(c: Correo): Promise<string | null> {
  if (c.para.length === 0) throw new CorreoError('Falta el destinatario.', 400);
  const key = process.env.RESEND_API_KEY?.trim();
  if (key) {
    let res: Response;
    try {
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          from: remitente(),
          to: c.para,
          ...(c.cc.length ? { cc: c.cc } : {}),
          ...(c.responderA ? { reply_to: c.responderA } : {}),
          subject: c.asunto,
          html: c.html,
          text: c.texto,
          attachments: c.adjuntos.map((a) => ({ filename: a.nombre, content: a.contenido.toString('base64') })),
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e: any) {
      throw new CorreoError(`No se pudo conectar con Resend: ${e?.message ?? e}`);
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new CorreoError(`Resend respondió ${res.status}: ${body?.message ?? body?.error ?? 'error'}`);
    return typeof body?.id === 'string' ? body.id : null;
  }

  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    const t = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_PORT === '465',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    try {
      const info = await t.sendMail({
        from: remitente(),
        to: c.para.join(', '),
        cc: c.cc.length ? c.cc.join(', ') : undefined,
        replyTo: c.responderA,
        subject: c.asunto,
        html: c.html,
        text: c.texto,
        attachments: c.adjuntos.map((a) => ({ filename: a.nombre, content: a.contenido })),
      });
      return info?.messageId ?? null;
    } catch (e: any) {
      throw new CorreoError(`El servidor SMTP rechazó el correo: ${e?.message ?? e}`);
    }
  }

  throw new CorreoError('Falta configurar el correo de NetPlanner (variable RESEND_API_KEY en Railway).', 503);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** El mensaje que escribió el usuario, en HTML sencillo (párrafos y saltos de línea). */
export function mensajeHtml(mensaje: string, empresa?: { nombre?: string | null; telefono?: string | null; email?: string | null }) {
  const parrafos = mensaje.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const firma = [empresa?.nombre, empresa?.telefono ? `Tel. ${empresa.telefono}` : null, empresa?.email]
    .filter(Boolean).map((x) => esc(String(x))).join('<br>');
  return `<!DOCTYPE html><html><body style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222;max-width:640px">${parrafos}${firma ? `<p style="margin:18px 0 0;color:#555;font-size:13px">${firma}</p>` : ''}</body></html>`;
}
