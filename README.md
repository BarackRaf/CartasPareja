# 💕 Cartas de Pareja

Juego de cartas para parejas con backend Node.js, Socket.io en tiempo real, notificaciones Web Push y respaldo por WhatsApp. Está pensado para durar **días o semanas** — las cartas persisten, te llegan notificaciones cuando te toca, y puedes cumplirlas cuando quieras.

Ahora incluye sistema de puntos de `No quiero`: cada `No quiero` suma `33.5` puntos y al llegar a `100` se descuenta `1 carta` del siguiente desbloqueo diario. También permite configurar una `meta en común` y una `apuesta` al crear la partida.

---

## ✨ Qué incluye

- **80 cartas** en 7 categorías (Actividades, Servicio, Comida, Retos, Picardía, Sexy, Comodines)
- **Sincronización en tiempo real** entre dos móviles (Socket.io)
- **Persistencia en SQLite** — cierra el navegador y el juego sigue
- **Notificaciones push web** nativas (sin Firebase)
- **Bot de WhatsApp** como respaldo: si no respondes en 5 minutos, te llega mensajito
- **Modo picante con consentimiento mutuo** — las cartas sexys solo se activan si ambos aceptan
- **PWA instalable** en pantalla de inicio (Android + iOS)
- **Inbox de cartas pendientes**, historial completo, stats de cumplimiento
- **Horas de silencio configurables** — no molesta en la madrugada

---

## 🏗️ Arquitectura

```
┌─────────────────┐       ┌──────────────────┐       ┌─────────────────┐
│  Móvil Juan     │◄─────►│  Servidor Node   │◄─────►│  Móvil Ella     │
│  (PWA)          │ WS    │  Express+Socket  │ WS    │  (PWA)          │
└─────────────────┘       │  SQLite          │       └─────────────────┘
                          │                  │
                          │  web-push (VAPID)│──► Notif push nativa
                          │  whatsapp-web.js │──► Mensaje WhatsApp
                          └──────────────────┘
```

**Cascada de notificaciones:**
1. Socket.io en tiempo real (si la app está abierta)
2. Web Push (si la PWA está instalada y navegador corre)
3. WhatsApp (si pasan 5 min sin que vea la carta)

---

## 🚀 Instalación local

### Requisitos

- **Node.js 18+**
- **Chromium o Chrome** instalado (para `whatsapp-web.js`)
- Dos teléfonos (o un navegador y un teléfono) para probar

### Pasos

```bash
# 1. Clonar/descargar el proyecto
cd cartas-pareja

# 2. Instalar dependencias
npm install

# 3. Generar claves VAPID para push notifications
npx web-push generate-vapid-keys
# Copia "Public Key" y "Private Key" — las pones en el .env
```

Ejemplo de output:

```
Public Key:  BHxyz...
Private Key: AbCdE...
```

```bash
# 4. Crear archivo .env
cp .env.example .env
# Edita .env con tu editor favorito
```

**Contenido mínimo del `.env` para probar local:**

```env
PORT=3000
PUBLIC_URL=http://localhost:3000

VAPID_PUBLIC_KEY=BHxyz...
VAPID_PRIVATE_KEY=AbCdE...
VAPID_EMAIL=tu-correo@ejemplo.com

WHATSAPP_ENABLED=true
QUIET_HOURS_START=23
QUIET_HOURS_END=8
FALLBACK_DELAY_MINUTES=5
```

```bash
# 5. Inicializar la base de datos
npm run init-db

# 6. Arrancar el servidor
npm start
```

La primera vez verás en la consola un **código QR** para escanear con WhatsApp:

```
📱 Escanea este QR con WhatsApp (Dispositivos vinculados):
[QR aquí]
```

**Importante:** usa un número de WhatsApp **dedicado al bot** (no tu número personal principal). Puede ser un número secundario, uno de trabajo o uno nuevo que compres solo para esto. Abre WhatsApp → Configuración → Dispositivos vinculados → Vincular dispositivo → Escanea.

