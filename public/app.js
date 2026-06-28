// ============ ESTADO ============
let CARTAS_INFO = [];
let CONFIG = {};
let socket = null;
let estado = {
  codigo: null,
  jugadorId: null,
  miRol: null,
  cartaSeleccionada: null,
  partida: null,
  filtroCategoria: 0,
  cartaRecibidaActual: null,
  pendienteActual: null,
  cartasNuevasHoy: [],
  ultimaFechaVista: null,
  cartasApartadas: []
};
const EMOJIS_CAT = { 1: '🎯', 2: '🤝', 3: '🍽️', 4: '🎲', 5: '💕', 6: '🔥', 7: '🃏' };

function getApartadasStorageKey() {
  if (!estado.codigo || !estado.jugadorId) return null;
  return `cartas_apartadas_${estado.codigo}_${estado.jugadorId}`;
}

function cargarCartasApartadas() {
  const key = getApartadasStorageKey();
  if (!key) {
    estado.cartasApartadas = [];
    return;
  }
  try {
    const guardadas = JSON.parse(localStorage.getItem(key) || '[]');
    estado.cartasApartadas = Array.isArray(guardadas) ? guardadas.filter(n => Number.isInteger(n)) : [];
  } catch {
    estado.cartasApartadas = [];
    localStorage.removeItem(key);
  }
}

function guardarCartasApartadas() {
  const key = getApartadasStorageKey();
  if (!key) return;
  localStorage.setItem(key, JSON.stringify(estado.cartasApartadas));
}

function sincronizarCartasApartadas(manoActual = []) {
  const manoSet = new Set(manoActual);
  const depuradas = estado.cartasApartadas.filter(n => manoSet.has(n));
  if (depuradas.length !== estado.cartasApartadas.length) {
    estado.cartasApartadas = depuradas;
    guardarCartasApartadas();
  }
}

// ============ UTILIDADES ============
function irA(id) {
  document.querySelectorAll('.pantalla').forEach(p => p.classList.remove('activa'));
  document.getElementById(id).classList.add('activa');
  window.scrollTo(0, 0);
}

function abrir(id) { document.getElementById(id).classList.add('activo'); }
function cerrar(id) { document.getElementById(id).classList.remove('activo'); }

function mostrarAlerta(titulo, mensaje) {
  document.getElementById('alerta-titulo').textContent = titulo;
  document.getElementById('alerta-mensaje').textContent = mensaje;
  abrir('modal-alerta');
}

function toast(mensaje, duracion = 2500) {
  const t = document.getElementById('toast');
  t.textContent = mensaje;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), duracion);
}

function vibrar(patron = [200, 100, 200]) {
  if (navigator.vibrate) navigator.vibrate(patron);
}

// ============ INIT ============
async function init() {
  try {
    const [cfg, cartas] = await Promise.all([
      fetch('/api/config').then(r => r.json()),
      fetch('/api/cartas').then(r => r.json())
    ]);
    CONFIG = cfg;
    CARTAS_INFO = cartas;
  } catch (e) { console.error('Error config:', e); }

  if ('serviceWorker' in navigator) {
    try { await navigator.serviceWorker.register('/service-worker.js'); } catch (e) {}
  }

  const guardado = localStorage.getItem('cartas_sesion');
  if (guardado) {
    try {
      const s = JSON.parse(guardado);
      estado.codigo = s.codigo;
      estado.jugadorId = s.jugadorId;
      estado.miRol = s.miRol;
      await entrarJuego();
    } catch (e) { localStorage.removeItem('cartas_sesion'); }
  }

  const params = new URLSearchParams(location.search);
  if (params.get('codigo') && !estado.codigo) {
    document.getElementById('codigo-input').value = params.get('codigo').toUpperCase();
    irA('pantalla-nombre-unirse');
  }

  const codigoInput = document.getElementById('codigo-input');
  if (codigoInput) {
    codigoInput.addEventListener('input', (e) => {
      e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
    });
  }
}

function guardarSesion() {
  localStorage.setItem('cartas_sesion', JSON.stringify({
    codigo: estado.codigo,
    jugadorId: estado.jugadorId,
    miRol: estado.miRol
  }));
}

