// =====================================================================
//  HUD visual de Jarvis: anillos, partículas, circuitos y accesos rápidos
// =====================================================================
const NS_SVG = 'http://www.w3.org/2000/svg';
const reducirMovimiento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function crearSvg(tag, attrs){
  const el = document.createElementNS(NS_SVG, tag);
  for(const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

// ---------- 1) Marcas tipo dial en el borde del anillo ----------
(function marcasDelAnillo(){
  const grupo = document.getElementById('ticks');
  if(!grupo) return;
  const total = 120, cx = 400, cy = 400, rIn = 370;
  for(let i = 0; i < total; i++){
    const mayor = i % 10 === 0;
    const medio = i % 5 === 0;
    const rOut = mayor ? 390 : (medio ? 384 : 380);
    const ang = (i / total) * Math.PI * 2 - Math.PI / 2;
    grupo.appendChild(crearSvg('line', {
      x1: cx + rIn * Math.cos(ang), y1: cy + rIn * Math.sin(ang),
      x2: cx + rOut * Math.cos(ang), y2: cy + rOut * Math.sin(ang),
      class: 'tick' + (mayor ? ' major' : ''),
    }));
  }
})();

// ---------- 2) Partículas orbitando entre los anillos ----------
(function particulasOrbitando(){
  const grupo = document.getElementById('particles');
  if(!grupo) return;
  const radios = [394, 346, 296, 262, 238, 214, 190, 168];
  const colores = ['#9be8ff', '#3fd2ff', '#7b8cff', '#6dffb0'];
  const puntos = [];
  for(let i = 0; i < 18; i++){
    const dot = crearSvg('circle', { r: (1.6 + Math.random() * 2.2).toFixed(1), class: 'particle' });
    const color = colores[i % colores.length];
    dot.setAttribute('fill', color);
    dot.style.color = color;
    grupo.appendChild(dot);
    puntos.push({
      dot,
      r: radios[i % radios.length],
      ang: Math.random() * Math.PI * 2,
      vel: (0.05 + Math.random() * 0.22) * (i % 2 ? 1 : -1),
    });
  }
  let ultimo = performance.now();
  function paso(t){
    const dt = Math.min((t - ultimo) / 1000, 0.1);
    ultimo = t;
    puntos.forEach(p => {
      p.ang += p.vel * dt;
      p.dot.setAttribute('cx', 400 + p.r * Math.cos(p.ang));
      p.dot.setAttribute('cy', 400 + p.r * Math.sin(p.ang));
    });
    if(!reducirMovimiento) requestAnimationFrame(paso);
  }
  requestAnimationFrame(paso);
})();

// ---------- 3) Campo de partículas flotando por toda la pantalla ----------
(function campoDePartículas(){
  const cv = document.getElementById('particulas');
  if(!cv) return;
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, particulas = [];

  function reiniciar(){
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cantidad = Math.max(30, Math.min(110, Math.round((W * H) / 22000)));
    particulas = Array.from({ length: cantidad }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - .5) * .18, vy: -(0.04 + Math.random() * .22),
      r: .6 + Math.random() * 2.1,
      a: .25 + Math.random() * .6, fase: Math.random() * Math.PI * 2,
      color: Math.random() < .28 ? '109,255,176' : '63,210,255',
    }));
  }

  function dibujar(t){
    ctx.clearRect(0, 0, W, H);
    for(const p of particulas){
      p.x += p.vx; p.y += p.vy;
      if(p.y < -6) { p.y = H + 6; p.x = Math.random() * W; }
      if(p.x < -6) p.x = W + 6; else if(p.x > W + 6) p.x = -6;
      const brillo = p.a * (0.6 + 0.4 * Math.sin(t / 900 + p.fase));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.color},${brillo.toFixed(3)})`;
      ctx.shadowColor = `rgba(${p.color},.9)`;
      ctx.shadowBlur = p.r * 5;
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    if(!reducirMovimiento) requestAnimationFrame(dibujar);
  }

  reiniciar();
  requestAnimationFrame(dibujar);
  let temporizador;
  window.addEventListener('resize', () => { clearTimeout(temporizador); temporizador = setTimeout(reiniciar, 200); });
})();

// ---------- 4) Trazos de circuito con pulsos de luz ----------
function azar(semilla){ // generador reproducible: el dibujo no cambia en cada recarga
  return function(){
    semilla |= 0; semilla = semilla + 0x6D2B79F5 | 0;
    let t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function dibujarCircuitos(){
  const svg = document.getElementById('circuitos');
  const nucleo = document.getElementById('hudCore');
  if(!svg || !nucleo) return;
  const W = window.innerWidth, H = window.innerHeight;
  svg.innerHTML = '';
  if(W < 900) return; // en el celular no hace falta
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  const caja = nucleo.getBoundingClientRect();
  const cx = caja.left + caja.width / 2;
  const radio = caja.width / 2;
  const rnd = azar(20081);

  [-1, 1].forEach(lado => {
    const dir = -lado;                                   // hacia el centro
    const xTope = cx + lado * (radio + 10);              // borde del anillo
    const xInicio = lado < 0 ? W * 0.10 : W * 0.90;
    for(let k = 0; k < 9; k++){
      let x = xInicio + dir * rnd() * W * 0.03;
      let y = H * (0.13 + rnd() * 0.72);
      const pts = [[x, y]];
      const tramos = 2 + Math.floor(rnd() * 3);
      for(let t = 0; t < tramos; t++){
        const disponible = dir * (xTope - x);
        if(disponible < 30) break;
        x += dir * Math.min(disponible - 10, 50 + rnd() * disponible * 0.55);
        pts.push([x, y]);
        if(t < tramos - 1){
          const d = 14 + rnd() * 46, signo = rnd() < .5 ? -1 : 1;
          if(dir * (xTope - (x + dir * d)) < 20) break;
          x += dir * d; y += signo * d;
          if(y < 40 || y > H - 50){ y -= signo * d; }
          pts.push([x, y]);
        }
      }
      if(pts.length < 2) continue;
      const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
      const traza = crearSvg('path', { d, class: 'traza' });
      svg.appendChild(traza);
      const fin = pts[pts.length - 1];
      svg.appendChild(crearSvg('circle', { cx: fin[0], cy: fin[1], r: 2.6, class: 'nodo' }));

      if(!reducirMovimiento && rnd() < .7){
        const largo = traza.getTotalLength();
        const pulso = crearSvg('path', { d, class: 'pulso' });
        pulso.style.strokeDasharray = `16 ${(largo + 40).toFixed(0)}`;
        pulso.style.setProperty('--off', (largo + 16).toFixed(0) + 'px');
        pulso.style.setProperty('--dur', (largo / (70 + rnd() * 90)).toFixed(2) + 's');
        pulso.style.setProperty('--del', (-rnd() * 6).toFixed(2) + 's');
        svg.appendChild(pulso);
      }
    }
  });
}
dibujarCircuitos();
// el diseño depende del tamaño final del núcleo, así que también al terminar de cargar las fuentes
if(document.fonts && document.fonts.ready) document.fonts.ready.then(dibujarCircuitos);
let temporizadorCircuitos;
window.addEventListener('resize', () => { clearTimeout(temporizadorCircuitos); temporizadorCircuitos = setTimeout(dibujarCircuitos, 250); });

// ---------- 5) Nodos de acceso alrededor del anillo ----------
(function nodosDeAcceso(){
  const web = document.getElementById('webToggle');
  const nodoWeb = document.querySelector('.core-node[data-accion="web"]');

  function sincronizarWeb(){ if(nodoWeb && web) nodoWeb.classList.toggle('on', web.checked); }
  if(web) web.addEventListener('change', sincronizarWeb);
  sincronizarWeb();

  const acciones = {
    nuevo:  () => document.getElementById('nuevoChatBtn').click(),
    chats:  () => document.getElementById('chatsBtn').click(),
    notas:  () => document.getElementById('notasBtn').click(),
    mapa:   () => document.getElementById('mapaBtn').click(),
    imagen: () => document.getElementById('attachBtn').click(),
    web:    () => { if(web){ web.checked = !web.checked; web.dispatchEvent(new Event('change')); } },
  };
  document.querySelectorAll('.core-node').forEach(btn => {
    btn.addEventListener('click', () => { const f = acciones[btn.dataset.accion]; if(f) f(); });
  });
})();

// ---------- 6) Botones del módulo de identidad ----------
(function botonesDeSistema(){
  const bloquear = document.getElementById('btnBloquear');
  const recargar = document.getElementById('btnRecargar');
  const nuevo = document.getElementById('btnNuevoChatTop');
  if(bloquear) bloquear.addEventListener('click', () => {
    try{ sessionStorage.removeItem('jarvis_desbloqueado'); }catch(e){}
    location.reload();
  });
  if(recargar) recargar.addEventListener('click', () => location.reload());
  if(nuevo) nuevo.addEventListener('click', () => document.getElementById('nuevoChatBtn').click());
})();
