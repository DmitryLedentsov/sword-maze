
(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const statusEl = document.getElementById('status');

  const TILE_W = 128;
  const TILE_H = 64;
  const TILE_SCALE = 0.54;
  const TILE_ANCHOR_X = 128;
  const TILE_ANCHOR_Y = 80;

  const MAP_W = 30;
  const MAP_H = 26;
  const ASSETS = [
    'tile1',
    'tile2',
    'tile3',
    'tile4',
    'tile5',
    'tile6',
    'tile7',
    'tile8',
    'tile9',
    'tile10',
    'tile11',
    'tile12',
    'barrel',
    'bookcase1',
    'bookcase2',
    'table1',
    'table2',
    'sword_stone',
    'tombstone1',
    'tombstone2',
    'fire_shrine',
    'water_shrine',
    'pillar_base',
    'pillar_mid',
    'chest1',
    'portal1',
    'rune1',
    'rune2',
    'rune3',
    'spike1',
    'tentacle',
    'well',
    'boulder',
    'ramp1',
    'ramp2',
    'spike2',
    'spike3',
    'rune4',
    'rune5',
    'rune6',
    'rune7',
    'rune8',
    'plinth',
    'vase',
    'mushroom1',
    'mushroom2',
    'mushroom3',
    'mushroom4',
    'mushroom5',
    'chair1',
    'chair2',
    'chair3',
    'chair4',
    'throne1',
    'throne2',
    'throne3',
    'throne4',
    'bed1',
    'bed2',
    'bed3',
    'bed4',
    'remains1',
    'remains2',
    'remains3',
    'chest_double1',
    'chest_double2',
    'stair1',
    'stair2'
  ];
  const images = Object.create(null);

  const state = {
    seed: 1,
    tiles: new Map(),
    props: [],
    blockers: new Set(),
    hazards: [],
    enemies: [],
    particles: [],
    keys: new Set(),
    mouse: { x: 0, y: 0, down: false, right: false },
    camera: { x: 0, y: 0, zoom: 1.06 },
    dpr: 1,
    viewW: 1,
    viewH: 1,
    last: performance.now(),
    debug: false,
    gameOver: false,
    won: false,
    hitStop: 0,
    level: 1,
    levelClear: false,
    nextLevelT: 0,
    maxEngagedEnemies: 1,
    stars: [],
    player: null,
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth01(t) { return t * t * (3 - 2 * t); }
  function key(x, y) { return `${x},${y}`; }
  function rand01(x, y, salt = 0) {
    let n = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 144269, 2246822519) ^ Math.imul(state.seed + salt, 3266489917);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function mulberry32(seed) {
    return function() {
      let t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(list, rng) {
    return list[Math.floor(rng() * list.length) % list.length];
  }

  function createStars() {
    const rng = mulberry32(0x5EC0A5E);
    const count = Math.floor(clamp((state.viewW * state.viewH) / 5200, 90, 260));
    state.stars = [];
    for (let i = 0; i < count; i++) {
      state.stars.push({
        x: rng() * state.viewW,
        y: rng() * state.viewH,
        r: 0.45 + rng() * 1.45,
        a: 0.28 + rng() * 0.72,
        tw: rng() * Math.PI * 2,
        drift: 0.08 + rng() * 0.18
      });
    }
  }

  const ENEMY_PERSONALITIES = {
    novice: {
      name: 'novice', hpBonus: 0, skillBonus: -0.04, aggressionBonus: -0.04,
      aggro: 4.6, leash: 7.5, preferred: 1.28, orbit: 0.55, attackBias: 0.70, blockBias: 0.62, speed: 0.96, holdBias: 0.24,
      tactics: ['circle','poke','bait']
    },
    duelist: {
      name: 'duelist', hpBonus: 0, skillBonus: 0.06, aggressionBonus: 0.04,
      aggro: 5.1, leash: 8.4, preferred: 1.16, orbit: 0.92, attackBias: 1.00, blockBias: 0.95, speed: 1.03, holdBias: 0.08,
      tactics: ['circle','counter','poke','feint']
    },
    guard: {
      name: 'guard', hpBonus: 1, skillBonus: 0.08, aggressionBonus: -0.04,
      aggro: 4.3, leash: 7.0, preferred: 1.10, orbit: 0.42, attackBias: 0.74, blockBias: 1.28, speed: 0.90, holdBias: 0.50,
      tactics: ['guard','counter','bait']
    },
    skirmisher: {
      name: 'skirmisher', hpBonus: 0, skillBonus: 0.04, aggressionBonus: 0.08,
      aggro: 5.7, leash: 9.0, preferred: 1.46, orbit: 1.34, attackBias: 0.86, blockBias: 0.74, speed: 1.18, holdBias: 0.06,
      tactics: ['circle','lunge','feint','retreat']
    },
    brute: {
      name: 'brute', hpBonus: 2, skillBonus: 0.00, aggressionBonus: 0.18,
      aggro: 5.0, leash: 8.2, preferred: 1.02, orbit: 0.24, attackBias: 1.22, blockBias: 0.52, speed: 0.96, holdBias: 0.02,
      tactics: ['pressure','lunge','guard']
    },
    ambusher: {
      name: 'ambusher', hpBonus: 0, skillBonus: 0.09, aggressionBonus: 0.12,
      aggro: 3.6, leash: 7.2, preferred: 1.20, orbit: 1.00, attackBias: 1.18, blockBias: 0.78, speed: 1.12, holdBias: 0.12,
      tactics: ['lunge','feint','retreat']
    },
  };

  function enemyPersonalityFor(level, index, rng) {
    if (level <= 1) return index === 0 ? 'duelist' : 'novice';
    if (level === 2) return pick(['novice', 'duelist', 'guard'], rng);
    if (level <= 4) return pick(['duelist', 'guard', 'skirmisher', 'novice'], rng);
    if (level <= 7) return pick(['duelist', 'guard', 'skirmisher', 'ambusher'], rng);
    return pick(['duelist', 'guard', 'skirmisher', 'ambusher', 'brute'], rng);
  }

  function iso(x, y, z = 0) {
    return { x: (x - y) * TILE_W * 0.5, y: (x + y) * TILE_H * 0.5 - z };
  }

  function worldFromScreen(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - state.camera.x) / state.camera.zoom,
      y: (clientY - rect.top - state.camera.y) / state.camera.zoom
    };
  }

  function tileExists(x, y) {
    return state.tiles.has(key(Math.round(x), Math.round(y)));
  }

  function isBlockingTile(x, y) {
    return state.blockers.has(key(Math.round(x), Math.round(y)));
  }

  function addTile(x, y, variant = 1) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
    state.tiles.set(key(x, y), { x, y, variant });
  }

  function addRect(x, y, w, h, variant = 1) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) addTile(xx, yy, variant);
    }
  }

  function addCorridor(x1, y1, x2, y2, width = 2, variant = 1) {
    let x = x1, y = y1;
    while (x !== x2) {
      for (let o = 0; o < width; o++) addTile(x, y + o, variant);
      x += Math.sign(x2 - x);
    }
    while (y !== y2) {
      for (let o = 0; o < width; o++) addTile(x + o, y, variant);
      y += Math.sign(y2 - y);
    }
    for (let o = 0; o < width; o++) addTile(x + o, y, variant);
  }

  function addProp(sprite, x, y, opts = {}) {
    if (!tileExists(x, y)) return false;
    state.props.push({
      sprite, x, y,
      scale: opts.scale ?? 0.42,
      ox: opts.ox ?? 0,
      oy: opts.oy ?? 0,
      block: !!opts.block,
      hazard: opts.hazard || '',
      theme: opts.theme || ''
    });
    if (opts.block) state.blockers.add(key(x, y));
    if (opts.hazard) state.hazards.push({ x, y, type: opts.hazard, cd: 0 });
    return true;
  }

  function makeEntity(type, x, y, difficulty = 1, personalityName = 'novice') {
    const p = ENEMY_PERSONALITIES[personalityName] || ENEMY_PERSONALITIES.novice;
    const enemyHp = clamp(2 + Math.floor(Math.max(0, difficulty - 1) / 3) + p.hpBonus, 2, 6);
    const skill = clamp(0.20 + difficulty * 0.035 + p.skillBonus, 0.18, 0.72);
    const aggression = clamp(0.24 + difficulty * 0.035 + p.aggressionBonus, 0.18, 0.82);
    return {
      type,
      x, y,
      homeX: x, homeY: y,
      vx: 0, vy: 0,
      prevX: x, prevY: y,
      radius: type === 'player' ? 0.20 : 0.19,
      hp: type === 'player' ? 6 : enemyHp,
      maxHp: type === 'player' ? 6 : enemyHp,
      alive: true,
      falling: false,
      fallT: 0,
      stun: 0,
      knockT: 0,
      hazardT: 0,
      attack: null,
      attackCooldown: 0,
      block: false,
      blockT: 0,
      facingX: 1,
      facingY: 0,
      aiT: 0,
      aiSide: Math.random() < 0.5 ? -1 : 1,
      aiPath: [],
      aiPathT: 0,
      aiGoal: '',
      tactic: 'circle',
      tacticT: 0,
      commitT: 0,
      patrolGoal: null,
      patrolT: 0,
      alerted: type === 'player',
      alertT: 0,
      engageSlot: false,
      personalityName,
      personality: p,
      skill,
      aggression,
      hurtFlash: 0,
    };
  }

  function generateArena() {
    state.tiles.clear();
    state.props = [];
    state.hazards = [];
    state.blockers.clear();
    state.enemies = [];
    state.particles = [];
    state.gameOver = false;
    state.won = false;
    state.levelClear = false;
    state.nextLevelT = 0;
    state.hitStop = 0;

    const level = state.level;
    const rng = mulberry32((state.seed ^ Math.imul(level, 1000003)) >>> 0);
    const rooms = [];
    const protectedTiles = new Set();

    function protectRect(x, y, w, h) {
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) protectedTiles.add(key(xx, yy));
      }
    }

    function addRoom(x, y, w, h, variant) {
      addRect(x, y, w, h, variant);
      rooms.push({ x, y, w, h, cx: Math.round(x + w * 0.5), cy: Math.round(y + h * 0.5), variant });
      protectRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2));
    }

    function addProtectedCorridor(x1, y1, x2, y2, width, variant) {
      let x = x1, y = y1;
      while (x !== x2) {
        for (let o = 0; o < width; o++) {
          addTile(x, y + o, variant);
          protectedTiles.add(key(x, y + o));
        }
        x += Math.sign(x2 - x);
      }
      while (y !== y2) {
        for (let o = 0; o < width; o++) {
          addTile(x + o, y, variant);
          protectedTiles.add(key(x + o, y));
        }
        y += Math.sign(y2 - y);
      }
      for (let o = 0; o < width; o++) {
        addTile(x + o, y, variant);
        protectedTiles.add(key(x + o, y));
      }
    }

    const templates = [
      { x: 3, y: 4, w: 7, h: 5 },
      { x: 12, y: 3, w: 7, h: 6 },
      { x: 22, y: 4, w: 6, h: 5 },
      { x: 5, y: 13, w: 8, h: 6 },
      { x: 17, y: 13, w: 9, h: 6 },
      { x: 12, y: 20, w: 8, h: 4 },
      { x: 22, y: 18, w: 5, h: 5 },
      { x: 4, y: 21, w: 6, h: 3 },
      { x: 14, y: 9, w: 5, h: 4 },
    ];

    const roomCount = clamp(5 + Math.floor(level / 2), 5, Math.min(templates.length, 8));
    const first = templates[0];
    addRoom(first.x, first.y, first.w, first.h, 1 + (level % 3));

    const rest = templates.slice(1).sort(() => rng() - 0.5).slice(0, roomCount - 1);
    for (const t of rest) {
      const jitterX = Math.floor(rng() * 3) - 1;
      const jitterY = Math.floor(rng() * 3) - 1;
      const x = clamp(t.x + jitterX, 1, MAP_W - t.w - 1);
      const y = clamp(t.y + jitterY, 1, MAP_H - t.h - 1);
      addRoom(x, y, t.w, t.h, 1 + Math.floor(rng() * 4));
    }

    // Connect rooms into a traversable floating labyrinth.
    const connected = [rooms[0]];
    const unconnected = rooms.slice(1);
    while (unconnected.length) {
      const from = connected[Math.floor(rng() * connected.length)];
      let bestI = 0;
      let bestD = Infinity;
      for (let i = 0; i < unconnected.length; i++) {
        const r = unconnected[i];
        const d = Math.abs(r.cx - from.cx) + Math.abs(r.cy - from.cy) + rng() * 4;
        if (d < bestD) { bestD = d; bestI = i; }
      }
      const to = unconnected.splice(bestI, 1)[0];
      addProtectedCorridor(from.cx, from.cy, to.cx, to.cy, rng() < 0.75 ? 2 : 1, 4 + Math.floor(rng() * 3));
      connected.push(to);
    }

    // Extra loops make arenas less linear on higher levels.
    const extraLinks = Math.min(3, Math.floor(level / 2));
    for (let i = 0; i < extraLinks; i++) {
      const a = pick(rooms, rng), b = pick(rooms, rng);
      if (a !== b) addProtectedCorridor(a.cx, a.cy, b.cx, b.cy, 1, 5 + Math.floor(rng() * 2));
    }

    function tileNeighborCount(x, y) {
      let n = 0;
      if (state.tiles.has(key(x + 1, y))) n++;
      if (state.tiles.has(key(x - 1, y))) n++;
      if (state.tiles.has(key(x, y + 1))) n++;
      if (state.tiles.has(key(x, y - 1))) n++;
      return n;
    }

    function reachableCount(startX, startY, includeBlocked = true) {
      const startK = key(startX, startY);
      if (!state.tiles.has(startK)) return 0;
      const q = [[startX, startY]];
      const seen = new Set([startK]);
      for (let qi = 0; qi < q.length; qi++) {
        const [x, y] = q[qi];
        for (const [nx, ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
          const nk = key(nx, ny);
          if (seen.has(nk) || !state.tiles.has(nk)) continue;
          if (!includeBlocked && state.blockers.has(nk)) continue;
          seen.add(nk);
          q.push([nx, ny]);
        }
      }
      return seen.size;
    }

    function allTilesReachableAfterRemoval(rx, ry) {
      const rk = key(rx, ry);
      if (!state.tiles.has(rk)) return false;
      state.tiles.delete(rk);
      const total = state.tiles.size;
      const count = reachableCount(rooms[0].cx, rooms[0].cy, true);
      state.tiles.set(rk, { x: rx, y: ry, variant: 1 });
      return count === total;
    }

    // Safe holes: never break full connectivity.
    const holeBudget = clamp(5 + Math.floor(level * 0.7), 5, 14);
    let holes = 0;
    const candidates = Array.from(state.tiles.values()).sort(() => rng() - 0.5);
    for (const t of candidates) {
      if (holes >= holeBudget) break;
      const k = key(t.x, t.y);
      if (protectedTiles.has(k)) continue;
      if (tileNeighborCount(t.x, t.y) < 3) continue;
      if (Math.abs(t.x - rooms[0].cx) + Math.abs(t.y - rooms[0].cy) < 5) continue;
      const oldVariant = t.variant;
      if (allTilesReachableAfterRemoval(t.x, t.y)) {
        state.tiles.delete(k);
        holes++;
      } else {
        state.tiles.set(k, { x: t.x, y: t.y, variant: oldVariant });
      }
    }

    function walkableTiles() {
      return Array.from(state.tiles.values()).filter(t => !state.blockers.has(key(t.x, t.y)));
    }

    function connectedWalkableCount() {
      return reachableCount(rooms[0].cx, rooms[0].cy, false);
    }

    function tryBlockingProp(sprite, x, y, opts) {
      const k = key(x, y);
      if (!state.tiles.has(k) || state.blockers.has(k) || protectedTiles.has(k)) return false;
      state.blockers.add(k);
      const ok = connectedWalkableCount() === walkableTiles().length;
      state.blockers.delete(k);
      if (!ok) return false;
      addProp(sprite, x, y, { ...opts, block: true });
      return true;
    }

    // Level dressing. Blockers are placed only if they do not disconnect the maze.
    function tryBlockingPropLoose(sprite, x, y, opts) {
      const k = key(x, y);
      if (!state.tiles.has(k) || state.blockers.has(k)) return false;
      if (Math.abs(x - rooms[0].cx) + Math.abs(y - rooms[0].cy) < 4) return false;
      state.blockers.add(k);
      const ok = connectedWalkableCount() === walkableTiles().length;
      state.blockers.delete(k);
      if (!ok) return false;
      addProp(sprite, x, y, { ...opts, block: true });
      return true;
    }

    function addHazardProp(sprite, x, y, opts = {}) {
      if (!state.tiles.has(key(x, y)) || state.blockers.has(key(x, y))) return false;
      if (Math.abs(x - rooms[0].cx) + Math.abs(y - rooms[0].cy) < 5) return false;
      return addProp(sprite, x, y, { ...opts, hazard: 'spike' });
    }

    const propThemes = {
      library: {
        blockers: ['bookcase1','bookcase2','table1','table2'],
        decor: ['chair1','chair2','chair3','chair4','vase','rune4'],
        center: ['table1','bookcase1']
      },
      crypt: {
        blockers: ['tombstone1','tombstone2','plinth','sword_stone'],
        decor: ['remains1','remains2','remains3','rune5','rune6'],
        center: ['plinth','sword_stone']
      },
      shrine: {
        blockers: ['fire_shrine','water_shrine','plinth','pillar_base','pillar_mid'],
        decor: ['rune1','rune2','rune3','rune7','rune8'],
        center: ['fire_shrine','water_shrine','rune8']
      },
      armory: {
        blockers: ['barrel','chest1','chest_double1','chest_double2','boulder'],
        decor: ['rune3','ramp1','ramp2','vase'],
        center: ['chest_double1','boulder']
      },
      fungal: {
        blockers: ['boulder','tentacle','well'],
        decor: ['mushroom1','mushroom2','mushroom3','mushroom4','mushroom5','rune6'],
        center: ['tentacle','well']
      },
      throne: {
        blockers: ['throne1','throne2','throne3','throne4','table2'],
        decor: ['chair1','chair2','vase','rune4','rune5'],
        center: ['throne1','throne2','throne3','throne4']
      }
    };
    const themeNames = Object.keys(propThemes);

    // Random obstacle rooms: not just clutter, but duel cover/chokes.
    for (let ri = 0; ri < rooms.length; ri++) {
      const r = rooms[ri];
      const themeName = themeNames[(Math.floor(rng() * themeNames.length) + ri + level) % themeNames.length];
      const theme = propThemes[themeName];

      if (ri > 0 && rng() < 0.55) {
        const cx = clamp(r.cx + (rng() < 0.5 ? -1 : 1), r.x + 1, r.x + r.w - 2);
        const cy = clamp(r.cy + (rng() < 0.5 ? -1 : 1), r.y + 1, r.y + r.h - 2);
        tryBlockingPropLoose(pick(theme.center, rng), cx, cy, { scale: 0.25 + rng() * 0.12, theme: themeName });
      }

      const roomBlockers = clamp(1 + Math.floor(level / 3) + Math.floor(r.w * r.h / 32), 1, 4);
      let placedRoomBlockers = 0;
      const positions = [];
      for (let yy = r.y + 1; yy < r.y + r.h - 1; yy++) {
        for (let xx = r.x + 1; xx < r.x + r.w - 1; xx++) {
          if (Math.abs(xx - r.cx) + Math.abs(yy - r.cy) < 2 && rng() < 0.55) continue;
          positions.push({ x: xx, y: yy });
        }
      }
      positions.sort(() => rng() - 0.5);
      for (const pos of positions) {
        if (placedRoomBlockers >= roomBlockers) break;
        if (rng() < 0.42 && tryBlockingPropLoose(pick(theme.blockers, rng), pos.x, pos.y, { scale: 0.22 + rng() * 0.13, theme: themeName })) {
          placedRoomBlockers++;
        }
      }

      const decorCount = clamp(2 + Math.floor(rng() * 3) + Math.floor(level / 4), 2, 7);
      for (let i = 0; i < decorCount; i++) {
        const x = r.x + 1 + Math.floor(rng() * Math.max(1, r.w - 2));
        const y = r.y + 1 + Math.floor(rng() * Math.max(1, r.h - 2));
        if (state.blockers.has(key(x, y))) continue;
        addProp(pick(theme.decor, rng), x, y, { scale: 0.20 + rng() * 0.12, theme: themeName });
      }
    }

    // Corridor hazards and boulders create interesting footwork, but remain traversable.
    const allSafeTiles = Array.from(state.tiles.values()).sort(() => rng() - 0.5);
    let hazardBudget = clamp(Math.floor(level / 2) + 2, 2, 10);
    for (const t of allSafeTiles) {
      if (hazardBudget <= 0) break;
      if (protectedTiles.has(key(t.x, t.y))) continue;
      if (state.blockers.has(key(t.x, t.y))) continue;
      if (tileNeighborCount(t.x, t.y) < 2 || tileNeighborCount(t.x, t.y) > 3) continue;
      if (rng() < 0.15 && addHazardProp(pick(['spike1','spike2','spike3'], rng), t.x, t.y, { scale: 0.30 + rng() * 0.05 })) {
        hazardBudget--;
      }
    }

    // Extra blockers on outer edges and dead-space, with connectivity check.
    const propPool = ['barrel', 'chest1', 'chest_double1', 'chest_double2', 'vase', 'boulder', 'pillar_base'];
    const blockBudget = clamp(5 + Math.floor(level * 0.7), 5, 16);
    let placed = 0;
    for (const t of Array.from(state.tiles.values()).sort(() => rng() - 0.5)) {
      if (placed >= blockBudget) break;
      if (Math.abs(t.x - rooms[0].cx) + Math.abs(t.y - rooms[0].cy) < 5) continue;
      if (rng() < 0.12 && tryBlockingPropLoose(pick(propPool, rng), t.x, t.y, { scale: 0.24 + rng() * 0.12 })) placed++;
    }

    // Minimal ruins accents at some transitions; no doors.
    for (let i = 1; i < rooms.length; i++) {
      const r = rooms[i];
      if (rng() < 0.24) addProp(pick(['stair1','stair2','ramp1','ramp2'], rng), r.cx, r.y + r.h - 1, { scale: 0.30 });
      if (rng() < 0.18) addProp(pick(['rune1','rune2','rune3','rune4','rune5','rune6','rune7','rune8'], rng), r.cx, r.y, { scale: 0.22 });
    }

    const prevHp = state.player ? state.player.hp : 6;
    state.player = makeEntity('player', rooms[0].cx, rooms[0].cy, level);
    state.player.hp = Math.min(state.player.maxHp, prevHp + (level === 1 ? 0 : 2));

    const spawnTiles = walkableTiles()
      .filter(t => Math.abs(t.x - state.player.x) + Math.abs(t.y - state.player.y) > 8)
      .sort(() => rng() - 0.5);
    const enemyCount = clamp(1 + Math.floor((level + 1) / 2), 1, 10);
    state.maxEngagedEnemies = clamp(1 + Math.floor((level - 1) / 5), 1, 3);
    const usedSpawnRooms = new Set();
    for (let i = 0; i < enemyCount && i < spawnTiles.length; i++) {
      // Spread enemies between rooms so the level feels like exploration, not a swarm.
      let t = spawnTiles[i];
      for (const cand of spawnTiles) {
        let roomId = -1;
        for (let r = 0; r < rooms.length; r++) {
          const room = rooms[r];
          if (cand.x >= room.x && cand.x < room.x + room.w && cand.y >= room.y && cand.y < room.y + room.h) {
            roomId = r;
            break;
          }
        }
        if (roomId > 0 && !usedSpawnRooms.has(roomId)) {
          t = cand;
          usedSpawnRooms.add(roomId);
          break;
        }
      }
      const persona = enemyPersonalityFor(level, i, rng);
      const e = makeEntity('enemy', t.x, t.y, level, persona);
      e.aiSide = rng() < 0.5 ? -1 : 1;
      e.alerted = false;
      state.enemies.push(e);
    }

    centerCamera(true);
  }

  function resize() {
    state.dpr = Math.min(2, window.devicePixelRatio || 1);
    state.viewW = innerWidth;
    state.viewH = innerHeight;
    canvas.width = Math.floor(state.viewW * state.dpr);
    canvas.height = Math.floor(state.viewH * state.dpr);
    canvas.style.width = `${state.viewW}px`;
    canvas.style.height = `${state.viewH}px`;
    createStars();
  }

  function loadAssets() {
    return Promise.all(ASSETS.map(name => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => { images[name] = img; resolve(); };
      img.onerror = () => reject(new Error(`Asset not loaded: ${name}`));
      img.src = `assets/${name}.png`;
    })));
  }

  function drawTileImage(img, x, y) {
    const w = img.width * TILE_SCALE;
    const h = img.height * TILE_SCALE;
    ctx.drawImage(img, x - TILE_ANCHOR_X * TILE_SCALE, y - TILE_ANCHOR_Y * TILE_SCALE, w, h);
  }

  function centerCamera(instant = false) {
    const p = iso(state.player.x, state.player.y);
    const tx = state.viewW * 0.50 - p.x * state.camera.zoom;
    const ty = state.viewH * 0.54 - p.y * state.camera.zoom;
    if (instant) {
      state.camera.x = tx;
      state.camera.y = ty;
    } else {
      state.camera.x += (tx - state.camera.x) * 0.09;
      state.camera.y += (ty - state.camera.y) * 0.09;
    }
  }

  function getMoveIntent() {
    const left = state.keys.has('KeyA') || state.keys.has('ArrowLeft');
    const right = state.keys.has('KeyD') || state.keys.has('ArrowRight');
    const up = state.keys.has('KeyW') || state.keys.has('ArrowUp');
    const down = state.keys.has('KeyS') || state.keys.has('ArrowDown');
    let sx = 0, sy = 0;
    if (left && !right) sx -= 1;
    if (right && !left) sx += 1;
    if (up && !down) sy -= 1;
    if (down && !up) sy += 1;
    const sl = Math.hypot(sx, sy) || 1;
    sx /= sl; sy /= sl;
    let ix = sy / TILE_H + sx / TILE_W;
    let iy = sy / TILE_H - sx / TILE_W;
    const il = Math.hypot(ix, iy) || 1;
    return { x: ix / il, y: iy / il, screenX: sx, screenY: sy };
  }

  function mouseDirectionFor(entity) {
    const body = iso(entity.x, entity.y);
    const w = worldFromScreen(state.mouse.x, state.mouse.y);
    const dx = w.x - body.x;
    const dy = w.y - body.y;
    const sl = Math.hypot(dx, dy) || 1;
    const sx = dx / sl, sy = dy / sl;
    let ix = sy / TILE_H + sx / TILE_W;
    let iy = sy / TILE_H - sx / TILE_W;
    const il = Math.hypot(ix, iy) || 1;
    return { x: ix / il, y: iy / il };
  }

  function startAttack(e, dir) {
    if (!e.alive || e.falling || e.attackCooldown > 0 || e.attack) return;
    e.block = false;
    e.attackCooldown = 0.34;
    e.attack = {
      t: 0,
      windup: 0.06,
      swing: 0.11,
      recover: 0.15,
      dirX: dir.x,
      dirY: dir.y,
      hitDone: false
    };
    e.facingX = dir.x;
    e.facingY = dir.y;
    e.vx -= dir.x * 1.25;
    e.vy -= dir.y * 1.25;
  }

  function spawnBlood(x, y, dirX, dirY, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(dirY, dirX) + (Math.random() - 0.5) * 1.25;
      const speed = 55 + Math.random() * 165;
      const life = 0.34 + Math.random() * 0.48;
      state.particles.push({
        type: 'blood',
        x, y, z: 18 + Math.random() * 16,
        vx: Math.cos(a) * speed + (Math.random() - 0.5) * 28,
        vy: Math.sin(a) * speed + (Math.random() - 0.5) * 28,
        vz: 24 + Math.random() * 48,
        r: 1.7 + Math.random() * 3.9,
        life,
        maxLife: life,
        color: Math.random() < 0.55 ? '#9e1010' : '#cc2525'
      });
    }
  }

  function spawnSpark(x, y, count = 22) {
    for (let i = 0; i < count; i++) {
      const a = i / count * Math.PI * 2 + (Math.random() - 0.5) * 0.65;
      const speed = 55 + Math.random() * 120;
      const life = 0.22 + Math.random() * 0.28;
      state.particles.push({
        type: Math.random() < 0.55 ? 'sparkLine' : 'spark',
        x, y, z: 17 + Math.random() * 10,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        vz: Math.random() * 18,
        life,
        maxLife: life,
        r: 1.3 + Math.random() * 2.2,
        angle: a,
        len: 5 + Math.random() * 14
      });
    }
  }

  function spawnDust(x, y, dirX, dirY, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(dirY, dirX) + Math.PI + (Math.random() - 0.5) * 1.5;
      const speed = 20 + Math.random() * 52;
      const life = 0.30 + Math.random() * 0.30;
      state.particles.push({
        type: 'dust',
        x, y, z: 4 + Math.random() * 8,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        vz: 6 + Math.random() * 12,
        r: 2 + Math.random() * 4,
        life,
        maxLife: life
      });
    }
  }

  function performAttackHit(attacker) {
    const a = attacker.attack;
    if (!a || a.hitDone) return;
    a.hitDone = true;

    const targets = attacker.type === 'player' ? state.enemies : [state.player];
    for (const t of targets) {
      if (!t.alive || t.falling) continue;
      const dx = t.x - attacker.x;
      const dy = t.y - attacker.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.45 || dist < 0.05) continue;
      const nx = dx / dist, ny = dy / dist;
      const dot = nx * a.dirX + ny * a.dirY;
      if (dot < 0.15) continue;

      let knock = attacker.type === 'player' ? 6.8 : 5.8;
      let damage = 1;
      let blocked = false;
      if (t.block) {
        const incomingDot = (-a.dirX) * t.facingX + (-a.dirY) * t.facingY;
        if (incomingDot > 0.20) {
          blocked = true;
          damage = 0;
          knock *= 0.30;
        }
      }

      if (blocked) {
        spawnSpark(t.x, t.y, 30);
        spawnDust(t.x, t.y, a.dirX, a.dirY, 10);
        attacker.vx -= a.dirX * 1.2;
        attacker.vy -= a.dirY * 1.2;
        t.knockT = 0.30;
        t.vx += a.dirX * knock;
        t.vy += a.dirY * knock;
      } else {
        state.hitStop = 0.040;
        t.hp -= damage;
        t.hurtFlash = 0.18;
        t.stun = 0.18;
        t.knockT = 0.48;
        t.vx += a.dirX * knock;
        t.vy += a.dirY * knock;
        spawnBlood(t.x, t.y, a.dirX, a.dirY, attacker.type === 'player' ? 24 : 17);
        spawnDust(t.x, t.y, a.dirX, a.dirY, 8);
      }

      if (t.hp <= 0) {
        t.falling = true;
        t.fallT = 0;
      }
    }
  }

  function updateAttack(e, dt) {
    if (!e.attack) return;
    e.attack.t += dt;
    const total = e.attack.windup + e.attack.swing + e.attack.recover;
    const t = e.attack.t;

    if (t >= e.attack.windup && !e.attack.hitDone) {
      performAttackHit(e);
    }
    if (t >= total) e.attack = null;
  }

  function nearestTileSupport(e) {
    return tileExists(e.x, e.y);
  }

  function applyBlockerCollision(e) {
    if (e.falling || !e.alive) return;
    const tx = Math.round(e.x);
    const ty = Math.round(e.y);
    for (let yy = ty - 1; yy <= ty + 1; yy++) {
      for (let xx = tx - 1; xx <= tx + 1; xx++) {
        if (!isBlockingTile(xx, yy)) continue;
        const left = xx - 0.42, right = xx + 0.42, top = yy - 0.42, bottom = yy + 0.42;
        const cx = clamp(e.x, left, right);
        const cy = clamp(e.y, top, bottom);
        const dx = e.x - cx;
        const dy = e.y - cy;
        const rr = e.radius * e.radius;
        if (dx * dx + dy * dy < rr) {
          const l = Math.hypot(dx, dy) || 0.001;
          const push = e.radius - l;
          e.x += dx / l * push;
          e.y += dy / l * push;
          const dot = e.vx * dx / l + e.vy * dy / l;
          if (dot < 0) {
            e.vx -= dx / l * dot;
            e.vy -= dy / l * dot;
          }
        }
      }
    }
  }

  function separateEntities(a, b) {
    if (!a.alive || !b.alive || a.falling || b.falling) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const minDist = a.radius + b.radius;
    if (dist >= minDist) return;
    const nx = dx / dist, ny = dy / dist;
    const push = (minDist - dist) * 0.5;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
  }

  function applyHazards(e, dt) {
    if (!e.alive || e.falling) return;
    e.hazardT = Math.max(0, e.hazardT - dt);
    if (e.hazardT > 0) return;
    for (const h of state.hazards) {
      const d = Math.hypot(e.x - h.x, e.y - h.y);
      if (d < 0.42) {
        e.hazardT = 0.75;
        e.stun = Math.max(e.stun, 0.16);
        e.hurtFlash = 0.18;
        e.hp -= e.type === 'player' ? 1 : 0;
        const awayX = e.x - h.x;
        const awayY = e.y - h.y;
        const l = Math.hypot(awayX, awayY) || 1;
        e.vx += awayX / l * 2.2;
        e.vy += awayY / l * 2.2;
        spawnBlood(e.x, e.y, awayX / l, awayY / l, e.type === 'player' ? 12 : 7);
        spawnDust(e.x, e.y, awayX / l, awayY / l, 8);
        if (e.type === 'player' && e.hp <= 0) state.gameOver = true;
        return;
      }
    }
  }

  function moveEntity(e, dt) {
    if (!e.alive) return;
    e.attackCooldown = Math.max(0, e.attackCooldown - dt);
    e.stun = Math.max(0, e.stun - dt);
    e.hurtFlash = Math.max(0, e.hurtFlash - dt);
    e.knockT = Math.max(0, e.knockT - dt);

    if (e.falling) {
      e.fallT += dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= Math.pow(0.20, dt);
      e.vy *= Math.pow(0.20, dt);
      if (e.fallT > 1.05) e.alive = false;
      return;
    }

    updateAttack(e, dt);

    e.prevX = e.x;
    e.prevY = e.y;

    e.x += e.vx * dt;
    e.y += e.vy * dt;
    const drag = e.block ? 0.010 : 0.002;
    e.vx *= Math.pow(drag, dt);
    e.vy *= Math.pow(drag, dt);

    applyBlockerCollision(e);
    applyHazards(e, dt);

    if (!nearestTileSupport(e)) {
      // Enemies are not allowed to walk themselves off ledges.
      // They still fall when launched by a hit/knockback.
      if (e.type === 'enemy' && e.knockT <= 0.01 && e.stun <= 0.01) {
        e.x = e.prevX;
        e.y = e.prevY;
        e.vx *= -0.10;
        e.vy *= -0.10;
        return;
      }

      e.falling = true;
      e.fallT = 0;
      e.vx *= 0.68;
      e.vy *= 0.68;
      if (e.type === 'player') state.gameOver = true;
    }
  }

  function updatePlayer(dt) {
    const p = state.player;
    if (!p.alive || p.falling) return;

    const look = mouseDirectionFor(p);
    p.facingX = look.x;
    p.facingY = look.y;

    p.block = (state.mouse.right || state.keys.has('Space')) && !p.attack;

    const intent = getMoveIntent();
    const speed = p.block ? 6.8 : 12.8;
    const control = p.stun > 0 ? 0.28 : 1;
    p.vx += intent.x * speed * dt * control;
    p.vy += intent.y * speed * dt * control;

    if (state.mouse.down) {
      startAttack(p, look);
      state.mouse.down = false;
    }
  }

  function canStandTile(x, y) {
    return state.tiles.has(key(x, y)) && !state.blockers.has(key(x, y));
  }

  function canStandAt(x, y) {
    return canStandTile(Math.round(x), Math.round(y));
  }

  function nearestStandableAround(x, y, maxR = 3) {
    const cx = Math.round(x), cy = Math.round(y);
    if (canStandTile(cx, cy)) return { x: cx, y: cy };
    for (let r = 1; r <= maxR; r++) {
      for (let yy = cy - r; yy <= cy + r; yy++) {
        for (let xx = cx - r; xx <= cx + r; xx++) {
          if (Math.abs(xx - cx) + Math.abs(yy - cy) !== r) continue;
          if (canStandTile(xx, yy)) return { x: xx, y: yy };
        }
      }
    }
    return null;
  }

  function findPath(sx, sy, gx, gy, maxNodes = 700) {
    const start = nearestStandableAround(sx, sy, 2);
    const goal = nearestStandableAround(gx, gy, 4);
    if (!start || !goal) return [];
    const startK = key(start.x, start.y);
    const goalK = key(goal.x, goal.y);
    if (startK === goalK) return [start];

    const q = [start];
    const came = new Map([[startK, null]]);
    let found = false;

    for (let qi = 0; qi < q.length && qi < maxNodes; qi++) {
      const cur = q[qi];
      const neighbors = [
        [cur.x + 1, cur.y],
        [cur.x - 1, cur.y],
        [cur.x, cur.y + 1],
        [cur.x, cur.y - 1],
      ].sort((a, b) => {
        const da = Math.abs(a[0] - goal.x) + Math.abs(a[1] - goal.y);
        const db = Math.abs(b[0] - goal.x) + Math.abs(b[1] - goal.y);
        return da - db;
      });

      for (const [nx, ny] of neighbors) {
        const nk = key(nx, ny);
        if (came.has(nk) || !canStandTile(nx, ny)) continue;
        came.set(nk, key(cur.x, cur.y));
        if (nk === goalK) {
          found = true;
          q.length = 0;
          break;
        }
        q.push({ x: nx, y: ny });
      }
    }

    if (!found && !came.has(goalK)) return [];
    const path = [];
    let k = goalK;
    while (k) {
      const [x, y] = k.split(',').map(Number);
      path.push({ x, y });
      k = came.get(k);
    }
    path.reverse();
    return path;
  }

  function isHeadingSafe(e, mx, my, dist = 0.55) {
    if (!mx && !my) return true;
    const l = Math.hypot(mx, my) || 1;
    const ux = mx / l, uy = my / l;
    for (let s = 0.18; s <= dist; s += 0.18) {
      if (!canStandAt(e.x + ux * s, e.y + uy * s)) return false;
    }
    return true;
  }

  function pathDirectionForEnemy(e, target) {
    const sx = Math.round(e.x), sy = Math.round(e.y);
    const gx = Math.round(target.x), gy = Math.round(target.y);
    const goalKey = key(gx, gy);

    e.aiPathT -= 1 / 60;
    if (e.aiPathT <= 0 || e.aiGoal !== goalKey || !e.aiPath || e.aiPath.length < 2) {
      e.aiPath = findPath(sx, sy, gx, gy);
      e.aiGoal = goalKey;
      e.aiPathT = 0.18 + Math.random() * 0.12;
    }

    if (!e.aiPath || e.aiPath.length < 2) return null;

    while (e.aiPath.length > 1) {
      const wp = e.aiPath[1];
      if (Math.hypot(wp.x - e.x, wp.y - e.y) > 0.28) break;
      e.aiPath.shift();
    }

    const wp = e.aiPath[Math.min(1, e.aiPath.length - 1)];
    const dx = wp.x - e.x;
    const dy = wp.y - e.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l, targetX: wp.x, targetY: wp.y };
  }

  function pathLengthToPlayer(e) {
    const path = findPath(Math.round(e.x), Math.round(e.y), Math.round(state.player.x), Math.round(state.player.y), 500);
    return path && path.length ? path.length : Infinity;
  }

  function hasLineOfSightApprox(e, target, maxTiles = 7) {
    const dx = target.x - e.x;
    const dy = target.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > maxTiles) return false;
    const steps = Math.ceil(dist * 3);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (!canStandAt(e.x + dx * t, e.y + dy * t)) return false;
    }
    return true;
  }

  function choosePatrolGoal(e) {
    const options = [];
    const radius = e.personalityName === 'guard' ? 2 : 3;
    for (let yy = Math.round(e.homeY) - radius; yy <= Math.round(e.homeY) + radius; yy++) {
      for (let xx = Math.round(e.homeX) - radius; xx <= Math.round(e.homeX) + radius; xx++) {
        if (!canStandTile(xx, yy)) continue;
        if (Math.abs(xx - e.homeX) + Math.abs(yy - e.homeY) > radius + 1) continue;
        options.push({ x: xx, y: yy });
      }
    }
    e.patrolGoal = options.length ? options[Math.floor(Math.random() * options.length)] : { x: e.homeX, y: e.homeY };
    e.aiPath = [];
    e.aiPathT = 0;
  }

  function shouldEnemyWake(e, dist) {
    if (e.alerted) return true;
    if (e.hurtFlash > 0 || e.stun > 0 || e.knockT > 0) return true;
    const p = e.personality;
    const aggro = p.aggro + Math.min(2.0, state.level * 0.10);
    if (dist < aggro && hasLineOfSightApprox(e, state.player, aggro + 1.5)) return true;
    // Ambushers are quieter until player gets close. Guards protect their spot.
    if (e.personalityName !== 'ambusher' && dist < 2.6) return true;
    return false;
  }

  function updateCombatSlots() {
    const p = state.player;
    const living = state.enemies.filter(e => e.alive && !e.falling && e.alerted);
    living.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const maxSlots = state.maxEngagedEnemies || 1;
    for (const e of state.enemies) e.engageSlot = false;
    let slots = 0;
    for (const e of living) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      // Far enemies are aware but should not join the duel yet.
      if (d > 6.0) continue;
      if (slots < maxSlots) {
        e.engageSlot = true;
        slots++;
      }
    }
  }

  function playerThreatens(enemy) {
    const p = state.player;
    if (!p || !p.attack || !p.alive || p.falling) return false;
    const dx = enemy.x - p.x;
    const dy = enemy.y - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > 1.8) return false;
    const dot = (dx / dist) * p.attack.dirX + (dy / dist) * p.attack.dirY;
    return dot > 0.10;
  }

  function pickEnemyTactic(e, dist, danger) {
    const persona = e.personality || ENEMY_PERSONALITIES.novice;
    const tactics = persona.tactics || ['circle'];
    if (danger && e.skill > 0.28) return Math.random() < 0.55 ? 'retreat' : 'counter';
    if (dist > 2.2) return Math.random() < 0.55 ? 'approach' : 'circle';
    if (dist < 0.95) return Math.random() < 0.55 ? 'retreat' : 'guard';
    return pick(tactics, Math.random);
  }

  function updateEnemyAI(e, dt) {
    if (!e.alive || e.falling) return;

    const p = state.player;
    if (!p || !p.alive || p.falling) return;

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const dirX = dx / dist, dirY = dy / dist;
    e.facingX = dirX;
    e.facingY = dirY;
    e.block = false;

    if (e.stun > 0) return;

    const persona = e.personality || ENEMY_PERSONALITIES.novice;

    if (shouldEnemyWake(e, dist)) {
      e.alerted = true;
      e.alertT = 2.7;
    } else {
      e.alertT = Math.max(0, e.alertT - dt);
    }

    if (!e.alerted) {
      e.patrolT -= dt;
      if (!e.patrolGoal || e.patrolT <= 0 || Math.hypot(e.patrolGoal.x - e.x, e.patrolGoal.y - e.y) < 0.35) {
        choosePatrolGoal(e);
        e.patrolT = 1.6 + Math.random() * 2.4;
      }
      const pd = pathDirectionForEnemy(e, e.patrolGoal);
      if (pd && e.personalityName !== 'guard') {
        e.vx += pd.x * 2.8 * persona.speed * dt;
        e.vy += pd.y * 2.8 * persona.speed * dt;
      } else {
        e.vx *= Math.pow(0.06, dt);
        e.vy *= Math.pow(0.06, dt);
      }
      return;
    }

    const homeDist = Math.hypot(e.x - e.homeX, e.y - e.homeY);
    if (dist > persona.leash + 4.0 && homeDist > 2.5 && !e.engageSlot) {
      const back = pathDirectionForEnemy(e, { x: e.homeX, y: e.homeY });
      if (back) {
        e.vx += back.x * 4.5 * persona.speed * dt;
        e.vy += back.y * 4.5 * persona.speed * dt;
      }
      if (homeDist < 0.8) {
        e.alerted = false;
        e.aiPath = [];
        e.tactic = 'circle';
      }
      return;
    }

    const danger = playerThreatens(e);
    e.tacticT -= dt;
    if (e.tacticT <= 0) {
      e.tactic = pickEnemyTactic(e, dist, danger);
      e.tacticT = 0.45 + Math.random() * 0.55 + (e.tactic === 'guard' ? 0.25 : 0);
      e.aiSide = Math.random() < 0.5 ? -1 : 1;
    }

    // More visible fencing: guard/counter/retreat are explicit tactical states.
    let blockBias = e.skill * persona.blockBias;
    if (e.tactic === 'guard' || e.tactic === 'counter') blockBias *= 1.45;
    if (e.tactic === 'pressure' || e.tactic === 'lunge') blockBias *= 0.72;
    if (danger && Math.random() < clamp(blockBias, 0.10, 0.92)) {
      e.blockT = 0.20 + e.skill * 0.18;
    } else if (e.tactic === 'guard' && dist < 1.7) {
      e.blockT = Math.max(e.blockT, 0.10);
    } else {
      e.blockT = Math.max(0, e.blockT - dt);
    }
    e.block = e.blockT > 0 && !e.attack;

    let moveX = 0;
    let moveY = 0;

    if (!e.engageSlot && dist < 7.2) {
      // Spectators circle and threaten, but still don't dogpile.
      const orbitX = -dirY * e.aiSide;
      const orbitY = dirX * e.aiSide;
      const desired = 2.7 + persona.holdBias * 1.5;
      const correction = clamp(dist - desired, -0.65, 0.65);
      moveX = orbitX * 0.78 + dirX * correction * 0.32;
      moveY = orbitY * 0.78 + dirY * correction * 0.32;
      if (danger) {
        moveX = -dirX * 0.9 + orbitX * 0.7;
        moveY = -dirY * 0.9 + orbitY * 0.7;
      }
    } else if (dist > 1.95) {
      const pathDir = pathDirectionForEnemy(e, p);
      if (pathDir) {
        moveX = pathDir.x;
        moveY = pathDir.y;
      }
    } else {
      const orbitX = -dirY * e.aiSide;
      const orbitY = dirX * e.aiSide;
      let desired = persona.preferred;
      if (e.tactic === 'retreat' || e.tactic === 'bait') desired += 0.35;
      if (e.tactic === 'pressure' || e.tactic === 'lunge') desired -= 0.18;
      if (e.tactic === 'guard') desired += 0.12;

      const rangeCorrection = clamp(dist - desired, -0.95, 0.95);

      if (e.tactic === 'retreat') {
        moveX = -dirX * 1.10 + orbitX * 0.55;
        moveY = -dirY * 1.10 + orbitY * 0.55;
      } else if (e.tactic === 'bait') {
        moveX = -dirX * 0.45 + orbitX * 0.95;
        moveY = -dirY * 0.45 + orbitY * 0.95;
      } else if (e.tactic === 'guard') {
        moveX = orbitX * 0.32 + dirX * rangeCorrection * 0.60;
        moveY = orbitY * 0.32 + dirY * rangeCorrection * 0.60;
      } else if (e.tactic === 'lunge' || e.tactic === 'pressure') {
        moveX = orbitX * 0.18 + dirX * (rangeCorrection + 0.32);
        moveY = orbitY * 0.18 + dirY * (rangeCorrection + 0.32);
      } else if (e.tactic === 'feint') {
        moveX = orbitX * 1.10 + dirX * (rangeCorrection - 0.12);
        moveY = orbitY * 1.10 + dirY * (rangeCorrection - 0.12);
      } else if (e.tactic === 'counter') {
        moveX = orbitX * 0.50 + dirX * rangeCorrection * 0.55;
        moveY = orbitY * 0.50 + dirY * rangeCorrection * 0.55;
      } else {
        moveX = orbitX * persona.orbit + dirX * rangeCorrection;
        moveY = orbitY * persona.orbit + dirY * rangeCorrection;
      }

      if (danger && e.tactic !== 'counter') {
        moveX = -dirX * (0.75 + e.skill * 0.40) + orbitX * (0.55 + persona.orbit * 0.35);
        moveY = -dirY * (0.75 + e.skill * 0.40) + orbitY * (0.55 + persona.orbit * 0.35);
      }

      if (!e.attack && e.attackCooldown <= 0 && dist < 1.45 && !e.block) {
        const playerRecovering = p.attack && p.attack.hitDone;
        const playerBlocking = p.block;
        let chance = 0.008 + e.aggression * 0.052 * persona.attackBias;
        if (e.tactic === 'lunge' || e.tactic === 'pressure') chance *= 1.55;
        if (e.tactic === 'counter' && playerRecovering) chance *= 2.8;
        if (e.tactic === 'feint' && Math.random() < 0.030 + e.skill * 0.05) {
          // fake pressure: tiny retreat, then potential attack next AI pulse
          e.tactic = 'bait';
          e.tacticT = 0.18;
          moveX -= dirX * 0.55;
          moveY -= dirY * 0.55;
        } else if (playerRecovering || (!playerBlocking && Math.random() < chance)) {
          startAttack(e, { x: dirX, y: dirY });
        }
      }
    }

    const ml = Math.hypot(moveX, moveY);
    if (ml > 0.001) {
      moveX /= ml;
      moveY /= ml;

      if (!isHeadingSafe(e, moveX, moveY, 0.78)) {
        const sidestep1 = { x: -moveY, y: moveX };
        const sidestep2 = { x: moveY, y: -moveX };
        if (isHeadingSafe(e, sidestep1.x, sidestep1.y, 0.58)) {
          moveX = sidestep1.x; moveY = sidestep1.y;
        } else if (isHeadingSafe(e, sidestep2.x, sidestep2.y, 0.58)) {
          moveX = sidestep2.x; moveY = sidestep2.y;
        } else {
          moveX = 0; moveY = 0;
          e.vx *= Math.pow(0.02, dt);
          e.vy *= Math.pow(0.02, dt);
        }
      }

      const baseSpeed = e.engageSlot ? 8.8 : 5.4;
      let tacticSpeed = 1.0;
      if (e.tactic === 'lunge' || e.tactic === 'pressure') tacticSpeed = 1.12;
      if (e.tactic === 'guard') tacticSpeed = 0.78;
      if (e.tactic === 'retreat') tacticSpeed = 1.18;
      const speed = (e.block ? baseSpeed * 0.55 : baseSpeed) * persona.speed * tacticSpeed * (0.95 + e.aggression * 0.35);
      e.vx += moveX * speed * dt;
      e.vy += moveY * speed * dt;
    }
  }

  function updateParticles(dt) {
    for (const p of state.particles) {
      p.life -= dt;
      if (p.type === 'blood') {
        p.x += p.vx * dt * 0.02;
        p.y += p.vy * dt * 0.02;
        p.z += p.vz * dt;
        p.vz -= 120 * dt;
        p.vx *= Math.pow(0.10, dt);
        p.vy *= Math.pow(0.10, dt);
      } else if (p.type === 'spark' || p.type === 'sparkLine') {
        p.x += p.vx * dt * 0.02;
        p.y += p.vy * dt * 0.02;
        p.z += (p.vz || 0) * dt;
        p.vz = (p.vz || 0) - 42 * dt;
        p.vx *= Math.pow(0.08, dt);
        p.vy *= Math.pow(0.08, dt);
      } else if (p.type === 'dust') {
        p.x += p.vx * dt * 0.02;
        p.y += p.vy * dt * 0.02;
        p.z += p.vz * dt;
        p.vz -= 38 * dt;
        p.vx *= Math.pow(0.16, dt);
        p.vy *= Math.pow(0.16, dt);
      }
    }
    state.particles = state.particles.filter(p => p.life > 0 && (p.z || 0) > -8);
    if (state.particles.length > 850) state.particles.splice(0, state.particles.length - 850);
  }

  function update(dt) {
    if (!state.player) return;

    if (state.hitStop > 0) {
      state.hitStop = Math.max(0, state.hitStop - dt);
      updateParticles(dt * 0.55);
      draw();
      return;
    }

    if (state.levelClear) {
      state.nextLevelT -= dt;
      updateParticles(dt);
      centerCamera();
      if (state.nextLevelT <= 0) {
        state.level += 1;
        generateArena();
      }
      const aliveEnemies = state.enemies.filter(e => e.alive && !e.falling).length;
      statusEl.textContent = `level:${state.level} hp:${state.player.hp}/${state.player.maxHp} enemies:${aliveEnemies} NEXT LEVEL...`;
      return;
    }

    updateCombatSlots();
    updatePlayer(dt);
    updateCombatSlots();
    for (const e of state.enemies) updateEnemyAI(e, dt);

    moveEntity(state.player, dt);
    for (const e of state.enemies) moveEntity(e, dt);

    const everyone = [state.player, ...state.enemies];
    for (let i = 0; i < everyone.length; i++) {
      for (let j = i + 1; j < everyone.length; j++) {
        separateEntities(everyone[i], everyone[j]);
      }
    }

    updateParticles(dt);
    centerCamera();

    const aliveEnemies = state.enemies.filter(e => e.alive && !e.falling).length;
    if (aliveEnemies === 0 && !state.gameOver) {
      state.levelClear = true;
      state.nextLevelT = 1.35;
    }

    statusEl.textContent = `level:${state.level} hp:${state.player.hp}/${state.player.maxHp} enemies:${aliveEnemies} duel:${state.enemies.filter(e => e.engageSlot && e.alive && !e.falling).length}/${state.maxEngagedEnemies} ${state.gameOver ? 'DEAD — R to restart' : state.levelClear ? 'CLEARED — next level' : ''}`;
  }

  function drawProp(pr) {
    const img = images[pr.sprite];
    if (!img) return;
    const p = iso(pr.x, pr.y);
    const s = pr.scale;
    const w = img.width * s;
    const h = img.height * s;
    const ax = img.width * 0.5;
    const ay = img.height * 0.82;
    ctx.drawImage(img, p.x - ax * s + pr.ox, p.y - ay * s + pr.oy, w, h);
    if (state.debug) {
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function screenBasisFor(entity) {
    const p0 = iso(entity.x, entity.y);
    const p1 = iso(entity.x + entity.facingX, entity.y + entity.facingY);
    const fx = p1.x - p0.x;
    const fy = p1.y - p0.y;
    const fl = Math.hypot(fx, fy) || 1;
    const ux = fx / fl, uy = fy / fl;
    return { fx: ux, fy: uy, px: -uy, py: ux };
  }

  function screenBasisFromDir(dirX, dirY) {
    const p0 = iso(0, 0);
    const p1 = iso(dirX, dirY);
    const fx = p1.x - p0.x;
    const fy = p1.y - p0.y;
    const fl = Math.hypot(fx, fy) || 1;
    const ux = fx / fl, uy = fy / fl;
    return { fx: ux, fy: uy, px: -uy, py: ux };
  }

  function swordPose(entity, p) {
    const idleBasis = screenBasisFor(entity);
    const attack = entity.attack;
    const bodyY = p.y - (entity.falling ? entity.fallT * entity.fallT * 220 : 0);

    function poseFromBasis(basis, forward, lateral, lift, angleOffset, swordLen = 40, guard = 10) {
      const side = basis.fx >= 0 ? 1 : -1;
      const baseAng = Math.atan2(basis.fy, basis.fx);
      return {
        handX: p.x + basis.fx * forward + basis.px * (lateral * side),
        handY: bodyY + basis.fy * forward + basis.py * (lateral * side) + lift,
        angle: baseAng + angleOffset * side,
        swordLen,
        guard,
        side,
      };
    }

    function mixPose(a, b, t) {
      return {
        handX: lerp(a.handX, b.handX, t),
        handY: lerp(a.handY, b.handY, t),
        angle: lerp(a.angle, b.angle, t),
        swordLen: lerp(a.swordLen, b.swordLen, t),
        guard: lerp(a.guard, b.guard, t),
        side: t < 0.5 ? a.side : b.side,
      };
    }

    const idlePose = poseFromBasis(idleBasis, 5.5, 7.0, -15, -0.52, 40, 10);
    const blockPose = poseFromBasis(idleBasis, 7.5, 2.5, -18, -0.16, 44, 11);

    if (entity.block) return blockPose;
    if (!attack) return idlePose;

    const attackBasis = screenBasisFromDir(attack.dirX, attack.dirY);
    const startPose = poseFromBasis(attackBasis, 5.5, 7.0, -15, -0.52, 40, 10);
    const windupPose = poseFromBasis(attackBasis, 1.0, 10.0, -29, -0.92, 46, 11);
    const strikePose = poseFromBasis(attackBasis, 13.0, -5.0, -4, -0.05, 54, 11);
    const recoverPose = poseFromBasis(attackBasis, 7.0, 5.0, -13, -0.34, 42, 10);

    const total = attack.windup + attack.swing + attack.recover;
    const t = clamp(attack.t / total, 0, 1);
    const tWind = attack.windup / total;
    const tSwing = attack.swing / total;

    if (t < tWind) {
      const u = smooth01(t / tWind);
      return mixPose(startPose, windupPose, u);
    }
    if (t < tWind + tSwing) {
      const u = smooth01((t - tWind) / tSwing);
      return mixPose(windupPose, strikePose, u);
    }
    const u = smooth01((t - tWind - tSwing) / Math.max(0.0001, 1 - tWind - tSwing));
    return mixPose(strikePose, recoverPose, u);
  }

  function drawSword(handX, handY, angle, swordLen, guard) {
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(angle);
    ctx.strokeStyle = '#111';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const bladeStartX = 7;
    const tipX = bladeStartX + swordLen;

    // outline blade
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(bladeStartX, 0);
    ctx.lineTo(tipX, 0);
    ctx.stroke();

    // inner blade
    ctx.strokeStyle = '#fdfdfd';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(bladeStartX, 0);
    ctx.lineTo(tipX, 0);
    ctx.stroke();

    // crossguard slightly in front of the hand
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(3, -guard);
    ctx.lineTo(3, guard);
    ctx.stroke();

    // grip under the hand
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(2, 0);
    ctx.stroke();

    // pommel
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(-8.5, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function entityScreen(entity) {
    return iso(entity.x, entity.y, entity.falling ? -entity.fallT * entity.fallT * 220 : 0);
  }

  function drawEntity(entity) {
    if (!entity.alive) return;
    const p = entityScreen(entity);
    const bodyColor = entity.type === 'player' ? '#fdfdfd' : '#d9d9d9';
    const stroke = '#111';
    const scale = entity.type === 'player' ? 1 : 0.96;
    const pose = swordPose(entity, p);

    ctx.save();
    if (!entity.falling) {
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 8, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // body with no arms
    ctx.fillStyle = entity.hurtFlash > 0 ? '#ffdcdc' : bodyColor;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.2;

    // head
    ctx.beginPath();
    ctx.arc(p.x, p.y - 33 * scale, 8 * scale, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // torso
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 25 * scale);
    ctx.lineTo(p.x, p.y - 3 * scale);
    ctx.moveTo(p.x, p.y - 3 * scale);
    ctx.lineTo(p.x - 10 * scale, p.y + 20 * scale);
    ctx.moveTo(p.x, p.y - 3 * scale);
    ctx.lineTo(p.x + 10 * scale, p.y + 20 * scale);
    ctx.stroke();

    drawSword(pose.handX, pose.handY, pose.angle, pose.swordLen, pose.guard);

    // floating hand
    ctx.fillStyle = entity.hurtFlash > 0 ? '#ffdcdc' : bodyColor;
    ctx.beginPath();
    ctx.arc(pose.handX, pose.handY, 5.2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // hp
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < entity.hp; i++) {
      ctx.beginPath();
      ctx.moveTo(p.x - 12 + i * 7, p.y - 52);
      ctx.lineTo(p.x - 8 + i * 7, p.y - 52);
      ctx.stroke();
    }

    if (state.debug) {
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      if (entity.type === 'enemy') {
        ctx.font = '10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${entity.personalityName}${entity.alerted ? '*' : ''}`, p.x, p.y - 62);
      }
    }

    ctx.restore();
  }

  function drawParticle(p) {
    const sp = iso(p.x, p.y, p.z || 0);
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    if (p.type === 'blood') {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.type === 'spark') {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff8c6';
      ctx.shadowColor = '#fff3a0';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, p.r || 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.type === 'sparkLine') {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#fff4a8';
      ctx.shadowColor = '#fff0a0';
      ctx.shadowBlur = 9;
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const dx = Math.cos(p.angle) * p.len * alpha;
      const dy = Math.sin(p.angle) * p.len * alpha;
      ctx.moveTo(sp.x - dx * 0.35, sp.y - dy * 0.35);
      ctx.lineTo(sp.x + dx, sp.y + dy);
      ctx.stroke();
      ctx.restore();
    } else if (p.type === 'dust') {
      ctx.save();
      ctx.globalAlpha = alpha * 0.38;
      ctx.fillStyle = '#d8d8d8';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawSpaceBackground(now = performance.now()) {
    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    const grad = ctx.createRadialGradient(state.viewW * 0.52, state.viewH * 0.38, 80, state.viewW * 0.52, state.viewH * 0.38, Math.max(state.viewW, state.viewH) * 0.82);
    grad.addColorStop(0, '#111727');
    grad.addColorStop(0.45, '#050812');
    grad.addColorStop(1, '#000000');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, state.viewW, state.viewH);

    for (const s of state.stars) {
      const tw = 0.72 + Math.sin(now * 0.0012 + s.tw) * 0.28;
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = '#ffffff';
      const x = (s.x + state.camera.x * s.drift * 0.012) % state.viewW;
      const y = (s.y + state.camera.y * s.drift * 0.012) % state.viewH;
      ctx.beginPath();
      ctx.arc(x < 0 ? x + state.viewW : x, y < 0 ? y + state.viewH : y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.20;
    ctx.strokeStyle = '#8bb3ff';
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const y = (state.viewH * (0.18 + i * 0.16) + state.camera.y * 0.006 * (i + 1)) % state.viewH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(state.viewW, y + Math.sin(now * 0.0002 + i) * 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    drawSpaceBackground();

    ctx.save();
    ctx.translate(state.camera.x, state.camera.y);
    ctx.scale(state.camera.zoom, state.camera.zoom);

    const tiles = Array.from(state.tiles.values()).sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.y - b.y);
    for (const t of tiles) {
      const p = iso(t.x, t.y);
      drawTileImage(images[`tile${t.variant}`] || images.tile1, p.x, p.y);
      if (state.debug) {
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const drawables = [];
    for (const pr of state.props) drawables.push({ depth: (pr.x + pr.y) * 1000 + pr.y * 2, draw: () => drawProp(pr) });
    for (const e of [state.player, ...state.enemies]) drawables.push({ depth: (e.x + e.y) * 1000 + e.y * 2 + 500, draw: () => drawEntity(e) });
    for (const pt of state.particles) drawables.push({ depth: (pt.x + pt.y) * 1000 + pt.y * 2 + 520, draw: () => drawParticle(pt) });
    drawables.sort((a, b) => a.depth - b.depth);
    for (const item of drawables) item.draw();

    ctx.restore();

    if (state.gameOver || state.levelClear) {
      ctx.save();
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.fillStyle = state.gameOver ? 'rgba(0,0,0,0.68)' : 'rgba(0,0,0,0.42)';
      ctx.fillRect(0, 0, state.viewW, state.viewH);
      ctx.fillStyle = '#f3f6ff';
      ctx.textAlign = 'center';
      ctx.font = '700 42px ui-monospace, monospace';
      ctx.fillText(state.gameOver ? 'YOU FELL' : `LEVEL ${state.level} CLEARED`, state.viewW / 2, state.viewH / 2 - 10);
      ctx.font = '16px ui-monospace, monospace';
      ctx.fillText(state.gameOver ? 'Press R to restart' : `Next level in ${Math.max(0, state.nextLevelT).toFixed(1)}s`, state.viewW / 2, state.viewH / 2 + 28);
      ctx.restore();
    }
  }

  function loop(now) {
    let dt = Math.min(0.045, (now - state.last) / 1000);
    state.last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function attachEvents() {
    addEventListener('resize', resize);
    addEventListener('keydown', e => {
      if (['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code)) e.preventDefault();
      state.keys.add(e.code);
      if (e.code === 'KeyR') {
        state.seed = (Math.random() * 1e9) | 0;
        state.level = 1;
        state.player = null;
        generateArena();
      } else if (e.code === 'KeyH') {
        state.debug = !state.debug;
      }
    });
    addEventListener('keyup', e => state.keys.delete(e.code));

    canvas.addEventListener('mousemove', e => {
      state.mouse.x = e.clientX;
      state.mouse.y = e.clientY;
    });
    canvas.addEventListener('mousedown', e => {
      if (e.button === 0) state.mouse.down = true;
      if (e.button === 2) state.mouse.right = true;
    });
    canvas.addEventListener('mouseup', e => {
      if (e.button === 2) state.mouse.right = false;
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const old = state.camera.zoom;
      state.camera.zoom = clamp(state.camera.zoom * (e.deltaY < 0 ? 1.08 : 0.92), 0.72, 1.75);
      if (Math.abs(state.camera.zoom - old) > 1e-4) centerCamera(true);
    }, { passive: false });
  }

  async function init() {
    resize();
    attachEvents();
    await loadAssets();
    generateArena();
    requestAnimationFrame(loop);
  }

  init().catch(err => {
    console.error(err);
    statusEl.textContent = String(err.message || err);
  });
})();