// ============ CREAR / UNIRSE ============
async function crearSala() {
  const nombre = document.getElementById('nombre-crear').value.trim();
  const telefono = document.getElementById('telefono-crear').value.trim();
  const cartasPorDia = parseInt(document.getElementById('cartas-por-dia-slider').value, 10) || 3;
  const metaComun = document.getElementById('meta-comun-crear').value.trim();
  const apuestaMeta = document.getElementById('apuesta-meta-crear').value.trim();
  if (!nombre) return mostrarAlerta('Falta tu nombre', 'Por favor ingresa cómo te llamas.');

  try {
    const res = await fetch('/api/crear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre, telefono, cartasPorDia, metaComun, apuestaMeta })
    });
    const data = await res.json();
    estado.codigo = data.codigo;
    estado.jugadorId = data.jugadorId;
    estado.miRol = 'j1';
    guardarSesion();
    document.getElementById('codigo-mostrar').textContent = data.codigo;
    irA('pantalla-esperando');
    conectarSocket();
  } catch (e) {
    mostrarAlerta('Error', 'No se pudo crear la sala.');
  }
}

async function unirseSala() {
  const nombre = document.getElementById('nombre-unirse').value.trim();
  const telefono = document.getElementById('telefono-unirse').value.trim();
  const codigo = document.getElementById('codigo-input').value.trim().toUpperCase();
  if (!nombre) return mostrarAlerta('Falta tu nombre', 'Ingresa tu nombre.');
  if (codigo.length !== 4) return mostrarAlerta('Código inválido', 'El código tiene 4 letras.');

  try {
    const res = await fetch('/api/unirse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo, nombre, telefono })
    });
    const data = await res.json();
    if (!res.ok) {
      return mostrarAlerta('No se pudo unir', data.error === 'no_existe' ? 'Ese código no existe.' : 'La sala ya está llena.');
    }
    estado.codigo = codigo;
    estado.jugadorId = data.jugadorId;
    estado.miRol = 'j2';
    guardarSesion();
    await entrarJuego();
  } catch (e) {
    mostrarAlerta('Error', 'No se pudo unir.');
  }
}

async function entrarJuego() {
  irA('pantalla-juego');
  cargarCartasApartadas();
  conectarSocket();
  await cargarPartida();
}

// ============ SOCKET ============
function conectarSocket() {
  if (socket) socket.disconnect();
  socket = io();

  socket.on('connect', () => {
    socket.emit('entrar_sala', { codigo: estado.codigo, jugadorId: estado.jugadorId });
  });

  socket.on('jugador_unido', ({ nombre }) => {
    toast(`💕 ${nombre} se unió`);
    if (document.getElementById('pantalla-esperando').classList.contains('activa')) {
      entrarJuego();
    }
  });

  socket.on('partida_actualizada', (partida) => {
    estado.partida = partida;
    const yo = partida.j1.id === estado.jugadorId ? partida.j1 : partida.j2;
    sincronizarCartasApartadas(yo?.mano || []);
    renderizarJuego();
  });

  socket.on('carta_jugada', ({ de, deId, carta, efectoExtra, destinatarioRol, destinatarioId, pendienteId, reinicio }) => {
    if (destinatarioId === estado.jugadorId && deId !== estado.jugadorId) {
      // La carta me llegó a mí
      mostrarCartaRecibida({ de, carta, efectoExtra, pendienteId });
      vibrar([300, 150, 300]);
    }
    if (reinicio) {
      toast('🔄 ¡Nueva ronda! Se barajaron las 80 cartas');
    }
  });

  socket.on('carta_cumplida', () => cargarPendientes());
}

async function cargarPartida() {
  try {
    const res = await fetch(`/api/partida/${estado.codigo}`);
    if (!res.ok) {
      localStorage.removeItem('cartas_sesion');
      irA('pantalla-inicio');
      return;
    }
    const partida = await res.json();

    // Detectar cartas nuevas de hoy
    const hoy = new Date().toISOString().slice(0, 10);
    const manoAnterior = estado.partida ?
      (estado.partida.j1.id === estado.jugadorId ? estado.partida.j1.mano : estado.partida.j2.mano) : [];
    const manoActual = partida.j1.id === estado.jugadorId ? partida.j1.mano : (partida.j2 ? partida.j2.mano : []);
    const detalleDesbloqueo = partida.j1.id === estado.jugadorId ? partida._desbloqueo?.detalle?.j1 : partida._desbloqueo?.detalle?.j2;

    if (partida._desbloqueo || (estado.ultimaFechaVista && estado.ultimaFechaVista !== hoy)) {
      // Las cartas que están ahora pero no estaban antes son las nuevas
      const nuevas = manoActual.filter(n => !manoAnterior.includes(n));
      if (nuevas.length > 0) {
        estado.cartasNuevasHoy = nuevas;
        estado.ultimaFechaVista = hoy;
        if (partida._desbloqueo) {
          const castigo = detalleDesbloqueo?.penalizacionAplicada || 0;
          toast(castigo > 0
            ? `🎁 Hoy recibiste ${nuevas.length} carta${nuevas.length === 1 ? '' : 's'} nueva${nuevas.length === 1 ? '' : 's'} y perdiste ${castigo} por “No quiero”.`
            : `🎁 ¡${nuevas.length} cartas nuevas hoy!`, 4000);
        }
      }
    } else if (!estado.ultimaFechaVista) {
      estado.ultimaFechaVista = hoy;
      // Primera carga: considerar las últimas 3 agregadas como nuevas si hay desbloqueo hoy
      if (partida._desbloqueo) {
        const cartasPorDia = partida.cartas_por_dia || 3;
        estado.cartasNuevasHoy = manoActual.slice(-cartasPorDia);
      }
    }

    estado.partida = partida;
    const yo = partida.j1.id === estado.jugadorId ? partida.j1 : partida.j2;
    sincronizarCartasApartadas(yo?.mano || []);
    renderizarJuego();
    cargarPendientes();
  } catch (e) { console.error(e); }
}

