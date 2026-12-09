(()=>{
'use strict';
const R = window.__rubble;
if (!R) return;
const { T, W, H, raycast, nextMove, damageOf, inBase } = R;
const VW = 384, VH = 240, WH = 10, SCALE = 3;
const FLOOR = 0, RUIN = 1, BUILT = 2, BORDER = 3, HQT = 4, MINE = 5;
const O = '#17110e';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

/* ---------- 1. MILITARY MATERIALS & 7 TACTICAL GEAR ITEMS ---------- */
const MAT_TYPES = ['scrap', 'chip', 'cell', 'fiber'];
const MAT_META = {
  scrap: { name: 'SCRAP',       color: '#e08a4a' },
  chip:  { name: 'MICROCHIP',   color: '#58d68d' },
  cell:  { name: 'POWER CELL',  color: '#58b7e8' },
  fiber: { name: 'OPTIC FIBER', color: '#d279ee' }
};

const GEAR_LIST = [
  {
    id: 'drone', name: 'RECON DRONE', color: '#58b7e8',
    cost: { scrap: 2, chip: 1, cell: 1 },
    desc: 'Fly 12 tiles through walls, reveal 5-tile radius 15s (Q again: breach)'
  },
  {
    id: 'hoverboard', name: 'HOVERBOARD', color: '#4deeea',
    cost: { scrap: 2, cell: 2 },
    desc: '+35% movement speed & -1s Dash cooldown for 5s'
  },
  {
    id: 'thermal', name: 'THERMAL GOGGLES', color: '#7ddc6a',
    cost: { chip: 1, cell: 1, fiber: 1 },
    desc: '210-deg vision & detect stealth/bushes within 6 tiles (12s)'
  },
  {
    id: 'cloak', name: 'STEALTH CLOAK', color: '#b97aff',
    cost: { chip: 1, fiber: 2 },
    desc: 'Full stealth for 6s (breaks on attack, dash, or hit)'
  },
  {
    id: 'medkit', name: 'NANO-MEDKIT', color: '#ff6b8b',
    cost: { scrap: 1, cell: 1, fiber: 1 },
    desc: 'Heal 45% Max HP over 3s & cleanse slow (breaks if hit)'
  },
  {
    id: 'empmine', name: 'EMP MINE', color: '#ffd23b',
    cost: { scrap: 2, chip: 1 },
    desc: 'Plant invisible mine (max 2): 50% slow 2s, lock Dash, reveal 4s'
  },
  {
    id: 'c4', name: 'C4 BREACHING CHARGE', color: '#ff7847',
    cost: { scrap: 3, cell: 1 },
    desc: 'Attach to wall, detonate after 2s, destroy walls/bricks in 3x3 area'
  }
];
const GEAR_MAP = Object.fromEntries(GEAR_LIST.map(g => [g.id, g]));

/* ---------- 2. PIXEL ART & HIGH-DPI CRISP TEXT RENDERER ---------- */
function mkC(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function px(g, c, x, y, w = 1, h = 1) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function sprite(rows, pal) {
  const c = mkC(rows[0].length, rows.length), g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) px(g, pal[ch], x, y); }));
  return c;
}

function drawText(str, x, y, color, s = 1, align = 'left') {
  str = String(str).toUpperCase();
  ctx.save();
  ctx.scale(1 / SCALE, 1 / SCALE);
  const bx = Math.round(x * SCALE), by = Math.round(y * SCALE);
  const pxSize = Math.max(9, Math.round((s === 1 ? 12 : s * 11) * (SCALE / 3)));
  ctx.font = `700 ${pxSize}px 'Silkscreen', 'Consolas', 'Courier New', monospace`;
  ctx.textBaseline = 'top';
  ctx.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';
  ctx.fillStyle = '#000';
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [2, 2]]) {
    ctx.fillText(str, bx + ox, by + oy);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, bx, by);
  ctx.restore();
}

const MPAL = { o: O, s: '#c8d0d8', d: '#6c7480', r: '#e08a4a', g: '#58d68d', y: '#f2c53d', b: '#58b7e8', c: '#a8f0ff', p: '#d279ee', w: '#ffffff' };
const MAT_ICON = {
  scrap: sprite(['..oooo..','.orrrro.','orssddro','orsdddro','orddddro','.orrrro.','..oooo..','........'], MPAL),
  chip:  sprite(['.o.oo.o.','oggggggo','.gyyyyg.','ogyyyggo','.gyyyyg.','oggggggo','.o.oo.o.','........'], MPAL),
  cell:  sprite(['..oooo..','.occcco.','.obbbbo.','.obccbo.','.obbbbo.','.obbbbo.','..oooo..','........'], MPAL),
  fiber: sprite(['..oooo..','.oppppo.','opwwwwpo','oppppppo','.oppppo.','..oppo..','..oooo..','........'], MPAL)
};

const GPAL = { o: O, s: '#dfe6ee', d: '#6d7785', b: '#58b7e8', c: '#9ef5ff', g: '#7ddc6a', p: '#b97aff', r: '#ff6b8b', y: '#ffd23b', f: '#ff7847', w: '#ffffff' };
const GEAR_ICON = {
  drone: sprite([
    'oo........oo','occo....occo','.ooccooccoo.','...osssso...','..osbccbso..','..osbccbso..','...osssso...','.ooccooccoo.','occo....occo','oo........oo','............','............'
  ], GPAL),
  hoverboard: sprite([
    '............','............','...oooooo...','..obbbbbbo..','.obccccccbo.','obcwwwwwwcbo','.obccccccbo.','..obbbbbbo..','...oooooo...','..cc....cc..','............','............'
  ], GPAL),
  thermal: sprite([
    '............','..oooooooo..','.osssssssso.','osgggooggwso','osgggooggwso','osgggooggwso','.osssssssso.','..oooooooo..','............','............','............','............'
  ], GPAL),
  cloak: sprite([
    '....oooo....','...oppppo...','..oppwwppo..','.oppppppppo.','.opppbbpppo.','opppbbbbpppo','oppppppppppo','op.oppppo.po','....oooo....','............','............','............'
  ], GPAL),
  medkit: sprite([
    '............','..oooooooo..','.owwwwwwwwo.','owwwrrrwwwwo','owwrrrrrwwwo','owwwrrrwwwwo','.owwwwwwwwo.','..oooooooo..','............','............','............','............'
  ], GPAL),
  empmine: sprite([
    '............','............','...oooooo...','..oddddddo..','.oddyyyyddo.','.odybwwbydo.','.oddyyyyddo.','..oddddddo..','...oooooo...','............','............','............'
  ], GPAL),
  c4: sprite([
    '.....oo.....','....oyyo....','..oooooooo..','.offffffffo.','.ofddddddfo.','.ofdyrrdyfo.','.ofddddddfo.','.offffffffo.','..oooooooo..','............','............','............'
  ], GPAL)
};

