require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const dbops = require('./db');
const game = require('./game');
const { CARTAS, getCartasJugables, MODO_SEXY_DISPONIBLE } = require('./cartas');
const push = require('./notifications');
const whatsapp = require('./whatsapp-bot');

const PORT = process.env.PORT || 3000;
const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;
const FALLBACK_DELAY_MIN = parseInt(process.env.FALLBACK_DELAY_MINUTES || '5', 10);

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ============ REST API ============
app.get('/api/config', (req, res) => {
  res.json({
    vapidPublicKey: push.getPublicKey(),
    pushEnabled: push.pushActivo(),
    whatsappEnabled: process.env.WHATSAPP_ENABLED === 'true',
    publicUrl: PUBLIC_URL,
    modoSexyDisponible: MODO_SEXY_DISPONIBLE
  });
});

app.get('/api/cartas', (req, res) => {
  // Solo devolvemos las cartas jugables (oculta sexys si no están habilitadas)
  res.json(getCartasJugables());
});

app.post('/api/crear', (req, res) => {
  const { nombre, telefono, cartasPorDia, metaComun, apuestaMeta } = req.body;
  if (!nombre) return res.status(400).json({ error: 'Falta nombre' });
  const result = game.iniciarPartida(
    nombre,
    telefono,
    parseInt(cartasPorDia, 10) || 3,
    (metaComun || '').trim(),
    (apuestaMeta || '').trim()
  );
  res.json(result);
});

app.post('/api/unirse', (req, res) => {
  const { codigo, nombre, telefono } = req.body;
  if (!codigo || !nombre) return res.status(400).json({ error: 'Faltan datos' });
  const result = game.unirsePartida(codigo.toUpperCase(), nombre, telefono);
  if (!result.ok) return res.status(400).json({ error: result.razon });

  io.to(`partida:${codigo.toUpperCase()}`).emit('jugador_unido', { nombre });
  res.json(result);
});

app.get('/api/partida/:codigo', (req, res) => {
  const codigo = req.params.codigo.toUpperCase();
  game.repararManosInicialesSiHaceFalta(codigo);
  // Procesar desbloqueo diario antes de devolver
  const desbloqueo = game.procesarDesbloqueoDiario(codigo);
  const partida = dbops.getPartida(codigo);
  if (!partida) return res.status(404).json({ error: 'no_existe' });
  res.json({
    ...partida,
    _desbloqueo: desbloqueo.desbloqueo ? desbloqueo : null,
    _msHastaProximoDesbloqueo: game.tiempoHastaProximoDesbloqueo()
  });
});

app.get('/api/partida/:codigo/historial', (req, res) => {
  const historial = dbops.getHistorial(req.params.codigo.toUpperCase(), 50);
  res.json(historial);
});

app.get('/api/pendientes/:jugadorId', (req, res) => {
  res.json(dbops.getCartasPendientes(req.params.jugadorId));
});

app.post('/api/push/suscribir', (req, res) => {
  const { jugadorId, subscription } = req.body;
  if (!jugadorId || !subscription) return res.status(400).json({ error: 'Faltan datos' });
  dbops.actualizarJugador(jugadorId, { push_subscription: subscription });
  res.json({ ok: true });
});

// ============ SOCKET.IO ============
io.on('connection', (socket) => {
  console.log(`🔌 Cliente conectado: ${socket.id}`);

  socket.on('entrar_sala', ({ codigo, jugadorId }) => {
    socket.join(`partida:${codigo}`);
    socket.data.codigoPartida = codigo;
    socket.data.jugadorId = jugadorId;
    dbops.actualizarJugador(jugadorId, { ultimo_visto: Date.now() });
  });

  socket.on('jugar_carta', async ({ codigo, jugadorId, cartaN }, callback) => {
    const result = game.aplicarCarta(codigo, jugadorId, cartaN);
    if (callback) callback(result);
    if (!result.ok) return;

    const partida = result.partidaActualizada;
    io.to(`partida:${codigo}`).emit('partida_actualizada', partida);
    io.to(`partida:${codigo}`).emit('carta_jugada', {
      de: partida.j1.id === jugadorId ? partida.j1.nombre : partida.j2.nombre,
      deId: jugadorId,
      carta: result.carta,
      efectoExtra: result.efectoExtra,
      destinatarioRol: result.destinatarioRol,
      destinatarioId: result.destinatarioId,
      pendienteId: result.pendienteId,
      reinicio: result.reinicio
    });

    // Push notification al destinatario (si es la pareja)
    if (result.destinatarioRol && result.pendienteId && result.destinatarioId !== jugadorId) {
      const destinatario = result.destinatarioRol === 'j1' ? partida.j1 : partida.j2;
      const remitente = result.destinatarioRol === 'j1' ? partida.j2 : partida.j1;
      if (destinatario.push_subscription) {
        await push.enviarPush(destinatario.push_subscription, {
          title: `💕 ${remitente.nombre} te jugó una carta`,
          body: `🎴 ${result.carta.t}: ${result.carta.d}`,
          url: `${PUBLIC_URL}/?codigo=${codigo}`,
          tag: `carta-${result.pendienteId}`
        });
      }
    }
  });

  socket.on('cumplir_carta', ({ pendienteId, jugadorId, accion }, callback) => {
    const result = game.cumplirCartaPendiente(pendienteId, jugadorId, accion || 'cumplir');
    if (callback) callback(result);
    if (result.ok && socket.data.codigoPartida) {
      io.to(`partida:${socket.data.codigoPartida}`).emit('carta_cumplida', { pendienteId, jugadorId, accion });
    }
  });

  socket.on('disconnect', () => {
    if (socket.data.jugadorId) {
      dbops.actualizarJugador(socket.data.jugadorId, { ultimo_visto: Date.now() });
    }
  });
});

