// =====================================================================
//  Datos vivos del dashboard
// =====================================================================

// ---------- Clima (Open-Meteo, gratis, sin clave) ----------
const weatherBox = document.getElementById('weatherBox');
const weatherIcon = document.getElementById('weatherIcon');
const weatherTemp = document.getElementById('weatherTemp');
const weatherLugar = document.getElementById('weatherLugar');
const wxCargando = document.getElementById('wxCargando');
const wxGrid = document.getElementById('wxGrid');

function iconoClima(codigo){
  if(codigo === 0) return '☀️';
  if([1,2].includes(codigo)) return '🌤️';
  if(codigo === 3) return '☁️';
  if([45,48].includes(codigo)) return '🌫️';
  if([51,53,55,56,57].includes(codigo)) return '🌦️';
  if([61,63,65,66,67,80,81,82].includes(codigo)) return '🌧️';
  if([71,73,75,77,85,86].includes(codigo)) return '🌨️';
  if([95,96,99].includes(codigo)) return '⛈️';
  return '🌡️';
}

function textoClima(codigo){
  if(codigo === 0) return 'Despejado';
  if(codigo === 1) return 'Casi despejado';
  if(codigo === 2) return 'Parcialmente nublado';
  if(codigo === 3) return 'Nublado';
  if([45,48].includes(codigo)) return 'Niebla';
  if([51,53,55,56,57].includes(codigo)) return 'Llovizna';
  if([61,63,65,66,67].includes(codigo)) return 'Lluvia';
  if([80,81,82].includes(codigo)) return 'Chubascos';
  if([71,73,75,77,85,86].includes(codigo)) return 'Nieve';
  if([95,96,99].includes(codigo)) return 'Tormenta';
  return 'Variable';
}

function ponerTexto(id, texto){
  const el = document.getElementById(id);
  if(el) el.textContent = texto;
}

async function cargarClima(lat, lon, lugar){
  try{
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${lat}&longitude=${lon}`
      + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code'
      + '&daily=temperature_2m_max,temperature_2m_min,weather_code'
      + '&timezone=auto&forecast_days=2';
    const resp = await fetch(url);
    const datos = await resp.json();
    const ahora = datos.current, dia = datos.daily;

    weatherTemp.textContent = Math.round(ahora.temperature_2m) + '°';
    weatherIcon.textContent = iconoClima(ahora.weather_code);
    weatherLugar.textContent = lugar;
    ponerTexto('wxDesc', textoClima(ahora.weather_code));
    ponerTexto('wxSens', Math.round(ahora.apparent_temperature) + '°');
    ponerTexto('wxHum', Math.round(ahora.relative_humidity_2m) + '%');
    ponerTexto('wxViento', Math.round(ahora.wind_speed_10m) + ' km/h');
    ponerTexto('wxHoy', `${Math.round(dia.temperature_2m_max[0])}° / ${Math.round(dia.temperature_2m_min[0])}°`);
    ponerTexto('wxManana', `${iconoClima(dia.weather_code[1])} ${Math.round(dia.temperature_2m_max[1])}° / ${Math.round(dia.temperature_2m_min[1])}° · ${textoClima(dia.weather_code[1])}`);

    if(wxCargando) wxCargando.style.display = 'none';
    weatherBox.style.display = 'flex';
    const tarjeta = document.getElementById('weatherCard');
    if(tarjeta) tarjeta.classList.add('con-datos');
  }catch(err){
    if(wxCargando) wxCargando.textContent = 'Clima no disponible';
  }
}

async function nombreDeCoordenadas(lat, lon){
  try{
    const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&zoom=10`, {
      headers: { 'Accept-Language': 'es' }
    });
    const datos = await resp.json();
    const dir = datos.address || {};
    return dir.city || dir.town || dir.village || dir.state || 'Tu ubicación';
  }catch(err){
    return 'Tu ubicación';
  }
}

if(navigator.geolocation){
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = pos.coords.latitude, lon = pos.coords.longitude;
      cargarClima(lat, lon, await nombreDeCoordenadas(lat, lon));
    },
    () => { cargarClima(9.9281, -84.0907, 'San José'); }, // respaldo si no da permiso
    { timeout: 8000 }
  );
} else {
  cargarClima(9.9281, -84.0907, 'San José');
}

// ---------- Tarjetas de datos: chats y notas ----------
const telChats = document.getElementById('telChats');
const telNotas = document.getElementById('telNotas');
const chatBars = document.getElementById('chatBars');
const notasRecientes = document.getElementById('notasRecientes');

function pintarChats(chats){
  if(telChats) telChats.textContent = chats.length;
  if(!chatBars) return;
  chatBars.innerHTML = '';
  if(!chats.length){
    chatBars.innerHTML = '<span class="vacio">sin conversaciones todavía</span>';
    return;
  }
  // la lista llega con lo más nuevo primero; se dibuja de más viejo a más nuevo
  const ultimos = chats.slice(0, 14).reverse();
  const maximo = Math.max(...ultimos.map(c => c.cantidad_mensajes), 1);
  ultimos.forEach(c => {
    const barra = document.createElement('i');
    barra.style.height = Math.max(8, Math.round((c.cantidad_mensajes / maximo) * 100)) + '%';
    barra.title = `${c.titulo} · ${c.cantidad_mensajes} mensajes`;
    chatBars.appendChild(barra);
  });
}