function makeTerminalSprite(team) {
  const c = mkC(T, T + WH), g = c.getContext('2d');
  const led = team === 0 ? '#58b7e8' : '#e8584a';
  px(g, O, 1, 2, 14, 22);
  px(g, '#525866', 2, 3, 12, 19);
  px(g, '#737b8c', 2, 3, 12, 3);
  px(g, O, 3, 6, 10, 7);
  px(g, '#102820', 4, 7, 8, 5);
  px(g, '#58d68d', 5, 8, 4, 1);
  px(g, '#ffd23b', 5, 10, 6, 1);
  px(g, led, 10, 8, 1, 1);
  px(g, '#3a3f4b', 3, 14, 10, 7);
  px(g, led, 4, 15, 3, 2);
  px(g, '#ffd23b', 9, 15, 3, 2);
  px(g, '#9aa2b2', 7, 0, 2, 3);
  px(g, led, 7, 0, 2, 1);
  return c;
}
const TERM_IMG = [makeTerminalSprite(0), makeTerminalSprite(1)];

/* ---------- 3. EXTENDED STATE MANAGEMENT ON G ---------- */
let hookedG = null;
let craftOpen = false;
let craftCursor = 0;

const idx = (x, y) => y * W + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

function initHeroExt(h) {
  if (h._milInit) return;
  h._milInit = true;
  h.mats = { scrap: 0, chip: 0, cell: 0, fiber: 0 };
  h.gear = null;        // Tactical gear ID in slot Q
  h.hoverT = 0;         // Hoverboard active timer (5s)
  h.thermalT = 0;       // Thermal Goggles active timer (12s)
  h.cloakT = 0;         // Stealth Cloak active timer (6s)
  h.medkitT = 0;        // Nano-Medkit healing timer (3s)
  h.medkitRate = 0;     // HP restored per second
  h.empT = 0;           // EMP slow duration (2s)
  h._prevHp = h.hp;
  h._prevCd = h.cd;

  // Dynamic speed getter applying Hoverboard (+35%) & EMP (-50%) for players & bots
  const baseRole = h.role;
  const baseSpeed = baseRole.speed;
  const dynRole = Object.create(baseRole);
  Object.defineProperty(dynRole, 'speed', {
    get() {
      let mult = 1;
      if (h.hoverT > 0) mult *= 1.35;
      if (h.empT > 0) mult *= 0.5;
      return baseSpeed * mult;
    }
  });
  h.role = dynRole;
}

function canAfford(h, item) {
  for (const [k, need] of Object.entries(item.cost)) {
    if ((h.mats[k] || 0) < need) return false;
  }
  return true;
}

function affordableGear(h) {
  return GEAR_LIST.filter(g => canAfford(h, g));
}

function craftGear(h, item) {
  if (!item || !canAfford(h, item)) return false;
  for (const [k, need] of Object.entries(item.cost)) h.mats[k] -= need;
  h.gear = item.id;
  if (h === hookedG.p) {
    hookedG.msg = 'CRAFTED ' + item.name + ' [Q]';
    hookedG.msgT = 2.2;
  }
  return true;
}

function spawnMatDrop(G, type, x, y) {
  G._mil.matDrops.push({
    type,
    x: x + (Math.random() - 0.5) * 10,
    y: y + (Math.random() - 0.5) * 10,
    t: 0
  });
}

function dropRandomMaterials(G, x, y, count = 2) {
  for (let i = 0; i < count; i++) {
    const t = MAT_TYPES[Math.floor(Math.random() * MAT_TYPES.length)];
    spawnMatDrop(G, t, x, y);
  }
}

// Breach a 3x3 area of map walls (RUIN) and placed bricks (BUILT) using military explosives/ordnance
function breachArea(G, cxTile, cyTile, bx, by, colorA, colorB) {
  let brokeAny = false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = cxTile + dx, ny = cyTile + dy;
      if (!inb(nx, ny)) continue;
      const ni = idx(nx, ny), k = G.map[ni];
      if (k === RUIN || k === BUILT) {
        G.map[ni] = FLOOR;
        G.hp[ni] = 0;
        brokeAny = true;
        if (k === RUIN && Math.random() < 0.35) spawnMatDrop(G, 'scrap', (nx + 0.5) * T, (ny + 0.5) * T);
      }
    }
  }
  if (brokeAny) {
    G.flowDirty = true;
    G.ver++;
    G.nav.clear();
  }
  G.shake = Math.max(G.shake, 0.22);
  for (let k = 0; k < 26; k++) {
    const a = Math.random() * 6.28, sp = 20 + Math.random() * 80;
    G.fx.push({ x: bx, y: by, z: 5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: 40 + Math.random() * 60, t: 0.45, c: k % 2 ? colorA : colorB });
  }
}

/* ---------- 4. ACTIVATE 7 TACTICAL GEAR ITEMS (KEY Q) ---------- */
function useTacticalGear(h) {
  const G = hookedG;
  if (!G || h.dead > 0) return false;

  // If Recon Drone is already airborne and Q slot is empty, trigger Drone Breaching Detonation
  if (!h.gear && G._mil) {
    const activeDroneIdx = G._mil.drones.findIndex(dr => dr.owner === h);
    if (activeDroneIdx >= 0) {
      const dr = G._mil.drones.splice(activeDroneIdx, 1)[0];
      breachArea(G, Math.floor(dr.x / T), Math.floor(dr.y / T), dr.x, dr.y, '#58b7e8', '#ffd23b');
      if (h === G.p) { G.msg = 'RECON DRONE BREACH DETONATED!'; G.msgT = 1.8; }
      return true;
    }
    return false;
  }

  const id = h.gear;
  h.gear = null;

  if (id === 'drone') {
    const range = 12 * T;
    const tx = Math.max(T, Math.min((W - 1) * T, h.x + Math.cos(h.aim) * range));
    const ty = Math.max(T, Math.min((H - 1) * T, h.y + Math.sin(h.aim) * range));
    G._mil.drones.push({
      team: h.team, owner: h,
      x: h.x, y: h.y, tx, ty,
      t: 15, prop: 0
    });
    if (h === G.p) { G.msg = 'RECON DRONE DEPLOYED (PRESS Q TO BREACH)'; G.msgT = 2.2; }
    return true;
  }

  if (id === 'hoverboard') {
    h.hoverT = 5;
    h.dashCd = Math.max(0, h.dashCd - 1);
    if (h === G.p) { G.msg = 'HOVERBOARD ACTIVE (5S)'; G.msgT = 1.8; }
    return true;
  }

  if (id === 'thermal') {
    h.thermalT = 12;
    if (h === G.p) { G.msg = 'THERMAL GOGGLES ACTIVE (12S)'; G.msgT = 1.8; }
    return true;
  }

  if (id === 'cloak') {
    h.cloakT = 6;
    if (h === G.p) { G.msg = 'STEALTH CLOAK ACTIVE (6S)'; G.msgT = 1.8; }
    return true;
  }

  if (id === 'medkit') {
    h.empT = 0;
    h.medkitT = 3;
    h.medkitRate = (h.max * 0.45) / 3;
    if (h === G.p) { G.msg = 'NANO-MEDKIT HEALING (3S)'; G.msgT = 1.8; }
    return true;
  }

  if (id === 'empmine') {
    const mineList = G._mil.empMines;
    const owned = mineList.filter(m => m.owner === h);
    if (owned.length >= 2) {
      const oldest = owned[0];
      const pos = mineList.indexOf(oldest);
      if (pos >= 0) mineList.splice(pos, 1);
    }
    mineList.push({ owner: h, team: h.team, x: h.x, y: h.y, armedT: 0.4 });
    if (h === G.p) { G.msg = 'EMP MINE PLANTED (' + Math.min(2, owned.length + 1) + '/2)'; G.msgT = 1.6; }
    return true;
  }

  if (id === 'c4') {
    const ax = Math.cos(h.aim), ay = Math.sin(h.aim);
    let tx = Math.floor((h.x + ax * 14) / T);
    let ty = Math.floor((h.y + ay * 14) / T);
    if (!inb(tx, ty)) { tx = Math.floor(h.x / T); ty = Math.floor(h.y / T); }
    G._mil.c4s.push({
      owner: h, team: h.team,
      tx, ty,
      x: (tx + 0.5) * T,
      y: (ty + 0.5) * T,
      t: 2.0
    });
    if (h === G.p) { G.msg = 'C4 BREACHING CHARGE PLANTED (2S)'; G.msgT = 1.8; }
    return true;
  }

  return false;
}

