const log = document.getElementById('log');
const form = document.getElementById('composer');
const input = document.getElementById('textInput');
const micBtn = document.getElementById('micBtn');
const micHint = document.getElementById('micHint');
const webToggle = document.getElementById('webToggle');
const forgetBtn = document.getElementById('forgetBtn');
const statusText = document.getElementById('statusText');
const statusDot = document.getElementById('statusDot');
const attachBtn = document.getElementById('attachBtn');
const imageInput = document.getElementById('imageInput');
const imagePreview = document.getElementById('imagePreview');
const imagePreviewImg = document.getElementById('imagePreviewImg');
const removeImageBtn = document.getElementById('removeImageBtn');
const chatActivoTitulo = document.getElementById('chatActivoTitulo');
const nuevoChatBtn = document.getElementById('nuevoChatBtn');

let imagenActual = null; // data URL de la imagen adjunta, o null
let chatActualId = null; // id del chat guardado que está abierto (null = todavía no se ha guardado)

attachBtn.addEventListener('click', () => imageInput.click());

imageInput.addEventListener('change', () => {
  const archivo = imageInput.files[0];
  if(!archivo) return;
  const lector = new FileReader();
  lector.onload = () => {
    imagenActual = lector.result;
    imagePreviewImg.src = imagenActual;
    imagePreview.style.display = 'inline-flex';
  };
  lector.readAsDataURL(archivo);
});

removeImageBtn.addEventListener('click', () => {
  imagenActual = null;
  imageInput.value = '';
  imagePreview.style.display = 'none';
});

function setEstado(estado){
  // estado: idle | listening | thinking | speaking
  document.body.className = estado === 'idle' ? '' : `state-${estado}`;
  statusDot.className = 'dot' + (estado === 'idle' ? '' : ' ' + estado);
  const etiquetas = {
    idle: 'EN ESPERA',
    listening: 'ESCUCHANDO',
    thinking: 'PROCESANDO',
    speaking: 'RESPONDIENDO'
  };
  statusText.textContent = etiquetas[estado] || 'EN ESPERA';
}

function agregarMensaje(texto, quien, imagenUrl, spotify, notaCreada){
  const div = document.createElement('div');
  div.className = `msg ${quien}`;
  const etiqueta = quien === 'user' ? 'TÚ' : 'JARVIS';
  div.innerHTML = `<span class="who">${etiqueta}</span>${escapeHtml(texto)}`;
  if(imagenUrl){
    const img = document.createElement('img');
    img.src = imagenUrl;
    img.className = 'msg-image';
    div.appendChild(img);
  }
  if(spotify){
    const link = document.createElement('a');
    link.href = spotify.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.className = 'spotify-link';
    link.textContent = `🎵 Abrir «${spotify.nombre}» en Spotify`;
    div.appendChild(link);
  }
  if(notaCreada){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nota-link';
    btn.textContent = `📝 Ver nota «${notaCreada.titulo}»`;
    btn.addEventListener('click', () => {
      if(window.notasBtnAbrirDesdeChat) window.notasBtnAbrirDesdeChat(notaCreada.id);
    });
    div.appendChild(btn);
  }
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
}