async function cargarPendientes() {
  try {
    const res = await fetch(`/api/pendientes/${estado.jugadorId}`);
    const pendientes = await res.json();
    renderizarPendientes(pendientes);
  } catch (e) { console.error(e); }
}

// ============ RENDER ============
function renderizarJuego() {
  const p = estado.partida;
  if (!p || !p.j1) return;

  const yo = p.j1.id === estado.jugadorId ? p.j1 : p.j2;
  const pareja = p.j1.id === estado.jugadorId ? p.j2 : p.j1;
  if (!yo) return;

  document.getElementById('mi-nombre-header').textContent = yo.nombre;
  document.getElementById('su-nombre-header').textContent = pareja ? pareja.nombre : 'Esperando...';
  document.getElementById('mis-cartas-cuenta').textContent = yo.mano.length;
  document.getElementById('sus-cartas-cuenta').textContent = pareja ? pareja.mano.length : 0;

  // Racha
  const racha = p.dias_racha_activa || 1;
  const rachaBadge = document.getElementById('racha-badge');
  if (racha > 1) {
    rachaBadge.textContent = `🔥 Día ${racha}`;
    rachaBadge.style.display = 'block';
  } else {
    rachaBadge.textContent = `Día 1`;
  }

  // Hero "Lo de hoy"
  const heroDia = document.getElementById('hero-dia');
  const heroNum = document.getElementById('hero-num');
  const heroSub = document.getElementById('hero-sub');
  const cartasPorDia = p.cartas_por_dia || 3;
  const penalizacionVisible = document.getElementById('penalizacion-visible');
  const puntosNoQuiero = Number(yo.no_quiero_puntos || 0).toFixed(1);
  const penalPendiente = yo.penalizaciones_pendientes || 0;
  penalizacionVisible.textContent = penalPendiente > 0
    ? `${puntosNoQuiero}/100 pts · Penalización pendiente: -${penalPendiente} carta${penalPendiente === 1 ? '' : 's'}`
    : `${puntosNoQuiero}/100 pts · Al llegar a 100 te quitan 1 carta del día siguiente`;

  const metaBox = document.getElementById('meta-comun-box');
  const metaTitulo = document.getElementById('meta-comun-titulo');
  const metaApuesta = document.getElementById('meta-comun-apuesta');
  if (p.meta_comun || p.apuesta_meta) {
    metaBox.classList.remove('hidden');
    metaTitulo.textContent = p.meta_comun || 'Meta sorpresa';
    metaApuesta.textContent = p.apuesta_meta || 'Quien gane se libra. Quien pierda cumple.';
  } else {
    metaBox.classList.add('hidden');
  }

  // Identificar cuáles cartas son "nuevas de hoy" (las últimas N agregadas)
  // Para saberlo, la carta es "nueva" si se agregó en el último desbloqueo
  const cartasNuevasHoy = estado.cartasNuevasHoy || [];
  if (cartasNuevasHoy.length > 0) {
    heroDia.classList.remove('esperando');
    heroNum.textContent = `${cartasNuevasHoy.length} ${cartasNuevasHoy.length === 1 ? 'carta nueva' : 'cartas nuevas'}`;
    heroSub.textContent = 'recién desbloqueadas — ¡tócalas!';
  } else {
    heroDia.classList.add('esperando');
    heroNum.textContent = `Próximas: ${cartasPorDia} cartas`;
    heroSub.textContent = 'mañana a las 8 AM';
  }

  // Baúl
  document.getElementById('baul-num').textContent = yo.banco ? yo.banco.length : 0;
  document.getElementById('baul-hint').textContent = `${cartasPorDia} cartas nuevas cada día`;

  const cartasApartadas = yo.mano.filter(n => estado.cartasApartadas.includes(n));
  const cartasEnManoActiva = yo.mano.filter(n => !estado.cartasApartadas.includes(n));

  renderizarApartadas(cartasApartadas);

  // Cartas en mano con filtro
  const contenedor = document.getElementById('mis-cartas');
  contenedor.innerHTML = '';

  let cartasFiltradas = cartasEnManoActiva;
  if (estado.filtroCategoria === 'nuevas') {
    cartasFiltradas = cartasEnManoActiva.filter(n => cartasNuevasHoy.includes(n));
  } else if (estado.filtroCategoria !== 0) {
    cartasFiltradas = cartasEnManoActiva.filter(n => {
      const c = CARTAS_INFO.find(x => x.n === n);
      return c && c.cat === estado.filtroCategoria;
    });
  }

  if (cartasFiltradas.length === 0) {
    if (cartasEnManoActiva.length === 0 && cartasApartadas.length === 0 && (!yo.banco || yo.banco.length === 0)) {
      contenedor.innerHTML = `<p style="text-align:center; color:var(--texto-suave); padding: 30px 0;">
        ✨ ¡Ya no tienes cartas! Cuando tu pareja también se acabe, se barajarán las 80 de nuevo.
      </p>`;
    } else if (cartasEnManoActiva.length === 0) {
      contenedor.innerHTML = `<p style="text-align:center; color:var(--texto-suave); padding: 30px 0;">
        📌 Todo lo disponible está apartado. Regresa una carta o espera las nuevas del baúl.
      </p>`;
    } else {
      contenedor.innerHTML = '<p style="text-align:center; color:var(--texto-suave); padding: 30px 0;">No hay cartas en esta categoría.</p>';
    }
    return;
  }

  cartasFiltradas.forEach(n => {
    const carta = CARTAS_INFO.find(c => c.n === n);
    if (!carta) return;
    const esNueva = cartasNuevasHoy.includes(n);
    const div = document.createElement('div');
    div.className = `carta cat-${carta.cat}${esNueva ? ' nueva' : ''}`;
    div.innerHTML = crearHTMLCarta(carta, { esNueva, apartada: false });
    div.onclick = () => seleccionarCarta(carta);
    const btnApartar = div.querySelector('.btn-apartar-carta');
    if (btnApartar) {
      btnApartar.onclick = (e) => {
        e.stopPropagation();
        toggleApartarCarta(carta.n);
      };
    }
    contenedor.appendChild(div);
  });

  // Countdown
  actualizarCountdown(p._msHastaProximoDesbloqueo);

  // Push prompt
  if (CONFIG.pushEnabled && 'Notification' in window && Notification.permission === 'default') {
    document.getElementById('push-prompt').classList.remove('hidden');
  } else {
    document.getElementById('push-prompt').classList.add('hidden');
  }
}