// ============ JOB: FALLBACK WHATSAPP ============
// Cada 60s revisa cartas pendientes con wa:true que no se notificaron por WhatsApp
setInterval(async () => {
  if (!whatsapp.isReady()) return;

  const pendientes = dbops.getCartasPendientesSinWhatsapp(FALLBACK_DELAY_MIN * 60 * 1000);

  for (const p of pendientes) {
    if (!p.telefono) continue;

    // Verificar que la carta tenga flag wa:true
    const cartaInfo = CARTAS.find(c => c.n === p.carta_n);
    if (!whatsapp.debeMandarWhatsapp(cartaInfo)) {
      // Marcar como "notificada" para que no lo vuelva a intentar
      dbops.marcarNotificadoWhatsapp(p.id);
      continue;
    }

    const descripcion = dbops.db.prepare('SELECT carta_descripcion FROM historial WHERE id = ?').get(p.historial_id)?.carta_descripcion || '';
    const mensaje = whatsapp.componerMensajeCarta({
      deNombre: p.de,
      destinoNombre: p.dest_nombre,
      tituloCarta: p.carta_titulo,
      descripcion,
      publicUrl: PUBLIC_URL,
      codigo: p.codigo_partida
    });

    const result = await whatsapp.enviarMensaje(p.telefono, mensaje);
    if (result.ok) {
      dbops.marcarNotificadoWhatsapp(p.id);
      console.log(`📱 WhatsApp enviado a ${p.dest_nombre} por "${p.carta_titulo}"`);
    }
  }
}, 60 * 1000);

// ============ JOB: DESBLOQUEO DIARIO AUTOMÁTICO ============
// Cada hora verifica todas las partidas y desbloquea cartas si toca
setInterval(() => {
  try {
    const partidas = dbops.db.prepare('SELECT codigo FROM partidas').all();
    for (const p of partidas) {
      const result = game.procesarDesbloqueoDiario(p.codigo);
      if (result.desbloqueo) {
        console.log(`🎁 Desbloqueo en ${p.codigo}: ${result.cartasDesbloqueadas} cartas, racha ${result.racha}`);
        // Notificar a los clientes conectados
        io.to(`partida:${p.codigo}`).emit('desbloqueo_diario', result);
        const partida = dbops.getPartida(p.codigo);
        if (partida) io.to(`partida:${p.codigo}`).emit('partida_actualizada', partida);

        // Push a ambos jugadores
        if (partida && partida.j1 && partida.j1.push_subscription) {
          const recibidasJ1 = result.detalle?.j1?.cartasRecibidas ?? result.cartasDesbloqueadas;
          push.enviarPush(partida.j1.push_subscription, {
            title: '💕 ¡Cartas nuevas!',
            body: `Tienes ${recibidasJ1} cartas nuevas hoy · Racha ${result.racha} 🔥`,
            url: `${PUBLIC_URL}/?codigo=${p.codigo}`,
            tag: `desbloqueo-${p.codigo}`
          });
        }
        if (partida && partida.j2 && partida.j2.push_subscription) {
          const recibidasJ2 = result.detalle?.j2?.cartasRecibidas ?? result.cartasDesbloqueadas;
          push.enviarPush(partida.j2.push_subscription, {
            title: '💕 ¡Cartas nuevas!',
            body: `Tienes ${recibidasJ2} cartas nuevas hoy · Racha ${result.racha} 🔥`,
            url: `${PUBLIC_URL}/?codigo=${p.codigo}`,
            tag: `desbloqueo-${p.codigo}`
          });
        }
      }
    }
  } catch (e) { console.error('Error en job de desbloqueo:', e); }
}, 60 * 60 * 1000); // cada hora

server.listen(PORT, () => {
  console.log(`\n🎴 Cartas de Pareja corriendo en:`);
  console.log(`   Local: http://localhost:${PORT}`);
  console.log(`   Público: ${PUBLIC_URL}`);
  console.log(`   Modo sexy: ${MODO_SEXY_DISPONIBLE ? 'HABILITADO' : 'OCULTO (cambiar en server/cartas.js)'}\n`);
});

whatsapp.iniciar();

process.on('SIGINT', () => { console.log('\n👋 Cerrando...'); process.exit(0); });