function escapeHtml(str){
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function abrirEnSpotify(spotify){
  // Intenta abrir la app de Spotify directamente (funciona si está instalada).
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.src = spotify.uri;
  document.body.appendChild(iframe);
  setTimeout(() => iframe.remove(), 2500);
}

// ---------- Empezar un chat nuevo (vacío) ----------
function empezarChatNuevo(){
  chatActualId = null;
  log.innerHTML = '';
  chatActivoTitulo.textContent = 'NUEVA CONVERSACIÓN';
  agregarMensaje('Sistemas en línea. Toca el círculo para hablar conmigo.', 'jarvis');
}
nuevoChatBtn.addEventListener('click', empezarChatNuevo);

// Crea la burbuja de Jarvis vacía y devuelve el elemento donde se irá escribiendo el texto.
function crearMensajeStream(){
  const div = document.createElement('div');
  div.className = 'msg jarvis';
  const who = document.createElement('span');
  who.className = 'who';
  who.textContent = 'JARVIS';
  const textoEl = document.createElement('span');
  textoEl.className = 'msg-texto';
  div.appendChild(who);
  div.appendChild(textoEl);
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  return textoEl;
}

// Lee la respuesta que llega por trozos: muestra el texto mientras se genera
// y manda a hablar cada frase en cuanto está completa.
async function manejarStream(resp, turno){
  const textoEl = crearMensajeStream();
  let acumulado = '';
  let bufferHabla = '';
  let final = null;
  let hablo = false;

  if(turno === generacionHabla) iniciarSesionHabla();

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let pendiente = '';

  while(true){
    const { done, value } = await reader.read();
    if(done) break;
    pendiente += decoder.decode(value, { stream: true });
    let idx;
    while((idx = pendiente.indexOf('\n')) >= 0){
      const linea = pendiente.slice(0, idx).trim();
      pendiente = pendiente.slice(idx + 1);
      if(!linea) continue;
      let evento;
      try{ evento = JSON.parse(linea); }catch(e){ continue; }

      if(evento.tipo === 'delta'){
        acumulado += evento.texto;
        textoEl.textContent = acumulado;
        log.scrollTop = log.scrollHeight;
        bufferHabla += evento.texto;
        const { frases, resto } = extraerFrases(bufferHabla);
        bufferHabla = resto;
        frases.forEach(f => { if(turno === generacionHabla){ hablo = true; encolarFrase(f); } });
      } else if(evento.tipo === 'final'){
        final = evento;
      }
    }
  }

  // Si el servidor mandó solo el mensaje final (sin trozos), lo mostramos igual.
  if(final && !acumulado){
    acumulado = final.respuesta;
    textoEl.textContent = acumulado;
    bufferHabla = acumulado;
  }
  if(bufferHabla.trim() && turno === generacionHabla){ hablo = true; encolarFrase(bufferHabla.trim()); }

  if(final && final.chat_id){
    const esChatNuevo = chatActualId === null;
    chatActualId = final.chat_id;
    if(final.titulo) chatActivoTitulo.textContent = final.titulo.toUpperCase();
    if(esChatNuevo && window.actualizarContadorChats) window.actualizarContadorChats();
  }

  if(turno === generacionHabla) terminarSesionHabla(hablo);
}

async function enviarMensaje(texto){
  const imagenParaEnviar = imagenActual;
  if(!texto.trim() && !imagenParaEnviar) return;

  cancelarHabla();
  const turno = generacionHabla; // cambia si interrumpen mientras esperamos la respuesta
  agregarMensaje(texto || '(imagen)', 'user', imagenParaEnviar);
  input.value = '';
  imagenActual = null;
  imageInput.value = '';
  imagePreview.style.display = 'none';
  setEstado('thinking');

  try{
    const resp = await fetch('/api/chat', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({
        mensaje: texto,
        buscar_internet: webToggle.checked,
        imagen: imagenParaEnviar,
        chat_id: chatActualId,
        stream: true,
      })
    });

    // Respuesta normal de IA llega por trozos; los comandos (música, notas, mapa...) siguen llegando como JSON.
    if((resp.headers.get('content-type') || '').includes('ndjson')){
      await manejarStream(resp, turno);
      return;
    }

    // El servidor está encendido pero falló por dentro: decirlo claro, con el código.
    if(!resp.ok){
      agregarMensaje(`El servidor respondió con un error (${resp.status}). El detalle está en los Logs de Render o en la ventana de python app.py.`, 'jarvis');
      reanudarMicTrasHablar();
      return;
    }

    const data = await resp.json();

    if(data.nuevo_chat){
      empezarChatNuevo();
      agregarMensaje(data.respuesta, 'jarvis');
      if(turno === generacionHabla) hablar(data.respuesta);
      return;
    }

    if(data.chat_id){
      const esChatNuevo = chatActualId === null;
      chatActualId = data.chat_id;
      if(data.titulo) chatActivoTitulo.textContent = data.titulo.toUpperCase();
      if(esChatNuevo && window.actualizarContadorChats) window.actualizarContadorChats();
    }
    agregarMensaje(data.respuesta, 'jarvis', null, data.spotify, data.nota_creada);
    if(data.spotify) abrirEnSpotify(data.spotify);
    if(data.nota_creada && window.actualizarContadorNotas) window.actualizarContadorNotas();
    if(data.nota_abrir && window.notasBtnAbrirDesdeChat) window.notasBtnAbrirDesdeChat(data.nota_abrir.id);
    if(data.mapa_abrir && window.irAMapa) window.irAMapa(data.mapa_abrir.lat, data.mapa_abrir.lon, data.mapa_abrir.nombre);
    if(turno === generacionHabla) hablar(data.respuesta);
  }catch(err){
    cancelarHabla();
    agregarMensaje('No pude conectar con el servidor. ¿Está corriendo app.py?', 'jarvis');
    reanudarMicTrasHablar();
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  enviarMensaje(input.value);
});

