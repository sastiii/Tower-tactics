const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const TILE = 60;
const COLS = 14;
const ROWS = 9;
const MAX_WAVES = 10;
const MAX_GOLD = 500;

// Grid coordinates for each level's enemy path
const LEVEL_PATHS = {
  1: [
    { c: 0, r: 2 },
    { c: 3, r: 2 },
    { c: 3, r: 6 },
    { c: 7, r: 6 },
    { c: 7, r: 1 },
    { c: 11, r: 1 },
    { c: 11, r: 7 },
    { c: 13, r: 7 },
  ],
  2: [
    { c: 0, r: 7 },
    { c: 2, r: 7 },
    { c: 2, r: 1 },
    { c: 5, r: 1 },
    { c: 5, r: 5 },
    { c: 9, r: 5 },
    { c: 9, r: 2 },
    { c: 12, r: 2 },
    { c: 12, r: 7 },
    { c: 13, r: 7 },
  ],
  3: [
    { c: 0, r: 1 },
    { c: 3, r: 1 },
    { c: 3, r: 7 },
    { c: 6, r: 7 },
    { c: 6, r: 1 },
    { c: 9, r: 1 },
    { c: 9, r: 7 },
    { c: 12, r: 7 },
    { c: 12, r: 3 },
    { c: 13, r: 3 },
  ],
};

// Fixed tower placement pads for Level 3
const LEVEL_BUILD_SPOTS = {
  3: [
    { c: 2, r: 2 },
    { c: 2, r: 5 },
    { c: 4, r: 3 },
    { c: 4, r: 6 },
    { c: 5, r: 2 },
    { c: 7, r: 2 },
    { c: 7, r: 5 },
    { c: 8, r: 3 },
    { c: 8, r: 6 },
    { c: 10, r: 2 },
    { c: 10, r: 5 },
    { c: 11, r: 6 },
  ],
};

const TOWER_TYPES = {
  arrow: {
    name: "Arrow Tower",
    cost: 50,
    damage: 18,
    range: 140,
    fireRate: 2.2,
    color: "#38bdf8",
    projectileSpeed: 420,
    splash: 0,
    slow: 0,
    upgradeCost: 40,
  },
  cannon: {
    name: "Cannon Tower",
    cost: 100,
    damage: 42,
    range: 125,
    fireRate: 0.85,
    color: "#f97316",
    projectileSpeed: 290,
    splash: 56,
    slow: 0,
    upgradeCost: 75,
  },
  frost: {
    name: "Frost Tower",
    cost: 75,
    damage: 10,
    range: 120,
    fireRate: 1.35,
    color: "#a78bfa",
    projectileSpeed: 340,
    splash: 0,
    slow: 0.45,
    upgradeCost: 55,
  },
};

const pathTiles = new Set();
let waypoints = [];

function loadLevelPath(level) {
  const pts = LEVEL_PATHS[level] || LEVEL_PATHS[2];
  waypoints = pts.map((p) => ({
    x: p.c * TILE + TILE / 2,
    y: p.r * TILE + TILE / 2,
  }));
  pathTiles.clear();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dc = Math.sign(b.c - a.c);
    const dr = Math.sign(b.r - a.r);
    let c = a.c;
    let r = a.r;
    pathTiles.add(`${c},${r}`);
    while (c !== b.c || r !== b.r) {
      c += dc;
      r += dr;
      pathTiles.add(`${c},${r}`);
    }
  }
}
loadLevelPath(1);

// Game state
let state;
let hoverTile = null;
let selectedBuildType = "arrow";
let selectedTower = null;
let lastTime = 0;

function resetGame(level = 1, keepScore = false) {
  loadLevelPath(level);
  const prevScore = keepScore && state ? state.score : 0;
  state = {
    level,
    gold: 200 + (level - 1) * 50,
    lives: 20,
    wave: 0,
    score: prevScore,
    elapsedTime: 0,
    speed: 1,
    paused: false,
    gameOver: false,
    victory: false,
    waveActive: false,
    nextWaveTimer: 0,
    slowSwitch: { c: 1, r: 4, activeTimer: 0, duration: 5, cooldown: 0, cooldownDuration: 8 },
    spawnQueue: [],
    spawnTimer: 0,
    enemies: [],
    towers: [],
    projectiles: [],
    particles: [],
    floatingTexts: [],
  };
  selectedTower = null;
  document.getElementById("overlay").classList.add("hidden");
  document.getElementById("pauseBtn").textContent = "Pause";
  document.getElementById("speedBtn").textContent = "1x";
  updateUI();
  updateInspector();
}