function crearHTMLCarta(carta, { esNueva = false, apartada = false } = {}) {
  return `
      <button class="btn-apartar-carta${apartada ? ' activa' : ''}" type="button" aria-label="${apartada ? 'Regresar carta' : 'Apartar carta'}">
        ${apartada ? '↩' : '📌'}
      </button>
      <div class="carta-header">
        <span class="categoria">${carta.nom}</span>
        <span class="numero">#${carta.n}</span>
      </div>
      <div class="titulo">${carta.t}</div>
      <div class="descripcion">${carta.d}</div>
      <div class="badges">
        ${esNueva ? '<span class="badge badge-nueva">✨ Nueva</span>' : ''}
        ${apartada ? '<span class="badge badge-apartada">📌 Apartada</span>' : ''}
        ${carta.wa ? '<span class="badge badge-wa">🤝 Verse</span>' : ''}
        ${carta.timer ? `<span class="badge badge-timer">⏱️ ${carta.timer}s</span>` : ''}
      </div>
    `;
}

function renderizarApartadas(cartasApartadas) {
  const box = document.getElementById('apartadas-box');
  const lista = document.getElementById('apartadas-lista');
  const num = document.getElementById('apartadas-num');
  if (!box || !lista || !num) return;

  num.textContent = cartasApartadas.length;
  if (cartasApartadas.length === 0) {
    box.classList.add('hidden');
    lista.innerHTML = '';
    return;
  }

  box.classList.remove('hidden');
  lista.innerHTML = '';
  cartasApartadas.forEach(n => {
    const carta = CARTAS_INFO.find(c => c.n === n);
    if (!carta) return;
    const div = document.createElement('div');
    div.className = `carta cat-${carta.cat} carta-apartada`;
    div.innerHTML = crearHTMLCarta(carta, { apartada: true });
    const btnApartar = div.querySelector('.btn-apartar-carta');
    if (btnApartar) {
      btnApartar.onclick = (e) => {
        e.stopPropagation();
        toggleApartarCarta(carta.n);
      };
    }
    lista.appendChild(div);
  });
}

