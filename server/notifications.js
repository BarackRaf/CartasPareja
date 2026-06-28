const webpush = require('web-push');
require('dotenv').config();

const VAPID_PUBLIC = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY;
const VAPID_EMAIL = process.env.VAPID_EMAIL || 'mailto:demo@example.com';

let pushActivo = false;

if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails(
    VAPID_EMAIL.startsWith('mailto:') ? VAPID_EMAIL : `mailto:${VAPID_EMAIL}`,
    VAPID_PUBLIC,
    VAPID_PRIVATE
  );
  pushActivo = true;
  console.log('✅ Web Push configurado');
} else {
  console.log('⚠️  Web Push NO configurado. Genera claves con: npx web-push generate-vapid-keys');
}

function enHorasSilencio() {
  const inicio = parseInt(process.env.QUIET_HOURS_START || '23', 10);
  const fin = parseInt(process.env.QUIET_HOURS_END || '8', 10);
  const hora = new Date().getHours();
  if (inicio > fin) {
    return hora >= inicio || hora < fin;
  }
  return hora >= inicio && hora < fin;
}

async function enviarPush(subscription, payload) {
  if (!pushActivo || !subscription) return { ok: false, razon: 'no_configurado' };
  if (enHorasSilencio()) return { ok: false, razon: 'horas_silencio' };

  try {
    await webpush.sendNotification(subscription, JSON.stringify(payload));
    return { ok: true };
  } catch (err) {
    console.error('Error enviando push:', err.statusCode, err.body);
    return { ok: false, razon: 'error', error: err };
  }
}

function getPublicKey() {
  return VAPID_PUBLIC;
}

module.exports = {
  enviarPush,
  getPublicKey,
  enHorasSilencio,
  pushActivo: () => pushActivo
};