function addGold(amount) {
  state.gold = Math.min(MAX_GOLD, state.gold + amount);
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function updateUI() {
  document.getElementById("gold").textContent = `${state.gold} / ${MAX_GOLD}`;
  document.getElementById("lives").textContent = state.lives;
  document.getElementById("wave").textContent = `${state.wave} / ${MAX_WAVES}`;
  document.getElementById("timer").textContent = formatTime(state.elapsedTime);
  document.getElementById("score").textContent = state.score;
  const startBtn = document.getElementById("startWaveBtn");
  startBtn.disabled = state.waveActive || state.gameOver || state.victory || state.wave >= MAX_WAVES;
  startBtn.textContent = state.wave >= MAX_WAVES ? "Max Wave" : `Start Wave ${state.wave + 1}`;
}

function updateInspector() {
  const empty = document.getElementById("inspectorEmpty");
  const details = document.getElementById("inspectorDetails");
  if (!selectedTower) {
    empty.classList.remove("hidden");
    details.classList.add("hidden");
    return;
  }
  empty.classList.add("hidden");
  details.classList.remove("hidden");
  document.getElementById("insName").textContent = selectedTower.name;
  document.getElementById("insLevel").textContent = selectedTower.level;
  document.getElementById("insDamage").textContent = Math.round(selectedTower.damage);
  document.getElementById("insRange").textContent = Math.round(selectedTower.range);
  document.getElementById("insRate").textContent = `${selectedTower.fireRate.toFixed(1)}/s`;
  const upgBtn = document.getElementById("upgradeBtn");
  const sellBtn = document.getElementById("sellBtn");
  const upgCost = selectedTower.upgradeCost;
  upgBtn.textContent = selectedTower.level >= 3 ? "Max Level" : `Upgrade ($${upgCost})`;
  upgBtn.disabled = selectedTower.level >= 3 || state.gold < upgCost;
  sellBtn.textContent = `Sell ($${Math.round(selectedTower.totalSpent * 0.7)})`;
}

function startWave() {
  if (state.waveActive || state.gameOver || state.victory || state.wave >= MAX_WAVES) return;
  state.wave += 1;
  state.waveActive = true;
  state.spawnQueue = [];
  const extraEnemies = (state.level - 1) * 4;
  const count = 6 + state.wave * 2 + extraEnemies;
  const isBossWave = state.wave % 5 === 0;
  const levelScale = 1 + (state.level - 1) * 0.25;

  for (let i = 0; i < count; i++) {
    let type = "normal";
    if (state.level >= 2) {
      // Mixed enemy waves in Level 2+: normal, fast, and heavy
      if (i % 4 === 0) type = "heavy";
      else if (i % 2 === 0) type = "fast";
    } else if (i % 3 === 0) {
      type = "fast";
    }

    const isFast = type === "fast";
    const isHeavy = type === "heavy";
    state.spawnQueue.push({
      type,
      hp: Math.round(
        (isHeavy ? 85 + state.wave * 38 : isFast ? 30 + state.wave * 15 : 48 + state.wave * 24) *
          levelScale
      ),
      speed:
        (isHeavy ? 38 : isFast ? 88 : 52) + state.wave * 4 + (state.level - 1) * 8,
      reward: isHeavy ? 20 + state.wave * 3 : isFast ? 15 + state.wave * 2 : 12 + state.wave * 2,
      radius: isHeavy ? 15 : isFast ? 10 : 12,
      color: isHeavy ? "#e11d48" : isFast ? "#22d3ee" : "#fb923c",
      boss: false,
    });
  }
  if (isBossWave) {
    state.spawnQueue.push({
      hp: 260 + state.wave * 110,
      speed: 42 + state.wave * 2,
      reward: 80,
      radius: 19,
      color: "#e879f9",
      boss: true,
    });
  }
  state.spawnTimer = 0.2;
  updateUI();
}

function spawnEnemy(def) {
  state.enemies.push({
    x: waypoints[0].x,
    y: waypoints[0].y,
    waypointIndex: 1,
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed,
    reward: def.reward,
    radius: def.radius,
    color: def.color,
    boss: def.boss,
    slowTimer: 0,
    slowFactor: 1,
  });
}

function canBuildAt(col, row) {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return false;
  if (state.slowSwitch && col === state.slowSwitch.c && row === state.slowSwitch.r) return false;
  if (pathTiles.has(`${col},${row}`)) return false;
  const fixedSpots = LEVEL_BUILD_SPOTS[state.level];
  if (fixedSpots && !fixedSpots.some((s) => s.c === col && s.r === row)) return false;
  return !state.towers.some((t) => t.col === col && t.row === row);
}

function placeTower(col, row, typeKey) {
  const def = TOWER_TYPES[typeKey];
  if (!def || !canBuildAt(col, row)) return false;
  if (state.gold < def.cost) {
    addFloatingText(col * TILE + TILE / 2, row * TILE + TILE / 2, `Insufficient Gold! ($${def.cost})`, "#f87171");
    return false;
  }
  state.gold -= def.cost;
  const tower = {
    col,
    row,
    x: col * TILE + TILE / 2,
    y: row * TILE + TILE / 2,
    type: typeKey,
    name: def.name,
    color: def.color,
    damage: def.damage,
    range: def.range,
    fireRate: def.fireRate,
    projectileSpeed: def.projectileSpeed,
    splash: def.splash,
    slow: def.slow,
    level: 1,
    upgradeCost: def.upgradeCost,
    totalSpent: def.cost,
    cooldown: 0,
    angle: 0,
  };
  state.towers.push(tower);
  selectedTower = tower;
  spawnParticles(tower.x, tower.y, def.color, 10);
  updateUI();
  updateInspector();
  return true;
}

function spawnParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 35 + Math.random() * 90;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

function addFloatingText(x, y, text, color) {
  state.floatingTexts.push({ x, y, text, color, life: 0.9 });
}

function update(dt) {
  if (state.paused || state.gameOver || state.victory) return;
  dt *= state.speed;

  // Update level timer
  if (state.wave > 0) {
    state.elapsedTime += dt;
    document.getElementById("timer").textContent = formatTime(state.elapsedTime);
  }

  // Spawning
  if (state.waveActive && state.spawnQueue.length > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEnemy(state.spawnQueue.shift());
      state.spawnTimer = 0.72;
    }
  }

  // Update slow switch timer & cooldown
  if (state.slowSwitch.activeTimer > 0) {
    state.slowSwitch.activeTimer = Math.max(0, state.slowSwitch.activeTimer - dt);
    if (state.slowSwitch.activeTimer === 0) {
      state.slowSwitch.cooldown = state.slowSwitch.cooldownDuration;
    }
  } else if (state.slowSwitch.cooldown > 0) {
    state.slowSwitch.cooldown = Math.max(0, state.slowSwitch.cooldown - dt);
  }

  // Update enemies
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.slowTimer > 0) {
      e.slowTimer -= dt;
      if (e.slowTimer <= 0) e.slowFactor = 1;
    }
    const target = waypoints[e.waypointIndex];
    const dx = target.x - e.x;
    const dy = target.y - e.y;
    const dist = Math.hypot(dx, dy);
    const switchSlow = state.slowSwitch.activeTimer > 0 ? 0.45 : 1;
    const step = e.speed * e.slowFactor * switchSlow * dt;

    if (dist <= step) {
      e.x = target.x;
      e.y = target.y;
      e.waypointIndex += 1;
      if (e.waypointIndex >= waypoints.length) {
        state.enemies.splice(i, 1);
        state.lives = Math.max(0, state.lives - (e.boss ? 5 : 1));
        spawnParticles(e.x, e.y, "#fb7185", 12);
        if (state.lives <= 0) {
          endGame(false);
        }
        updateUI();
      }
    } else {
      e.x += (dx / dist) * step;
      e.y += (dy / dist) * step;
    }
  }

  // Update towers
  for (const t of state.towers) {
    t.cooldown = Math.max(0, t.cooldown - dt);
    let best = null;
    let bestProgress = -1;

    for (const e of state.enemies) {
      const d = Math.hypot(e.x - t.x, e.y - t.y);
      if (d <= t.range) {
        const progress = e.waypointIndex * 1000 - Math.hypot(
          waypoints[e.waypointIndex].x - e.x,
          waypoints[e.waypointIndex].y - e.y
        );
        if (progress > bestProgress) {
          bestProgress = progress;
          best = e;
        }
      }
    }

    if (best) {
      t.angle = Math.atan2(best.y - t.y, best.x - t.x);
      if (t.cooldown <= 0) {
        t.cooldown = 1 / t.fireRate;
        state.projectiles.push({
          x: t.x,
          y: t.y,
          target: best,
          targetX: best.x,
          targetY: best.y,
          speed: t.projectileSpeed,
          damage: t.damage,
          splash: t.splash,
          slow: t.slow,
          color: t.color,
        });
      }
    }
  }

  // Update projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    if (p.target && state.enemies.includes(p.target)) {
      p.targetX = p.target.x;
      p.targetY = p.target.y;
    }
    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const step = p.speed * dt;

    if (dist <= step) {
      hitProjectile(p);
      state.projectiles.splice(i, 1);
    } else {
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
    }
  }

  // Particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }

  // Floating texts
  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.y -= 28 * dt;
    ft.life -= dt;
    if (ft.life <= 0) state.floatingTexts.splice(i, 1);
  }

  // Check wave completion
  if (state.waveActive && state.spawnQueue.length === 0 && state.enemies.length === 0) {
    state.waveActive = false;
    const bonus = 25 + state.wave * 10;
    addGold(bonus);
    state.score += bonus * 2;
    addFloatingText(canvas.width / 2, 50, `Wave ${state.wave} Cleared! +$${bonus}`, "#facc15");
    if (state.wave >= MAX_WAVES) {
      endGame(true);
    } else {
      state.nextWaveTimer = 2.5;
    }
    updateUI();
    updateInspector();
  }

  // Auto-start next wave after countdown
  if (!state.waveActive && state.nextWaveTimer > 0 && state.wave < MAX_WAVES) {
    state.nextWaveTimer -= dt;
    if (state.nextWaveTimer <= 0) {
      startWave();
    }
  }
}