function toggleApartarCarta(cartaN) {
  const yaApartada = estado.cartasApartadas.includes(cartaN);
  if (yaApartada) {
    estado.cartasApartadas = estado.cartasApartadas.filter(n => n !== cartaN);
    toast('↩ Carta regresada a tu mano');
  } else {
    estado.cartasApartadas = [...estado.cartasApartadas, cartaN];
    toast('📌 Carta apartada');
  }
  guardarCartasApartadas();
  renderizarJuego();
}

function actualizarCountdown(msRestantes) {
  if (!msRestantes || msRestantes < 0) {
    document.getElementById('countdown-num').textContent = 'pronto';
    return;
  }
  const horas = Math.floor(msRestantes / (1000 * 60 * 60));
  const mins = Math.floor((msRestantes % (1000 * 60 * 60)) / (1000 * 60));
  document.getElementById('countdown-num').textContent = `${horas}h ${mins}m`;
}

function renderizarPendientes(pendientes) {
  const box = document.getElementById('pendientes-box');
  const lista = document.getElementById('pendientes-lista');
  if (!pendientes || pendientes.length === 0) {
    box.style.display = 'none';
    return;
  }
  box.style.display = 'block';
  lista.innerHTML = pendientes.map(p => `
    <div class="pendiente-item" onclick="abrirPendiente(${p.id}, ${p.carta_n})">
      <div class="pendiente-titulo">🎴 ${p.carta_titulo}</div>
      <div class="pendiente-desc">${p.carta_descripcion}</div>
      <div class="pendiente-de">de ${p.de} · tócala para responder</div>
    </div>
  `).join('');
}

function filtrarCartas(cat, btn) {
  estado.filtroCategoria = cat;
  document.querySelectorAll('.filtro').forEach(f => f.classList.remove('activo'));
  btn.classList.add('activo');
  renderizarJuego();
}

// ============ SELECCIONAR Y LANZAR ============
function seleccionarCarta(carta) {
  estado.cartaSeleccionada = carta;
  document.getElementById('confirmar-texto').textContent = `"${carta.t}" — ${carta.d}`;
  abrir('modal-confirmar');
}

function confirmarJugarCarta() {
  cerrar('modal-confirmar');
  const carta = estado.cartaSeleccionada;
  if (!carta) return;

  // Animación de "lanzar" carta hacia arriba
  animarLanzamiento(carta);

  socket.emit('jugar_carta', {
    codigo: estado.codigo,
    jugadorId: estado.jugadorId,
    cartaN: carta.n
  }, (result) => {
    if (!result.ok) {
      mostrarAlerta('No se pudo jugar', traducirError(result.razon));
    } else {
      toast('🚀 Carta enviada');
      // Si la carta era para mí mismo (comodín), mostrar modal
      if (result.destinatarioRol === estado.miRol && result.carta.cat === 7) {
        setTimeout(() => mostrarCartaJugadaPorMi(result.carta, result.efectoExtra), 600);
      }
    }
  });
}

function animarLanzamiento(carta) {
  const volando = document.getElementById('carta-volando');
  volando.innerHTML = `
    <div class="carta-header">
      <span class="categoria" style="color: var(--rosa-oscuro); font-size:11px; text-transform:uppercase; letter-spacing:1.5px; font-weight:700;">${carta.nom}</span>
      <span style="font-size:11px; color:var(--texto-suave);">#${carta.n}</span>
    </div>
    <div style="font-size:18px; font-weight:700; margin-top:12px; color: var(--texto);">${carta.t}</div>
    <div style="font-size:13px; color:var(--texto-suave); margin-top:8px;">${carta.d}</div>
  `;
  volando.classList.remove('hidden');
  volando.style.animation = 'none';
  void volando.offsetWidth; // reiniciar animación
  volando.style.animation = '';
  setTimeout(() => volando.classList.add('hidden'), 900);
}