/* ---------- 5. MATCH INITIALIZATION ---------- */
function ensureGameHooked() {
  const G = R.G;
  if (!G || G === hookedG) return;
  hookedG = G;
  craftOpen = false;
  craftCursor = 0;

  // Standardize wall durability: 250 HP for map walls (RUIN), 60 HP for placed bricks (BUILT)
  for (let i = 0; i < W * H; i++) {
    if (G.map[i] === RUIN) G.hp[i] = 250;
  }

  // Place indestructible Military Crafting Terminals beside both HQs
  const allyTerm = { team: 0, tx: 5, ty: H - 5 };
  const foeTerm  = { team: 1, tx: W - 7, ty: 3 };
  for (const tm of [allyTerm, foeTerm]) {
    const ti = idx(tm.tx, tm.ty);
    if (G.map[ti] === FLOOR) G.map[ti] = BORDER;
    G.props = G.props.filter(p => p.i !== ti);
  }

  G._mil = {
    terminals: [allyTerm, foeTerm],
    matDrops: [],
    drones: [],
    empMines: [],
    c4s: [],
    revealedEnemies: new Map(),
    prevMap: new Uint8Array(G.map),
    prevMineState: G.mines.map(m => m.state),
    prevMineHp: G.mines.map(m => m.hp),
    prevDead: G.heroes.map(h => h.dead > 0)
  };

  for (const h of G.heroes) initHeroExt(h);

  // Hook into tick start (G.time) and tick end (G.nums) of the 60Hz loop
  let _time = G.time;
  Object.defineProperty(G, 'time', {
    get() { return _time; },
    set(v) {
      const dt = v - _time;
      _time = v;
      if (dt > 0 && dt < 0.5) preTick(G, dt);
    }
  });

  let _nums = G.nums;
  Object.defineProperty(G, 'nums', {
    get() { return _nums; },
    set(v) {
      _nums = v;
      postTick(G, 1 / 60);
    }
  });
}

/* ---------- 6. PRE-TICK & POST-TICK SIMULATION (1/60S) ---------- */
function preTick(G, dt) {
  const M = G._mil;
  if (!M) return;

  for (const h of G.heroes) {
    initHeroExt(h);

    if (h === G.p && craftOpen) {
      const dist = Math.hypot(h.x - (M.terminals[0].tx + 0.5) * T, h.y - (M.terminals[0].ty + 0.5) * T);
      if (dist > 2.4 * T || h.dead > 0) craftOpen = false;
    }

    if (h.empT > 0) {
      h.empT = Math.max(0, h.empT - dt);
      h.dashCd = Math.max(h.dashCd, h.empT);
    }

    if (h.hoverT > 0) {
      h.hoverT = Math.max(0, h.hoverT - dt);
      if (h.dashCd > 2.05) h.dashCd = 2.0;
    }
    if (h.thermalT > 0) h.thermalT = Math.max(0, h.thermalT - dt);
    if (h.cloakT > 0) h.cloakT = Math.max(0, h.cloakT - dt);

    if (h.medkitT > 0) {
      if (h.hp < h._prevHp - 0.1 || h.hurt > 0.15) {
        h.medkitT = 0;
        if (h === G.p) { G.msg = 'NANO-MEDKIT INTERRUPTED!'; G.msgT = 1.2; }
      } else {
        h.medkitT = Math.max(0, h.medkitT - dt);
        if (h.dead <= 0 && h.hp < h.max) {
          h.hp = Math.min(h.max, h.hp + h.medkitRate * dt);
        }
      }
    }

    if (h.cloakT > 0) {
      if (h.dash || h.swing > 0.12 || h.hp < h._prevHp - 0.1 || h.hurt > 0.15) {
        h.cloakT = 0;
      }
    }

    h._prevHp = h.hp;
    h._prevCd = h.cd;
  }
}