function hitProjectile(p) {
  if (p.splash > 0) {
    spawnParticles(p.targetX, p.targetY, p.color, 12);
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      if (Math.hypot(e.x - p.targetX, e.y - p.targetY) <= p.splash) {
        damageEnemy(e, p.damage, p.slow);
      }
    }
  } else if (p.target && state.enemies.includes(p.target)) {
    spawnParticles(p.target.x, p.target.y, p.color, 5);
    damageEnemy(p.target, p.damage, p.slow);
  }
}

function damageEnemy(e, damage, slow) {
  e.hp -= damage;
  if (slow > 0) {
    e.slowFactor = Math.min(e.slowFactor, 1 - slow);
    e.slowTimer = 2.0;
  }
  if (e.hp <= 0) {
    const idx = state.enemies.indexOf(e);
    if (idx !== -1) {
      state.enemies.splice(idx, 1);
      addGold(e.reward);
      state.score += e.boss ? 250 : 25;
      addFloatingText(e.x, e.y - 10, `+$${e.reward}`, "#facc15");
      spawnParticles(e.x, e.y, e.color, e.boss ? 22 : 9);
      updateUI();
      updateInspector();
    }
  }
}

function endGame(victory) {
  state.victory = victory;
  state.gameOver = !victory;
  const overlay = document.getElementById("overlay");
  overlay.classList.remove("hidden");
  const isFinalVictory = victory && state.level >= 3;
  document.getElementById("overlayTitle").textContent = isFinalVictory
    ? "Victory!"
    : victory
    ? `Level ${state.level} Complete!`
    : "Game Over";
  document.getElementById("overlayText").textContent = `Final Score: ${state.score} • Gold: ${state.gold} / ${MAX_GOLD} • Time: ${formatTime(state.elapsedTime)}`;
  const nextBtn = document.getElementById("nextLevelBtn");
  nextBtn.classList.toggle("hidden", !victory || isFinalVictory);
  if (victory && !isFinalVictory) {
    nextBtn.textContent = `Continue to Level ${state.level + 1}`;
  }
  updateUI();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Background grid (simple green field)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const isPath = pathTiles.has(`${c},${r}`);
      ctx.fillStyle = isPath
        ? "#a1887f"
        : (c + r) % 2 === 0
          ? "#2e7d32"
          : "#388e3c";
      ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.12)";
      ctx.strokeRect(c * TILE, r * TILE, TILE, TILE);
    }
  }

  // Clear road path across the canvas
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Outer road border
  ctx.strokeStyle = "#5d4037";
  ctx.lineWidth = TILE * 0.86;
  ctx.beginPath();
  waypoints.forEach((wp, i) => (i === 0 ? ctx.moveTo(wp.x, wp.y) : ctx.lineTo(wp.x, wp.y)));
  ctx.stroke();

  // Inner sandy road fill
  ctx.strokeStyle = "#d7b899";
  ctx.lineWidth = TILE * 0.7;
  ctx.beginPath();
  waypoints.forEach((wp, i) => (i === 0 ? ctx.moveTo(wp.x, wp.y) : ctx.lineTo(wp.x, wp.y)));
  ctx.stroke();

  // Dashed center line guide
  ctx.strokeStyle = "rgba(93, 64, 55, 0.55)";
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  waypoints.forEach((wp, i) => (i === 0 ? ctx.moveTo(wp.x, wp.y) : ctx.lineTo(wp.x, wp.y)));
  ctx.stroke();
  ctx.restore();

  // Starting point marker
  ctx.fillStyle = "#16a34a";
  ctx.strokeStyle = "#dcfce7";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(waypoints[0].x, waypoints[0].y, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 10px Segoe UI";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("START", waypoints[0].x, waypoints[0].y);

  // Ending point marker
  const last = waypoints[waypoints.length - 1];
  ctx.fillStyle = "#dc2626";
  ctx.strokeStyle = "#fee2e2";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(last.x, last.y, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillText("END", last.x, last.y);

  // Fixed tower placement pads (Level 3)
  const fixedSpots = LEVEL_BUILD_SPOTS[state.level];
  if (fixedSpots) {
    for (const s of fixedSpots) {
      const occupied = state.towers.some((t) => t.col === s.c && t.row === s.r);
      if (occupied) continue;
      const px = s.c * TILE + TILE / 2;
      const py = s.r * TILE + TILE / 2;
      ctx.save();
      ctx.fillStyle = "rgba(250, 204, 21, 0.18)";
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.roundRect(s.c * TILE + 7, s.r * TILE + 7, TILE - 14, TILE - 14, 8);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#fef08a";
      ctx.font = "bold 18px Segoe UI";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("+", px, py);
      ctx.restore();
    }
  }

  // Hover preview
  if (hoverTile && !state.gameOver && !state.victory) {
    const valid = canBuildAt(hoverTile.c, hoverTile.r);
    const def = TOWER_TYPES[selectedBuildType];
    const cx = hoverTile.c * TILE + TILE / 2;
    const cy = hoverTile.r * TILE + TILE / 2;

    if (selectedBuildType && !state.towers.some((t) => t.col === hoverTile.c && t.row === hoverTile.r)) {
      ctx.fillStyle = valid ? "rgba(34, 197, 94, 0.14)" : "rgba(239, 68, 68, 0.14)";
      ctx.beginPath();
      ctx.arc(cx, cy, def.range, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = valid ? "rgba(34, 197, 94, 0.6)" : "rgba(239, 68, 68, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = valid ? "rgba(34, 197, 94, 0.35)" : "rgba(239, 68, 68, 0.35)";
      ctx.fillRect(hoverTile.c * TILE + 2, hoverTile.r * TILE + 2, TILE - 4, TILE - 4);
    }
  }

  // Selected tower range
  if (selectedTower) {
    ctx.fillStyle = "rgba(56, 189, 248, 0.12)";
    ctx.beginPath();
    ctx.arc(selectedTower.x, selectedTower.y, selectedTower.range, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Clickable Slow Switch beside the path
  if (state.slowSwitch) {
    const sw = state.slowSwitch;
    const sx = sw.c * TILE + TILE / 2;
    const sy = sw.r * TILE + TILE / 2;
    const isActive = sw.activeTimer > 0;
    const onCooldown = !isActive && sw.cooldown > 0;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = isActive ? "#0ea5e9" : onCooldown ? "#1e293b" : "#334155";
    ctx.strokeStyle = isActive ? "#e0f2fe" : onCooldown ? "#475569" : "#0f172a";
    ctx.lineWidth = isActive ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(-22, -22, 44, 44, 10);
    ctx.fill();
    ctx.stroke();

    // Toggle lever visual
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.roundRect(-14, -8, 28, 12, 6);
    ctx.fill();
    ctx.fillStyle = isActive ? "#facc15" : onCooldown ? "#64748b" : "#94a3b8";
    ctx.beginPath();
    ctx.arc(isActive ? 7 : -7, -2, 6, 0, Math.PI * 2);
    ctx.fill();

    // Status label
    ctx.fillStyle = onCooldown ? "#cbd5e1" : "#ffffff";
    ctx.font = "bold 9px Segoe UI";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = isActive
      ? `ON ${sw.activeTimer.toFixed(1)}s`
      : onCooldown
      ? `CD ${sw.cooldown.toFixed(1)}s`
      : "SLOW";
    ctx.fillText(label, 0, 14);
    ctx.restore();
  }

  // Defensive tower sprites
  for (const t of state.towers) {
    ctx.save();
    ctx.translate(t.x, t.y);

    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.beginPath();
    ctx.roundRect(-21, -18, 42, 42, 8);
    ctx.fill();

    // Stone tower base
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = selectedTower === t ? "#ffffff" : "#0f172a";
    ctx.lineWidth = selectedTower === t ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(-20, -20, 40, 40, 8);
    ctx.fill();
    ctx.stroke();

    // Corner battlements
    ctx.fillStyle = "#475569";
    ctx.fillRect(-20, -20, 9, 9);
    ctx.fillRect(11, -20, 9, 9);
    ctx.fillRect(-20, 11, 9, 9);
    ctx.fillRect(11, 11, 9, 9);

    // Inner platform
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();

    // Rotating turret
    ctx.rotate(t.angle);
    ctx.fillStyle = t.color;
    if (t.type === "cannon") {
      ctx.fillRect(2, -6, 19, 12);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(17, -4, 4, 8);
    } else if (t.type === "frost") {
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(18, 0);
      ctx.lineTo(0, 8);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(2, -3, 18, 6);
    }

    // Turret hub
    ctx.fillStyle = t.color;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();

    // Level pips
    for (let i = 0; i < t.level; i++) {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(t.x - 10 + i * 10, t.y + 15, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Enemies (simple enemy sprite)
  for (const e of state.enemies) {
    const r = e.radius;
    const bodyColor = e.slowTimer > 0 ? "#a78bfa" : e.color;
    ctx.save();
    ctx.translate(e.x, e.y);

    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78, r * 0.85, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = e.boss ? "#facc15" : "#1f2937";
    ctx.lineWidth = e.boss ? 2.8 : 2;
    ctx.beginPath();
    ctx.roundRect(-r * 0.85, -r * 0.9, r * 1.7, r * 1.65, r * 0.55);
    ctx.fill();
    ctx.stroke();

    // Boss crown/horns
    if (e.boss) {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.85);
      ctx.lineTo(-r * 0.35, -r * 1.35);
      ctx.lineTo(-r * 0.05, -r * 0.9);
      ctx.lineTo(r * 0.05, -r * 1.4);
      ctx.lineTo(r * 0.35, -r * 0.9);
      ctx.lineTo(r * 0.55, -r * 1.3);
      ctx.lineTo(r * 0.6, -r * 0.85);
      ctx.closePath();
      ctx.fill();
    }

    // Eyes
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.15, r * 0.24, 0, Math.PI * 2);
    ctx.arc(r * 0.3, -r * 0.15, r * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(-r * 0.26, -r * 0.15, r * 0.12, 0, Math.PI * 2);
    ctx.arc(r * 0.34, -r * 0.15, r * 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // HP bar
    const w = r * 2.2;
    const h = 4;
    const ratio = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(e.x - w / 2, e.y - r - (e.boss ? 16 : 11), w, h);
    ctx.fillStyle = ratio > 0.5 ? "#22c55e" : ratio > 0.25 ? "#facc15" : "#ef4444";
    ctx.fillRect(e.x - w / 2, e.y - r - (e.boss ? 16 : 11), w * ratio, h);
  }

  // Projectiles
  for (const p of state.projectiles) {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.splash > 0 ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Particles
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating texts
  ctx.font = "bold 13px Segoe UI";
  ctx.textAlign = "center";
  for (const ft of state.floatingTexts) {
    ctx.globalAlpha = Math.max(0, ft.life);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;

  // Special boss health bar across the top of the canvas
  const boss = state.enemies.find((e) => e.boss);
  if (boss) {
    const bw = 320;
    const bh = 16;
    const bx = (canvas.width - bw) / 2;
    const by = 14;
    const ratio = Math.max(0, boss.hp / boss.maxHp);

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx - 6, by - 4, bw + 12, bh + 22, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fef08a";
    ctx.font = "bold 10px Segoe UI";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      `BOSS  ${Math.ceil(boss.hp)} / ${boss.maxHp}`,
      canvas.width / 2,
      by + 4
    );

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(bx, by + 12, bw, 8);
    ctx.fillStyle = ratio > 0.5 ? "#e879f9" : ratio > 0.25 ? "#f97316" : "#ef4444";
    ctx.fillRect(bx, by + 12, bw * ratio, 8);
    ctx.restore();
  }
}

function loop(ts) {
  if (!lastTime) lastTime = ts;
  const dt = Math.min(0.05, (ts - lastTime) / 1000);
  lastTime = ts;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

// Event listeners
function getCanvasTile(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const x = (e.clientX - rect.left) * scaleX;
  const y = (e.clientY - rect.top) * scaleY;
  return { c: Math.floor(x / TILE), r: Math.floor(y / TILE) };
}

canvas.addEventListener("mousemove", (e) => {
  hoverTile = getCanvasTile(e);
});

canvas.addEventListener("mouseleave", () => {
  hoverTile = null;
});

canvas.addEventListener("click", (e) => {
  const { c, r } = getCanvasTile(e);
  if (state.slowSwitch && c === state.slowSwitch.c && r === state.slowSwitch.r) {
    const sw = state.slowSwitch;
    if (sw.activeTimer > 0) {
      addFloatingText(c * TILE + TILE / 2, r * TILE + 8, "Already Active!", "#38bdf8");
      return;
    }
    if (sw.cooldown > 0) {
      addFloatingText(
        c * TILE + TILE / 2,
        r * TILE + 8,
        `Cooldown: ${sw.cooldown.toFixed(1)}s`,
        "#cbd5e1"
      );
      return;
    }
    sw.activeTimer = sw.duration;
    addFloatingText(
      c * TILE + TILE / 2,
      r * TILE + 8,
      "Slow Switch ON (5s)!",
      "#38bdf8"
    );
    return;
  }
  const existing = state.towers.find((t) => t.col === c && t.row === r);
  if (existing) {
    selectedTower = existing;
    updateInspector();
    return;
  }
  placeTower(c, r, selectedBuildType);
});

canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  selectedTower = null;
  updateInspector();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    selectedTower = null;
    updateInspector();
  }
});

document.querySelectorAll(".tower-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tower-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedBuildType = btn.dataset.type;
  });
});

document.getElementById("startGameBtn").addEventListener("click", () => {
  document.getElementById("startScreen").classList.add("hidden");
  if (state.wave === 0) startWave();
});

document.getElementById("startWaveBtn").addEventListener("click", startWave);
document.getElementById("speedBtn").addEventListener("click", () => {
  state.speed = state.speed === 1 ? 2 : 1;
  document.getElementById("speedBtn").textContent = `${state.speed}x`;
});
document.getElementById("pauseBtn").addEventListener("click", () => {
  state.paused = !state.paused;
  document.getElementById("pauseBtn").textContent = state.paused ? "Resume" : "Pause";
});
document.getElementById("nextLevelBtn").addEventListener("click", () => {
  const nextLvl = (state.level || 1) + 1;
  resetGame(nextLvl, true);
  startWave();
});
document.getElementById("restartBtn").addEventListener("click", () => resetGame(1, false));
document.getElementById("overlayRestartBtn").addEventListener("click", () => resetGame(1, false));

document.getElementById("upgradeBtn").addEventListener("click", () => {
  if (!selectedTower || selectedTower.level >= 3) return;
  if (state.gold < selectedTower.upgradeCost) return;
  state.gold -= selectedTower.upgradeCost;
  selectedTower.totalSpent += selectedTower.upgradeCost;
  selectedTower.level += 1;
  selectedTower.damage *= 1.45;
  selectedTower.range += 18;
  selectedTower.fireRate *= 1.15;
  selectedTower.upgradeCost = Math.round(selectedTower.upgradeCost * 1.6);
  spawnParticles(selectedTower.x, selectedTower.y, "#facc15", 12);
  updateUI();
  updateInspector();
});

document.getElementById("sellBtn").addEventListener("click", () => {
  if (!selectedTower) return;
  const refund = Math.round(selectedTower.totalSpent * 0.7);
  addGold(refund);
  addFloatingText(selectedTower.x, selectedTower.y, `+$${refund}`, "#facc15");
  state.towers = state.towers.filter((t) => t !== selectedTower);
  selectedTower = null;
  updateUI();
  updateInspector();
});

resetGame();
requestAnimationFrame(loop);
