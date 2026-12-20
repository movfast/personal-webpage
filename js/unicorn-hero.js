/* Unicorn Rally banner — a big rainbow unicorn with Capy on its back gallops
   across the strip just under the hero. Drawing code is ported from the
   game (github.com/movfast/unicorn-rally, game.js: drawHorse / drawCapy).
   The whole strip is a link to the game; the unicorn hops when you hover it. */
(function () {
  const cvs = document.getElementById('unicornCanvas');
  if (!cvs || !document.querySelector('.unicorn-strip')) return;
  const ctx = cvs.getContext('2d');
  const TAU = Math.PI * 2;
  const RAINBOW = ['#ff5e7e', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function rrect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  // ---- state ----
  // The canvas is fixed over the whole viewport (pointer-events: none) so the
  // unicorn is never clipped by its section. The .unicorn-strip element in the
  // page is the "track": we read its position + the slope rotation each frame
  // and gallop along its bottom edge, in the strip's own (tilted) coordinates.
  const strip = document.querySelector('.unicorn-strip');
  const GAME_URL = strip ? strip.href : 'https://movfast.github.io/unicorn-rally/';
  let W = 0, H = 0, S = 2, t = 0;
  let track = { bx: 0, by: 0, a: 0, u0: 0, u1: 0 }; // ground origin, angle, u range
  const uni = { x: 0, z: 0, vz: 0, phase: 0, mouth: 0 };
  let spitT = 1.2, jumpT = 3, hover = false;
  const bubbles = [], particles = [];
  const SPEED = 300; // px per second along the track
  const groundY = 0; // everything below is in track-local coords (v = 0 is the ground)

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Where is the ground right now? Strip bottom-centre, rotated like the page.
  function measureTrack() {
    const r = strip.getBoundingClientRect();
    const m = getComputedStyle(strip.closest('.slope-container') || document.body).transform;
    let a = 0;
    if (m && m !== 'none') { const v = m.match(/matrix\(([^)]+)\)/); if (v) { const n = v[1].split(',').map(Number); a = Math.atan2(n[1], n[0]); } }
    const h = strip.offsetHeight;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const bx = cx - Math.sin(a) * (h / 2 - 14), by = cy + Math.cos(a) * (h / 2 - 14);
    const c = Math.cos(a) || 1;
    S = clamp(h / 165, 1.2, 2.6);
    const margin = 140 * S;
    track = { bx, by, a, u0: -bx / c - margin, u1: (W - bx) / c + margin };
  }
  function toLocal(mx, my) {
    const dx = mx - track.bx, dy = my - track.by, co = Math.cos(track.a), si = Math.sin(track.a);
    return { u: dx * co + dy * si, v: -dx * si + dy * co };
  }
  function overUnicorn(mx, my) {
    const p = toLocal(mx, my);
    return Math.abs(p.u - uni.x) < 95 * S && p.v < 10 && p.v > -(165 + uni.z) * S;
  }

  // ---- drawing (ported from the game) ----
  function bodyY() { const bob = uni.z > 2 ? 0 : Math.abs(Math.sin(uni.phase)) * 4; return -60 - uni.z - bob; }

  function drawLeg(hx, hy, a, bend, col, hoof) {
    const kx = hx + Math.sin(a) * 24, ky = hy + Math.cos(a) * 24, b = a - bend;
    const fx = kx + Math.sin(b) * 24, fy = ky + Math.cos(b) * 24;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 11; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 8; ctx.stroke();
    ctx.fillStyle = hoof; ctx.beginPath(); ctx.arc(fx, fy, 5, 0, TAU); ctx.fill();
  }

  function drawCapy(cx, cy, mouth, ang) {
    ctx.fillStyle = '#a9743e'; ctx.beginPath(); ctx.ellipse(cx, cy, 30, 19, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#93622f'; ctx.beginPath(); ctx.ellipse(cx - 5, cy - 6, 24, 10, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.ellipse(cx + 16, cy + 14, 6, 5, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(cx + 14, cy - 8); ctx.rotate(ang);
    ctx.fillStyle = '#a9743e'; rrect(-4, -16, 34, 26, 11); ctx.fill();
    ctx.fillStyle = '#8f5f2e'; rrect(17, -12, 15, 20, 7); ctx.fill();
    ctx.fillStyle = '#3b2412'; ctx.beginPath(); ctx.ellipse(28, -6, 2, 1.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(12, -7, 2.8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(12.8, -7.8, 1, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.arc(2, -15, 4.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,130,170,0.45)'; ctx.beginPath(); ctx.ellipse(15, 1, 4, 2.5, 0, 0, TAU); ctx.fill();
    if (mouth) {
      ctx.fillStyle = '#5a1a35'; ctx.beginPath(); ctx.ellipse(30, 3, 5, 4.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff6fae'; ctx.beginPath(); ctx.arc(31, 3, 3, 0, TAU); ctx.fill();
    } else {
      ctx.strokeStyle = '#3b2412'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(24, 4); ctx.lineTo(30, 4); ctx.stroke();
    }
    // little orange on its head
    ctx.fillStyle = '#ffa41b'; ctx.beginPath(); ctx.arc(9, -22, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd08a'; ctx.beginPath(); ctx.arc(7, -24, 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#40c057'; ctx.beginPath(); ctx.ellipse(13, -29, 4, 2, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawUnicorn() {
    const x = 0, ph = uni.phase, air = uni.z > 2, by = bodyY();
    const o = { body: '#ffffff', mane: '#ff8cc6', hoof: '#c9a0ff' };
    // shadow
    const sh = 1 - Math.min(uni.z, 150) / 250;
    ctx.fillStyle = 'rgba(60,40,20,0.18)';
    ctx.beginPath(); ctx.ellipse(x + 4, 2, 56 * sh, 10 * sh, 0, 0, TAU); ctx.fill();
    ctx.save();
    if (hover) { ctx.shadowColor = '#ff9de2'; ctx.shadowBlur = 24; }
    // rainbow tail
    ctx.lineCap = 'round';
    RAINBOW.forEach((c, i) => {
      const off = (i - (RAINBOW.length - 1) / 2) * 4;
      ctx.strokeStyle = c; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x - 40, by - 10 + off * 0.5);
      ctx.quadraticCurveTo(x - 68, by - 26 + off + Math.sin(ph * 0.5) * 6, x - 84, by + 6 + off + Math.sin(ph * 0.5 + 1) * 8);
      ctx.stroke();
    });
    ctx.shadowBlur = 0;
    const dark = shade(o.body, -40);
    const legA = off => air ? [Math.sin(off) > 0 ? 0.7 : -0.5, 1.2] : [Math.sin(ph + off) * 0.75, Math.max(0, Math.sin(ph + off + 1.2)) * 1.1];
    drawLeg(x - 28, by + 10, ...legA(0.6), dark, o.hoof);
    drawLeg(x + 26, by + 10, ...legA(Math.PI + 0.6), dark, o.hoof);
    // body
    ctx.fillStyle = o.body;
    ctx.beginPath(); ctx.ellipse(x, by, 46, 25, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 2; ctx.stroke();
    // neck + head
    ctx.fillStyle = o.body;
    ctx.beginPath(); ctx.moveTo(x + 22, by - 14); ctx.lineTo(x + 42, by - 52); ctx.lineTo(x + 58, by - 42); ctx.lineTo(x + 42, by + 6); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(x + 62, by - 46); ctx.rotate(0.35);
    ctx.beginPath(); ctx.ellipse(0, 0, 23, 13, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = shade(o.body, -15);
    ctx.beginPath(); ctx.ellipse(x + 78, by - 37, 9, 8, 0.35, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(x + 82, by - 38, 1.8, 0, TAU); ctx.fill();
    // ear
    ctx.fillStyle = o.body;
    ctx.beginPath(); ctx.moveTo(x + 49, by - 56); ctx.lineTo(x + 46, by - 74); ctx.lineTo(x + 57, by - 60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffc9de';
    ctx.beginPath(); ctx.moveTo(x + 50, by - 58); ctx.lineTo(x + 48, by - 69); ctx.lineTo(x + 54, by - 60); ctx.closePath(); ctx.fill();
    // eye + blush
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x + 61, by - 51, 3.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 62, by - 52, 1.2, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,120,180,0.35)'; ctx.beginPath(); ctx.ellipse(x + 68, by - 42, 5, 3, 0.3, 0, TAU); ctx.fill();
    // horn
    const hg = ctx.createLinearGradient(x + 57, by - 58, x + 70, by - 92);
    hg.addColorStop(0, '#ffd43b'); hg.addColorStop(1, '#fff3bf');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.moveTo(x + 55, by - 60); ctx.lineTo(x + 70, by - 94); ctx.lineTo(x + 66, by - 57); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f08c00'; ctx.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) { const k = i / 4; ctx.beginPath(); ctx.moveTo(x + 55 + 15 * k, by - 60 - 34 * k); ctx.lineTo(x + 66 + 4 * k, by - 57 - 37 * k); ctx.stroke(); }
    // rainbow mane
    for (let i = 0; i < 7; i++) {
      const k = i / 6;
      ctx.fillStyle = RAINBOW[i % 6];
      ctx.beginPath(); ctx.arc(x + 50 - 26 * k - 5, by - 60 + 44 * k + Math.sin(ph + i) * 1.5, 7, 0, TAU); ctx.fill();
    }
    // near legs
    drawLeg(x - 22, by + 12, ...legA(0), o.body, o.hoof);
    drawLeg(x + 32, by + 12, ...legA(Math.PI), o.body, o.hoof);
    // Capy rides on top
    drawCapy(x - 6, by - 34, uni.mouth > 0, -0.12);
    ctx.restore();
  }

  function drawGround() {
    ctx.save();
    ctx.strokeStyle = 'rgba(201,122,91,0.45)';
    ctx.lineWidth = 1.5; ctx.setLineDash([2, 10]);
    ctx.beginPath(); ctx.moveTo(track.u0, groundY + 6); ctx.lineTo(track.u1, groundY + 6); ctx.stroke();
    ctx.restore();
  }

  // ---- update ----
  function mouthWorld() {
    // Capy's mouth, in track-local coords
    const by = bodyY(), cx = -6, cy = by - 34;
    return { x: uni.x + (cx + 14 + 30) * S, y: groundY + (cy - 8 + 2 - 4) * S };
  }

  function update(dt) {
    t += dt;
    uni.x += SPEED * dt;
    if (uni.x > track.u1) uni.x = track.u0;
    uni.phase += dt * (uni.z > 2 ? 4 : 13);
    uni.mouth = Math.max(0, uni.mouth - dt);

    // jump: on hover, or every few seconds
    jumpT -= dt;
    if (uni.z <= 0 && (jumpT <= 0 || hover)) { uni.vz = 520; jumpT = rand(2.5, 4.5); }
    if (uni.z > 0 || uni.vz > 0) {
      uni.vz -= 1500 * dt; uni.z += uni.vz * dt;
      if (uni.z <= 0) { uni.z = 0; uni.vz = 0; dust(8); }
    }

    // Capy spits pink bubbles forward
    spitT -= dt;
    if (spitT <= 0) {
      spitT = rand(0.35, 0.9);
      uni.mouth = 0.12;
      const m = mouthWorld();
      bubbles.push({ x: m.x, y: m.y, vx: SPEED + 520, vy: rand(-60, 20), r: rand(5, 8) * S / 2, life: 1.6 });
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x > track.u1) {
        if (b.life <= 0) pop(b.x, b.y);
        bubbles.splice(i, 1);
      }
    }

    // rainbow sparkle trail + dust while galloping
    if (Math.random() < dt * 40) {
      const by = bodyY();
      particles.push({ x: uni.x - 84 * S, y: groundY + (by + rand(-6, 14)) * S, vx: rand(-80, -20), vy: rand(-20, 20),
        life: 0.9, max: 0.9, size: rand(3, 6), col: RAINBOW[(Math.random() * 6) | 0] });
    }
    if (uni.z === 0 && Math.random() < dt * 18) dust(1);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }
  function dust(n) {
    for (let i = 0; i < n; i++) particles.push({ x: uni.x + rand(-30, 30) * S, y: groundY, vx: rand(-120, -30), vy: rand(-60, -10), g: 120,
      life: 0.6, max: 0.6, size: rand(3, 7), col: 'rgba(170,140,110,0.5)' });
  }
  function pop(x, y) {
    for (let i = 0; i < 6; i++) { const a = rand(0, TAU); particles.push({ x, y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.35, max: 0.35, size: 3, col: '#ff8cc6' }); }
  }

  // ---- render ----
  function render() {
    ctx.clearRect(0, 0, W, H);
    measureTrack();
    ctx.save();
    ctx.translate(track.bx, track.by);
    ctx.rotate(track.a);
    drawGround();
    ctx.restore();
    ctx.save();
    ctx.translate(track.bx, track.by);
    ctx.rotate(track.a);
    particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
    });
    ctx.globalAlpha = 1;
    bubbles.forEach(b => {
      ctx.fillStyle = 'rgba(255,111,174,0.85)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, TAU); ctx.fill();
    });
    ctx.save();
    ctx.translate(uni.x, groundY);
    ctx.scale(S, S);
    drawUnicorn();
    ctx.restore();
    ctx.restore();
  }

  // ---- loop, only while the strip is near the viewport ----
  let running = false, last = 0;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!reduceMotion) update(dt);
    render();
    requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  function stop() { running = false; ctx.clearRect(0, 0, W, H); }

  // hover the unicorn to make it hop; click it to play
  document.addEventListener('mousemove', e => {
    if (!running) return;
    const was = hover; hover = overUnicorn(e.clientX, e.clientY);
    if (hover !== was) document.documentElement.classList.toggle('unicorn-hover', hover);
  }, { passive: true });
  document.addEventListener('click', e => {
    if (running && overUnicorn(e.clientX, e.clientY)) { e.preventDefault(); e.stopPropagation(); window.location.href = GAME_URL; }
  }, true);

  resize();
  measureTrack();
  uni.x = reduceMotion ? 0 : track.u0 + (track.u1 - track.u0) * 0.2;
  window.addEventListener('resize', resize);
  new IntersectionObserver(es => es.forEach(en => (en.isIntersecting ? start() : stop())), { rootMargin: '400px 0px' }).observe(strip);
})();
