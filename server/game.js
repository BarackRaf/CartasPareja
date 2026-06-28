const {
  CARTAS,
  getCartasJugables,
  CARTAS_BIENVENIDA,
  CARTAS_POR_DIA_DEFAULT,
  CARTAS_POR_DIA_MIN,
  CARTAS_POR_DIA_MAX,
  HORA_DESBLOQUEO
} = require('./cartas');
const dbops = require('./db');
const PUNTOS_NO_QUIERO = 33.5;
const UMBRAL_NO_QUIERO = 100;

function barajar(array) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Fecha local en formato YYYY-MM-DD (considera hora de desbloqueo 8 AM)
// Si son las 7 AM, cuenta como el día anterior. A partir de las 8 AM, es el día nuevo.
function getFechaJuego(fecha = new Date()) {
  const d = new Date(fecha);
  if (d.getHours() < HORA_DESBLOQUEO) {
    d.setDate(d.getDate() - 1);
  }
  return d.toISOString().slice(0, 10);
}

// Días de diferencia entre dos fechas YYYY-MM-DD
function diasDeDiferencia(fechaA, fechaB) {
  const a = new Date(fechaA + 'T00:00:00');
  const b = new Date(fechaB + 'T00:00:00');
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

// Reparte N cartas del banco a la mano de un jugador, balanceando categorías
function repartirDelBanco(banco, cantidad) {
  const bancoNormalizado = banco
    .map(item => (typeof item === 'object' && item !== null ? item.n : item))
    .filter(n => Number.isInteger(n));

  if (bancoNormalizado.length === 0) return { repartidas: [], bancoRestante: [] };
  if (bancoNormalizado.length <= cantidad) {
    return { repartidas: [...bancoNormalizado], bancoRestante: [] };
  }

  // Agrupar por categoría para balancear
  const porCategoria = {};
  bancoNormalizado.forEach(n => {
    const c = CARTAS.find(x => x.n === n);
    if (!c) return;
    if (!porCategoria[c.cat]) porCategoria[c.cat] = [];
    porCategoria[c.cat].push(n);
  });

  // Barajar cada grupo
  Object.keys(porCategoria).forEach(cat => {
    porCategoria[cat] = barajar(porCategoria[cat]);
  });

  // Tomar round-robin de categorías
  const categorias = barajar(Object.keys(porCategoria));
  const repartidas = [];
  let iteraciones = 0;
  while (repartidas.length < cantidad && iteraciones < 100) {
    let agregado = false;
    for (const cat of categorias) {
      if (repartidas.length >= cantidad) break;
      if (porCategoria[cat].length > 0) {
        repartidas.push(porCategoria[cat].shift());
        agregado = true;
      }
    }
    if (!agregado) break;
    iteraciones++;
  }

  const bancoRestante = bancoNormalizado.filter(n => !repartidas.includes(n));
  return { repartidas, bancoRestante };
}

function repararManoInicialJugador(jugadorId, mano, banco) {
  if (!jugadorId || !Array.isArray(mano) || !Array.isArray(banco)) return false;
  if (mano.length > 0 || banco.length === 0) return false;

  const { repartidas, bancoRestante } = repartirDelBanco(banco, CARTAS_BIENVENIDA);
  if (repartidas.length === 0) return false;

  dbops.actualizarJugador(jugadorId, {
    mano: repartidas,
    banco: bancoRestante
  });
  return true;
}

function repararManosInicialesSiHaceFalta(codigoPartida) {
  const partida = dbops.getPartida(codigoPartida);
  if (!partida) return false;

  const esInicioSinJugar = (partida.cartas_jugadas || 0) === 0 && (partida.ronda_actual || 1) === 1;
  if (!esInicioSinJugar) return false;

  let reparada = false;
  reparada = repararManoInicialJugador(partida.j1?.id, partida.j1?.mano, partida.j1?.banco) || reparada;
  reparada = repararManoInicialJugador(partida.j2?.id, partida.j2?.mano, partida.j2?.banco) || reparada;
  return reparada;
}

function iniciarPartida(nombreJ1, telefonoJ1, cartasPorDia = CARTAS_POR_DIA_DEFAULT, metaComun = '', apuestaMeta = '') {
  const codigo = dbops.generarCodigo();
  const jugables = getCartasJugables().map(c => c.n);

  // Separar comodines del resto (para repartir los comodines también)
  const mazoTotal = [...jugables];
  const mezclado = barajar(mazoTotal);

  // Partir en dos mazos iguales para cada jugador (~34 cartas c/u si hay 68 jugables)
  const mitad = Math.floor(mezclado.length / 2);
  const mazoJ1 = mezclado.slice(0, mitad);
  const mazoJ2 = mezclado.slice(mitad);

  // Bienvenida: 3 cartas a mano, resto a banco
  const { repartidas: bienvenidaJ1, bancoRestante: bancoJ1 } = repartirDelBanco(mazoJ1, CARTAS_BIENVENIDA);

  const cpd = Math.max(CARTAS_POR_DIA_MIN, Math.min(CARTAS_POR_DIA_MAX, cartasPorDia));
  const hoy = getFechaJuego();

  dbops.crearPartida(codigo, []); // mazo central vacío (cada uno tiene su propio banco)
  dbops.db.prepare(`
    UPDATE partidas SET cartas_por_dia = ?, meta_comun = ?, apuesta_meta = ?, ultima_fecha_desbloqueo = ?, dias_racha_activa = 1
    WHERE codigo = ?
  `).run(cpd, metaComun || null, apuestaMeta || null, hoy, codigo);

  // Guardar mazo de J2 temporalmente en "mazo" de la partida (se usa al unirse)
  dbops.actualizarPartida(codigo, { mazo: mazoJ2 });

  const idJ1 = `j1_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  dbops.agregarJugador(idJ1, codigo, 'j1', nombreJ1, telefonoJ1, bienvenidaJ1);
  dbops.actualizarJugador(idJ1, { banco: bancoJ1 });

  return { codigo, jugadorId: idJ1, cartasPorDia: cpd };
}

function unirsePartida(codigo, nombreJ2, telefonoJ2) {
  const partida = dbops.getPartida(codigo);
  if (!partida) return { ok: false, razon: 'no_existe' };
  if (partida.j2) return { ok: false, razon: 'llena' };

  // El mazo de j2 estaba guardado en partida.mazo
  const mazoJ2 = [...partida.mazo];
  const { repartidas: bienvenidaJ2, bancoRestante: bancoJ2 } = repartirDelBanco(mazoJ2, CARTAS_BIENVENIDA);

  // Limpiar mazo central
  dbops.actualizarPartida(codigo, { mazo: [] });

  const idJ2 = `j2_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  dbops.agregarJugador(idJ2, codigo, 'j2', nombreJ2, telefonoJ2, bienvenidaJ2);
  dbops.actualizarJugador(idJ2, { banco: bancoJ2 });

  return { ok: true, jugadorId: idJ2 };
}

function getCartaInfo(n) {
  return CARTAS.find(c => c.n === n);
}

function aplicarDesbloqueoConPenalizacion(jugador, cartasADesbloquear) {
  if (!jugador) return { cartasRecibidas: 0, penalizacionAplicada: 0, penalizacionesPendientes: 0 };

  const penalizacionesPendientes = jugador.penalizaciones_pendientes || 0;
  const penalizacionAplicada = Math.min(cartasADesbloquear, penalizacionesPendientes);
  const cartasNetas = Math.max(0, cartasADesbloquear - penalizacionAplicada);
  const { repartidas, bancoRestante } = repartirDelBanco(jugador.banco, cartasNetas);

  dbops.actualizarJugador(jugador.id, {
    mano: [...jugador.mano, ...repartidas],
    banco: bancoRestante,
    penalizaciones_pendientes: penalizacionesPendientes - penalizacionAplicada
  });

  return {
    cartasRecibidas: repartidas.length,
    penalizacionAplicada,
    penalizacionesPendientes: penalizacionesPendientes - penalizacionAplicada
  };
}

// ============ DESBLOQUEO DIARIO ============
// Se ejecuta cuando alguien entra a la app o cada hora desde el servidor
function procesarDesbloqueoDiario(codigoPartida) {
  const partida = dbops.getPartida(codigoPartida);
  if (!partida || !partida.j1 || !partida.j2) return { desbloqueo: false };

  const hoy = getFechaJuego();
  const ultima = partida.ultima_fecha_desbloqueo;
  if (ultima === hoy) return { desbloqueo: false }; // ya se hizo hoy

  // Calcular cuántos días han pasado
  const diasPasados = ultima ? diasDeDiferencia(ultima, hoy) : 1;
  const cartasPorDia = partida.cartas_por_dia || CARTAS_POR_DIA_DEFAULT;
  const cartasADesbloquear = Math.max(1, diasPasados) * cartasPorDia;

  const desbloqueoJ1 = aplicarDesbloqueoConPenalizacion(partida.j1, cartasADesbloquear);
  const desbloqueoJ2 = aplicarDesbloqueoConPenalizacion(partida.j2, cartasADesbloquear);

  // ============ RACHA ============
  // La racha avanza si AMBOS jugaron al menos 1 carta ayer
  const ayer = new Date(hoy + 'T00:00:00');
  ayer.setDate(ayer.getDate() - 1);
  const fechaAyer = ayer.toISOString().slice(0, 10);

  let nuevaRacha = partida.dias_racha_activa || 1;

  if (partida.ultima_fecha_juego_comun === fechaAyer) {
    // Ambos jugaron ayer, avanza la racha
    nuevaRacha += diasPasados;
  } else if (diasPasados > 1) {
    // Se saltaron días, racha a 1
    nuevaRacha = 1;
  } else if (partida.ultima_fecha_juego_comun && partida.ultima_fecha_juego_comun !== fechaAyer) {
    // Un día sin jugar = racha se rompe
    nuevaRacha = 1;
  }

  dbops.actualizarPartida(codigoPartida, {
    ultima_fecha_desbloqueo: hoy,
    dias_racha_activa: nuevaRacha
  });

  // Registrar en historial
  dbops.registrarHistorial({
    codigo_partida: codigoPartida,
    jugador_id: 'SISTEMA',
    jugador_nombre: 'Sistema',
    carta_titulo: `🎁 Día nuevo`,
    carta_descripcion: `Día nuevo: ${partida.j1.nombre} recibió ${desbloqueoJ1.cartasRecibidas} y ${partida.j2.nombre} recibió ${desbloqueoJ2.cartasRecibidas} cartas.`
  });

  return {
    desbloqueo: true,
    cartasDesbloqueadas: cartasADesbloquear,
    racha: nuevaRacha,
    detalle: {
      j1: desbloqueoJ1,
      j2: desbloqueoJ2
    }
  };
}

// Actualiza fecha de último juego y maneja racha
function actualizarFechaJuego(codigoPartida) {
  const partida = dbops.getPartida(codigoPartida);
  if (!partida || !partida.j1 || !partida.j2) return;

  const hoy = getFechaJuego();

  // Solo actualizar si AMBOS jugaron hoy
  const j1JugoHoy = partida.j1.ultima_fecha_juego === hoy;
  const j2JugoHoy = partida.j2.ultima_fecha_juego === hoy;

  if (j1JugoHoy && j2JugoHoy) {
    dbops.actualizarPartida(codigoPartida, { ultima_fecha_juego_comun: hoy });
  }
}

// ============ REINICIO DE RONDA ============
function verificarReinicio(codigoPartida) {
  const partida = dbops.getPartida(codigoPartida);
  if (!partida || !partida.j1 || !partida.j2) return false;

  // Reinicio si ambos tienen 0 en mano Y 0 en banco
  const j1Vacio = partida.j1.mano.length === 0 && partida.j1.banco.length === 0;
  const j2Vacio = partida.j2.mano.length === 0 && partida.j2.banco.length === 0;

  if (j1Vacio && j2Vacio) {
    const jugables = getCartasJugables().map(c => c.n);
    const mezclado = barajar(jugables);
    const mitad = Math.floor(mezclado.length / 2);
    const mazoJ1 = mezclado.slice(0, mitad);
    const mazoJ2 = mezclado.slice(mitad);

    const { repartidas: manoJ1, bancoRestante: bancoJ1 } = repartirDelBanco(mazoJ1, CARTAS_BIENVENIDA);
    const { repartidas: manoJ2, bancoRestante: bancoJ2 } = repartirDelBanco(mazoJ2, CARTAS_BIENVENIDA);

    dbops.actualizarJugador(partida.j1.id, { mano: manoJ1, banco: bancoJ1 });
    dbops.actualizarJugador(partida.j2.id, { mano: manoJ2, banco: bancoJ2 });
    dbops.actualizarPartida(codigoPartida, {
      ronda_actual: (partida.ronda_actual || 1) + 1,
      ultima_fecha_desbloqueo: getFechaJuego()
    });

    dbops.registrarHistorial({
      codigo_partida: codigoPartida,
      jugador_id: 'SISTEMA',
      jugador_nombre: 'Sistema',
      carta_titulo: '🔄 Nueva ronda',
      carta_descripcion: `Ronda ${(partida.ronda_actual || 1) + 1}: se barajaron las cartas de nuevo.`
    });
    return true;
  }
  return false;
}

// Aplica el efecto de una carta
function aplicarCarta(codigoPartida, jugadorId, cartaN) {
  const partida = dbops.getPartida(codigoPartida);
  if (!partida) return { ok: false, razon: 'no_existe' };
  if (!partida.j1 || !partida.j2) return { ok: false, razon: 'partida_incompleta' };

  const yo = partida.j1.id === jugadorId ? partida.j1 : partida.j2;
  const pareja = partida.j1.id === jugadorId ? partida.j2 : partida.j1;
  const miRol = yo.rol;
  const suRol = pareja.rol;

  if (partida.inmunidad_jugador === suRol && partida.inmunidad_hasta && Date.now() < partida.inmunidad_hasta) {
    return { ok: false, razon: 'oponente_inmune', hasta: partida.inmunidad_hasta };
  }

  const carta = getCartaInfo(cartaN);
  if (!carta) return { ok: false, razon: 'carta_invalida' };
  if (!yo.mano.includes(cartaN)) return { ok: false, razon: 'no_tienes_esa_carta' };

  const nuevaMano = yo.mano.filter(n => n !== cartaN);

  let efectoExtra = '';
  const cambiosPartida = {};
  const cambiosJugador = { mano: nuevaMano };
  const cambiosPareja = {};
  let destinatarioDeCarta = suRol;

  // ============ COMODINES ============
  switch (cartaN) {
    case 69:
      efectoExtra = 'anula la última carta';
      break;
    case 70:
      efectoExtra = 'la carta anterior regresa al remitente';
      break;
    case 71:
      efectoExtra = 'suma una carta adicional';
      break;
    case 72:
      cambiosPartida.inmunidad_jugador = miRol;
      cambiosPartida.inmunidad_hasta = Date.now() + 10 * 60 * 1000;
      efectoExtra = 'eres inmune por 10 minutos';
      destinatarioDeCarta = miRol;
      break;
    case 73:
      efectoExtra = 'pospones un reto hasta mañana';
      destinatarioDeCarta = miRol;
      break;
    case 74:
      if (pareja.mano.length > 0) {
        const idx = Math.floor(Math.random() * pareja.mano.length);
        const robada = pareja.mano[idx];
        cambiosPareja.mano = pareja.mano.filter((_, i) => i !== idx);
        cambiosJugador.mano = [...nuevaMano, robada];
        const cartaRobadaInfo = getCartaInfo(robada);
        efectoExtra = `robó "${cartaRobadaInfo.t}" a ${pareja.nombre}`;
      } else {
        efectoExtra = 'no había cartas para robar';
      }
      break;
    case 75:
      cambiosPartida.proxima_espejo = true;
      efectoExtra = 'la próxima carta afecta a ambos';
      destinatarioDeCarta = miRol;
      break;
    case 76:
      efectoExtra = 'juegas otra carta seguida';
      destinatarioDeCarta = miRol;
      break;
    case 77:
      efectoExtra = '5 min sin preguntas';
      break;
    case 78:
      efectoExtra = 'carta guardada para usar sin aviso';
      destinatarioDeCarta = miRol;
      cambiosJugador.mano = [...nuevaMano, cartaN];
      break;
    case 79:
      efectoExtra = 'elige cualquier carta del baúl';
      destinatarioDeCarta = miRol;
      break;
    case 80:
      // Reset: descarta mano actual y toma 5 del banco
      const { repartidas, bancoRestante } = repartirDelBanco(yo.banco, 5);
      cambiosJugador.mano = repartidas;
      cambiosJugador.banco = bancoRestante;
      efectoExtra = 'descartaste y tomaste 5 nuevas del baúl';
      destinatarioDeCarta = miRol;
      break;
  }

  if (partida.proxima_espejo && cartaN !== 75) {
    efectoExtra = (efectoExtra ? efectoExtra + ' · ' : '') + 'espejo: ambos cumplen';
    cambiosPartida.proxima_espejo = false;
  }

  cambiosPartida.cartas_jugadas = (partida.cartas_jugadas || 0) + 1;
  cambiosJugador.ultima_fecha_juego = getFechaJuego();

  dbops.actualizarJugador(yo.id, cambiosJugador);
  if (Object.keys(cambiosPareja).length > 0) {
    dbops.actualizarJugador(pareja.id, cambiosPareja);
  }
  if (Object.keys(cambiosPartida).length > 0) {
    dbops.actualizarPartida(codigoPartida, cambiosPartida);
  }

  const historialId = dbops.registrarHistorial({
    codigo_partida: codigoPartida,
    jugador_id: yo.id,
    jugador_nombre: yo.nombre,
    carta_n: cartaN,
    carta_titulo: carta.t,
    carta_descripcion: carta.d,
    efecto_extra: efectoExtra || null
  });

  let pendienteId = null;
  if (destinatarioDeCarta === suRol) {
    pendienteId = dbops.crearCartaPendiente(codigoPartida, pareja.id, historialId);
  } else if (cartaN === 74) {
    pendienteId = dbops.crearCartaPendiente(codigoPartida, pareja.id, historialId);
  }

  // Actualizar fecha de juego común
  actualizarFechaJuego(codigoPartida);

  // Verificar si ambos se quedaron sin cartas (reinicio)
  const reinicio = verificarReinicio(codigoPartida);
  const partidaActualizada = dbops.getPartida(codigoPartida);

  return {
    ok: true,
    carta,
    efectoExtra,
    historialId,
    pendienteId,
    destinatarioRol: destinatarioDeCarta,
    destinatarioId: destinatarioDeCarta === miRol ? yo.id : pareja.id,
    reinicio,
    partidaActualizada
  };
}

function cumplirCartaPendiente(pendienteId, jugadorId, accion = 'cumplir') {
  const { db } = require('./db');
  const pendiente = db.prepare('SELECT * FROM cartas_pendientes WHERE id = ?').get(pendienteId);
  if (!pendiente) return { ok: false, razon: 'no_existe' };
  if (pendiente.destinatario_id !== jugadorId) return { ok: false, razon: 'no_eres_destinatario' };

  if (accion === 'posponer') {
    return { ok: true, estado: 'pospuesta' };
  }

  dbops.marcarCartaCumplida(pendienteId);

  const jugador = db.prepare('SELECT cartas_cumplidas, quejas, no_quiero_puntos, penalizaciones_pendientes FROM jugadores WHERE id = ?').get(jugadorId);
  if (jugador) {
    if (accion === 'cumplir') {
      dbops.actualizarJugador(jugadorId, { cartas_cumplidas: (jugador.cartas_cumplidas || 0) + 1 });
    } else if (accion === 'quejarse') {
      const puntosActuales = Number(jugador.no_quiero_puntos || 0);
      const puntosAcumulados = puntosActuales + PUNTOS_NO_QUIERO;
      const nuevasPenalizaciones = Math.floor(puntosAcumulados / UMBRAL_NO_QUIERO);
      const puntosRestantes = Number((puntosAcumulados % UMBRAL_NO_QUIERO).toFixed(2));
      dbops.actualizarJugador(jugadorId, {
        quejas: (jugador.quejas || 0) + 1,
        no_quiero_puntos: puntosRestantes,
        penalizaciones_pendientes: (jugador.penalizaciones_pendientes || 0) + nuevasPenalizaciones
      });
      return {
        ok: true,
        estado: accion,
        puntosSumados: PUNTOS_NO_QUIERO,
        puntosRestantes,
        penalizacionesPendientes: (jugador.penalizaciones_pendientes || 0) + nuevasPenalizaciones,
        nuevaPenalizacion: nuevasPenalizaciones > 0
      };
    }
  }

  return { ok: true, estado: accion };
}

// Calcula tiempo restante hasta próximo desbloqueo (ms)
function tiempoHastaProximoDesbloqueo() {
  const ahora = new Date();
  const proxima = new Date(ahora);
  proxima.setHours(HORA_DESBLOQUEO, 0, 0, 0);
  if (ahora.getHours() >= HORA_DESBLOQUEO) {
    proxima.setDate(proxima.getDate() + 1);
  }
  return proxima.getTime() - ahora.getTime();
}

module.exports = {
  iniciarPartida,
  unirsePartida,
  aplicarCarta,
  cumplirCartaPendiente,
  getCartaInfo,
  procesarDesbloqueoDiario,
  repararManosInicialesSiHaceFalta,
  tiempoHastaProximoDesbloqueo,
  verificarReinicio,
  getFechaJuego
};