function postTick(G, dt) {
  const M = G._mil;
  if (!M || G.state !== 'play') return;

  // 1. Set newly placed bricks to 60 HP
  for (let i = 0; i < W * H; i++) {
    const cur = G.map[i], prev = M.prevMap[i];
    if (cur === BUILT && prev !== BUILT) {
      G.hp[i] = 60;
    }
    M.prevMap[i] = cur;
  }

  // 2. Resource Mines drop materials & last-hit bonus when mined out
  G.mines.forEach((m, k) => {
    if (m.hp < M.prevMineHp[k]) {
      let hitter = null, bd = 7 * T;
      for (const h of G.heroes) {
        if (h.dead > 0) continue;
        const d = Math.hypot(h.x - (m.tx + 0.5) * T, h.y - (m.ty + 0.5) * T);
        if (d < bd) { bd = d; hitter = h; }
      }
      if (hitter) m._lastHitter = hitter;
    }
    if (M.prevMineState[k] === 'full' && m.state === 'depleted') {
      const mx = (m.tx + 0.5) * T, my = (m.ty + 0.5) * T;
      dropRandomMaterials(G, mx, my, 3);
      if (m._lastHitter && m._lastHitter.dead <= 0) {
        const bonus = MAT_TYPES[Math.floor(Math.random() * MAT_TYPES.length)];
        m._lastHitter.mats[bonus]++;
        if (m._lastHitter === G.p) {
          G.msg = 'MINE LAST-HIT: +1 ' + MAT_META[bonus].name + ' & DROPS!';
          G.msgT = 2.2;
        }
      }
    }
    M.prevMineState[k] = m.state;
    M.prevMineHp[k] = m.hp;
  });

  // 3. Drop 50% of carried materials when a character is knocked out
  G.heroes.forEach((h, idxH) => {
    const isDead = h.dead > 0;
    if (!M.prevDead[idxH] && isDead) {
      for (const t of MAT_TYPES) {
        const dropCount = Math.ceil((h.mats[t] || 0) * 0.5);
        for (let n = 0; n < dropCount; n++) spawnMatDrop(G, t, h.x, h.y);
        h.mats[t] = Math.max(0, (h.mats[t] || 0) - dropCount);
      }
    }
    M.prevDead[idxH] = isDead;
  });

  // 4. Collect dropped materials when walking over them (full English popup label)
  M.matDrops = M.matDrops.filter(d => {
    d.t += dt;
    for (const h of G.heroes) {
      if (h.dead > 0) continue;
      if (Math.hypot(h.x - d.x, h.y - d.y) < 14) {
        h.mats[d.type] = (h.mats[d.type] || 0) + 1;
        if (h === G.p) {
          G.nums.push({ x: h.x, y: h.y - 18, v: '+1 ' + MAT_META[d.type].name, c: MAT_META[d.type].color, t: 0.85 });
        }
        return false;
      }
    }
    return true;
  });

  // 5. Update Recon Drones
  M.drones = M.drones.filter(dr => {
    dr.t -= dt;
    dr.prop += dt * 25;
    const dx = dr.tx - dr.x, dy = dr.ty - dr.y, dist = Math.hypot(dx, dy);
    if (dist > 2) {
      const step = Math.min(dist, 130 * dt);
      dr.x += (dx / dist) * step;
      dr.y += (dy / dist) * step;
    }
    const cx = Math.floor(dr.x / T), cy = Math.floor(dr.y / T), R5 = 5;
    for (let y = Math.max(0, cy - R5); y <= Math.min(H - 1, cy + R5); y++) {
      for (let x = Math.max(0, cx - R5); x <= Math.min(W - 1, cx + R5); x++) {
        if (Math.hypot(x - cx, y - cy) <= R5 + 0.3 && dr.team === 0) {
          const ti = idx(x, y);
          G.vis[ti] = 1;
          G.explored[ti] = 1;
        }
      }
    }
    for (const e of G.heroes) {
      if (e.team !== dr.team && e.dead <= 0 && Math.hypot(e.x - dr.x, e.y - dr.y) <= 5 * T) {
        G.seen[dr.team].add(e);
        M.revealedEnemies.set(e, Math.max(M.revealedEnemies.get(e) || 0, G.time + 0.25));
      }
    }
    return dr.t > 0;
  });

  // 6. Update EMP Mines
  M.empMines = M.empMines.filter(em => {
    if (em.armedT > 0) { em.armedT -= dt; return true; }
    for (const e of G.heroes) {
      if (e.team === em.team || e.dead > 0) continue;
      if (Math.hypot(e.x - em.x, e.y - em.y) < 13) {
        e.empT = 2.0;
        e.dashCd = Math.max(e.dashCd, 2.0);
        e.cloakT = 0;
        e.exposed = G.time + 4.0;
        M.revealedEnemies.set(e, G.time + 4.0);
        G.seen[em.team].add(e);
        G.nums.push({ x: e.x, y: e.y - 20, v: 'EMP SLOW!', c: '#ffd23b', t: 0.9 });
        for (let k = 0; k < 12; k++) {
          const a = k * 0.52;
          G.fx.push({ x: em.x, y: em.y, z: 4, vx: Math.cos(a) * 45, vy: Math.sin(a) * 30, vz: 25, t: 0.35, c: '#ffd23b' });
        }
        return false;
      }
    }
    return true;
  });

  // 7. Update C4 Breaching Charges (destroys RUIN map walls & BUILT bricks in 3x3 area)
  M.c4s = M.c4s.filter(c4 => {
    c4.t -= dt;
    if (c4.t > 0) return true;
    breachArea(G, c4.tx, c4.ty, c4.x, c4.y, '#ff7847', '#ffd23b');
    return false;
  });

  // 8. Thermal Goggles & Stealth Cloak detection
  for (const h of G.heroes) {
    if (h.dead > 0) continue;
    if (h.cloakT > 0) {
      const opp = 1 - h.team;
      const revTime = M.revealedEnemies.get(h) || 0;
      const spottedByThermal = G.heroes.some(o => o.team === opp && o.dead <= 0 && o.thermalT > 0 && Math.hypot(o.x - h.x, o.y - h.y) <= 6 * T);
      if (G.time >= revTime && !spottedByThermal) {
        G.seen[opp].delete(h);
      }
    }

    if (h.thermalT > 0) {
      const half210 = (105 * Math.PI) / 180;
      if (h.team === 0) {
        const cx = Math.floor(h.x / T), cy = Math.floor(h.y / T), R11 = 11;
        for (let y = Math.max(0, cy - R11); y <= Math.min(H - 1, cy + R11); y++) {
          for (let x = Math.max(0, cx - R11); x <= Math.min(W - 1, cx + R11); x++) {
            const X = (x + 0.5) * T, Y = (y + 0.5) * T, d = Math.hypot(X - h.x, Y - h.y);
            if (d > 11 * T) continue;
            const ang = Math.atan2(Y - h.y, X - h.x);
            const diff = Math.abs(Math.atan2(Math.sin(ang - h.aim), Math.cos(ang - h.aim)));
            if (diff <= half210) {
              const hit = raycast(h.x, h.y, X, Y);
              if (!hit || (hit.tx === x && hit.ty === y)) {
                G.vis[idx(x, y)] = 1;
                G.explored[idx(x, y)] = 1;
              }
            }
          }
        }
      }
      for (const e of G.heroes) {
        if (e.team === h.team || e.dead > 0) continue;
        const d = Math.hypot(e.x - h.x, e.y - h.y);
        const ang = Math.atan2(e.y - h.y, e.x - h.x);
        const diff = Math.abs(Math.atan2(Math.sin(ang - h.aim), Math.cos(ang - h.aim)));
        const inWideCone = d <= 11 * T && diff <= half210 && !raycast(h.x, h.y, e.x, e.y);
        const inThermal6 = d <= 6 * T;
        if (inWideCone || inThermal6) {
          G.seen[h.team].add(e);
          if (inThermal6) M.revealedEnemies.set(e, Math.max(M.revealedEnemies.get(e) || 0, G.time + 0.2));
        }
      }
    }
  }

  for (const [e, until] of M.revealedEnemies.entries()) {
    if (G.time < until && e.dead <= 0) {
      G.seen[1 - e.team].add(e);
    } else if (G.time >= until) {
      M.revealedEnemies.delete(e);
    }
  }

  // 9. Tactical Bot AI updates
  for (const b of G.heroes) {
    if (b.bot && b.dead <= 0) updateBotTactical(b, G, dt);
  }
}