forgetBtn.addEventListener('click', async () => {
  if(!chatActualId){
    log.innerHTML = '';
    agregarMensaje('Ya estaba en blanco este chat.', 'jarvis');
    return;
  }
  await fetch('/api/olvidar', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ chat_id: chatActualId })
  });
  log.innerHTML = '';
  agregarMensaje('Borré el historial de este chat. Empezamos de nuevo.', 'jarvis');
});

// ---------- Reconocimiento de voz (voz -> texto), modo continuo ----------
const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
let reconocimiento = null;
let micActivo = false;          // el usuario quiere que el micrófono esté encendido
let reconociendoAhora = false;  // el motor de voz está corriendo en este momento
let estaHablando = false;       // Jarvis está diciendo algo en voz alta
let textoEnVoz = '';            // lo que está diciendo (para no interrumpirse al decir su propio nombre)
let despierto = false;          // ya oyó "Jarvis" y está esperando el pedido
let temporizadorDespierto = null;

// El navegador a veces escribe el nombre de otra forma, así que aceptamos variantes.
const PALABRA_CLAVE = /\b(jarvis|yarvis|llarvis|jarbis|yarbis|jervis|harvis|charvis|garvis)\b/i;
const ORDEN_CALLAR = /^(para|para ya|detente|cállate|callate|calla|silencio|stop|basta)[.!]*$/i;
const MIC_HINT_APAGADO = 'Toca el círculo para activar el micrófono';
const TIEMPO_DESPIERTO = 8000;  // cuánto espera el pedido después de oír solo "Jarvis"

function limpiarPedido(t){ return t.replace(/^[\s,.:;!?¡¿-]+/, '').replace(/[\s,]+$/, '').trim(); }
function ocupado(){ return estaHablando || document.body.classList.contains('state-thinking'); }

// Muestra si está en espera de "Jarvis" o ya atendiendo.
function mostrarEscucha(){
  if(!micActivo){ setEstado('idle'); micHint.textContent = MIC_HINT_APAGADO; return; }
  if(despierto){
    setEstado('listening');
    micHint.textContent = 'Te escucho…';
  } else {
    setEstado('idle');
    statusText.textContent = 'DI «JARVIS»';
    micHint.textContent = 'En espera: di «Jarvis» y tu pedido (toca para apagar)';
  }
}

function pitido(){ // aviso corto de "te oí"
  try{
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = pitido.ctx || (pitido.ctx = new AC());
    const osc = ctx.createOscillator(), vol = ctx.createGain();
    osc.frequency.value = 880; vol.gain.value = 0.06;
    osc.connect(vol); vol.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.12);
  }catch(e){}
}

function dormir(){ despierto = false; clearTimeout(temporizadorDespierto); }

function esperarPedido(){
  clearTimeout(temporizadorDespierto);
  temporizadorDespierto = setTimeout(() => { dormir(); if(!ocupado()) mostrarEscucha(); }, TIEMPO_DESPIERTO);
}

function despertar(){
  if(!despierto){ despierto = true; pitido(); }
  esperarPedido();
  mostrarEscucha();
}

function interrumpirJarvis(){
  cancelarHabla();
  setEstado('idle');
  despertar();
}

function arrancarReconocimiento(){
  if(reconocimiento && micActivo && !reconociendoAhora){
    try{ reconocimiento.start(); }catch(e){} // ya estaba arrancando
  }
}

function encenderMic(){
  if(!reconocimiento) return;
  micActivo = true;
  micBtn.classList.add('on');
  try{ localStorage.setItem('jarvis_mic', '1'); }catch(e){}
  dormir();
  arrancarReconocimiento();
  if(!ocupado()) mostrarEscucha();
}