// ============ CARTA RECIBIDA (GRANDE) ============
function mostrarCartaRecibida({ de, carta, efectoExtra, pendienteId }) {
  estado.cartaRecibidaActual = carta;
  estado.pendienteActual = pendienteId;

  document.getElementById('carta-remitente').innerHTML = `💌 <strong>${de}</strong> te mandó una carta`;

  const cg = document.getElementById('carta-grande-contenido');
  cg.className = `carta-grande cat-${carta.cat}`;

  document.getElementById('cg-categoria').textContent = carta.nom;
  document.getElementById('cg-numero').textContent = `#${carta.n}`;
  document.getElementById('cg-emoji').textContent = EMOJIS_CAT[carta.cat] || '🎴';
  document.getElementById('cg-titulo').textContent = carta.t;
  document.getElementById('cg-descripcion').textContent = carta.d;

  const efecto = document.getElementById('cg-efecto');
  if (efectoExtra) {
    efecto.textContent = `⚡ ${efectoExtra}`;
    efecto.classList.remove('hidden');
  } else {
    efecto.classList.add('hidden');
  }

  const wa = document.getElementById('cg-wa');
  if (carta.wa) { wa.classList.remove('hidden'); } else { wa.classList.add('hidden'); }

  const timer = document.getElementById('cg-timer');
  if (carta.timer) {
    timer.classList.remove('hidden');
    iniciarTimer(carta.timer);
  } else {
    timer.classList.add('hidden');
  }

  // Mostrar acciones cumplir/quejarse
  document.getElementById('acciones-recibida').classList.remove('hidden');
  document.getElementById('btn-despues').classList.remove('hidden');
  document.getElementById('btn-cerrar-simple').classList.add('hidden');

  document.getElementById('modal-carta-grande').classList.remove('hidden');

  // Reiniciar animación de entrada
  cg.style.animation = 'none';
  void cg.offsetWidth;
  cg.style.animation = '';

  cargarPendientes();
}

function mostrarCartaJugadaPorMi(carta, efectoExtra) {
  estado.cartaRecibidaActual = carta;
  estado.pendienteActual = null;

  document.getElementById('carta-remitente').innerHTML = '✨ Jugaste esta carta';

  const cg = document.getElementById('carta-grande-contenido');
  cg.className = `carta-grande cat-${carta.cat}`;

  document.getElementById('cg-categoria').textContent = carta.nom;
  document.getElementById('cg-numero').textContent = `#${carta.n}`;
  document.getElementById('cg-emoji').textContent = EMOJIS_CAT[carta.cat] || '🎴';
  document.getElementById('cg-titulo').textContent = carta.t;
  document.getElementById('cg-descripcion').textContent = carta.d;

  const efecto = document.getElementById('cg-efecto');
  if (efectoExtra) {
    efecto.textContent = `✅ ${efectoExtra}`;
    efecto.classList.remove('hidden');
  } else {
    efecto.classList.add('hidden');
  }

  document.getElementById('cg-wa').classList.add('hidden');
  document.getElementById('cg-timer').classList.add('hidden');

  // Solo botón cerrar (es mía)
  document.getElementById('acciones-recibida').classList.add('hidden');
  document.getElementById('btn-despues').classList.add('hidden');
  document.getElementById('btn-cerrar-simple').classList.remove('hidden');

  document.getElementById('modal-carta-grande').classList.remove('hidden');
}

function cerrarModalGrande() {
  document.getElementById('modal-carta-grande').classList.add('hidden');
  estado.cartaRecibidaActual = null;
  estado.pendienteActual = null;
}

function responderCartaRecibida(accion) {
  const pendienteId = estado.pendienteActual;
  if (!pendienteId) { cerrarModalGrande(); return; }

  socket.emit('cumplir_carta', {
    pendienteId,
    jugadorId: estado.jugadorId,
    accion
  }, (r) => {
    if (r.ok) {
      if (accion === 'cumplir') toast('✅ ¡Cumplida!');
      else if (accion === 'quejarse') {
        toast(r.nuevaPenalizacion
          ? `🚫 No quiero: +${r.puntosSumados} pts. Pierdes 1 carta mañana.`
          : `🚫 No quiero: +${r.puntosSumados} pts`);
      }
      else toast('⏰ Pospuesta');
      cerrarModalGrande();
      cargarPendientes();
      cargarPartida();
    }
  });
}

