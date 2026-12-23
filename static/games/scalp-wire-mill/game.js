/* Core physics, drag-merge, wire-drawing die, pluck/transplant, clipper & wig harvest, and incremental economy. */
(function () {
  // ---- Economy & Physics Constants (referenced by economy/game.json) ----
  const SCALP_CX = 0.0;
  const SCALP_CY = -6.2;
  const SCALP_R = 4.5;
  const BASE_HAIR_LEN = 1.35;
  const MAX_TIER = 10;
  const AUTO_SPROUT_INTERVAL_S = 6.5;   // Passive auto-sprout kept slow so idle_ratio <= 0.25
  const TAP_SPROUT_GAIN = 0.55;         // Active scalp tap fills sprout meter rapidly
  const MERGE_LEN_RATIO = 0.92;
  const PLUCK_STRETCH_RATIO = 1.52;
  const DIE_BASE_DRAW_S = 0.42;
  const DIE_CHIP_MULT = 12;
  const CYCLE_TARGETS = [120, 900, 7500, 68000];
  const DIE_TIERS = [
    { name: '황동 다이스',     maxTier: 3, speed: 1.0, cost: 60 },
    { name: '초경합금 다이스', maxTier: 6, speed: 1.35, cost: 420 },
    { name: '다이아 다이스',   maxTier: 9, speed: 1.75, cost: 3400 },
    { name: '초전도 다이스',   maxTier: 10, speed: 2.2, cost: 24000 },
  ];

  const PERK_DEFS = [
    { id: 'startTier', name: '초기 +강 상승', desc: '발모 시작 등급 +1', max: 3 },
    { id: 'secondDie', name: '우상단 제2 인발기', desc: '양쪽 동시 인발 개방', max: 1 },
    { id: 'mergeBoost', name: '연쇄 합체 배율', desc: '합체 길이·칩 +45%', max: 3 },
    { id: 'autoRoller', name: '보조 진동 롤러', desc: '미세 자동 발모 보조', max: 2 },
  ];

  const canvas = document.getElementById('mill-canvas');
  const stageWrap = document.getElementById('stage-wrap');
  const mill3d = new window.Mill3D(canvas);
  const audio = window.MillAudio;
  const TIER_VISUALS = window.TIER_VISUALS;

  let nextHairId = 1;

  const state = {
    started: false,
    cycle: 0,           // 0..3 (1차~4차 제련)
    freePlay: false,
    scrap: 0,
    coils: 0,           // Prestige currency from shaving / wig lift-off
    maxTierReached: 0,
    sproutMeter: 0,
    autoSproutTimer: 0,

    // Upgrades
    poreLv: 1,          // max pores = 4 + poreLv * 2
    pulseLv: 1,         // tap gain & tap scrap mult
    gripLv: 1,          // multi-grab count & radius
    dieLv: 1,           // 1..4

    // Permanent perks
    perks: { startTier: 0, secondDie: 0, mergeBoost: 0, autoRoller: 0 },

    // Interactive state
    clipperMode: false,
    dragging: false,
    grabbedHairs: [],
    mouseWorld: { x: 0, y: 0 },
    dieActive: [false, false],
    wigLifting: false,

    hairs: [],
  };

  function maxPores() {
    return 4 + state.poreLv * 2;
  }

  function gripRadius() {
    return 0.45 + (state.gripLv - 1) * 0.38;
  }

  function gripMaxCount() {
    return 1 + (state.gripLv - 1) * 2;
  }

  function upgCost(type) {
    if (type === 'pore') return Math.floor(18 * Math.pow(1.68, state.poreLv - 1));
    if (type === 'pulse') return Math.floor(24 * Math.pow(1.75, state.pulseLv - 1));
    if (type === 'grip') return Math.floor(35 * Math.pow(2.15, state.gripLv - 1));
    if (type === 'die') {
      if (state.dieLv >= DIE_TIERS.length) return Infinity;
      return DIE_TIERS[state.dieLv - 1].cost;
    }
    return 999999;
  }

  function hairDensityValue(h) {
    const tv = TIER_VISUALS[Math.min(h.tier, MAX_TIER)].val;
    return tv * (h.length / BASE_HAIR_LEN) * 6;
  }

  function totalDensity() {
    let sum = 0;
    for (const h of state.hairs) {
      if (h.rooted) sum += hairDensityValue(h);
    }
    return sum;
  }

  function currentTarget() {
    return CYCLE_TARGETS[Math.min(state.cycle, CYCLE_TARGETS.length - 1)];
  }

  function findFreePoreAngle() {
    const cap = maxPores();
    const minAng = Math.PI * 0.31;
    const maxAng = Math.PI * 0.69;
    const candidates = [];
    for (let i = 0; i < cap; i++) {
      const t = cap === 1 ? 0.5 : i / (cap - 1);
      const ang = minAng + t * (maxAng - minAng);
      const occupied = state.hairs.some((h) => h.rooted && Math.abs(h.poreAngle - ang) < 0.035);
      if (!occupied) candidates.push(ang);
    }
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function spawnHair(ang, tier = state.perks.startTier, length = BASE_HAIR_LEN) {
    const rx = SCALP_CX + Math.cos(ang) * SCALP_R;
    const ry = SCALP_CY + Math.sin(ang) * SCALP_R;
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    const nodes = [];
    const segs = 7;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      nodes.push({
        x: rx + nx * length * f,
        y: ry + ny * length * f,
        z: (Math.random() - 0.5) * 0.22,
        ox: rx + nx * length * f,
        oy: ry + ny * length * f,
      });
    }
    const h = {
      id: nextHairId++,
      poreAngle: ang,
      rooted: true,
      tier: Math.min(tier, MAX_TIER),
      length,
      nodes,
      drawingDieIdx: -1,
      drawProgress: 0,
    };
    state.hairs.push(h);
    if (h.tier > state.maxTierReached) state.maxTierReached = h.tier;
    return h;
  }

  function initStarterHairs() {
    state.hairs = [];
    const count = Math.min(5, maxPores());
    for (let i = 0; i < count; i++) {
      const ang = findFreePoreAngle();
      if (ang !== null) spawnHair(ang, state.perks.startTier, BASE_HAIR_LEN * (0.95 + Math.random() * 0.25));
    }
  }

  function addScrap(amount, x, y, colorHex = 0xf6ce6c) {
    if (amount <= 0) return;
    state.scrap += amount;
    if (x !== undefined) {
      mill3d.spawnParticles(x, y, colorHex, Math.min(10, 3 + Math.floor(Math.log10(amount + 1) * 2)), 3.2);
    }
  }

  function mergeHairs(target, source) {
    if (target.id === source.id) return false;
    const boost = 1 + state.perks.mergeBoost * 0.45;
    if (target.tier === source.tier) {
      target.length += source.length * MERGE_LEN_RATIO * boost;
    } else {
      // Play Diversity: never block different-tier merge; higher tier absorbs lower tier by conversion ratio
      const hi = target.tier > source.tier ? target : source;
      const lo = target.tier > source.tier ? source : target;
      const ratio = Math.max(0.18, TIER_VISUALS[lo.tier].val / TIER_VISUALS[hi.tier].val);
      if (hi !== target) {
        target.tier = hi.tier;
        target.length = hi.length;
      }
      target.length += lo.length * ratio * boost;
    }
    const tip = target.nodes[target.nodes.length - 1];
    const reward = Math.max(1, Math.round(TIER_VISUALS[target.tier].val * 2.5 * boost));
    addScrap(reward, tip.x, tip.y, TIER_VISUALS[target.tier].color);
    audio.play(target.tier >= 3 ? 'sfx_merge_metal' : 'sfx_merge_soft', 0.92 + Math.random() * 0.16);

    const idx = state.hairs.indexOf(source);
    if (idx !== -1) state.hairs.splice(idx, 1);
    return true;
  }

  function completeDieDraw(h, dieIdx) {
    const die = mill3d.dies[dieIdx];
    const m = die.mouthWorld;
    if (!h.rooted) {
      // Plucked hair fed into die -> shredded completely into scrap chips!
      const shredVal = Math.max(4, Math.round(TIER_VISUALS[h.tier].val * (h.length / BASE_HAIR_LEN) * 6));
      addScrap(shredVal, m.x, m.y, 0xff9b42);
      audio.play('sfx_die_draw', 1.15);
      const idx = state.hairs.indexOf(h);
      if (idx !== -1) state.hairs.splice(idx, 1);
      return;
    }

    // Rooted long hair -> compressed into +1 tier shorter dense wire + big chip burst!
    const nextTier = Math.min(MAX_TIER, h.tier + 1);
    const boost = 1 + state.perks.mergeBoost * 0.45;
    const chipReward = Math.round(TIER_VISUALS[nextTier].val * DIE_CHIP_MULT * boost);
    h.tier = nextTier;
    h.length = BASE_HAIR_LEN * 1.05;
    h.drawingDieIdx = -1;
    h.drawProgress = 0;
    if (h.tier > state.maxTierReached) state.maxTierReached = h.tier;

    // Snap nodes back near pore with energetic rebound
    const rx = SCALP_CX + Math.cos(h.poreAngle) * SCALP_R;
    const ry = SCALP_CY + Math.sin(h.poreAngle) * SCALP_R;
    for (let i = 0; i < h.nodes.length; i++) {
      const f = i / (h.nodes.length - 1);
      h.nodes[i].x = rx + Math.cos(h.poreAngle) * h.length * f;
      h.nodes[i].y = ry + Math.sin(h.poreAngle) * h.length * f;
      h.nodes[i].ox = h.nodes[i].x;
      h.nodes[i].oy = h.nodes[i].y;
    }

    addScrap(chipReward, m.x, m.y, TIER_VISUALS[nextTier].color);
    mill3d.spawnParticles(m.x, m.y, 0xf6ce6c, 12, 4.5);
    audio.play('sfx_die_draw', 0.9 + nextTier * 0.04);

    checkFinale();
  }

  function checkFinale() {
    if (!state.freePlay && state.maxTierReached >= MAX_TIER && totalDensity() >= currentTarget()) {
      audio.play('sfx_finale', 1.0, 1.0);
      document.getElementById('finale-modal').classList.remove('hidden');
    }
  }

  function openHarvestModal(methodLabel) {
    state.coils += 1 + state.cycle;
    state.clipperMode = false;
    canvas.classList.remove('clipper-mode');
    document.getElementById('harvest-title').textContent = `${state.cycle + 1}차 제련 정산 (${methodLabel})`;
    document.getElementById('harvest-summary').textContent = `보유 선재 코일: ${state.coils}개 · 영구 개조 선택`;
    renderPerks();
    document.getElementById('harvest-modal').classList.remove('hidden');
  }

  function renderPerks() {
    const grid = document.getElementById('perk-grid');
    grid.innerHTML = '';
    for (const p of PERK_DEFS) {
      const lv = state.perks[p.id];
      const cost = lv + 1;
      const btn = document.createElement('button');
      btn.className = 'perk-card';
      btn.disabled = lv >= p.max || state.coils < cost;
      btn.innerHTML = `<strong>${p.name} (${lv}/${p.max})</strong><span>${p.desc} · ${lv >= p.max ? '최대' : cost + ' 코일'}</span>`;
      btn.onclick = () => {
        if (lv >= p.max || state.coils < cost) return;
        state.coils -= cost;
        state.perks[p.id]++;
        if (p.id === 'secondDie') mill3d.setSecondDieUnlocked(true);
        audio.play('sfx_upgrade', 1.1);
        document.getElementById('harvest-summary').textContent = `보유 선재 코일: ${state.coils}개 · 영구 개조 선택`;
        renderPerks();
      };
      grid.appendChild(btn);
    }
  }

  function startNextCycle() {
    document.getElementById('harvest-modal').classList.add('hidden');
    state.cycle = Math.min(CYCLE_TARGETS.length - 1, state.cycle + 1);
    state.scrap = 0;
    state.poreLv = 1;
    state.pulseLv = 1;
    state.gripLv = 1;
    mill3d.wigLiftOffset = 0;
    state.wigLifting = false;
    initStarterHairs();
    updateHUD();
  }

  function triggerWigLiftHarvest() {
    if (totalDensity() < currentTarget() || state.wigLifting) return;
    state.wigLifting = true;
    audio.play('sfx_wig_pop', 1.0, 1.0);
    mill3d.spawnParticles(0, -1.6, 0x4ce8f6, 18, 5.0);
    let elapsed = 0;
    const anim = setInterval(() => {
      elapsed += 0.03;
      mill3d.wigLiftOffset = elapsed * 14.0;
      if (elapsed >= 0.42) {
        clearInterval(anim);
        state.hairs = [];
        mill3d.wigLiftOffset = 0;
        state.wigLifting = false;
        openHarvestModal('금속 가발 탈착');
      }
    }, 30);
  }

  // ---- Input Handling ----
  function isInsideScalp(wx, wy) {
    const dx = wx - SCALP_CX;
    const dy = wy - SCALP_CY;
    return Math.hypot(dx, dy) <= SCALP_R + 0.15;
  }

  function findHairsNear(wx, wy, rad, limit) {
    const hits = [];
    for (const h of state.hairs) {
      if (h.drawingDieIdx !== -1) continue;
      let bestD = Infinity;
      for (let i = 1; i < h.nodes.length; i++) {
        const d = Math.hypot(h.nodes[i].x - wx, h.nodes[i].y - wy);
        if (d < bestD) bestD = d;
      }
      if (bestD <= rad) hits.push({ h, d: bestD });
    }
    hits.sort((a, b) => a.d - b.d);
    return hits.slice(0, limit).map((x) => x.h);
  }

  function applyClipperAt(wx, wy) {
    const hit = findHairsNear(wx, wy, 0.72, 6);
    if (!hit.length) return;
    audio.play('sfx_clipper', 0.95 + Math.random() * 0.14, 0.85);
    const wasReady = totalDensity() >= currentTarget();
    for (const h of hit) {
      const tip = h.nodes[h.nodes.length - 1];
      const cutVal = Math.max(2, Math.round(TIER_VISUALS[h.tier].val * (h.length / BASE_HAIR_LEN) * 4));
      addScrap(cutVal, tip.x, tip.y, TIER_VISUALS[h.tier].color);
      const idx = state.hairs.indexOf(h);
      if (idx !== -1) state.hairs.splice(idx, 1);
    }
    if (wasReady && state.hairs.length <= 1) {
      openHarvestModal('바리깡 삭발');
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.started) return;
    audio.unlock();
    const w = mill3d.screenToWorld(e.clientX, e.clientY);
    state.mouseWorld = w;

    if (state.clipperMode) {
      state.dragging = true;
      applyClipperAt(w.x, w.y);
      return;
    }

    const picked = findHairsNear(w.x, w.y, gripRadius(), gripMaxCount());
    if (picked.length > 0) {
      state.dragging = true;
      state.grabbedHairs = picked;
      canvas.classList.add('dragging');
      return;
    }

    // Clicking the scalp dome directly -> Active Clicker Tap!
    if (isInsideScalp(w.x, w.y)) {
      mill3d.triggerScalpSquish(0.08);
      audio.play('sfx_tap', 0.92 + Math.random() * 0.16);

      // Shake existing hairs for active scrap drop
      let tapScrap = 0;
      for (const h of state.hairs) {
        if (!h.rooted) continue;
        const tip = h.nodes[h.nodes.length - 1];
        tip.x += (Math.random() - 0.5) * 0.35;
        tip.y += 0.18;
        tapScrap += Math.max(1, Math.round(TIER_VISUALS[h.tier].val * 0.55 * (1 + (state.pulseLv - 1) * 0.45)));
      }
      if (tapScrap > 0) addScrap(tapScrap, w.x, w.y + 0.3, 0xf6ce6c);

      // Fill sprout meter -> spawn new hair
      state.sproutMeter += TAP_SPROUT_GAIN * (1 + (state.pulseLv - 1) * 0.35);
      while (state.sproutMeter >= 1.0) {
        const ang = findFreePoreAngle();
        if (ang === null) {
          state.sproutMeter = 0;
          break;
        }
        state.sproutMeter -= 1.0;
        const nh = spawnHair(ang, state.perks.startTier, BASE_HAIR_LEN);
        const root = nh.nodes[0];
        mill3d.spawnParticles(root.x, root.y + 0.2, 0xf0bfa0, 4, 2.0);
        audio.play('sfx_sprout', 0.95 + Math.random() * 0.18);
      }
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!state.started) return;
    const w = mill3d.screenToWorld(e.clientX, e.clientY);
    state.mouseWorld = w;

    if (state.clipperMode && state.dragging) {
      applyClipperAt(w.x, w.y);
      return;
    }

    if (state.dragging && state.grabbedHairs.length > 0) {
      // Check if dragged hair tips touch a wire-drawing die mouth!
      for (let i = state.grabbedHairs.length - 1; i >= 0; i--) {
        const h = state.grabbedHairs[i];
        if (h.drawingDieIdx !== -1) continue;
        const tip = h.nodes[h.nodes.length - 1];
        for (let dIdx = 0; dIdx < mill3d.dies.length; dIdx++) {
          const die = mill3d.dies[dIdx];
          if (!die.group.visible) continue;
          if (Math.hypot(tip.x - die.mouthWorld.x, tip.y - die.mouthWorld.y) < 0.95) {
            h.drawingDieIdx = dIdx;
            h.drawProgress = 0;
            audio.play('sfx_die_latch', 0.95 + h.tier * 0.03);
            state.grabbedHairs.splice(i, 1);
            break;
          }
        }
      }
    }
  });

  window.addEventListener('pointerup', () => {
    if (!state.dragging) return;
    state.dragging = false;
    canvas.classList.remove('dragging');
    if (state.clipperMode) return;

    // On release: merge grabbed hairs with nearby hairs, or transplant plucked hair to free pore
    const grabbed = [...state.grabbedHairs];
    state.grabbedHairs = [];

    for (const h of grabbed) {
      if (!state.hairs.includes(h) || h.drawingDieIdx !== -1) continue;
      const tip = h.nodes[h.nodes.length - 1];

      // Check merge target near tip
      let target = null;
      let bestD = 0.95;
      for (const other of state.hairs) {
        if (other.id === h.id || other.drawingDieIdx !== -1) continue;
        const otip = other.nodes[other.nodes.length - 1];
        const d = Math.hypot(tip.x - otip.x, tip.y - otip.y);
        if (d < bestD) {
          bestD = d;
          target = other;
        }
      }
      if (target) {
        mergeHairs(target, h);
        continue;
      }

      // If plucked hair dropped on scalp -> transplant into nearest free pore!
      if (!h.rooted && isInsideScalp(tip.x, tip.y)) {
        const ang = findFreePoreAngle();
        if (ang !== null) {
          h.poreAngle = ang;
          h.rooted = true;
          audio.play('sfx_sprout', 0.85);
        }
      }
    }
  });

  // ---- Physics Update Loop ----
  function stepPhysics(dt) {
    state.dieActive[0] = false;
    state.dieActive[1] = false;

    // Passive slow auto-sprout (kept well below 25% of active play)
    const autoInterval = AUTO_SPROUT_INTERVAL_S / (1 + state.perks.autoRoller * 0.35);
    state.autoSproutTimer += dt;
    if (state.autoSproutTimer >= autoInterval) {
      state.autoSproutTimer = 0;
      const ang = findFreePoreAngle();
      if (ang !== null) spawnHair(ang, state.perks.startTier, BASE_HAIR_LEN);
    }

    const dieSpec = DIE_TIERS[Math.min(state.dieLv - 1, DIE_TIERS.length - 1)];

    for (let idx = state.hairs.length - 1; idx >= 0; idx--) {
      const h = state.hairs[idx];
      const vis = TIER_VISUALS[Math.min(h.tier, MAX_TIER)];
      const segLen = h.length / (h.nodes.length - 1);

      // Handle wire-drawing die suction
      if (h.drawingDieIdx !== -1) {
        const dIdx = h.drawingDieIdx;
        state.dieActive[dIdx] = true;
        const m = mill3d.dies[dIdx].mouthWorld;
        const tip = h.nodes[h.nodes.length - 1];
        tip.x += (m.x - tip.x) * Math.min(1, dt * 18);
        tip.y += (m.y - tip.y) * Math.min(1, dt * 18);

        // Hardness resistance physics: if hair tier exceeds die maxTier, sparks fly and drawing slows dramatically!
        const overHard = h.tier > dieSpec.maxTier;
        const speedMul = overHard ? 0.22 : dieSpec.speed;
        h.drawProgress += (dt / DIE_BASE_DRAW_S) * speedMul;

        if (overHard && Math.random() < dt * 14) {
          mill3d.spawnParticles(m.x, m.y, 0xff5a2a, 2, 4.2);
          audio.play('sfx_die_spark', 0.9 + Math.random() * 0.25, 0.6);
        } else if (Math.random() < dt * 12) {
          mill3d.spawnParticles(m.x, m.y, vis.color, 1, 2.8);
        }

        if (h.drawProgress >= 1.0) {
          completeDieDraw(h, dIdx);
          continue;
        }
      }

      // Verlet integration
      const isGrabbed = state.grabbedHairs.includes(h);
      const rx = SCALP_CX + Math.cos(h.poreAngle) * SCALP_R;
      const ry = SCALP_CY + Math.sin(h.poreAngle) * SCALP_R;

      for (let i = 0; i < h.nodes.length; i++) {
        const n = h.nodes[i];
        if (i === 0 && h.rooted) {
          n.x = rx;
          n.y = ry;
          continue;
        }
        const vx = (n.x - n.ox) * 0.86;
        const vy = (n.y - n.oy) * 0.86;
        n.ox = n.x;
        n.oy = n.y;
        // Stiffer higher-tier metal wires stand upright more firmly
        const upForce = h.rooted ? (0.4 + vis.stiff * 3.8) : -4.2;
        n.x += vx + Math.cos(h.poreAngle) * upForce * dt * dt * 12;
        n.y += vy + (Math.sin(h.poreAngle) * upForce - 1.4) * dt * dt * 12;
      }

      // Apply mouse pull to grabbed hair tip
      if (isGrabbed) {
        const tip = h.nodes[h.nodes.length - 1];
        tip.x += (state.mouseWorld.x - tip.x) * Math.min(1, dt * 22);
        tip.y += (state.mouseWorld.y - tip.y) * Math.min(1, dt * 22);

        // Check tension limit -> PLUCK! (Play Diversity: no fake block)
        if (h.rooted) {
          const distFromRoot = Math.hypot(tip.x - rx, tip.y - ry);
          if (distFromRoot > h.length * PLUCK_STRETCH_RATIO + 0.45) {
            h.rooted = false;
            mill3d.triggerScalpSquish(0.06);
            mill3d.spawnParticles(rx, ry + 0.1, 0xf0bfa0, 6, 3.0);
            audio.play('sfx_pluck', 0.92 + Math.random() * 0.16);
          }
        }
      }

      // Distance constraints (4 iterations)
      for (let iter = 0; iter < 4; iter++) {
        if (h.rooted) {
          h.nodes[0].x = rx;
          h.nodes[0].y = ry;
        }
        for (let i = 0; i < h.nodes.length - 1; i++) {
          const a = h.nodes[i];
          const b = h.nodes[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.0001;
          const diff = (d - segLen) / d;
          if (i === 0 && h.rooted) {
            b.x -= dx * diff;
            b.y -= dy * diff;
          } else {
            a.x += dx * diff * 0.5;
            a.y += dy * diff * 0.5;
            b.x -= dx * diff * 0.5;
            b.y -= dy * diff * 0.5;
          }
        }
      }
    }
  }

  // ---- HUD & Buttons ----
  function updateHUD() {
    const dens = Math.floor(totalDensity());
    const target = currentTarget();
    const pct = Math.min(100, (dens / target) * 100);

    document.getElementById('hud-cycle').textContent = `${state.cycle + 1}차 제련`;
    document.getElementById('hud-scrap').textContent = `${Math.floor(state.scrap).toLocaleString()} 칩`;
    document.getElementById('hud-max-tier').textContent = `최고 +${state.maxTierReached}강 ${TIER_VISUALS[state.maxTierReached].name}`;
    document.getElementById('density-fill').style.width = `${pct.toFixed(1)}%`;
    document.getElementById('density-fill').classList.toggle('ready', pct >= 100);
    document.getElementById('density-label').textContent = `밀도 ${dens.toLocaleString()} / ${target.toLocaleString()}`;

    // Upgrade buttons
    const upgs = ['pore', 'pulse', 'grip', 'die'];
    for (const u of upgs) {
      const btn = document.getElementById(`upg-${u}`);
      const c = upgCost(u);
      btn.disabled = state.scrap < c || !isFinite(c);
      document.getElementById(`cost-${u}`).textContent = isFinite(c) ? `${c.toLocaleString()} 칩` : '최대';
    }
    document.getElementById('sub-pore').textContent = `Lv.${state.poreLv} · ${maxPores()}공`;
    document.getElementById('sub-pulse').textContent = `Lv.${state.pulseLv} · ×${(1 + (state.pulseLv - 1) * 0.45).toFixed(1)}`;
    document.getElementById('sub-grip').textContent = `Lv.${state.gripLv} · ${gripMaxCount()}가닥`;

    const curDie = DIE_TIERS[Math.min(state.dieLv - 1, DIE_TIERS.length - 1)];
    document.querySelector('#upg-die .upg-name').textContent = curDie.name;
    document.getElementById('sub-die').textContent = `한계 +${curDie.maxTier}강`;

    // Clipper & Wig buttons
    const clipBtn = document.getElementById('btn-clipper');
    clipBtn.classList.toggle('active-tool', state.clipperMode);
    document.getElementById('sub-clipper').textContent = state.clipperMode ? '가동 중' : '대기';

    const wigBtn = document.getElementById('btn-wig');
    const wigReady = dens >= target;
    wigBtn.disabled = !wigReady;
    wigBtn.classList.toggle('wig-ready', wigReady);
    document.getElementById('sub-wig').textContent = wigReady ? '탈착 가능' : '밀도 미달';
  }

  document.querySelectorAll('.upg-btn[data-upg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const u = btn.dataset.upg;
      const c = upgCost(u);
      if (state.scrap < c || !isFinite(c)) return;
      state.scrap -= c;
      if (u === 'pore') state.poreLv++;
      if (u === 'pulse') state.pulseLv++;
      if (u === 'grip') state.gripLv++;
      if (u === 'die') {
        state.dieLv++;
        mill3d.setDieMaterial(state.dieLv);
      }
      audio.play('sfx_upgrade', 0.95 + Math.random() * 0.12);
      updateHUD();
    });
  });

  document.getElementById('btn-clipper').addEventListener('click', () => {
    state.clipperMode = !state.clipperMode;
    canvas.classList.toggle('clipper-mode', state.clipperMode);
    audio.play('sfx_die_latch', state.clipperMode ? 1.15 : 0.85);
    updateHUD();
  });

  document.getElementById('btn-wig').addEventListener('click', () => {
    triggerWigLiftHarvest();
  });

  document.getElementById('btn-next-cycle').addEventListener('click', startNextCycle);

  document.getElementById('btn-continue-free').addEventListener('click', () => {
    state.freePlay = true;
    document.getElementById('finale-modal').classList.add('hidden');
  });

  document.getElementById('btn-replay').addEventListener('click', () => {
    resetAll();
  });

  document.getElementById('btn-sound').addEventListener('click', () => {
    const on = audio.toggle();
    document.getElementById('ico-sound-img').src = on ? 'assets/ui/ico_sound.png' : 'assets/ui/ico_sound_off.png';
    document.getElementById('btn-sound').setAttribute('aria-pressed', String(on));
  });

  function resetAll() {
    document.getElementById('harvest-modal').classList.add('hidden');
    document.getElementById('finale-modal').classList.add('hidden');
    state.cycle = 0;
    state.freePlay = false;
    state.scrap = 0;
    state.coils = 0;
    state.maxTierReached = 0;
    state.poreLv = 1;
    state.pulseLv = 1;
    state.gripLv = 1;
    state.dieLv = 1;
    state.perks = { startTier: 0, secondDie: 0, mergeBoost: 0, autoRoller: 0 };
    state.clipperMode = false;
    canvas.classList.remove('clipper-mode');
    mill3d.setDieMaterial(1);
    mill3d.setSecondDieUnlocked(false);
    initStarterHairs();
    updateHUD();
  }

  document.getElementById('btn-reset').addEventListener('click', resetAll);

  document.getElementById('btn-start').addEventListener('click', () => {
    state.started = true;
    audio.unlock();
    document.getElementById('start-overlay').classList.add('hidden');
    audio.play('sfx_upgrade', 1.0);
  });

  // Uniform 960x600 stage scaling
  function fitStage() {
    const scale = Math.min(window.innerWidth / 960, window.innerHeight / 600);
    stageWrap.style.transform = `scale(${scale})`;
  }
  window.addEventListener('resize', fitStage);
  fitStage();

  // Main animation loop
  initStarterHairs();
  updateHUD();

  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (state.started) {
      stepPhysics(dt);
      updateHUD();
    }
    mill3d.updateAndRender(dt, state.hairs, {
      dieActive: state.dieActive,
      clipperMode: state.clipperMode,
      dragging: state.dragging,
      gripRadius: gripRadius(),
      mouseWorld: state.mouseWorld,
    });
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