function apagarMic(recordar){
  micActivo = false;
  micBtn.classList.remove('on');
  if(recordar){ try{ localStorage.setItem('jarvis_mic', '0'); }catch(e){} }
  dormir();
  reconocimiento.stop();
  mostrarEscucha();
}

if(SpeechRecognitionAPI){
  reconocimiento = new SpeechRecognitionAPI();
  reconocimiento.lang = 'es-ES';
  // continuous=true tiene un bug en Safari/iOS; usamos false y lo reiniciamos solo.
  reconocimiento.continuous = false;
  reconocimiento.interimResults = true; // así oye "Jarvis" sin esperar a que termines la frase

  let huboSonido = false;
  let sinVozSeguidos = 0;
  let avisoSinSonidoDado = false;
  let cortoEnEstaFrase = false; // en esta frase interrumpimos a Jarvis

  function apagarMicPorError(mensaje){
    micActivo = false;
    micBtn.classList.remove('on');
    dormir();
    setEstado('idle');
    micHint.textContent = MIC_HINT_APAGADO;
    agregarMensaje(mensaje, 'jarvis');
  }

  const ERRORES_MIC = {
    'not-allowed': 'El navegador bloqueó el micrófono para este sitio. Toca el candado junto a la dirección, permite el micrófono y vuelve a tocar el círculo.',
    'service-not-allowed': 'El navegador no deja usar el reconocimiento de voz. En iPhone activa Ajustes → General → Teclado → Activar dictado. En PC revisa el permiso del micrófono del sitio.',
    'audio-capture': 'No detecto ningún micrófono. Revisa que esté conectado y que sea el dispositivo de entrada predeterminado (en Windows: Configuración → Sistema → Sonido → Entrada).',
    'network': 'El reconocimiento de voz no pudo conectarse. El navegador usa un servicio de internet para entenderte; revisa tu conexión y vuelve a intentarlo.',
    'language-not-supported': 'Tu navegador no soporta el reconocimiento de voz en español.',
  };

  reconocimiento.onstart = () => {
    reconociendoAhora = true;
    cortoEnEstaFrase = false;
    if(!ocupado()) mostrarEscucha();
  };

  reconocimiento.onsoundstart = () => { huboSonido = true; };
  reconocimiento.onspeechstart = () => { huboSonido = true; };

  reconocimiento.onend = () => {
    reconociendoAhora = false;
    if(micActivo) setTimeout(arrancarReconocimiento, 250);
    else if(!ocupado()) setEstado('idle');
  };

  reconocimiento.onerror = (e) => {
    console.error('Error de voz:', e.error);
    if(ERRORES_MIC[e.error]){
      apagarMicPorError(ERRORES_MIC[e.error]);
      return;
    }
    if(e.error === 'no-speech'){
      sinVozSeguidos++;
      if(!huboSonido && sinVozSeguidos >= 2 && !avisoSinSonidoDado){
        avisoSinSonidoDado = true;
        agregarMensaje('Estoy escuchando, pero el navegador no está captando ningún sonido. Revisa que el micrófono correcto esté seleccionado como entrada (en Windows: Configuración → Sistema → Sonido → Entrada) y que el volumen no esté en cero.', 'jarvis');
      }
    }
  };

  reconocimiento.onresult = (event) => {
    for(let i = event.resultIndex; i < event.results.length; i++){
      const r = event.results[i];
      const texto = r[0].transcript;
      const m = texto.match(PALABRA_CLAVE);
      huboSonido = true;
      sinVozSeguidos = 0;

      // Mientras habla o piensa, lo único que importa es oír "Jarvis".
      if(ocupado()){
        if(!m || (estaHablando && PALABRA_CLAVE.test(textoEnVoz))) continue;
        interrumpirJarvis();
        cortoEnEstaFrase = true;
      }

      if(!r.isFinal){
        if(m) despertar();
        if(despierto){ micHint.textContent = '🎙 ' + texto; esperarPedido(); }
        continue;
      }

      // Aquí termina la frase: la marca de "interrumpida" solo vale para ella.
      const eraInterrupcion = cortoEnEstaFrase;
      cortoEnEstaFrase = false;

      let pedido = '';
      if(m){
        pedido = limpiarPedido(texto.slice(m.index + m[0].length));
        if(!pedido && !eraInterrupcion){ // "qué hora es, Jarvis"
          const antes = limpiarPedido(texto.slice(0, m.index));
          if(!/^(|oye|hey|ey|ok|okey|hola|oiga)$/i.test(antes)) pedido = antes;
        }
        if(!pedido){ despertar(); continue; } // dijo solo "Jarvis": esperamos el pedido
      } else if(despierto && !eraInterrupcion){
        pedido = limpiarPedido(texto);
      } else {
        continue; // en espera: ignoramos todo lo que no empiece con "Jarvis"
      }

      if(pedido.length < 2) continue;
      dormir();
      if(ORDEN_CALLAR.test(pedido)){ mostrarEscucha(); continue; }
      enviarMensaje(pedido);
    }
  };
} else {
  micBtn.title = 'Tu navegador no soporta el reconocimiento de voz (usa Chrome o Edge)';
  micHint.textContent = 'Reconocimiento de voz no disponible en este navegador';
}