function abrirPendiente(pendienteId, cartaN) {
  const carta = CARTAS_INFO.find(c => c.n === cartaN);
  if (!carta) return;
  mostrarCartaRecibida({
    de: 'tu pareja',
    carta,
    efectoExtra: null,
    pendienteId
  });
}

function iniciarTimer(segundos) {
  let r = segundos;
  const d = document.getElementById('timer-display');
  d.textContent = formatTime(r);
  const i = setInterval(() => {
    if (document.getElementById('modal-carta-grande').classList.contains('hidden')) {
      clearInterval(i);
      return;
    }
    r--;
    d.textContent = r <= 0 ? '¡Tiempo! 🎉' : formatTime(r);
    if (r <= 0) clearInterval(i);
  }, 1000);
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

// ============ HISTORIAL ============
async function toggleHistorial() {
  try {
    const res = await fetch(`/api/partida/${estado.codigo}/historial`);
    const hist = await res.json();
    const lista = document.getElementById('lista-historial');
    if (!hist || hist.length === 0) {
      lista.innerHTML = '<p style="text-align:center; color: var(--texto-suave); padding: 20px;">Aún no hay cartas jugadas</p>';
    } else {
      lista.innerHTML = hist.map(h => `
        <div class="historial-item">
          <div class="quien">${h.jugador_nombre}</div>
          <div class="que"><strong>${h.carta_titulo || 'Acción'}</strong>${h.efecto_extra ? ' — ' + h.efecto_extra : ''}<br>
          <span style="font-size: 12px; color: var(--texto-suave);">${h.carta_descripcion || ''}</span></div>
        </div>
      `).join('');
    }
    abrir('modal-historial');
  } catch (e) { console.error(e); }
}

// ============ PUSH ============
async function activarPush() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return mostrarAlerta('No soportado', 'Tu navegador no soporta push.');
  }
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    return mostrarAlerta('Permiso denegado', 'Activa en ajustes del navegador.');
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(CONFIG.vapidPublicKey)
    });
    await fetch('/api/push/suscribir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jugadorId: estado.jugadorId, subscription: sub })
    });
    document.getElementById('push-prompt').classList.add('hidden');
    toast('✅ Notificaciones activas');
  } catch (e) {
    mostrarAlerta('Error', 'No se pudieron activar.');
  }
}

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - base64.length % 4) % 4);
  const base64Safe = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64Safe);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