Una vez escaneado:

```
✅ WhatsApp bot listo y conectado
🎴 Cartas de Pareja corriendo en:
   Local: http://localhost:3000
   Público: http://localhost:3000
```

### 7. Probar el juego

- En tu móvil abre `http://TU-IP-LOCAL:3000` (ej: `http://192.168.1.15:3000`)
  - Saca tu IP local con `ip addr` (Linux), `ipconfig` (Windows), o `ifconfig` (Mac)
  - Asegúrate de que ambos móviles estén en la misma WiFi
- Crea partida, comparte el código con tu pareja
- Ella se une desde su móvil
- ¡A jugar!

### Docker Compose

1. Configura tu `.env`
2. Levanta el contenedor:

```bash
docker compose up -d --build
```

3. Ve logs para escanear el QR de WhatsApp si aplica:

```bash
docker compose logs -f
```

---

## 🌐 Deploy en producción

### Opción A: Railway (recomendado, más fácil)

1. Crea cuenta en [railway.app](https://railway.app)
2. Sube tu proyecto a GitHub (repo privado está bien)
3. En Railway: **New Project → Deploy from GitHub repo**
4. Selecciona tu repo
5. Railway detecta el `Dockerfile` automáticamente
6. Ve a **Variables** y agrega:

```
VAPID_PUBLIC_KEY=BHxyz...
VAPID_PRIVATE_KEY=AbCdE...
VAPID_EMAIL=tu-correo@ejemplo.com
WHATSAPP_ENABLED=true
PUBLIC_URL=https://TU-PROYECTO.up.railway.app
QUIET_HOURS_START=23
QUIET_HOURS_END=8
FALLBACK_DELAY_MINUTES=5
```

7. Railway generará una URL tipo `https://cartas-pareja-production.up.railway.app`. Actualiza `PUBLIC_URL` con esa URL real.
8. Ve a **Volumes** y agrega un volumen persistente montado en `/app/data` para que la DB de SQLite y la sesión de WhatsApp no se pierdan al redeployar.
9. Ve a **Deployments → View Logs** en el primer deploy. Verás el QR de WhatsApp — escanéalo desde el móvil.

**⚠️ Importante sobre Railway:** El free tier tiene 500 horas/mes. Para un juego privado con dos personas es más que suficiente. Si llegas al límite, son ~$5 USD/mes.

### Opción B: Render

1. Crea cuenta en [render.com](https://render.com)
2. **New → Web Service → Conecta tu repo de GitHub**
3. Configuración:
   - **Environment:** Docker
   - **Region:** el más cercano a ti
   - **Instance Type:** Free (para probar) o Starter ($7/mes)
4. Agrega las mismas variables de entorno que en Railway
5. Agrega un **Disk** de 1GB montado en `/app/data`
6. Deploy
7. Revisa los logs para el QR de WhatsApp

### Opción C: VPS propio (DigitalOcean, Hetzner, etc.)

```bash
# Ejemplo en un Ubuntu fresco:
ssh root@tu-vps

# Instalar Docker
curl -fsSL https://get.docker.com | sh

# Clonar el proyecto
git clone https://github.com/tuusuario/cartas-pareja.git
cd cartas-pareja

# Crear .env con tus valores
nano .env

# Build y run
docker build -t cartas-pareja .
docker run -d \
  --name cartas \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  -v $(pwd)/.wwebjs_auth:/app/.wwebjs_auth \
  --env-file .env \
  --restart unless-stopped \
  cartas-pareja

# Ver los logs para escanear el QR
docker logs -f cartas
```

**Para HTTPS** (necesario para que funcionen las notificaciones push en prod), usa Caddy o Nginx con Let's Encrypt apuntando al puerto 3000. HTTPS es **obligatorio** para Web Push.

---

## 📲 Instalar como app (PWA)

Una vez el juego esté corriendo con HTTPS:

**Android (Chrome):**
1. Abre la URL del juego
2. Menú (⋮) → "Instalar aplicación" o "Añadir a pantalla de inicio"
3. Se agrega como icono igual que cualquier app

**iPhone (Safari):**
1. Abre la URL del juego (debe ser HTTPS)
2. Toca el botón de compartir ⬆️
3. "Añadir a pantalla de inicio"
4. **Importante:** las notificaciones push solo funcionan si **abres desde el icono de pantalla de inicio**, no desde Safari directamente

Una vez instalada, activen las notificaciones tocando el botón "🔔 Activar" dentro del juego.

---

## 🎮 Cómo funciona el juego

### Reparto
- 80 cartas en total
- Se barajan aleatoriamente al crear la partida
- 5 cartas para el creador (J1)
- 5 cartas para quien se une (J2)
- 70 cartas quedan en el mazo central

### Turnos
- El creador (J1) empieza
- En tu turno: **jugar una carta** o **pasar** (y robar 1 del mazo)
- Después del movimiento, cambia el turno

### Cartas sexys (cat. 6)
Bloqueadas por defecto. Para activarlas:
1. Cualquiera toca el toggle "🔥 Modo picante"
2. Al otro le llega una solicitud con botones "Sí / No"
3. Si ambos aceptan, se desbloquean las 12 cartas sexys
4. Se puede desactivar en cualquier momento

### Comodines (cat. 7) — 12 cartas estratégicas

| # | Carta | Efecto |
|---|---|---|
| 69 | Contraataque | Anula la última carta recibida |
| 70 | Reversa | La carta recibida regresa al remitente |
| 71 | +1 Obligación | Juega otra carta adicional tuya |
| 72 | Inmune | 10 min sin recibir cartas |
| 73 | Delay | Pospones un reto hasta mañana |
| 74 | Robo de carta | Le quitas una carta al azar a tu pareja |
| 75 | Carta espejo | La próxima carta aplica a ambos |
| 76 | Doble turno | Juegas 2 cartas seguidas |
| 77 | Silencio estratégico | 5 min sin que te pregunten nada |
| 78 | Secreto | Se guarda para usar sin aviso |
| 79 | Elegida | Eliges cualquier carta del mazo |
| 80 | Reset parcial | Descartas tu mano y tomas 5 nuevas |

---

## 🔔 Notificaciones

Cuando tu pareja te juega una carta:

1. **Al instante**: si tienes la app abierta, aparece un modal grande con animación y vibración.
2. **Push web** (si instalaste la PWA): notificación nativa con título, descripción e icono. Haces tap y se abre el juego.
3. **WhatsApp** (si pasan `FALLBACK_DELAY_MINUTES` sin que la veas): el bot te manda un mensaje tipo:

> 💕 *¡Cartas de Pareja!*
>
> Hola María, *Juan* te acaba de jugar una carta:
>
> 🎴 *Hazme reír*
> _Tienes 30 segundos para sacarme una risa real._
>
> 👉 Ábrela aquí: https://tujuego.app/?codigo=AMOR

### Horas de silencio

Las notificaciones push y WhatsApp **no se envían** entre las horas configuradas en `.env`:

```env
QUIET_HOURS_START=23   # 11 PM
QUIET_HOURS_END=8      # 8 AM
```

Las cartas quedan guardadas y llegan cuando pase el horario.

---

## 🗄️ Base de datos

SQLite en `data/cartas.db`. Tablas:

- **partidas**: código, turno, modo sexy, mazo, timestamps
- **jugadores**: id, rol (j1/j2), nombre, teléfono, mano, push_subscription, stats
- **historial**: todas las cartas jugadas con timestamp y si fueron cumplidas
- **cartas_pendientes**: inbox de cartas por cumplir, con flags de notificación

**Backup manual:**

```bash
# Hacer backup
cp data/cartas.db data/cartas-$(date +%Y%m%d).db.bak

# Restaurar
cp data/cartas-20260101.db.bak data/cartas.db
```

---

## 🐛 Troubleshooting

### "No se conecta el WhatsApp bot"

- Revisa que `WHATSAPP_ENABLED=true`
- Borra la carpeta `.wwebjs_auth/` y reinicia — forzará nuevo escaneo de QR
- Asegúrate de que Chromium esté instalado (`chromium --version`)
- Si usas Railway/Render, revisa los logs del contenedor para ver el QR

### "Las notificaciones push no funcionan"

- ¿Tu URL es **HTTPS**? (requerido, excepto localhost)
- ¿Las claves VAPID están bien en `.env`?
- En iPhone: ¿abriste desde el icono instalado, no desde Safari?
- Revisa en la consola del navegador que el Service Worker esté registrado
- Checa `chrome://serviceworker-internals/` (Chrome)

### "El QR de WhatsApp no aparece"

```bash
# Forzar re-autenticación
rm -rf .wwebjs_auth .wwebjs_cache
npm start
```

### "La DB se borró al redeployar"

En Railway/Render debes montar un **volumen persistente** en `/app/data`. Sin eso, cada redeploy borra la DB.

### "WhatsApp me baneó el número"

whatsapp-web.js usa un cliente no oficial. Para reducir el riesgo:

- **Usa un número dedicado al bot**, nunca el personal
- No envíes mensajes masivos
- No uses el bot para otras cosas
- Si te banean, se recupera pidiendo desbloqueo en WhatsApp Business Help

**Alternativa más segura:** cambia el bot a **Telegram Bot API** (oficial y gratuita). El código actual está estructurado para que puedas reemplazar `whatsapp-bot.js` fácilmente.

---

## 📂 Estructura del proyecto

```
cartas-pareja/
├── server/
│   ├── index.js              # Servidor Express + Socket.io
│   ├── db.js                 # SQLite — schema y operaciones
│   ├── game.js               # Lógica del juego y comodines
│   ├── cartas.js             # Las 80 cartas
│   ├── notifications.js      # Web Push VAPID
│   └── whatsapp-bot.js       # Bot WhatsApp
│
├── public/
│   ├── index.html            # PWA — 6 pantallas
│   ├── app.js                # Cliente Socket.io
│   ├── styles.css            # Estilos
│   ├── service-worker.js     # Push + cache
│   ├── manifest.json         # Config PWA
│   └── icons/
│       ├── icon-192.png
│       └── icon-512.png
│
├── data/                     # SQLite DB (generada al iniciar)
├── .wwebjs_auth/             # Sesión WhatsApp (generada al vincular)
├── package.json
├── Dockerfile
├── railway.json
├── .env.example
└── README.md
```

---

## 🔐 Privacidad

- La DB es **local** al servidor. Solo tú y tu pareja ven sus cartas.
- Los teléfonos solo se usan para enviarles WhatsApp a ustedes.
- El bot solo envía, no lee, otros mensajes.
- Las sesiones se guardan en `localStorage` del navegador de cada uno.
- Si borras la DB, se borra toda la historia.

**Nota importante sobre el modo picante:** el sistema requiere consentimiento explícito de ambas partes para desbloquear cartas sexys. Esto es una decisión de diseño deliberada para que todo lo que pase sea consensuado.

---

## 🎁 Ideas para extender

Ya tienes la base. Algunas features que puedes agregar:

- **Cartas personalizadas**: agregar endpoint para que creen sus propias cartas
- **Foto de prueba**: subir selfie al cumplir una carta
- **Racha de días**: incentivo tipo Duolingo
- **Temporadas**: reiniciar cada mes con stats acumulados
- **Mensaje privado**: junto a la carta, un texto personalizado
- **Modo multi-pareja**: si quieren compartirlo con amigos, permitir varias salas
- **Exportar historial**: PDF con todas las cartas jugadas como recuerdo

---

## 📝 Licencia

MIT — Úsalo, modifícalo, compártelo.

---

## 💡 Créditos

Hecho con Node.js, Socket.io, SQLite, whatsapp-web.js y cariño.

**¡Que se diviertan! 💕**