/* ---------- 7. TACTICAL BOT AI ---------- */
function updateBotTactical(b, G, dt) {
  const M = G._mil;
  const term = M.terminals[b.team];
  const tx = (term.tx + 0.5) * T, ty = (term.ty + 0.5) * T;
  const spd = b.role.speed * dt;

  if (b.gear) {
    const enemies = [...G.seen[b.team]].filter(e => e.dead === undefined || e.dead <= 0);
    const nearest = enemies.sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y))[0];
    const nd = nearest ? Math.hypot(nearest.x - b.x, nearest.y - b.y) : 999;

    if (b.gear === 'medkit' && (b.hp < b.max * 0.55 || b.empT > 0)) useTacticalGear(b);
    else if (b.gear === 'hoverboard' && ((nearest && nd < 7 * T && nd > 2 * T) || b.hp < b.max * 0.35)) useTacticalGear(b);
    else if (b.gear === 'cloak' && nearest && nd < 6.5 * T && nd > 1.8 * T) useTacticalGear(b);
    else if (b.gear === 'thermal' && ((nearest && nd < 8 * T) || G.bushes.some(bu => Math.hypot(bu.tx * T - b.x, bu.ty * T - b.y) < 5 * T))) useTacticalGear(b);
    else if (b.gear === 'drone' && (!nearest || nd > 6 * T)) useTacticalGear(b);
    else if (b.gear === 'empmine' && M.empMines.filter(m => m.owner === b).length < 2 && (inBase(b.team, b.x, b.y, 3 * T) || (nearest && nd < 4 * T))) useTacticalGear(b);
    else if (b.gear === 'c4') {
      const ftx = Math.floor((b.x + Math.cos(b.aim) * 16) / T), fty = Math.floor((b.y + Math.sin(b.aim) * 16) / T);
      if (inb(ftx, fty) && (G.map[idx(ftx, fty)] === BUILT || G.map[idx(ftx, fty)] === RUIN)) useTacticalGear(b);
    }
  }

  const options = affordableGear(b);
  if (!b.gear && options.length > 0) {
    const distTerm = Math.hypot(tx - b.x, ty - b.y);
    if (distTerm <= 2.3 * T) {
      const pref = b.job === 'defender' ? ['empmine', 'medkit', 'c4'] : b.role.id === 'green' ? ['drone', 'hoverboard', 'thermal'] : ['cloak', 'c4', 'hoverboard', 'medkit'];
      const pick = options.find(o => pref.includes(o.id)) || options[0];
      craftGear(b, pick);
      return;
    } else if (distTerm < 28 * T) {
      const a = Math.atan2(ty - b.y, tx - b.x);
      const nx = b.x + Math.cos(a) * spd * 0.85, ny = b.y + Math.sin(a) * spd * 0.85;
      if (!raycast(b.x, b.y, nx, ny)) { b.x = nx; b.y = ny; b.aim = a; }
      return;
    }
  }

  const seenFoes = [...G.seen[b.team]].filter(e => e.dead === undefined || e.dead <= 0);
  if (seenFoes.length > 0 && b.hp > b.max * 0.4) {
    const foe = seenFoes[0];
    const fd = Math.hypot(foe.x - b.x, foe.y - b.y);
    const curTile = idx(Math.floor(b.x / T), Math.floor(b.y / T));
    if (G.bush[curTile] === 1 && fd > 2.2 * T && fd < 6.5 * T && G.time >= b.exposed) {
      b.cd = Math.max(b.cd, 0.12);
      b.aim = Math.atan2(foe.y - b.y, foe.x - b.x);
      return;
    } else if (fd > 3.2 * T && fd < 7.5 * T) {
      const bush = G.bushes.find(bu => Math.hypot((bu.tx + 0.5) * T - b.x, (bu.ty + 0.5) * T - b.y) < 2.5 * T);
      if (bush) {
        const bx = (bush.tx + 0.5) * T, by = (bush.ty + 0.5) * T;
        const a = Math.atan2(by - b.y, bx - b.x);
        if (!raycast(b.x, b.y, bx, by)) {
          b.x += Math.cos(a) * spd * 0.7;
          b.y += Math.sin(a) * spd * 0.7;
          return;
        }
      }
    }
  }

  let bestMine = null, bestScore = 1e9;
  for (const m of G.mines) {
    if (m.state !== 'full') continue;
    const mx = (m.tx + 0.5) * T, my = (m.ty + 0.5) * T;
    const d = Math.hypot(mx - b.x, my - b.y);
    const score = d - (200 - m.hp) * 0.6;
    if (d < 16 * T && score < bestScore) { bestScore = score; bestMine = m; }
  }
  if (bestMine && seenFoes.length === 0) {
    const mx = (bestMine.tx + 0.5) * T, my = (bestMine.ty + 0.5) * T;
    const d = Math.hypot(mx - b.x, my - b.y);
    const mv = nextMove(b);
    if (d <= mv.range + 4 && !raycast(b.x, b.y, mx, my)) {
      b.aim = Math.atan2(my - b.y, mx - b.x);
      const dmg = damageOf(mv, b);
      if (bestMine.hp <= dmg * 1.35 || b.cd <= 0) R.attack(b);
    } else if (!raycast(b.x, b.y, mx, my)) {
      const a = Math.atan2(my - b.y, mx - b.x);
      b.x += Math.cos(a) * spd * 0.75;
      b.y += Math.sin(a) * spd * 0.75;
      b.aim = a;
    }
  }
}

/* ---------- 8. WORLD RENDERING & HUD / CRAFTING TERMINAL ---------- */
const origRestore = ctx.restore.bind(ctx);
let inWorldRender = false;
const origTranslate = ctx.translate.bind(ctx);
ctx.translate = function (x, y) {
  if (x <= 0 && y <= 18 && !inWorldRender && hookedG) inWorldRender = true;
  return origTranslate(x, y);
};

ctx.restore = function () {
  if (inWorldRender && hookedG && hookedG._mil) {
    inWorldRender = false;
    drawWorldCustom(hookedG);
  }
  return origRestore();
};

function drawWorldCustom(G) {
  const M = G._mil, p = G.p;

  // 1. Military Crafting Terminals beside both HQs
  for (const tm of M.terminals) {
    const X = tm.tx * T, Y = tm.ty * T - WH;
    ctx.drawImage(TERM_IMG[tm.team], X, Y);
    if (tm.team === p.team && p.dead <= 0) {
      const d = Math.hypot(p.x - (tm.tx + 0.5) * T, p.y - (tm.ty + 0.5) * T);
      if (d <= 2.2 * T && !craftOpen) {
        drawText('[F] CRAFTING TERMINAL', X + 8, Y - 7, '#7ddc6a', 0.85, 'center');
      }
    }
  }

  // 2. Dropped materials in line of sight
  for (const d of M.matDrops) {
    const ti = idx(Math.max(0, Math.min(W - 1, Math.floor(d.x / T))), Math.max(0, Math.min(H - 1, Math.floor(d.y / T))));
    if (!G.vis[ti]) continue;
    const bob = Math.round(Math.sin(G.time * 4 + d.x) * 1.5);
    ctx.drawImage(MAT_ICON[d.type], Math.round(d.x - 4), Math.round(d.y - 6 - bob));
  }

  // 3. EMP Mines (invisible to enemies, faint to allies)
  for (const em of M.empMines) {
    if (em.team !== 0) continue;
    ctx.globalAlpha = 0.65 + 0.25 * Math.sin(G.time * 6);
    ctx.drawImage(GEAR_ICON.empmine, Math.round(em.x - 6), Math.round(em.y - 6));
    ctx.globalAlpha = 1;
  }

  // 4. C4 Breaching Charges & 3x3 blast warning zone
  for (const c4 of M.c4s) {
    ctx.strokeStyle = Math.floor(G.time * 10) % 2 ? 'rgba(255,120,71,0.85)' : 'rgba(255,210,59,0.5)';
    ctx.strokeRect((c4.tx - 1) * T + 0.5, (c4.ty - 1) * T + 0.5, 3 * T - 1, 3 * T - 1);
    ctx.drawImage(GEAR_ICON.c4, Math.round(c4.x - 6), Math.round(c4.y - 6));
    drawText(c4.t.toFixed(1), c4.x, c4.y - 13, '#ff7847', 0.9, 'center');
  }

  // 5. Active gear visuals on characters
  for (const h of G.heroes) {
    if (h.dead > 0) continue;
    if (h.hoverT > 0) {
      px(ctx, '#4deeea', Math.round(h.x - 6), Math.round(h.y + 2), 12, 2);
      px(ctx, '#ffffff', Math.round(h.x - 4), Math.round(h.y + 2), 8, 1);
    }
    if (h.cloakT > 0 && h.team === 0) {
      drawText('STEALTH CLOAK ' + h.cloakT.toFixed(1), h.x, h.y - 31, '#b97aff', 0.85, 'center');
    }
    if (h.medkitT > 0) {
      drawText('+' + Math.round(h.medkitRate * h.medkitT), h.x, h.y - 25, '#7ddc6a', 0.9, 'center');
    }
    if (h.team === 1 && p.thermalT > 0 && Math.hypot(h.x - p.x, h.y - p.y) <= 6 * T) {
      ctx.strokeStyle = '#7ddc6a';
      ctx.strokeRect(Math.round(h.x - 7) + 0.5, Math.round(h.y - 16) + 0.5, 14, 19);
    }
  }

  // 6. Airborne Recon Drones & 5-tile scan radius
  for (const dr of M.drones) {
    if (dr.team !== 0) continue;
    ctx.strokeStyle = 'rgba(88,183,232,0.35)';
    ctx.beginPath();
    ctx.arc(dr.x, dr.y, 5 * T, 0, Math.PI * 2);
    ctx.stroke();
    const bob = Math.sin(G.time * 8) * 2;
    ctx.drawImage(GEAR_ICON.drone, Math.round(dr.x - 6), Math.round(dr.y - 14 + bob));
    drawText('RECON DRONE ' + Math.ceil(dr.t) + 'S', dr.x, dr.y - 21, '#58b7e8', 0.85, 'center');
  }
}