micBtn.addEventListener('click', () => {
  // Si está hablando, el toque lo calla.
  if(estaHablando){
    if(micActivo) interrumpirJarvis();
    else { cancelarHabla(); setEstado('idle'); }
    return;
  }
  if(!reconocimiento) return;
  if(micActivo) apagarMic(true);
  else encenderMic();
});

// Si la última vez quedó encendido (y el permiso sigue dado), vuelve a quedar en espera tras el PIN.
(function encenderSoloAlEntrar(){
  let quiere = false;
  try{ quiere = localStorage.getItem('jarvis_mic') === '1'; }catch(e){}
  if(!quiere || !reconocimiento || !navigator.permissions) return;
  const espera = setInterval(async () => {
    let dentro = false;
    try{ dentro = sessionStorage.getItem('jarvis_desbloqueado') === '1'; }catch(e){}
    if(!dentro) return;
    clearInterval(espera);
    try{
      const permiso = await navigator.permissions.query({ name: 'microphone' });
      if(permiso.state === 'granted' && !micActivo) encenderMic();
    }catch(e){}
  }, 600);
})();

// ---------- Síntesis de voz (texto -> voz) ----------

// iOS solo deja reproducir audio "a la fuerza" (por código) si ya se
// desbloqueó antes con un toque real del usuario. Preparamos un elemento
// reutilizable y lo desbloqueamos en el primer toque en cualquier parte.
const ttsAudioEl = new Audio();
let audioDesbloqueado = false;
function desbloquearAudioUnaVez(){
  if(audioDesbloqueado) return;
  audioDesbloqueado = true;
  ttsAudioEl.play().catch(() => {});
  ttsAudioEl.pause();
  if('speechSynthesis' in window){
    try{ speechSynthesis.speak(new SpeechSynthesisUtterance('')); }catch(e){}
  }
}
document.addEventListener('click', desbloquearAudioUnaVez, { once: true });
document.addEventListener('touchend', desbloquearAudioUnaVez, { once: true });

// El micrófono sigue abierto mientras Jarvis habla, para poder interrumpirlo diciendo "Jarvis".
function pausarMicParaHablar(){
  estaHablando = true;
  arrancarReconocimiento();
}

function reanudarMicTrasHablar(){
  estaHablando = false;
  textoEnVoz = '';
  mostrarEscucha();
  arrancarReconocimiento();
}

// Respaldo: voz del navegador (por si ElevenLabs falla o no hay clave configurada)
function hablarConNavegador(texto){
  if(!('speechSynthesis' in window)){ reanudarMicTrasHablar(); return; }
  const utter = new SpeechSynthesisUtterance(texto);
  utter.lang = 'es-ES';
  const voces = speechSynthesis.getVoices();
  const vozEs = voces.find(v => v.lang && v.lang.startsWith('es'));
  if(vozEs) utter.voice = vozEs;
  utter.onstart = () => setEstado('speaking');
  utter.onend = reanudarMicTrasHablar;
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
}

