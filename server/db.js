const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '..', 'data', 'cartas.db');

// Asegurar que exista el directorio
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ============ SCHEMA ============
db.exec(`
  CREATE TABLE IF NOT EXISTS partidas (
    codigo TEXT PRIMARY KEY,
    creada INTEGER NOT NULL,
    actualizada INTEGER NOT NULL,
    turno TEXT DEFAULT 'j1',
    modo_sexy INTEGER DEFAULT 0,
    solicitud_sexy TEXT,
    mazo TEXT NOT NULL,
    proxima_espejo INTEGER DEFAULT 0,
    inmunidad_hasta INTEGER,
    inmunidad_jugador TEXT,
    cartas_jugadas INTEGER DEFAULT 0,
    ronda_actual INTEGER DEFAULT 1,
    cartas_por_dia INTEGER DEFAULT 3,
    meta_comun TEXT,
    apuesta_meta TEXT,
    ultima_fecha_desbloqueo TEXT,
    dias_racha_activa INTEGER DEFAULT 1,
    ultima_fecha_juego_comun TEXT
  );

  CREATE TABLE IF NOT EXISTS jugadores (
    id TEXT PRIMARY KEY,
    codigo_partida TEXT NOT NULL,
    rol TEXT NOT NULL,
    nombre TEXT NOT NULL,
    telefono TEXT,
    mano TEXT NOT NULL,
    banco TEXT DEFAULT '[]',
    push_subscription TEXT,
    ultimo_visto INTEGER,
    cartas_cumplidas INTEGER DEFAULT 0,
    quejas INTEGER DEFAULT 0,
    no_quiero_puntos REAL DEFAULT 0,
    penalizaciones_pendientes INTEGER DEFAULT 0,
    dias_racha INTEGER DEFAULT 0,
    ultima_fecha_juego TEXT,
    FOREIGN KEY (codigo_partida) REFERENCES partidas(codigo) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS historial (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo_partida TEXT NOT NULL,
    jugador_id TEXT NOT NULL,
    jugador_nombre TEXT NOT NULL,
    carta_n INTEGER,
    carta_titulo TEXT,
    carta_descripcion TEXT,
    efecto_extra TEXT,
    cumplida INTEGER DEFAULT 0,
    timestamp INTEGER NOT NULL,
    FOREIGN KEY (codigo_partida) REFERENCES partidas(codigo) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS cartas_pendientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo_partida TEXT NOT NULL,
    destinatario_id TEXT NOT NULL,
    historial_id INTEGER NOT NULL,
    creada INTEGER NOT NULL,
    notificada_push INTEGER DEFAULT 0,
    notificada_whatsapp INTEGER DEFAULT 0,
    FOREIGN KEY (codigo_partida) REFERENCES partidas(codigo) ON DELETE CASCADE,
    FOREIGN KEY (historial_id) REFERENCES historial(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_pendientes_dest ON cartas_pendientes(destinatario_id);
  CREATE INDEX IF NOT EXISTS idx_historial_partida ON historial(codigo_partida);
`);

