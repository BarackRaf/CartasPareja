// Script para reiniciar la base de datos cuando actualices
// Uso: node server/reset-db.js
// ⚠️ Esto BORRA todas las partidas existentes

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'data', 'cartas.db');

if (fs.existsSync(DB_PATH)) {
  fs.unlinkSync(DB_PATH);
  console.log('✅ DB anterior borrada');
}

// Re-crear
require('./db');
console.log('✅ DB nueva lista con el esquema actualizado');