function drawHudOverlay() {
  ensureGameHooked();
  const G = hookedG;
  if (!G || !G._mil) return;
  const p = G.p, M = G._mil;

  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // Minimap Recon Drone indicator
  const mx = VW - W - 5, my = 5;
  for (const dr of M.drones) {
    if (dr.team !== 0) continue;
    ctx.strokeStyle = 'rgba(88,183,232,0.65)';
    ctx.beginPath();
    ctx.arc(mx + dr.x / T, my + dr.y / T, 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Bottom-right HUD area (x: 204..382, y: 204..238)
  const top = VH - 36;

  // Tactical Gear Slot [Q] (x: 204..266, width 62) with FULL unabbreviated item name
  const qx = 204, qw = 62;
  const gObj = p.gear ? GEAR_MAP[p.gear] : null;
  const activeDrone = !gObj ? M.drones.find(dr => dr.owner === p) : null;
  const activeRatio =
    p.hoverT > 0 ? p.hoverT / 5 :
    p.thermalT > 0 ? p.thermalT / 12 :
    p.cloakT > 0 ? p.cloakT / 6 :
    p.medkitT > 0 ? p.medkitT / 3 : 0;

  ctx.fillStyle = 'rgba(12,10,9,.85)';
  ctx.fillRect(qx, top, qw, 34);
  px(ctx, gObj ? gObj.color : (activeDrone ? '#58b7e8' : activeRatio > 0 ? '#7ddc6a' : '#4a3d33'), qx + 1, top + 1, qw - 2, 32);
  px(ctx, '#241d19', qx + 2, top + 2, qw - 4, 30);

  if (gObj) {
    ctx.drawImage(GEAR_ICON[gObj.id], qx + qw / 2 - 7, top + 2, 14, 14);
    const words = gObj.name.split(' ');
    if (words.length <= 1) {
      drawText('[Q] ' + gObj.name, qx + qw / 2, top + 20, '#fff', 1.23, 'center');
    } else {
      const mid = Math.ceil(words.length / 2);
      drawText('[Q] ' + words.slice(0, mid).join(' '), qx + qw / 2, top + 16, '#fff', 1.23, 'center');
      drawText(words.slice(mid).join(' '), qx + qw / 2, top + 24, '#ffe3a8', 1.23, 'center');
    }
  } else if (activeDrone) {
    ctx.drawImage(GEAR_ICON.drone, qx + qw / 2 - 7, top + 2, 14, 14);
    drawText('[Q] DRONE', qx + qw / 2, top + 16, '#58b7e8', 1.23, 'center');
    drawText('BREACH', qx + qw / 2, top + 24, '#ffd23b', 1.23, 'center');
  } else if (activeRatio > 0) {
    px(ctx, '#2c5e3b', qx + 2, top + 32 - Math.round(30 * activeRatio), qw - 4, Math.round(30 * activeRatio));
    drawText('ACTIVE', qx + qw / 2, top + 14, '#7ddc6a', 1.23, 'center');
  } else {
    drawText('[Q] TACTICAL', qx + qw / 2, top + 9, '#7a6e64', 1.23, 'center');
    drawText('EMPTY', qx + qw / 2, top + 20, '#5a5048', 1.23, 'center');
  }

  // Materials Inventory Panel (x: 268..382, width 114) - 4 full unabbreviated names stacked cleanly
  const ix = 268, iw = 114;
  ctx.fillStyle = 'rgba(12,10,9,.85)';
  ctx.fillRect(ix, top, iw, 34);
  px(ctx, '#4a3d33', ix, top, iw, 1);

  MAT_TYPES.forEach((t, i) => {
    const rowY = top + 2 + i * 8;
    ctx.drawImage(MAT_ICON[t], ix + 3, rowY);
    const cnt = p.mats[t] || 0;
    drawText(MAT_META[t].name + ': ' + cnt, ix + 13, rowY + 1, cnt > 0 ? MAT_META[t].color : '#7a6e64', 1.5, 'left');
  });

  // Military Crafting Terminal Modal (full English names & unabbreviated recipes)
  if (craftOpen && G.state === 'play') {
    const bx = 14, by = 18, bw = 356, bh = 182;
    ctx.fillStyle = 'rgba(14,11,9,0.95)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#e0793a';
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    drawText('MILITARY CRAFTING TERMINAL (SLOT Q)', bx + 8, by + 5, '#ffe3a8', 0.9, 'left');
    drawText('[ESC] CLOSE', bx + bw - 8, by + 5, '#e8584a', 0.9, 'right');

    GEAR_LIST.forEach((item, idxG) => {
      const ry = by + 17 + idxG * 23;
      const ok = canAfford(p, item);
      const sel = idxG === craftCursor;
      if (sel) {
        ctx.fillStyle = 'rgba(224,121,58,0.22)';
        ctx.fillRect(bx + 4, ry, bw - 8, 21);
      }
      ctx.drawImage(GEAR_ICON[item.id], bx + 7, ry + 3, 14, 14);
      drawText((idxG + 1) + '. ' + item.name, bx + 24, ry + 2, ok ? '#fff' : '#8a7d72', 0.85, 'left');
      drawText(item.desc, bx + 24, ry + 11, '#a8998a', 0.72, 'left');

      const costStr = Object.entries(item.cost).map(([k, v]) => v + ' ' + MAT_META[k].name).join(', ');
      drawText(costStr, bx + bw - 7, ry + 2, ok ? '#7ddc6a' : '#e8584a', 0.75, 'right');
    });
  }
}

/* ---------- 9. KEYBOARD & MOUSE CONTROLS (F = CRAFT, Q = TACTICAL GEAR) ---------- */
window.addEventListener('keydown', e => {
  const G = hookedG;
  if (!G || G.state !== 'play') return;
  const p = G.p, M = G._mil;
  if (!p || !M || p.dead > 0) return;

  if (craftOpen) {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      craftOpen = false;
      e.stopImmediatePropagation();
      return;
    }
    if (/^(Digit|Numpad)[1-7]$/.test(e.code)) {
      const pick = GEAR_LIST[+e.code.slice(-1) - 1];
      if (craftGear(p, pick)) craftOpen = false;
      else { G.msg = 'NOT ENOUGH MATERIALS!'; G.msgT = 1.2; }
      e.stopImmediatePropagation();
      return;
    }
    if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      craftCursor = (craftCursor + GEAR_LIST.length - 1) % GEAR_LIST.length;
      e.stopImmediatePropagation();
      return;
    }
    if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      craftCursor = (craftCursor + 1) % GEAR_LIST.length;
      e.stopImmediatePropagation();
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      const pick = GEAR_LIST[craftCursor];
      if (craftGear(p, pick)) craftOpen = false;
      else { G.msg = 'NOT ENOUGH MATERIALS!'; G.msgT = 1.2; }
      e.stopImmediatePropagation();
      return;
    }
  }

  if (e.code === 'KeyF') {
    const tm = M.terminals.find(t => t.team === p.team) || M.terminals[0];
    const dist = Math.hypot(p.x - (tm.tx + 0.5) * T, p.y - (tm.ty + 0.5) * T);
    if (dist <= 2.3 * T) {
      if (!e.repeat) {
        craftOpen = !craftOpen;
        craftCursor = 0;
      }
      e.stopImmediatePropagation();
      return;
    }
  }

  if (e.code === 'KeyQ' && !e.repeat && !craftOpen) {
    useTacticalGear(p);
    e.stopImmediatePropagation();
  }
}, true);

