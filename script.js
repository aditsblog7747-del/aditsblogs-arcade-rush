(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const levelEl = document.getElementById('level');
  const comboEl = document.getElementById('combo');
  const overlay = document.getElementById('overlay');
  const startBtn = document.getElementById('startBtn');
  const howBtn = document.getElementById('howBtn');
  const howBox = document.getElementById('howBox');
  const pauseBtn = document.getElementById('pauseBtn');
  const restartBtn = document.getElementById('restartBtn');
  const shareBtn = document.getElementById('shareBtn');
  const leftBtn = document.getElementById('leftBtn');
  const rightBtn = document.getElementById('rightBtn');
  const shootBtn = document.getElementById('shootBtn');
  const toast = document.getElementById('toast');
  const leaderboardList = document.getElementById('leaderboardList');
  const modeButtons = [...document.querySelectorAll('.mode')];

  const W = canvas.width;
  const H = canvas.height;
  const TAU = Math.PI * 2;
  const storage = {
    best: 'ab_arcade_rush_best_v1',
    board: 'ab_arcade_rush_board_v1'
  };

  const colors = {
    teal: '#2A9D8F',
    tealDark: '#237F74',
    navy: '#264653',
    orange: '#F4A261',
    bg: '#F7FAFC',
    border: '#E2E8F0',
    text: '#334155',
    muted: '#64748B',
    danger: '#EF4444',
    yellow: '#FACC15',
    blue: '#60A5FA',
    white: '#FFFFFF'
  };

  const state = {
    mode: 'classic',
    running: false,
    paused: false,
    gameOver: false,
    score: 0,
    best: Number(localStorage.getItem(storage.best) || 0),
    level: 1,
    combo: 1,
    comboTimer: 0,
    lives: 3,
    shield: 0,
    magnet: 0,
    slow: 0,
    timeLeft: 60,
    last: 0,
    spawnTimer: 0,
    itemTimer: 0,
    enemyTimer: 0,
    starOffset: 0,
    shake: 0,
    keys: new Set(),
    bullets: [],
    enemies: [],
    pickups: [],
    particles: [],
    stars: [],
    pointer: null,
    dailySeed: getDailySeed(),
    moveDir: 0,
    shootCooldown: 0
  };

  const player = {
    x: W / 2,
    y: H - 88,
    r: 20,
    vx: 0,
    speed: 430
  };

  function getDailySeed() {
    const d = new Date();
    return Number(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`);
  }

  function seededRandom(seed) {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }

  function rand(min, max) {
    if (state.mode === 'daily') {
      state.dailySeed += 101;
      return min + (max - min) * seededRandom(state.dailySeed);
    }
    return min + Math.random() * (max - min);
  }

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function resetStars() {
    state.stars = Array.from({ length: 74 }, (_, i) => ({
      x: rand(0, W),
      y: rand(0, H),
      s: rand(0.8, 2.4),
      a: rand(0.18, 0.74),
      layer: i % 3 + 1
    }));
  }

  function startGame() {
    state.running = true;
    state.paused = false;
    state.gameOver = false;
    state.score = 0;
    state.level = 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.lives = state.mode === 'rush' ? 1 : 3;
    state.shield = 0;
    state.magnet = 0;
    state.slow = 0;
    state.timeLeft = 60;
    state.last = performance.now();
    state.spawnTimer = 0;
    state.itemTimer = 0;
    state.enemyTimer = 0;
    state.shake = 0;
    state.bullets = [];
    state.enemies = [];
    state.pickups = [];
    state.particles = [];
    state.dailySeed = getDailySeed();
    player.x = W / 2;
    player.y = H - 88;
    player.vx = 0;
    resetStars();
    overlay.classList.remove('show');
    toastMsg(state.mode === 'daily' ? 'Daily Challenge Started' : state.mode === 'rush' ? '60s Rush Started' : 'Classic Started');
    updateHud();
    requestAnimationFrame(loop);
  }

  function endGame() {
    state.running = false;
    state.gameOver = true;
    addLeaderboard(state.score, state.mode);
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(storage.best, String(state.best));
      toastMsg('New Best Score!');
    }
    updateHud();
    draw();
    overlay.classList.add('show');
    overlay.querySelector('.tag').textContent = 'Game Over';
    overlay.querySelector('h2').textContent = `${state.score.toLocaleString()} points`;
    overlay.querySelector('.copy').textContent = makeResultLine();
    startBtn.textContent = 'Play Again';
    renderLeaderboard();
  }

  function makeResultLine() {
    if (state.score >= 15000) return 'Authority unlocked. This score deserves a leaderboard launch.';
    if (state.score >= 8000) return 'Strong traffic engine. Push again for Monopoly mode.';
    if (state.score >= 3500) return 'Good run. Better streaks will multiply the score fast.';
    return 'Collect more keywords, shoot spam early, and protect your combo.';
  }

  function pauseToggle() {
    if (!state.running || state.gameOver) return;
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
    toastMsg(state.paused ? 'Paused' : 'Resumed');
    if (!state.paused) {
      state.last = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function updateHud() {
    scoreEl.textContent = Math.floor(state.score).toLocaleString();
    bestEl.textContent = Math.floor(state.best).toLocaleString();
    levelEl.textContent = String(state.level);
    comboEl.textContent = `x${state.combo}`;
  }

  function toastMsg(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 1200);
  }

  function addScore(points) {
    state.score += Math.round(points * state.combo);
    state.comboTimer = 3.8;
    if (state.combo < 9) state.combo += 1;
    state.level = 1 + Math.floor(state.score / 2500);
  }

  function damage() {
    if (state.shield > 0) {
      state.shield = Math.max(0, state.shield - 1);
      burst(player.x, player.y, colors.blue, 18);
      state.shake = 8;
      toastMsg('Shield absorbed hit');
      return;
    }
    state.lives -= 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.shake = 14;
    burst(player.x, player.y, colors.danger, 24);
    if (state.lives <= 0) endGame();
    else toastMsg(`${state.lives} lives left`);
  }

  function spawnEnemy() {
    const levelBoost = Math.min(1.8, state.level * 0.1);
    const roll = rand(0, 1);
    const type = roll > 0.78 ? 'bomb' : roll > 0.55 ? 'bot' : 'spam';
    const r = type === 'bomb' ? 19 : type === 'bot' ? 17 : 15;
    state.enemies.push({
      type,
      x: rand(30, W - 30),
      y: -30,
      r,
      vy: rand(115, 180) + state.level * 14,
      vx: rand(-35, 35) * levelBoost,
      hp: type === 'bomb' ? 2 : 1,
      spin: rand(-2, 2),
      a: rand(0, TAU)
    });
  }

  function spawnPickup() {
    const roll = rand(0, 1);
    let type = 'keyword';
    if (roll > 0.86) type = 'shield';
    else if (roll > 0.75) type = 'magnet';
    else if (roll > 0.6) type = 'traffic';
    else if (roll > 0.52) type = 'slow';
    state.pickups.push({
      type,
      x: rand(28, W - 28),
      y: -28,
      r: type === 'keyword' ? 13 : 15,
      vy: rand(95, 145) + state.level * 6,
      wobble: rand(0, TAU)
    });
  }

  function shoot() {
    if (state.shootCooldown > 0 || !state.running || state.paused) return;
    state.shootCooldown = state.magnet > 0 ? 0.12 : 0.18;
    state.bullets.push({ x: player.x, y: player.y - 26, r: 5, vy: -520 });
    if (state.combo >= 5) {
      state.bullets.push({ x: player.x - 12, y: player.y - 18, r: 4, vy: -485 });
      state.bullets.push({ x: player.x + 12, y: player.y - 18, r: 4, vy: -485 });
    }
  }

  function burst(x, y, color, amount = 12) {
    for (let i = 0; i < amount; i++) {
      const a = rand(0, TAU);
      const speed = rand(60, 240);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: rand(0.32, 0.8),
        max: rand(0.32, 0.8),
        r: rand(2, 5),
        color
      });
    }
  }

  function collect(p) {
    if (p.type === 'keyword') {
      addScore(120);
      burst(p.x, p.y, colors.teal, 9);
      toastMsg('Keyword +120');
    } else if (p.type === 'traffic') {
      addScore(260);
      burst(p.x, p.y, colors.orange, 14);
      toastMsg('Traffic Boost');
    } else if (p.type === 'shield') {
      state.shield = Math.min(3, state.shield + 1);
      addScore(80);
      burst(p.x, p.y, colors.blue, 12);
      toastMsg('Shield +1');
    } else if (p.type === 'magnet') {
      state.magnet = 7;
      addScore(60);
      burst(p.x, p.y, colors.yellow, 12);
      toastMsg('Magnet Active');
    } else if (p.type === 'slow') {
      state.slow = 5;
      addScore(60);
      burst(p.x, p.y, '#A7F3D0', 12);
      toastMsg('Algorithm Slowdown');
    }
  }

  function loop(now) {
    if (!state.running || state.paused) return;
    const dt = Math.min(0.033, (now - state.last) / 1000 || 0.016);
    state.last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function update(dt) {
    const slowFactor = state.slow > 0 ? 0.58 : 1;
    state.starOffset += dt * (55 + state.level * 6);
    state.spawnTimer += dt;
    state.itemTimer += dt;
    state.enemyTimer += dt;
    state.shootCooldown = Math.max(0, state.shootCooldown - dt);
    state.shake = Math.max(0, state.shake - dt * 22);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }
    state.magnet = Math.max(0, state.magnet - dt);
    state.slow = Math.max(0, state.slow - dt);

    if (state.mode === 'rush') {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) endGame();
    }

    const enemyEvery = Math.max(0.36, 1.05 - state.level * 0.055);
    const pickupEvery = Math.max(0.5, 0.9 - state.level * 0.015);
    if (state.enemyTimer >= enemyEvery) {
      state.enemyTimer = 0;
      spawnEnemy();
      if (state.level > 5 && rand(0, 1) > 0.72) spawnEnemy();
    }
    if (state.itemTimer >= pickupEvery) {
      state.itemTimer = 0;
      spawnPickup();
    }

    const left = state.keys.has('ArrowLeft') || state.keys.has('KeyA') || state.moveDir < 0;
    const right = state.keys.has('ArrowRight') || state.keys.has('KeyD') || state.moveDir > 0;
    if (left && !right) player.vx = -player.speed;
    else if (right && !left) player.vx = player.speed;
    else player.vx *= 0.78;
    if (state.pointer) {
      const target = state.pointer.x;
      const dx = target - player.x;
      player.vx = clamp(dx * 7, -player.speed * 1.15, player.speed * 1.15);
    }
    player.x = clamp(player.x + player.vx * dt, player.r + 6, W - player.r - 6);

    if (state.keys.has('Space')) shoot();

    state.bullets.forEach(b => { b.y += b.vy * dt; });
    state.bullets = state.bullets.filter(b => b.y > -20);

    for (const e of state.enemies) {
      e.a += e.spin * dt;
      e.x += e.vx * dt;
      e.y += e.vy * slowFactor * dt;
      if (e.x < 20 || e.x > W - 20) e.vx *= -1;
      if (dist(e, player) < e.r + player.r - 2) {
        e.dead = true;
        damage();
      }
    }

    for (const p of state.pickups) {
      p.wobble += dt * 5;
      p.y += p.vy * dt;
      p.x += Math.sin(p.wobble) * 24 * dt;
      if (state.magnet > 0) {
        const dx = player.x - p.x;
        const dy = player.y - p.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        if (d < 190) {
          p.x += (dx / d) * 250 * dt;
          p.y += (dy / d) * 250 * dt;
        }
      }
      if (dist(p, player) < p.r + player.r) {
        p.dead = true;
        collect(p);
      }
    }

    for (const b of state.bullets) {
      for (const e of state.enemies) {
        if (!e.dead && dist(b, e) < b.r + e.r) {
          b.dead = true;
          e.hp -= 1;
          burst(b.x, b.y, colors.orange, 5);
          if (e.hp <= 0) {
            e.dead = true;
            addScore(e.type === 'bomb' ? 300 : 180);
            burst(e.x, e.y, e.type === 'bomb' ? colors.navy : colors.danger, 15);
          }
          break;
        }
      }
    }

    state.enemies = state.enemies.filter(e => !e.dead && e.y < H + 40);
    state.pickups = state.pickups.filter(p => !p.dead && p.y < H + 40);
    state.bullets = state.bullets.filter(b => !b.dead);

    for (const part of state.particles) {
      part.life -= dt;
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.vx *= 0.98;
      part.vy *= 0.98;
    }
    state.particles = state.particles.filter(p => p.life > 0);

    state.score += dt * (state.mode === 'rush' ? 28 : 9) * state.combo;
    updateHud();
  }

  function draw() {
    const shakeX = state.shake ? rand(-state.shake, state.shake) : 0;
    const shakeY = state.shake ? rand(-state.shake, state.shake) : 0;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(shakeX, shakeY);
    drawBackground();
    drawPickups();
    drawBullets();
    drawEnemies();
    drawPlayer();
    drawParticles();
    drawGameUi();
    ctx.restore();
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#102B35');
    g.addColorStop(0.56, '#173943');
    g.addColorStop(1, '#0F222A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = colors.teal;
    ctx.lineWidth = 1;
    const grid = 52;
    const offset = state.starOffset % grid;
    for (let y = -grid + offset; y < H + grid; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y + 22);
      ctx.stroke();
    }
    for (let x = -grid; x < W + grid; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 42, H);
      ctx.stroke();
    }
    ctx.restore();

    for (const s of state.stars) {
      const y = (s.y + state.starOffset * s.layer * 0.32) % H;
      ctx.globalAlpha = s.a;
      ctx.fillStyle = s.layer === 3 ? colors.orange : colors.white;
      ctx.beginPath();
      ctx.arc(s.x, y, s.s, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer() {
    ctx.save();
    ctx.translate(player.x, player.y);

    if (state.shield > 0) {
      ctx.globalAlpha = 0.25 + Math.sin(performance.now() / 120) * 0.08;
      ctx.fillStyle = colors.blue;
      ctx.beginPath();
      ctx.arc(0, 0, player.r + 16, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = colors.teal;
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(22, 24);
    ctx.quadraticCurveTo(0, 12, -22, 24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = colors.white;
    ctx.beginPath();
    ctx.arc(0, -6, 8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = colors.navy;
    ctx.beginPath();
    ctx.arc(0, -6, 4, 0, TAU);
    ctx.fill();

    ctx.fillStyle = colors.orange;
    ctx.beginPath();
    ctx.moveTo(-10, 22);
    ctx.lineTo(0, 22 + rand(10, 22));
    ctx.lineTo(10, 22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawEnemies() {
    for (const e of state.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.a);
      if (e.type === 'bomb') {
        ctx.fillStyle = colors.navy;
        roundRect(-e.r, -e.r, e.r * 2, e.r * 2, 7, true);
        ctx.fillStyle = colors.orange;
        ctx.fillRect(-4, -e.r - 6, 8, 8);
        ctx.strokeStyle = colors.danger;
        ctx.lineWidth = 3;
        ctx.strokeRect(-e.r + 4, -e.r + 4, e.r * 2 - 8, e.r * 2 - 8);
      } else if (e.type === 'bot') {
        ctx.fillStyle = colors.danger;
        roundRect(-e.r, -e.r, e.r * 2, e.r * 2, 8, true);
        ctx.fillStyle = colors.white;
        ctx.fillRect(-8, -4, 5, 5);
        ctx.fillRect(3, -4, 5, 5);
        ctx.strokeStyle = colors.navy;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-8, 8);
        ctx.lineTo(8, 8);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#F87171';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = i * TAU / 6;
          ctx.lineTo(Math.cos(a) * e.r, Math.sin(a) * e.r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = colors.white;
        ctx.font = '900 10px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SPAM', 0, 1);
      }
      ctx.restore();
    }
  }

  function drawPickups() {
    for (const p of state.pickups) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const pulse = 1 + Math.sin(p.wobble) * 0.08;
      ctx.scale(pulse, pulse);
      if (p.type === 'keyword') {
        ctx.fillStyle = colors.teal;
        pill(-24, -12, 48, 24, 12);
        ctx.fillStyle = colors.white;
        ctx.font = '900 12px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('KW', 0, 1);
      } else if (p.type === 'traffic') {
        ctx.fillStyle = colors.orange;
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.lineTo(17, 12);
        ctx.lineTo(-17, 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = colors.navy;
        ctx.font = '900 12px system-ui';
        ctx.fillText('↑', 0, 6);
      } else if (p.type === 'shield') {
        ctx.fillStyle = colors.blue;
        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.quadraticCurveTo(18, -10, 12, 15);
        ctx.quadraticCurveTo(0, 24, -12, 15);
        ctx.quadraticCurveTo(-18, -10, 0, -20);
        ctx.fill();
      } else if (p.type === 'magnet') {
        ctx.strokeStyle = colors.yellow;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(0, 0, 15, Math.PI * .15, Math.PI * .85, true);
        ctx.stroke();
        ctx.fillStyle = colors.yellow;
        ctx.fillRect(-18, -3, 9, 12);
        ctx.fillRect(9, -3, 9, 12);
      } else if (p.type === 'slow') {
        ctx.fillStyle = '#A7F3D0';
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, TAU);
        ctx.fill();
        ctx.fillStyle = colors.navy;
        ctx.font = '900 13px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('S', 0, 1);
      }
      ctx.restore();
    }
  }

  function drawBullets() {
    for (const b of state.bullets) {
      const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 12);
      g.addColorStop(0, colors.white);
      g.addColorStop(1, colors.orange);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
    }
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGameUi() {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.88)';
    ctx.font = '900 15px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(`Lives: ${'❤'.repeat(Math.max(0, state.lives))}`, 16, 26);
    if (state.shield > 0) ctx.fillText(`Shield: ${state.shield}`, 16, 50);
    if (state.magnet > 0) ctx.fillText(`Magnet: ${Math.ceil(state.magnet)}s`, 16, 74);
    if (state.slow > 0) ctx.fillText(`Slow: ${Math.ceil(state.slow)}s`, 16, 98);
    if (state.mode === 'rush') {
      ctx.textAlign = 'right';
      ctx.fillText(`Time: ${Math.ceil(state.timeLeft)}s`, W - 16, 26);
    }

    const barWidth = 126;
    const progress = clamp(state.comboTimer / 3.8, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    roundRect(W - barWidth - 16, H - 22, barWidth, 8, 4, true);
    ctx.fillStyle = colors.orange;
    roundRect(W - barWidth - 16, H - 22, barWidth * progress, 8, 4, true);
    ctx.restore();
  }

  function roundRect(x, y, w, h, r, fill) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
    if (fill) ctx.fill();
  }

  function pill(x, y, w, h, r) { roundRect(x, y, w, h, r, true); }

  function addLeaderboard(score, mode) {
    const board = readBoard();
    board.push({ score: Math.floor(score), mode, date: new Date().toISOString() });
    board.sort((a, b) => b.score - a.score);
    localStorage.setItem(storage.board, JSON.stringify(board.slice(0, 8)));
  }

  function readBoard() {
    try { return JSON.parse(localStorage.getItem(storage.board) || '[]'); }
    catch { return []; }
  }

  function renderLeaderboard() {
    const board = readBoard();
    leaderboardList.innerHTML = '';
    if (!board.length) {
      const li = document.createElement('li');
      li.textContent = 'Play once to set the first score.';
      leaderboardList.appendChild(li);
      return;
    }
    for (const row of board) {
      const li = document.createElement('li');
      const date = new Date(row.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      li.textContent = `${row.score.toLocaleString()} · ${row.mode.toUpperCase()} · ${date}`;
      leaderboardList.appendChild(li);
    }
  }

  function canvasPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches ? e.touches[0] : e;
    return {
      x: clamp((touch.clientX - rect.left) / rect.width * W, 0, W),
      y: clamp((touch.clientY - rect.top) / rect.height * H, 0, H)
    };
  }

  window.addEventListener('keydown', (e) => {
    state.keys.add(e.code);
    if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyP') pauseToggle();
  });
  window.addEventListener('keyup', (e) => state.keys.delete(e.code));

  canvas.addEventListener('pointerdown', (e) => {
    state.pointer = canvasPointer(e);
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (state.pointer) state.pointer = canvasPointer(e);
  });
  canvas.addEventListener('pointerup', () => { state.pointer = null; });
  canvas.addEventListener('pointercancel', () => { state.pointer = null; });

  function holdButton(btn, dir) {
    const on = (e) => { e.preventDefault(); state.moveDir = dir; };
    const off = () => { if (state.moveDir === dir) state.moveDir = 0; };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('pointercancel', off);
  }
  holdButton(leftBtn, -1);
  holdButton(rightBtn, 1);
  shootBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); shoot(); });

  modeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      modeButtons.forEach(b => b.classList.toggle('active', b === btn));
      toastMsg(`${btn.textContent} selected`);
    });
  });

  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', startGame);
  pauseBtn.addEventListener('click', pauseToggle);
  howBtn.addEventListener('click', () => { howBox.hidden = !howBox.hidden; });
  shareBtn.addEventListener('click', async () => {
    const text = `I scored ${Math.floor(state.score).toLocaleString()} in AditsBlogs Arcade Rush. Can you beat me?`;
    if (navigator.share) {
      try { await navigator.share({ title: 'AditsBlogs Arcade Rush', text, url: location.href }); }
      catch { /* user cancelled */ }
    } else {
      await navigator.clipboard.writeText(`${text} ${location.href}`);
      toastMsg('Score copied');
    }
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  resetStars();
  updateHud();
  renderLeaderboard();
  draw();
})();
