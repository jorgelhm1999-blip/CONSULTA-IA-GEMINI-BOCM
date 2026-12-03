import { cacheGet, cacheSet, digest } from '../lib/bocm-cache.js';

const EMAIL = /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/;

async function notify(email, env) {
  const { default: nodemailer } = await import('nodemailer');
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user: env.BOCM_MAIL_FROM, pass: env.GOOGLE_APP_PASSWORD.replace(/\s/g, '') }
  });
  await transport.sendMail({
    from: env.BOCM_MAIL_FROM, to: env.BOCM_SIGNUP_NOTIFY_TO || env.BOCM_MAIL_FROM,
    subject: 'Bocmi: nueva solicitud de alta',
    text: `Han solicitado recibir el informe diario de Bocmi:\n\n${email}\n\nRevisa la solicitud y, si procede, añade esa dirección a BOCM_MAIL_TO en GitHub Secrets.\n`
  });
}

export function createSubscribeHandler({ env = process.env, send = notify, get = cacheGet, set = cacheSet } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const enabled = !!(env.BOCM_MAIL_FROM && env.GOOGLE_APP_PASSWORD);
    if (req.method === 'GET') return res.status(200).json({ enabled });
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' });
    if (!enabled) return res.status(503).json({ error: 'Las solicitudes de alta no están disponibles.' });
    const origin = req.headers.origin;
    const host = req.headers.host;
    if (!origin || !host || (() => { try { return new URL(origin).host !== host; } catch { return true; } })()) {
      return res.status(403).json({ error: 'Origen no permitido.' });
    }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '') || Number(req.headers['content-length'] || 0) > 1024) {
      return res.status(400).json({ error: 'Solicitud no válida.' });
    }
    let data;
    try { data = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
    catch { return res.status(400).json({ error: 'Solicitud no válida.' }); }
    if (!data || JSON.stringify(data).length > 1024 || typeof data.email !== 'string'
      || data.email.length > 254 || !EMAIL.test(data.email.trim()) || data.consent !== true) {
      return res.status(400).json({ error: 'Comprueba el correo y la aceptación del formulario.' });
    }
    // A filled hidden field usually comes from an automated form submission.
    if (data.website) return res.status(200).json({ received: true });
    const email = data.email.trim().toLowerCase();
    const address = req.headers['x-forwarded-for']?.split(',')[0] || req.socket?.remoteAddress || '';
    const key = `signup:${digest([email, address])}`;
    const intervalKey = `signup-interval:${digest(address)}`;
    if (await get(key) || await get(intervalKey)) return res.status(429).json({ error: 'Ya hemos recibido una solicitud reciente. Prueba más tarde.' });
    try {
      await send(email, env);
      await set(key, true, 600);
      await set(intervalKey, true, 300);
      return res.status(200).json({ received: true });
    } catch (error) {
      console.error('bocmi_signup_error', { message: error.message });
      return res.status(502).json({ error: 'No se pudo enviar la solicitud.' });
    }
  };
}

export default createSubscribeHandler();
