// Star Catcher — a tiny browser game built from ONE prompt.
// Golden stars fall from the night sky. Catch them by clicking.
// 30 seconds, 10 points a star, every 5 catches in a row doubles the NEXT star to 20.
// A star that hits the ground breaks the combo. Click only — no keyboard.
(function () {
  'use strict';

  var W = 720, H = 1280;          // logical canvas size
  var GAME_SECONDS = 30;          // time on the clock
  var CATCH_RADIUS = 44;          // generous click radius, in logical px
  var GROUND_Y = H - 90;          // where a star is lost

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('score');
  var comboEl = document.getElementById('combo');
  var timeEl = document.getElementById('time');
  var timeBar = document.getElementById('timebar');
  var startScreen = document.getElementById('start-screen');
  var overScreen = document.getElementById('over-screen');
  var finalScoreEl = document.getElementById('final-score');
  var bestScoreEl = document.getElementById('best-score');
  var startBtn = document.getElementById('start-btn');
  var againBtn = document.getElementById('again-btn');

  // Game state — also exposed for automated testing / recording.
  var state = 'menu';             // menu | playing | over
  var score = 0, combo = 0, best = 0;
  var timeLeft = GAME_SECONDS;
  var stars = [];                 // falling stars: {x, y, vy, phase, r, caught}
  var spawnTimer = 0;
  var elapsed = 0;
  var lastTs = 0;
  var startTime = 0;            // wall-clock start, drives the 30s timer

  // Seeded background stars (static, drawn once per frame from the same list).
  var bgStars = [];
  var seed = 1234567;
  function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
  for (var i = 0; i < 110; i++) {
    bgStars.push({ x: rnd() * W, y: rnd() * (H * 0.75), r: 0.6 + rnd() * 1.8, a: 0.25 + rnd() * 0.6 });
  }

  try { best = parseInt(localStorage.getItem('starCatcherBest') || '0', 10) || 0; } catch (e) { best = 0; }

  // Recorder / test hook: live positions of falling stars, in logical coords.
  window.__stars = stars;
  window.__game = {
    get state() { return state; },
    get score() { return score; },
    get combo() { return combo; },
    get timeLeft() { return timeLeft; },
    get best() { return best; }
  };

  function drawStarShape(cx, cy, r, rot) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = rot + (i * Math.PI) / 5 - Math.PI / 2;
      var rad = (i % 2 === 0) ? r : r * 0.45;
      var px = cx + Math.cos(ang) * rad;
      var py = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function spawnStar() {
    var speed = 120 + Math.min(140, elapsed * 4.5); // faster as time goes on
    stars.push({
      x: 50 + Math.random() * (W - 100),
      y: -40,
      vy: speed + Math.random() * 60,
      phase: Math.random() * Math.PI * 2,
      r: 26 + Math.random() * 8,
      spin: (Math.random() - 0.5) * 1.2
    });
  }

  // Displayed x of a star (base x + sway) — one source of truth for
  // rendering, hit-test and effects, so a click lands where the star is drawn.
  function displayX(s) { return s.x + Math.sin(elapsed * 2 + s.phase) * 22; }

  function catchStar(star, idx) {
    stars.splice(idx, 1);
    combo += 1;
    var points = 10;
    // Prompt: every 5 catches in a row doubles the NEXT star to 20 —
    // so the 6th, 11th, 16th... consecutive catch is doubled, not the 5th.
    var doubled = (combo > 1 && (combo - 1) % 5 === 0);
    if (doubled) points = 20;
    score += points;
    var dx = displayX(star);
    burst(dx, star.y);
    popup(dx, star.y, '+' + points + (doubled ? '  COMBO x2!' : ''));
    updateHud();
  }

  function missStar(star) {
    combo = 0;                    // a star on the ground breaks the combo
    flashGround(displayX(star));
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = score;
    comboEl.textContent = combo > 1 ? 'COMBO x' + combo : 'COMBO —';
    comboEl.classList.toggle('hot', combo >= 5);
    timeEl.textContent = Math.ceil(timeLeft);
    timeBar.style.width = (timeLeft / GAME_SECONDS * 100) + '%';
  }

  function startGame() {
    score = 0; combo = 0; timeLeft = GAME_SECONDS; elapsed = 0;
    spawnTimer = 0;
    stars.length = 0; particles.length = 0; popups.length = 0;
    groundFlashes.length = 0;
    state = 'playing';
    startScreen.classList.add('hidden');
    overScreen.classList.add('hidden');
    updateHud();
    startTime = performance.now();
    lastTs = startTime;
    requestAnimationFrame(frame);
  }

  function endGame() {
    state = 'over';
    if (score > best) {
      best = score;
      try { localStorage.setItem('starCatcherBest', String(best)); } catch (e) {}
    }
    finalScoreEl.textContent = score;
    bestScoreEl.textContent = best;
    overScreen.classList.remove('hidden');
  }

  // ---- pointer input: left click only, position-based ----
  function toLogical(ev) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (W / rect.width),
      y: (ev.clientY - rect.top) * (H / rect.height)
    };
  }

  canvas.addEventListener('pointerdown', function (ev) {
    if (state !== 'playing') return;
    if (ev.button !== undefined && ev.button !== 0) return; // left click only
    var p = toLogical(ev);
    var bestIdx = -1, bestD = CATCH_RADIUS;
    for (var i = 0; i < stars.length; i++) {
      var dx = displayX(stars[i]) - p.x, dy = stars[i].y - p.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    if (bestIdx >= 0) catchStar(stars[bestIdx], bestIdx);
    // Clicking empty sky: no penalty, the star just keeps falling.
  });

  startBtn.addEventListener('click', startGame);
  againBtn.addEventListener('click', startGame);

  // ---- rendering ----
  function drawBackground() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1026');
    g.addColorStop(0.6, '#16224d');
    g.addColorStop(1, '#1b2a52');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Static background stars.
    for (var i = 0; i < bgStars.length; i++) {
      var s = bgStars[i];
      ctx.globalAlpha = s.a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Decorative moon, top right.
    ctx.fillStyle = '#f5eeda';
    ctx.beginPath(); ctx.arc(W - 92, 96, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ddd3b0';
    ctx.beginPath(); ctx.arc(W - 106, 84, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(W - 76, 110, 6, 0, Math.PI * 2); ctx.fill();
    // Ground line.
    ctx.fillStyle = '#0a0e20';
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = '#232c52';
    ctx.fillRect(0, GROUND_Y, W, 4);
  }

  function drawStars(dt) {
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var x = displayX(s);
      ctx.save();
      ctx.shadowColor = '#ffd34d';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#ffcf3d';
      drawStarShape(x, s.y, s.r, elapsed * s.spin + s.phase);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff3b0';
      drawStarShape(x, s.y, s.r * 0.45, elapsed * s.spin + s.phase);
      ctx.fill();
      ctx.restore();
    }
  }

  function frame(ts) {
    if (state !== 'playing') return;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    elapsed += dt;               // sim time (clamped): drives motion + spawn speed
    // Wall-clock timer: 30 real seconds even if frames stall / tab hides.
    timeLeft = Math.max(0, GAME_SECONDS - (ts - startTime) / 1000);

    spawnTimer += dt;
    if (spawnTimer >= 0.7) { spawnTimer = 0; spawnStar(); }

    for (var i = stars.length - 1; i >= 0; i--) {
      var s = stars[i];
      s.y += s.vy * dt;
      if (s.y >= GROUND_Y) { missStar(s); stars.splice(i, 1); }
    }

    updateParticles(dt);
    updatePopups(dt);
    drawBackground();
    drawStars(dt);
    drawParticles();
    drawPopups();
    updateHud();

    if (timeLeft <= 0) { endGame(); drawBackground(); return; }
    requestAnimationFrame(frame);
  }

  // ---- particles, floating score popups, ground flash ----
  var particles = [];
  var popups = [];
  var groundFlashes = [];

  function burst(x, y) {
    for (var i = 0; i < 12; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 90 + Math.random() * 190;
      particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: 0.55 + Math.random() * 0.25, age: 0,
        r: 2 + Math.random() * 3.5
      });
    }
  }

  function popup(x, y, text) {
    popups.push({ x: x, y: y, text: text, age: 0, life: 0.9 });
  }

  function flashGround(x) {
    groundFlashes.push({ x: x, age: 0, life: 0.4 });
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.age += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt;
      if (p.age >= p.life) particles.splice(i, 1);
    }
  }

  function updatePopups(dt) {
    for (var i = popups.length - 1; i >= 0; i--) {
      var p = popups[i];
      p.age += dt; p.y -= 55 * dt;
      if (p.age >= p.life) popups.splice(i, 1);
    }
    for (var j = groundFlashes.length - 1; j >= 0; j--) {
      groundFlashes[j].age += dt;
      if (groundFlashes[j].age >= groundFlashes[j].life) groundFlashes.splice(j, 1);
    }
  }

  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPopups() {
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = '#ffe27a';
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    // Red flash where a star hit the ground (combo broken).
    for (var j = 0; j < groundFlashes.length; j++) {
      var f = groundFlashes[j];
      ctx.globalAlpha = Math.max(0, 0.8 * (1 - f.age / f.life));
      ctx.fillStyle = '#ff4d5e';
      ctx.beginPath(); ctx.arc(f.x, GROUND_Y, 34, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  // First paint: menu backdrop so the page never looks empty.
  drawBackground();
  updateHud();
})();