async function hablar(texto){
  pausarMicParaHablar();
  textoEnVoz = texto;
  const turno = generacionHabla;
  try{
    const resp = await fetch('/api/hablar', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ texto })
    });
    if(!resp.ok) throw new Error('elevenlabs no disponible');
    const blob = await resp.blob();
    if(turno !== generacionHabla) return; // lo interrumpieron mientras se preparaba el audio
    const url = URL.createObjectURL(blob);
    ttsAudioEl.src = url;
    ttsAudioEl.onplay = () => setEstado('speaking');
    ttsAudioEl.onended = () => { URL.revokeObjectURL(url); reanudarMicTrasHablar(); };
    ttsAudioEl.onerror = () => { URL.revokeObjectURL(url); hablarConNavegador(texto); };
    await ttsAudioEl.play();
  }catch(err){
    if(turno !== generacionHabla) return;
    // Si falla ElevenLabs (sin clave, sin crédito, sin red), usamos la voz del navegador.
    hablarConNavegador(texto);
  }
}

// ---------- Voz por frases (para el streaming) ----------
// Mientras el texto aún se está generando, Jarvis habla frase por frase: cada
// frase se convierte en audio en cuanto está completa, y el audio de la
// siguiente se prepara mientras suena la actual, para que no haya pausas largas.

let colaHabla = [];            // frases pendientes: { texto, audioPromise }
let hablandoCola = false;
let streamTerminado = true;
let haHabladoEnSesion = false;
let generacionHabla = 0;       // sube al cancelar, para ignorar audios de respuestas viejas
let elevenDisponible = true;   // si el servidor dice que no hay clave de ElevenLabs, ya no insistimos

function limpiarParaVoz(texto){
  return texto.replace(/[*#`_>]/g, '').replace(/\s+/g, ' ').trim();
}

// Separa el texto acumulado en frases completas (terminan en . ! ? o salto de línea).
// Frases muy cortas se juntan con la siguiente para que no suene entrecortado.
function extraerFrases(buffer){
  const frases = [];
  let inicio = 0;
  const re = /[.!?…]+(?=\s)|\n+/g;
  let m;
  while((m = re.exec(buffer)) !== null){
    const fin = m.index + m[0].length;
    const trozo = buffer.slice(inicio, fin).trim();
    if(trozo.length >= 25){
      frases.push(trozo);
      inicio = fin;
    }
  }
  return { frases, resto: buffer.slice(inicio) };
}

function pedirAudio(texto){
  return fetch('/api/hablar', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ texto })
  }).then(r => {
    if(!r.ok){
      if(r.status === 503) elevenDisponible = false;
      throw new Error('sin audio');
    }
    return r.blob();
  });
}

function prepararAudio(item){
  if(!item || item.audioPromise || !elevenDisponible) return;
  item.audioPromise = pedirAudio(item.texto);
  item.audioPromise.catch(() => {}); // el error se maneja al intentar reproducirlo
}

function reproducirBlob(blob){
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    ttsAudioEl.src = url;
    ttsAudioEl.onplay = () => setEstado('speaking');
    ttsAudioEl.onended = () => { URL.revokeObjectURL(url); resolve(); };
    ttsAudioEl.onerror = () => { URL.revokeObjectURL(url); reject(new Error('audio')); };
    ttsAudioEl.play().catch(reject);
  });
}

function hablarFraseConNavegador(texto){
  return new Promise((resolve) => {
    if(!('speechSynthesis' in window)){ resolve(); return; }
    const utter = new SpeechSynthesisUtterance(texto);
    utter.lang = 'es-ES';
    const voces = speechSynthesis.getVoices();
    const vozEs = voces.find(v => v.lang && v.lang.startsWith('es'));
    if(vozEs) utter.voice = vozEs;
    utter.onstart = () => setEstado('speaking');
    utter.onend = resolve;
    utter.onerror = resolve;
    speechSynthesis.speak(utter);
  });
}

async function procesarColaHabla(){
  if(hablandoCola) return;
  const miGeneracion = generacionHabla;
  const item = colaHabla.shift();
  if(!item){
    if(streamTerminado && haHabladoEnSesion){
      haHabladoEnSesion = false;
      reanudarMicTrasHablar();
    }
    return;
  }
  hablandoCola = true;
  textoEnVoz = item.texto;
  prepararAudio(item);
  prepararAudio(colaHabla[0]); // adelanta el audio de la siguiente frase
  try{
    if(!item.audioPromise) throw new Error('sin ElevenLabs');
    const blob = await item.audioPromise;
    if(miGeneracion !== generacionHabla) return;
    await reproducirBlob(blob);
  }catch(e){
    if(miGeneracion !== generacionHabla) return;
    await hablarFraseConNavegador(item.texto);
  }
  if(miGeneracion !== generacionHabla) return;
  hablandoCola = false;
  procesarColaHabla();
}

