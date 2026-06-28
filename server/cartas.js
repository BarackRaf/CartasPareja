// Las 80 cartas del mazo de parejas.
// cat: 1=Actividades, 2=Servicio, 3=Comida, 4=Retos, 5=Picardía, 6=Sexy (oculto), 7=Comodines
// wa: true = manda notificación de WhatsApp (requiere presencia/planeación)
// sexy: true = cartas ocultas por ahora

const CARTAS = [
  // Categoría 1: Poder de Actividad (1-12) — todas requieren verse
  { n: 1, cat: 1, nom: 'Actividades', t: 'Te vienes sí o sí', d: 'Elijo una actividad y me acompañas con buena actitud.', wa: true },
  { n: 2, cat: 1, nom: 'Actividades', t: 'Maratón obligado', d: 'Vemos al menos mi hobby favorito o serie que yo elija.', wa: true },
  { n: 3, cat: 1, nom: 'Actividades', t: 'Tour personal', d: 'Te muestro algo que amo y haces preguntas como si fuera fascinante.', wa: true },
  { n: 4, cat: 1, nom: 'Actividades', t: 'Cambio de plan', d: 'Cambiamos lo que íbamos a hacer por lo que yo quiera ahora.', wa: true },
  { n: 5, cat: 1, nom: 'Actividades', t: 'Momento musical', d: 'Escuchas conmigo 3 canciones que me encantan.', wa: true },
  { n: 6, cat: 1, nom: 'Actividades', t: 'Mini aventura', d: 'Salimos a caminar donde yo decida.', wa: true },
  { n: 7, cat: 1, nom: 'Actividades', t: 'Aprende conmigo', d: 'Te enseño algo que me gusta hacer y tú lo intentas.', wa: true },
  { n: 8, cat: 1, nom: 'Actividades', t: 'Tiempo de silencio', d: '15 minutos sin pantallas conmigo, solo presencia.', wa: true },
  { n: 9, cat: 1, nom: 'Actividades', t: 'Baile improvisado', d: 'Bailamos 2 canciones que yo elija, sin pena.', wa: true },
  { n: 10, cat: 1, nom: 'Actividades', t: 'Foto juntos', d: 'Nos tomamos una foto bonita que yo publique si quiero.', wa: true },
  { n: 11, cat: 1, nom: 'Actividades', t: 'Planeemos algo', d: 'Planeamos juntos una cita futura por 15 minutos.', wa: true },
  { n: 12, cat: 1, nom: 'Actividades', t: 'Juego elegido', d: 'Jugamos el juego que yo escoja por 30 minutos.', wa: true },

  // Categoría 2: Servicio Personal (13-24)
  { n: 13, cat: 2, nom: 'Servicio', t: 'Asistente personal', d: '20 minutos haciendo lo que yo pida (decente).', wa: true },
  { n: 14, cat: 2, nom: 'Servicio', t: 'Antojo cumplido', d: 'Consigues lo que tengo antojo de comer.', wa: true },
  { n: 15, cat: 2, nom: 'Servicio', t: 'Quiero cariño', d: 'Abrazos ilimitados por 10 minutos.', wa: true },
  { n: 16, cat: 2, nom: 'Servicio', t: 'Peluche emergencia', d: 'Masaje de 10 minutos donde yo elija (decente).', wa: true },
  { n: 17, cat: 2, nom: 'Servicio', t: 'Terapia express', d: 'Me escuchas 10 minutos sin interrumpir.', wa: true },
  { n: 18, cat: 2, nom: 'Servicio', t: 'Cuidado extremo', d: 'Me preparas cama, cobija, bebida y me apapachas.', wa: true },
  { n: 19, cat: 2, nom: 'Servicio', t: 'Postre sorpresa', d: 'Me traes o preparas un postre que me guste.', wa: true },
  { n: 20, cat: 2, nom: 'Servicio', t: 'Chófer por un momento', d: 'Me llevas al destino inmediato sin quejarte.', wa: true },
  { n: 21, cat: 2, nom: 'Servicio', t: 'Organiza por mí', d: 'Me das 30 minutos de ayuda con algo que necesite.', wa: true },
  { n: 22, cat: 2, nom: 'Servicio', t: 'Detective personal', d: 'Encuentras algo que perdí.', wa: true },
  { n: 23, cat: 2, nom: 'Servicio', t: 'Modo enfermería', d: 'Si me siento mal, te encargas de mí 30 min.', wa: true },
  { n: 24, cat: 2, nom: 'Servicio', t: 'Té o café', d: 'Me preparas mi bebida favorita justo como me gusta.', wa: true },

  // Categoría 3: Comida y Bebida (25-34)
  { n: 25, cat: 3, nom: 'Comida', t: 'Robo legal', d: 'Me quedo con un pedazo de tu comida sin réplica.', wa: true },
  { n: 26, cat: 3, nom: 'Comida', t: 'Cuidado legal', d: 'Me quedo con lo que yo quiera de tu plato.', wa: true },
  { n: 27, cat: 3, nom: 'Comida', t: 'Elijo postre', d: 'Yo decido el postre o dulce del día.', wa: true },
  { n: 28, cat: 3, nom: 'Comida', t: 'Chef del día', d: 'Me cocinas o preparas algo que yo elija.', wa: true },
  { n: 29, cat: 3, nom: 'Comida', t: 'Brindis obligatorio', d: 'Hacemos un brindis con lo que haya, por algo lindo.', wa: true },
  { n: 30, cat: 3, nom: 'Comida', t: 'Bocado compartido', d: 'Me das 3 bocados de tu comida favorita.', wa: true },
  { n: 31, cat: 3, nom: 'Comida', t: 'Cena a ciegas', d: 'Me das de comer con los ojos cerrados (cosas ricas).', wa: true },
  { n: 32, cat: 3, nom: 'Comida', t: 'Picnic express', d: 'Armamos un picnic improvisado donde yo elija.', wa: true },
  { n: 33, cat: 3, nom: 'Comida', t: 'Antojo nocturno', d: 'Me acompañas por mi antojo aunque sea tarde.', wa: true },
  { n: 34, cat: 3, nom: 'Comida', t: 'Cena romántica', d: 'Armamos una cena con velas y música suave.', wa: true },

  // Categoría 4: Retos Divertidos y Románticos (35-46) — mixto (algunos se pueden por chat)
  { n: 35, cat: 4, nom: 'Retos', t: 'Hazme reír', d: 'Tienes 30 segundos para sacarme una risa real.', timer: 30, wa: true },
  { n: 36, cat: 4, nom: 'Retos', t: 'Piropo obligatorio', d: 'Dices 3 cosas lindas sobre mí.', wa: false },
  { n: 37, cat: 4, nom: 'Retos', t: 'Cita sorpresa', d: 'Organiza una mini-cita de 10 min en casa.', wa: true },
  { n: 38, cat: 4, nom: 'Retos', t: 'Danza ridícula', d: 'Bailamos algo tonto por 20 segundos.', timer: 20, wa: true },
  { n: 39, cat: 4, nom: 'Retos', t: 'Foto boba', d: 'Sacamos una selfie haciendo caras raras.', wa: true },
  { n: 40, cat: 4, nom: 'Retos', t: 'Palabra secreta', d: 'Inventamos una palabra o chiste interno.', wa: false },
  { n: 41, cat: 4, nom: 'Retos', t: 'Algo que te guste de mí', d: 'Dime lo primero que piensas.', wa: false },
  { n: 42, cat: 4, nom: 'Retos', t: 'Reto de risa silenciosa', d: 'Me haces reír sin hablar.', wa: true },
  { n: 43, cat: 4, nom: 'Retos', t: 'Carta nostálgica', d: 'Me dices un recuerdo bonito de nosotros.', wa: false },
  { n: 44, cat: 4, nom: 'Retos', t: 'Tu canción para mí', d: 'Elige una canción que te recuerde a mí.', wa: false },
  { n: 45, cat: 4, nom: 'Retos', t: 'Caminata juntos', d: 'Me das la mano y caminamos juntos donde yo decida.', wa: true },
  { n: 46, cat: 4, nom: 'Retos', t: 'Historias cruzadas', d: 'Inventamos una mini historia juntos.', wa: true },

  // Categoría 5: Picardía PG-13 (47-56) — todas requieren verse
  { n: 47, cat: 5, nom: 'Picardía', t: 'Besos instantáneos', d: 'Un beso donde yo elija (apto para sala).', wa: true },
  { n: 48, cat: 5, nom: 'Picardía', t: 'Pausa romántica', d: '3 minutos de caricias suaves.', timer: 180, wa: true },
  { n: 49, cat: 5, nom: 'Picardía', t: 'Abrazo pegadito', d: '2 minutos abrazados sin hablar.', timer: 120, wa: true },
  { n: 50, cat: 5, nom: 'Picardía', t: 'Mirada que dice todo', d: 'Me miras bonito 10 segundos.', timer: 10, wa: true },
  { n: 51, cat: 5, nom: 'Picardía', t: 'Manos entrelazadas', d: 'Mantén mi mano hasta que yo suelte.', wa: true },
  { n: 52, cat: 5, nom: 'Picardía', t: 'Susurro dulce', d: 'Me susurras algo lindo al oído.', wa: true },
  { n: 53, cat: 5, nom: 'Picardía', t: 'Escoge un aroma', d: 'Elijo perfume o crema que usarás hoy.', wa: true },
  { n: 54, cat: 5, nom: 'Picardía', t: 'Guía mis manos', d: 'Dejo mis manos donde tú quieras (PG-13).', wa: true },
  { n: 55, cat: 5, nom: 'Picardía', t: 'Cuerpito cerca', d: 'Te acercas a mí sin decir nada durante 20 seg.', timer: 20, wa: true },
  { n: 56, cat: 5, nom: 'Picardía', t: 'Besos escondidos', d: 'Me das besitos discretos en 3 lugares aptos.', wa: true },

  // Categoría 6: Cosas Sexys (57-68) - OCULTAS cuando MODO_SEXY_DISPONIBLE=false
  { n: 57, cat: 6, nom: 'Sexy', t: 'Besos donde yo pida', d: 'Beso en el lugar que yo elija.', sexy: true, wa: true },
  { n: 58, cat: 6, nom: 'Sexy', t: 'Toques guiados', d: 'Te digo cómo quiero que me toques (suave).', sexy: true, wa: true },
  { n: 59, cat: 6, nom: 'Sexy', t: 'Palabras caliente', d: 'Me dices algo sexy con mi nombre.', sexy: true, wa: true },
  { n: 60, cat: 6, nom: 'Sexy', t: 'Caricias íntimas', d: 'Caricias suaves con intención.', sexy: true, wa: true },
  { n: 61, cat: 6, nom: 'Sexy', t: 'Encanto visual', d: 'Momento de acercamiento sin interrupciones.', sexy: true, wa: true },
  { n: 62, cat: 6, nom: 'Sexy', t: 'Spoiler sensual', d: 'Me dices algo que quieres hacer conmigo más tarde.', sexy: true, wa: true },
  { n: 63, cat: 6, nom: 'Sexy', t: 'Acción lenta', d: 'Te mueves cerca de mí en cámara lenta (sexy).', sexy: true, wa: true },
  { n: 64, cat: 6, nom: 'Sexy', t: 'Tócame así', d: 'Una instrucción íntima breve.', sexy: true, wa: true },
  { n: 65, cat: 6, nom: 'Sexy', t: 'Reto sexy sorpresa', d: 'Inventas un reto erótico suave para ese momento.', sexy: true, wa: true },
  { n: 66, cat: 6, nom: 'Sexy', t: 'Chequeo corporal', d: 'Recorres mi cuerpo con tus manos (nivel suave).', sexy: true, wa: true },
  { n: 67, cat: 6, nom: 'Sexy', t: 'Beso robado', d: 'Tomas un beso intenso cuando menos lo espere.', sexy: true, wa: true },
  { n: 68, cat: 6, nom: 'Sexy', t: 'Mirada cómplice', d: 'Me miras como si estuviéramos solos en el mundo.', sexy: true, wa: true },

  // Categoría 7: Comodines (69-80) — estratégicos, NO notifican WhatsApp
  { n: 69, cat: 7, nom: 'Comodín', t: 'Contraataque', d: 'Anulo tu carta. No cumplo lo que me pediste.', wa: false },
  { n: 70, cat: 7, nom: 'Comodín', t: 'Reversa', d: 'Todo lo que me pediste, ahora lo haces tú.', wa: false },
  { n: 71, cat: 7, nom: 'Comodín', t: '+1 Obligación', d: 'Además de tu carta, agrego una mía.', wa: false },
  { n: 72, cat: 7, nom: 'Comodín', t: 'Inmune', d: 'No me puedes jugar cartas por 10 minutos.', wa: false },
  { n: 73, cat: 7, nom: 'Comodín', t: 'Delay', d: 'Puedo posponer un reto hasta mañana.', wa: false },
  { n: 74, cat: 7, nom: 'Comodín', t: 'Robo de carta', d: 'Te quito una carta al azar.', wa: false },
  { n: 75, cat: 7, nom: 'Comodín', t: 'Carta espejo', d: 'La que uses me pides, la recibes tú también.', wa: false },
  { n: 76, cat: 7, nom: 'Comodín', t: 'Doble carta', d: 'Juegas 2 cartas seguidas.', wa: false },
  { n: 77, cat: 7, nom: 'Comodín', t: 'Silencio estratégico', d: 'No me puedes preguntar por qué hago algo por 5 min.', wa: false },
  { n: 78, cat: 7, nom: 'Comodín', t: 'Secreto', d: 'Juego esta carta cuando quiera, sin aviso.', wa: false },
  { n: 79, cat: 7, nom: 'Comodín', t: 'Elegida', d: 'Elijo cualquier carta de la pila y la hago válida al instante.', wa: false },
  { n: 80, cat: 7, nom: 'Comodín', t: 'Reset parcial', d: 'Descarto 5 cartas y tomo 5 nuevas.', wa: false }
];

// ============ CONFIGURACIÓN DEL JUEGO ============
// Cambia MODO_SEXY_DISPONIBLE a true más adelante para habilitar cartas sexys
const MODO_SEXY_DISPONIBLE = false;

// Sistema de ritmo diario
const CARTAS_BIENVENIDA = 3;           // Cartas al crear la partida
const CARTAS_POR_DIA_DEFAULT = 3;      // Default si no se configura (se sobrescribe al crear)
const CARTAS_POR_DIA_MIN = 2;
const CARTAS_POR_DIA_MAX = 5;
const HORA_DESBLOQUEO = 8;             // 8 AM hora del servidor

function getCartasJugables() {
  if (MODO_SEXY_DISPONIBLE) return CARTAS;
  return CARTAS.filter(c => !c.sexy);
}

module.exports = {
  CARTAS,
  MODO_SEXY_DISPONIBLE,
  CARTAS_BIENVENIDA,
  CARTAS_POR_DIA_DEFAULT,
  CARTAS_POR_DIA_MIN,
  CARTAS_POR_DIA_MAX,
  HORA_DESBLOQUEO,
  getCartasJugables
};