// ============ COMPARTIR ============
async function compartirCodigo() {
  const texto = `💕 ¡Juguemos Cartas de Pareja! Únete con el código: ${estado.codigo}\n\n${CONFIG.publicUrl || location.origin}/?codigo=${estado.codigo}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Cartas de Pareja', text: texto }); return; } catch {}
  }
  try {
    await navigator.clipboard.writeText(texto);
    toast('📋 Copiado al portapapeles');
  } catch {
    mostrarAlerta('Código', `Comparte: ${estado.codigo}`);
  }
}

// ============ SALIR ============
function confirmarSalir() {
  if (confirm('¿Cerrar sesión en este dispositivo? Tu pareja puede seguir jugando, y tú puedes volver a entrar con el código.')) {
    salirSala();
  }
}

function salirSala() {
  if (socket) socket.disconnect();
  localStorage.removeItem('cartas_sesion');
  estado = { codigo: null, jugadorId: null, miRol: null, cartaSeleccionada: null, partida: null, filtroCategoria: 0, cartaRecibidaActual: null, pendienteActual: null, cartasNuevasHoy: [], ultimaFechaVista: null, cartasApartadas: [] };
  irA('pantalla-inicio');
}

function traducirError(razon) {
  const map = {
    'oponente_inmune': 'Tu pareja es inmune ahora mismo.',
    'no_tienes_esa_carta': 'Ya no tienes esa carta.',
    'no_existe': 'La partida no existe.',
    'partida_incompleta': 'Tu pareja aún no se une.'
  };
  return map[razon] || 'Error: ' + razon;
}

window.addEventListener('load', () => {
  init();

  // Slider de cartas por día
  const slider = document.getElementById('cartas-por-dia-slider');
  const valor = document.getElementById('cartas-por-dia-valor');
  const hint = document.getElementById('cartas-duracion-hint');
  if (slider) {
    slider.addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      valor.textContent = v;
      const dias = Math.ceil(80 / (v * 2));
      const ritmo = v <= 2 ? 'lento' : v <= 3 ? 'normal' : 'intenso';
      hint.textContent = `Dura ~${dias} días a ritmo ${ritmo}`;
    });
  }

  // Listener para socket de desbloqueo diario
  // (se conecta cuando el socket está listo)
});

async function verStats() {
  const p = estado.partida;
  if (!p || !p.j1 || !p.j2) return;

  const yo = p.j1.id === estado.jugadorId ? p.j1 : p.j2;
  const pareja = p.j1.id === estado.jugadorId ? p.j2 : p.j1;
  const puntosYo = Number(yo.no_quiero_puntos || 0).toFixed(1);
  const puntosPareja = Number(pareja.no_quiero_puntos || 0).toFixed(1);
  const penalYo = yo.penalizaciones_pendientes || 0;
  const penalPareja = pareja.penalizaciones_pendientes || 0;

  document.getElementById('stats-contenido').innerHTML = `
    <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 18px;">
      <div style="background: var(--rosa-claro); border-radius: 12px; padding: 14px; text-align: center;">
        <div style="font-size: 13px; font-weight: 600; color: var(--rosa-oscuro); margin-bottom: 6px;">${yo.nombre}</div>
        <div style="font-size: 11px; color: var(--texto-suave);">Cumplidas</div>
        <div style="font-size: 22px; font-weight: 700; color: var(--verde);">${yo.cartas_cumplidas || 0}</div>
        <div style="font-size: 11px; color: var(--texto-suave); margin-top: 4px;">No quiero</div>
        <div style="font-size: 22px; font-weight: 700; color: var(--rojo);">${yo.quejas || 0}</div>
        <div style="font-size: 11px; color: var(--texto-suave); margin-top: 8px;">Puntos</div>
        <div style="font-size: 18px; font-weight: 700; color: var(--coral);">${puntosYo}/100</div>
        <div style="font-size: 11px; color: var(--texto-suave); margin-top: 6px;">Penalización próxima</div>
        <div style="font-size: 16px; font-weight: 700; color: var(--rosa-oscuro);">${penalYo} carta${penalYo === 1 ? '' : 's'}</div>
      </div>
      <div style="background: var(--azul-claro); border-radius: 12px; padding: 14px; text-align: center;">
        <div style="font-size: 13px; font-weight: 600; color: #0C447C; margin-bottom: 6px;">${pareja.nombre}</div>
        <div style="font-size: 11px; color: var(--texto-suave);">Cumplidas</div>
        <div style="font-size: 22px; font-weight: 700; color: var(--verde);">${pareja.cartas_cumplidas || 0}</div>
        <div style="font-size: 11px; color: var(--texto-suave); margin-top: 4px;">No quiero</div>
        <div style="font-size: 22px; font-weight: 700; color: var(--rojo);">${pareja.quejas || 0}</div>
        <div style="font-size: 11px; color: var(--texto-suave); margin-top: 8px;">Puntos</div>
        <div style="font-size: 18px; font-weight: 700; color: var(--azul);">${puntosPareja}/100</div>
        <div style="font-size: 11px; color: var(--texto-suave); margin-top: 6px;">Penalización próxima</div>
        <div style="font-size: 16px; font-weight: 700; color: #0C447C;">${penalPareja} carta${penalPareja === 1 ? '' : 's'}</div>
      </div>
    </div>
    <div style="background: linear-gradient(135deg, #FF9A3C, #FF5733); color: white; border-radius: 12px; padding: 14px; text-align: center; margin-bottom: 12px;">
      <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; opacity: 0.9;">Racha actual</div>
      <div style="font-size: 32px; font-weight: 700;">🔥 Día ${p.dias_racha_activa || 1}</div>
    </div>
    <div style="background: rgba(255,255,255,0.7); border-radius: 12px; padding: 12px; text-align: center; margin-bottom: 12px; border: 1px dashed rgba(212,83,126,0.18);">
      <div style="font-size: 12px; color: var(--texto-suave);">Cada “No quiero” suma 33.5 puntos. Al llegar a 100, se descuenta 1 carta del siguiente desbloqueo.</div>
    </div>
    <div style="background: white; border-radius: 12px; padding: 14px; text-align: center; border: 1px solid var(--borde);">
      <div style="font-size: 11px; color: var(--texto-suave); text-transform: uppercase; letter-spacing: 1px;">Total cartas jugadas</div>
      <div style="font-size: 28px; font-weight: 700; color: var(--rosa);">${p.cartas_jugadas || 0}</div>
      <div style="font-size: 11px; color: var(--texto-suave); margin-top: 4px;">Ronda ${p.ronda_actual || 1}</div>
    </div>
  `;
  abrir('modal-stats');
}