// ============ MIGRACIONES (para DBs existentes) ============
function addColumnIfNotExists(tabla, columna, tipo) {
  try {
    const cols = db.prepare(`PRAGMA table_info(${tabla})`).all();
    if (!cols.find(c => c.name === columna)) {
      db.exec(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${tipo}`);
      console.log(`✅ Migración: agregada columna ${columna} a ${tabla}`);
    }
  } catch (e) { console.error('Error migración:', e.message); }
}
addColumnIfNotExists('jugadores', 'quejas', 'INTEGER DEFAULT 0');
addColumnIfNotExists('jugadores', 'no_quiero_puntos', 'REAL DEFAULT 0');
addColumnIfNotExists('jugadores', 'penalizaciones_pendientes', 'INTEGER DEFAULT 0');
addColumnIfNotExists('jugadores', 'banco', "TEXT DEFAULT '[]'");
addColumnIfNotExists('partidas', 'ronda_actual', 'INTEGER DEFAULT 1');
addColumnIfNotExists('partidas', 'cartas_por_dia', 'INTEGER DEFAULT 3');
addColumnIfNotExists('partidas', 'meta_comun', 'TEXT');
addColumnIfNotExists('partidas', 'apuesta_meta', 'TEXT');
addColumnIfNotExists('partidas', 'ultima_fecha_desbloqueo', 'TEXT');
addColumnIfNotExists('partidas', 'dias_racha_activa', 'INTEGER DEFAULT 1');
addColumnIfNotExists('partidas', 'ultima_fecha_juego_comun', 'TEXT');

// ============ OPERACIONES ============

function generarCodigo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let codigo;
  do {
    codigo = '';
    for (let i = 0; i < 4; i++) {
      codigo += letras[Math.floor(Math.random() * letras.length)];
    }
  } while (existeCodigo(codigo));
  return codigo;
}

function existeCodigo(codigo) {
  return !!db.prepare('SELECT 1 FROM partidas WHERE codigo = ?').get(codigo);
}

function crearPartida(codigo, mazo) {
  const ahora = Date.now();
  db.prepare(`
    INSERT INTO partidas (codigo, creada, actualizada, mazo)
    VALUES (?, ?, ?, ?)
  `).run(codigo, ahora, ahora, JSON.stringify(mazo));
}

function agregarJugador(id, codigoPartida, rol, nombre, telefono, mano) {
  db.prepare(`
    INSERT INTO jugadores (id, codigo_partida, rol, nombre, telefono, mano, ultimo_visto)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, codigoPartida, rol, nombre, telefono || null, JSON.stringify(mano), Date.now());
}

function getPartida(codigo) {
  const p = db.prepare('SELECT * FROM partidas WHERE codigo = ?').get(codigo);
  if (!p) return null;
  const jugadores = db.prepare('SELECT * FROM jugadores WHERE codigo_partida = ?').all(codigo);
  return {
    ...p,
    mazo: JSON.parse(p.mazo),
    modo_sexy: !!p.modo_sexy,
    proxima_espejo: !!p.proxima_espejo,
    j1: jugadores.find(j => j.rol === 'j1') ? parseJugador(jugadores.find(j => j.rol === 'j1')) : null,
    j2: jugadores.find(j => j.rol === 'j2') ? parseJugador(jugadores.find(j => j.rol === 'j2')) : null
  };
}

function parseJugador(j) {
  return {
    ...j,
    mano: JSON.parse(j.mano),
    banco: j.banco ? JSON.parse(j.banco) : [],
    push_subscription: j.push_subscription ? JSON.parse(j.push_subscription) : null
  };
}

function actualizarPartida(codigo, cambios) {
  const sets = [];
  const values = [];
  for (const [k, v] of Object.entries(cambios)) {
    if (k === 'mazo') {
      sets.push('mazo = ?');
      values.push(JSON.stringify(v));
    } else if (typeof v === 'boolean') {
      sets.push(`${k} = ?`);
      values.push(v ? 1 : 0);
    } else {
      sets.push(`${k} = ?`);
      values.push(v);
    }
  }
  sets.push('actualizada = ?');
  values.push(Date.now());
  values.push(codigo);
  db.prepare(`UPDATE partidas SET ${sets.join(', ')} WHERE codigo = ?`).run(...values);
}

function actualizarJugador(id, cambios) {
  const sets = [];
  const values = [];
  for (const [k, v] of Object.entries(cambios)) {
    if (k === 'mano' || k === 'banco') {
      sets.push(`${k} = ?`);
      values.push(JSON.stringify(v));
    } else if (k === 'push_subscription') {
      sets.push('push_subscription = ?');
      values.push(v ? JSON.stringify(v) : null);
    } else {
      sets.push(`${k} = ?`);
      values.push(v);
    }
  }
  values.push(id);
  db.prepare(`UPDATE jugadores SET ${sets.join(', ')} WHERE id = ?`).run(...values);
}

function registrarHistorial(entrada) {
  const result = db.prepare(`
    INSERT INTO historial (codigo_partida, jugador_id, jugador_nombre, carta_n, carta_titulo, carta_descripcion, efecto_extra, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    entrada.codigo_partida,
    entrada.jugador_id,
    entrada.jugador_nombre,
    entrada.carta_n || null,
    entrada.carta_titulo || null,
    entrada.carta_descripcion || null,
    entrada.efecto_extra || null,
    Date.now()
  );
  return result.lastInsertRowid;
}

function getHistorial(codigoPartida, limite = 50) {
  return db.prepare(`
    SELECT * FROM historial 
    WHERE codigo_partida = ? 
    ORDER BY timestamp DESC 
    LIMIT ?
  `).all(codigoPartida, limite);
}

function crearCartaPendiente(codigoPartida, destinatarioId, historialId) {
  const result = db.prepare(`
    INSERT INTO cartas_pendientes (codigo_partida, destinatario_id, historial_id, creada)
    VALUES (?, ?, ?, ?)
  `).run(codigoPartida, destinatarioId, historialId, Date.now());
  return result.lastInsertRowid;
}

function getCartasPendientes(destinatarioId) {
  return db.prepare(`
    SELECT cp.*, h.carta_n, h.carta_titulo, h.carta_descripcion, h.jugador_nombre as de
    FROM cartas_pendientes cp
    JOIN historial h ON cp.historial_id = h.id
    WHERE cp.destinatario_id = ?
    ORDER BY cp.creada ASC
  `).all(destinatarioId);
}

function marcarCartaCumplida(pendienteId) {
  const p = db.prepare('SELECT historial_id FROM cartas_pendientes WHERE id = ?').get(pendienteId);
  if (p) {
    db.prepare('UPDATE historial SET cumplida = 1 WHERE id = ?').run(p.historial_id);
    db.prepare('DELETE FROM cartas_pendientes WHERE id = ?').run(pendienteId);
  }
}

function marcarNotificadoWhatsapp(pendienteId) {
  db.prepare('UPDATE cartas_pendientes SET notificada_whatsapp = 1 WHERE id = ?').run(pendienteId);
}

function getCartasPendientesSinWhatsapp(delayMs) {
  const limite = Date.now() - delayMs;
  return db.prepare(`
    SELECT cp.*, h.carta_titulo, h.jugador_nombre as de, j.telefono, j.nombre as dest_nombre
    FROM cartas_pendientes cp
    JOIN historial h ON cp.historial_id = h.id
    JOIN jugadores j ON cp.destinatario_id = j.id
    WHERE cp.notificada_whatsapp = 0 
      AND cp.creada < ?
      AND j.telefono IS NOT NULL
  `).all(limite);
}

function eliminarPartida(codigo) {
  db.prepare('DELETE FROM partidas WHERE codigo = ?').run(codigo);
}

// Inicializar si se ejecuta directamente
if (require.main === module) {
  console.log('✅ Base de datos inicializada en:', DB_PATH);
  console.log('Tablas creadas.');
  process.exit(0);
}

module.exports = {
  db,
  generarCodigo,
  crearPartida,
  agregarJugador,
  getPartida,
  actualizarPartida,
  actualizarJugador,
  registrarHistorial,
  getHistorial,
  crearCartaPendiente,
  getCartasPendientes,
  marcarCartaCumplida,
  marcarNotificadoWhatsapp,
  getCartasPendientesSinWhatsapp,
  eliminarPartida
};