function pintarNotas(notas){
  if(telNotas) telNotas.textContent = notas.length;
  if(!notasRecientes) return;
  notasRecientes.innerHTML = '';
  if(!notas.length){
    notasRecientes.innerHTML = '<li class="vacio">Sin notas todavía</li>';
    return;
  }
  notas.slice(0, 3).forEach(n => {
    const li = document.createElement('li');
    li.textContent = n.titulo;
    li.title = 'Abrir esta nota';
    li.addEventListener('click', () => { if(window.notasBtnAbrirDesdeChat) window.notasBtnAbrirDesdeChat(n.id); });
    notasRecientes.appendChild(li);
  });
}

// Cada vez que chats.js / notas.js refrescan sus contadores, las tarjetas se actualizan con esos mismos datos.
(function enlazarContadores(){
  const contarChats = window.actualizarContadorChats;
  const contarNotas = window.actualizarContadorNotas;
  if(contarChats) window.actualizarContadorChats = async function(){
    const lista = await contarChats();
    if(Array.isArray(lista)) pintarChats(lista);
    return lista;
  };
  if(contarNotas) window.actualizarContadorNotas = async function(){
    const lista = await contarNotas();
    if(Array.isArray(lista)) pintarNotas(lista);
    return lista;
  };
})();

function refrescarTarjetas(){
  if(window.actualizarContadorChats) window.actualizarContadorChats();
  if(window.actualizarContadorNotas) window.actualizarContadorNotas();
}
refrescarTarjetas();
setInterval(() => { if(!document.hidden) refrescarTarjetas(); }, 60000);

// ---------- Enlace neural: latencia real contra el servidor ----------
const telSesion = document.getElementById('telSesion');
const telRed = document.getElementById('telRed');
const telLatencia = document.getElementById('telLatencia');
const latSpark = document.getElementById('latSpark');
const historialLatencia = [];
const inicioSesion = Date.now();

function dibujarSparkline(){
  if(!latSpark) return;
  const linea = latSpark.querySelector('polyline');
  const validos = historialLatencia.filter(v => v !== null);
  if(validos.length < 2){ linea.setAttribute('points', ''); return; }
  const tope = Math.max(...validos, 40);
  const n = historialLatencia.length;
  const puntos = [];
  historialLatencia.forEach((ms, i) => {
    if(ms === null) return;
    const x = (i / Math.max(n - 1, 1)) * 120;
    const y = 28 - (ms / tope) * 24;
    puntos.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  });
  linea.setAttribute('points', puntos.join(' '));
}

async function medirEnlace(){
  const t0 = performance.now();
  let ms = null;
  try{
    const resp = await fetch('/api/ping', { cache: 'no-store' });
    if(!resp.ok) throw new Error('ping');
    ms = Math.round(performance.now() - t0);
    if(telLatencia) telLatencia.textContent = ms + 'ms';
    if(telRed){ telRed.textContent = 'ESTABLE'; telRed.classList.remove('mal'); }
  }catch(err){
    if(telLatencia) telLatencia.textContent = '--ms';
    if(telRed){ telRed.textContent = navigator.onLine ? 'SIN RESPUESTA' : 'SIN RED'; telRed.classList.add('mal'); }
  }
  historialLatencia.push(ms);
  if(historialLatencia.length > 30) historialLatencia.shift();
  dibujarSparkline();
}
medirEnlace();
setInterval(() => { if(!document.hidden) medirEnlace(); }, 5000);

setInterval(() => {
  if(!telSesion) return;
  const seg = Math.floor((Date.now() - inicioSesion) / 1000);
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
  telSesion.textContent = h
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}, 1000);

// ---------- Ticker de actividad ----------
const tickerTrack = document.getElementById('tickerTrack');
const FRASES_TICKER = [
  'JARVIS EN LÍNEA',
  'DI "JARVIS" PARA HABLARME O INTERRUMPIRME',
  'MODELO NEURAL: GROQ / GPT-OSS-120B',
  'ENLACE DE VOZ: ACTIVO',
  'MEMORIA DISTRIBUIDA: FIREBASE',
  'DI "PON [CANCIÓN]" PARA REPRODUCIR MÚSICA',
  'DI "ANOTA QUE..." PARA GUARDAR UNA NOTA',
  'DI "ABRE EL MAPA DE..." PARA VER UN LUGAR',
  'DI "CREA UN CHAT NUEVO" PARA EMPEZAR DE CERO',
  'SISTEMAS NOMINALES',
];

(function construirTicker(){
  if(!tickerTrack) return;
  tickerTrack.innerHTML = '';
  FRASES_TICKER.forEach(frase => {
    const bullet = document.createElement('span');
    bullet.textContent = '◆';
    bullet.style.opacity = '.4';
    const texto = document.createElement('span');
    texto.textContent = frase;
    tickerTrack.appendChild(bullet);
    tickerTrack.appendChild(texto);
  });
})();