function encolarFrase(texto){
  const limpio = limpiarParaVoz(texto);
  if(!limpio) return;
  if(!haHabladoEnSesion) pausarMicParaHablar();
  haHabladoEnSesion = true;
  const item = { texto: limpio, audioPromise: null };
  if(hablandoCola && colaHabla.length === 0) prepararAudio(item); // es la siguiente en turno
  colaHabla.push(item);
  procesarColaHabla();
}

function iniciarSesionHabla(){
  streamTerminado = false;
  haHabladoEnSesion = false;
}

function terminarSesionHabla(hablo){
  streamTerminado = true;
  if(!hablo && colaHabla.length === 0 && !hablandoCola){
    mostrarEscucha();
    return;
  }
  procesarColaHabla();
}

function cancelarHabla(){
  generacionHabla++;
  estaHablando = false;
  textoEnVoz = '';
  colaHabla = [];
  hablandoCola = false;
  haHabladoEnSesion = false;
  streamTerminado = true;
  try{ ttsAudioEl.pause(); }catch(e){}
  if('speechSynthesis' in window) speechSynthesis.cancel();
}

// ---------- Reloj ----------
const clockBox = document.getElementById('clockBox');
const clockTime = document.getElementById('clockTime');
const clockDate = document.getElementById('clockDate');
const worldClockPanel = document.getElementById('worldClockPanel');

const CIUDADES_MUNDO = [
  { id: 'wcMadrid',      tz: 'Europe/Madrid' },
  { id: 'wcParis',       tz: 'Europe/Paris' },
  { id: 'wcLondres',     tz: 'Europe/London' },
  { id: 'wcWashington',  tz: 'America/New_York' },
  { id: 'wcCdmx',        tz: 'America/Mexico_City' },
  { id: 'wcBuenosAires', tz: 'America/Argentina/Buenos_Aires' },
];

function actualizarReloj(){
  const ahora = new Date();
  const hh = String(ahora.getHours()).padStart(2, '0');
  const mm = String(ahora.getMinutes()).padStart(2, '0');
  const ss = String(ahora.getSeconds()).padStart(2, '0');
  if(clockTime) clockTime.textContent = `${hh}:${mm}:${ss}`;
  if(clockDate){
    const fecha = ahora.toLocaleDateString('es-CR', { weekday:'long', day:'2-digit', month:'short' });
    clockDate.textContent = fecha.toUpperCase();
  }
  const dateDay = document.getElementById('dateDay');
  if(dateDay){
    dateDay.textContent = String(ahora.getDate()).padStart(2, '0');
    document.getElementById('dateMonth').textContent = ahora.toLocaleDateString('es-CR', { month:'short' }).replace('.', '').toUpperCase();
    document.getElementById('dateWeekday').textContent = ahora.toLocaleDateString('es-CR', { weekday:'long' }).toUpperCase();
  }
  if(worldClockPanel){
    CIUDADES_MUNDO.forEach(c => {
      const el = document.getElementById(c.id);
      if(!el) return;
      try{
        el.textContent = ahora.toLocaleTimeString('es-CR', { timeZone: c.tz, hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false });
      }catch(e){ el.textContent = '--:--:--'; }
    });
  }
}
actualizarReloj();
setInterval(actualizarReloj, 1000);

// ---------- Campo de estrellas (decorativo) ----------
const starsContainer = document.getElementById('stars');
if(starsContainer){
  const total = 140;
  for(let i = 0; i < total; i++){
    const s = document.createElement('div');
    s.className = 'star';
    const size = Math.random() * 2 + 0.6;
    s.style.width = size + 'px';
    s.style.height = size + 'px';
    s.style.top = Math.random() * 100 + '%';
    s.style.left = Math.random() * 100 + '%';
    s.style.animationDuration = (2 + Math.random() * 4) + 's';
    s.style.animationDelay = (Math.random() * 4) + 's';
    starsContainer.appendChild(s);
  }
}

agregarMensaje('Sistemas en línea. Toca el círculo para hablar conmigo.', 'jarvis');
