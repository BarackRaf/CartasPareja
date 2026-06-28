const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
require('dotenv').config();

let client = null;
let ready = false;
const ENABLED = process.env.WHATSAPP_ENABLED === 'true';

function iniciar() {
  if (!ENABLED) {
    console.log('ℹ️  WhatsApp bot deshabilitado (WHATSAPP_ENABLED=false)');
    return;
  }

  client = new Client({
    authStrategy: new LocalAuth({ clientId: 'cartas-pareja' }),
    puppeteer: {
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu'
      ]
    }
  });

  client.on('qr', (qr) => {
    console.log('\n📱 Escanea este QR con WhatsApp (Dispositivos vinculados):\n');
    qrcode.generate(qr, { small: true });
  });
  client.on('ready', () => { ready = true; console.log('✅ WhatsApp bot listo y conectado'); });
  client.on('authenticated', () => console.log('🔐 WhatsApp autenticado'));
  client.on('auth_failure', (msg) => { console.error('❌ Auth WhatsApp:', msg); ready = false; });
  client.on('disconnected', (reason) => { console.log('🔌 WhatsApp desconectado:', reason); ready = false; });

  client.initialize();
}

function limpiarTelefono(telefono) {
  if (!telefono) return null;
  const t = telefono.replace(/\D/g, '');
  return t || null;
}

async function enviarMensaje(telefono, mensaje) {
  if (!ENABLED || !ready || !client) return { ok: false, razon: 'no_listo' };
  const numero = limpiarTelefono(telefono);
  if (!numero) return { ok: false, razon: 'telefono_invalido' };

  try {
    const chatId = `${numero}@c.us`;
    const esValido = await client.isRegisteredUser(chatId);
    if (!esValido) return { ok: false, razon: 'no_registrado_whatsapp' };
    await client.sendMessage(chatId, mensaje);
    return { ok: true };
  } catch (err) {
    console.error('Error WhatsApp:', err.message);
    return { ok: false, razon: 'error', error: err.message };
  }
}

function componerMensajeCarta({ deNombre, destinoNombre, tituloCarta, descripcion, publicUrl, codigo }) {
  return `💕 *¡Cartas de Pareja!*

Hola ${destinoNombre}, *${deNombre}* te acaba de mandar una carta que requiere estar juntos:

🎴 *${tituloCarta}*
_${descripcion}_

👉 Ábrela aquí: ${publicUrl}/?codigo=${codigo}

_Regla: ¡Sin quejas! 😘_`;
}

function componerRecordatorio({ destinoNombre, cantidad, publicUrl, codigo }) {
  return `💕 Hola ${destinoNombre}, tienes *${cantidad}* carta${cantidad > 1 ? 's' : ''} pendiente${cantidad > 1 ? 's' : ''} que requieren verse.

👉 ${publicUrl}/?codigo=${codigo}`;
}

// Decide si una carta debe mandar WhatsApp
function debeMandarWhatsapp(cartaInfo) {
  return cartaInfo && cartaInfo.wa === true;
}

function isReady() { return ready; }

if (require.main === module) iniciar();

module.exports = {
  iniciar,
  enviarMensaje,
  componerMensajeCarta,
  componerRecordatorio,
  debeMandarWhatsapp,
  isReady
};