cv.addEventListener('mousedown', e => {
  if (!craftOpen || !hookedG) return;
  const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) / r.width * VW;
  const my = (e.clientY - r.top) / r.height * VH;
  const bx = 14, by = 18, bw = 356, bh = 182;
  if (mx >= bx && mx <= bx + bw && my >= by + 17 && my <= by + bh) {
    const idxG = Math.floor((my - (by + 17)) / 23);
    if (idxG >= 0 && idxG < GEAR_LIST.length) {
      craftCursor = idxG;
      if (craftGear(hookedG.p, GEAR_LIST[idxG])) craftOpen = false;
      else { hookedG.msg = 'NOT ENOUGH MATERIALS!'; hookedG.msgT = 1.2; }
    }
  } else {
    craftOpen = false;
  }
  e.stopImmediatePropagation();
}, true);

const keysBar = document.querySelector('.keys');
if (keysBar && !keysBar.dataset.milUpdated) {
  keysBar.dataset.milUpdated = '1';
  keysBar.innerHTML += '<span><kbd>Q</kbd>tactical gear</span><span><kbd>F</kbd>craft at HQ terminal</span>';
}

function loopOverlay() {
  drawHudOverlay();
  requestAnimationFrame(loopOverlay);
}
requestAnimationFrame(loopOverlay);
})();
(() => {
  'use strict';

  const R = window.__rubble;
  if (!R) return;

  const T = R.T || 16;
  const W = R.W || 63;
  const H = R.H || 63;
  const VW = 384;
  const VH = 240;
  const WH = 10;

  const cv = document.getElementById('game');
  const ctx = cv ? cv.getContext('2d') : null;
  if (!ctx) return;

  // 1. Định nghĩa 4 loại quặng tương ứng với 4 nguyên liệu chế tạo quân sự
  const ORE_TYPES = ['scrap', 'fiber', 'cell', 'chip'];
  const ORE_META = {
    scrap: { label: 'SCRAP',       color: '#e08a4a', core: '#ffbe85', dark: '#7a3e16' },
    fiber: { label: 'OPTIC FIBER', color: '#d279ee', core: '#f4c2ff', dark: '#6a2682' },
    cell:  { label: 'POWER CELL',  color: '#58b7e8', core: '#b8ecff', dark: '#1c5c82' },
    chip:  { label: 'MICROCHIP',   color: '#58d68d', core: '#baffd6', dark: '#1d6b3e' }
  };

  // Font pixel sắc nét để vẽ nhãn tên loại quặng trên bản đồ
  const F35 = {
    A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34553',H:'55755',I:'72227',J:'11152',
    K:'55655',L:'44447',M:'57755',N:'65555',O:'25552',P:'65644',Q:'25563',R:'65655',S:'34216',T:'72222',
    U:'55557',V:'55552',W:'55775',X:'55255',Y:'55222',Z:'71247',0:'75557',1:'26227',2:'61247',3:'61216',
    4:'55711',5:'74616',6:'34757',7:'71222',8:'75757',9:'75716',':':'02020','/':'11244','!':'22202','+':'02720',
    '-':'00700','.':'00002',' ':'00000'
  };

  function drawOreText(str, x, y, color, s = 1, align = 'center') {
    str = String(str).toUpperCase();
    const w = str.length * 4 * s - s;
    if (align === 'center') x -= w >> 1;
    else if (align === 'right') x -= w;
    x = Math.round(x);
    y = Math.round(y);
    for (const [ox, oy, col] of [[1, 1, '#000'], [0, 0, color]]) {
      ctx.fillStyle = col;
      for (let i = 0; i < str.length; i++) {
        const g = F35[str[i]];
        if (!g) continue;
        for (let r = 0; r < 5; r++) {
          const b = +g[r];
          for (let c = 0; c < 3; c++) {
            if (b & (4 >> c)) {
              ctx.fillRect(x + i * 4 * s + c * s + ox, y + r * s + oy, s, s);
            }
          }
        }
      }
    }
  }

  // Vô hiệu hóa hàm sinh vũ khí trên bản đồ
  if (typeof R.spawnWeapon === 'function') {
    R.spawnWeapon = () => {};
  }

  let trackedG = null;
  let mineStates = [];
  let prevHeroMats = [];

  // Chia đều 8 mỏ thành 4 loại quặng đối xứng 2 nửa bản đồ (mỗi nửa có đủ 4 loại)
  function classifyMines(G) {
    if (!G || !Array.isArray(G.mines)) return;
    const sorted = [...G.mines].sort((a, b) => (a.tx + a.ty) - (b.tx + b.ty) || a.tx - b.tx);
    const n = sorted.length;
    for (let i = 0; i < Math.ceil(n / 2); i++) {
      const ore = ORE_TYPES[i % ORE_TYPES.length];
      sorted[i].oreType = ore;
      if (sorted[n - 1 - i]) {
        sorted[n - 1 - i].oreType = ore;
      }
    }
    mineStates = G.mines.map(m => m.state);
  }

  // Đồng bộ dữ liệu trận đấu mới & chặn mọi vũ khí rơi ra từ quặng
  function syncGame(G) {
    if (!G) return;

    if (G !== trackedG) {
      trackedG = G;
      classifyMines(G);
      prevHeroMats = [];
      if (Array.isArray(G.heroes)) {
        for (const h of G.heroes) {
          h._lockedWeapon = h.weapon;
        }
      }
    }

    // Bảo đảm mọi mỏ đều có nhãn phân loại quặng
    if (Array.isArray(G.mines) && G.mines.some(m => !m.oreType)) {
      classifyMines(G);
    }

    // 1. Bỏ tính năng vũ khí rơi ra từ quặng & xóa sạch vũ khí rơi trên đất
    if (Array.isArray(G.loot) && G.loot.length > 0) {
      G.loot.length = 0;
    }

    // Giữ nguyên vũ khí đã chọn từ đầu cho cả người chơi & Bot (không bị mất khi chết/hồi sinh)
    if (Array.isArray(G.heroes)) {
      G.heroes.forEach((h, idxH) => {
        if (h._lockedWeapon === undefined && h.weapon >= 0) {
          h._lockedWeapon = h.weapon;
        }
        if (h.weapon < 0 && h._lockedWeapon >= 0) {
          h.weapon = h._lockedWeapon;
        }
        if (!prevHeroMats[idxH]) {
          prevHeroMats[idxH] = { scrap: 0, fiber: 0, cell: 0, chip: 0 };
        }
      });
    }

    // 2. Xử lý rơi đúng loại nguyên liệu khi đập vỡ từng mỏ quặng đã phân loại
    if (G._mil && Array.isArray(G.mines)) {
      G.mines.forEach((m, k) => {
        const prev = mineStates[k];
        if (prev === 'full' && m.state === 'depleted' && m.oreType) {
          const ore = m.oreType;
          const mx = (m.tx + 0.5) * T;
          const my = (m.ty + 0.5) * T;

          // Xóa các mảnh nguyên liệu ngẫu nhiên vừa sinh ra quanh mỏ (nếu có) và thay bằng đúng loại quặng
          if (Array.isArray(G._mil.matDrops)) {
            G._mil.matDrops = G._mil.matDrops.filter(d => Math.hypot(d.x - mx, d.y - my) > 16);
            for (let j = 0; j < 3; j++) {
              G._mil.matDrops.push({
                type: ore,
                x: mx + (Math.random() - 0.5) * 10,
                y: my + (Math.random() - 0.5) * 10,
                t: 0
              });
            }
          }

          // Điều chỉnh phần thưởng Last-Hit về đúng loại quặng của mỏ vừa phá
          const hitter = m._lastHitter;
          if (hitter && hitter.mats) {
            const hIdx = G.heroes.indexOf(hitter);
            const snap = hIdx >= 0 ? prevHeroMats[hIdx] : null;
            if (snap) {
              for (const t of ORE_TYPES) {
                if ((hitter.mats[t] || 0) > (snap[t] || 0)) {
                  hitter.mats[t] = snap[t];
                }
              }
            }
            hitter.mats[ore] = (hitter.mats[ore] || 0) + 1;
            if (hitter === G.p) {
              G.msg = 'MINED ' + ORE_META[ore].label + ': +1 BONUS & 3 DROPS!';
              G.msgT = 2.2;
            }
          }
        }
        mineStates[k] = m.state;
      });

      // Cập nhật snapshot kho nguyên liệu của các tướng
      G.heroes.forEach((h, idxH) => {
        if (h.mats) {
          prevHeroMats[idxH] = { ...h.mats };
        }
      });
    }
  }

  // Bọc R.update để chặn vũ khí rơi từ quặng ngay trong khung hình xử lý logic (không nháy hình)
  if (typeof R.update === 'function') {
    const origUpdate = R.update;
    R.update = function (dt) {
      const res = origUpdate.apply(this, arguments);
      syncGame(R.G);
      return res;
    };
  }

  // Vẽ tinh thể màu phân loại & nhãn tên quặng trên từng mỏ trong tầm nhìn
  const origSave = ctx.save.bind(ctx);
  const origRestore = ctx.restore.bind(ctx);
  let inWorldPass = false;

  ctx.save = function () {
    const G = R.G;
    if (G && G.state === 'play' && ctx.getTransform().e !== 0) {
      inWorldPass = true;
    }
    return origSave();
  };

  ctx.restore = function () {
    if (inWorldPass && R.G) {
      inWorldPass = false;
      drawClassifiedOresWorld(R.G);
    }
    return origRestore();
  };

  function drawClassifiedOresWorld(G) {
    if (!Array.isArray(G.mines)) return;
    for (const m of G.mines) {
      if (!m.oreType) continue;
      const ti = m.ty * W + m.tx;
      if (G.vis && !G.vis[ti]) continue;

      const meta = ORE_META[m.oreType];
      const X = m.tx * T;
      const Y = m.ty * T - WH;

      if (m.state === 'full') {
        // Vẽ cụm tinh thể màu đặc trưng trên thân mỏ quặng
        ctx.fillStyle = meta.dark;
        ctx.fillRect(X + 4, Y + 4, 8, 6);
        ctx.fillStyle = meta.color;
        ctx.fillRect(X + 5, Y + 3, 6, 6);
        ctx.fillStyle = meta.core;
        ctx.fillRect(X + 6, Y + 4, 2, 3);
        ctx.fillRect(X + 9, Y + 5, 1, 2);

        // Hiển thị tên đầy đủ loại quặng phía trên mỏ
        drawOreText(meta.label, X + 8, Y - 7, meta.color, 1, 'center');
      } else {
        drawOreText(meta.label + ' (EMPTY)', X + 8, Y - 6, '#8a7d72', 1, 'center');
      }
    }
  }

  // Vẽ chấm phân loại 4 màu quặng lên Minimap góc phải trên
  function drawClassifiedOresMinimap() {
    const G = R.G;
    if (!G || G.state !== 'play' || !Array.isArray(G.mines)) return;
    syncGame(G);

    const mx = VW - W - 5;
    const my = 5;
    for (const m of G.mines) {
      if (!m.oreType) continue;
      const ti = m.ty * W + m.tx;
      if (G.explored && !G.explored[ti]) continue;
      const meta = ORE_META[m.oreType];
      ctx.fillStyle = m.state === 'full' ? meta.color : '#5a534e';
      ctx.fillRect(mx + m.tx - 1, my + m.ty - 1, 3, 3);
    }
  }

  // Cập nhật dòng hướng dẫn phím bấm (bỏ "F swap weapon" vì không còn vũ khí rơi)
  const keysBar = document.querySelector('.keys');
  if (keysBar && keysBar.innerHTML.includes('swap weapon')) {
    keysBar.innerHTML = keysBar.innerHTML.replace(/<span><kbd>F<\/kbd>swap weapon<\/span>/i, '');
  }

  function loop() {
    drawClassifiedOresMinimap();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();