(() => {
  'use strict';

  const STAGE_W = 960;
  const STAGE_H = 600;
  const CW = 744;
  const CH = 544;
  const CX = CW / 2;
  const ANVIL_Y = 446;
  const ANVIL_W = 280;
  const RAM_MIN_Y = 128;
  const BOWLING_BRACE_SLOW = 0.34;
  const FINALE_DURATION_S = 3.0;
  const RAM_MAX_Y = ANVIL_Y - 5;
  const RAM_W = 232;

  // DOM 요소
  const stageEl = document.getElementById('press-stage');
  const simCanvas = document.getElementById('sim-canvas');
  let press3d = null;
  const gaugeCanvas = document.getElementById('gauge-canvas');
  const gCtx = gaugeCanvas.getContext('2d');

  const stageProgressEl = document.getElementById('stage-progress');
  const crushedCountEl = document.getElementById('crushed-count');
  const teleSquishEl = document.getElementById('tele-squish');
  const teleStateEl = document.getElementById('tele-state');
  const hudSpecNameEl = document.getElementById('hud-spec-name');
  const hudSpecTagEl = document.getElementById('hud-spec-tag');
  const btnNextSpecEl = document.getElementById('btn-next-spec');
  const verdictEl = document.getElementById('verdict-stamp');
  const verdictTextEl = document.getElementById('verdict-text');
  const leverTrackEl = document.getElementById('lever-track');
  const leverKnobEl = document.getElementById('lever-knob');
  const startOverlayEl = document.getElementById('start-overlay');
  const btnStartEl = document.getElementById('btn-start');
  const btnSoundEl = document.getElementById('btn-sound');
  const btnResetEl = document.getElementById('btn-reset');
  const btnCleanEl = document.getElementById('btn-clean');
  const btnPressHoldEl = document.getElementById('btn-hold-press');
  const btnRetractHoldEl = document.getElementById('btn-hold-retract');
  const modeNormalEl = document.getElementById('mode-normal');
  const modeTurboEl = document.getElementById('mode-turbo');

  // 3D WebGL 렌더러 초기화 (Three.js — 무망점·무디더링 실시간 3D)
  const imgCache = {};
  function loadImage(src) {
    if (imgCache[src]) return imgCache[src];
    const im = new Image();
    im.src = src;
    imgCache[src] = im;
    return im;
  }

  let residueDirty = true;
  const bgWorkshopImg = null;
  const pressRamImg = null;
  const pressAnvilImg = null;

  // 모루 잔해 누적 오프스크린 캔버스 (3D 모루 윗면 데칼 투영용)
  const residueCanvas = document.createElement('canvas');
  residueCanvas.width = CW;
  residueCanvas.height = CH;
  const rCtx = residueCanvas.getContext('2d');
  press3d = new window.Press3DRenderer(simCanvas, residueCanvas);

  // 게임 상태
  let started = false;
  let currentSpecIdx = 0;
  let crushedSet = new Set();
  let finalePlayed = false;
  let finaleTimer = 0;
  let finaleElapsed = 0;
  let finaleWaveIdx = 0;
  let finaleAudio = null;
  let pumpCap = 250; // 80T or 250T
  let ramY = RAM_MIN_Y + 12;
  let ramVel = 0;
  let leverVal = 0; // -1(올림) .. 0(홀드) .. +1(누름)
  let dragLever = false;
  let dragRam = false;
  let dragRamStartY = 0;
  let dragRamAnchorY = 0;
  let keyPressDown = false;
  let keyRetractUp = false;
  let btnPressDown = false;
  let btnRetractUp = false;

  let currentTons = 0;
  let displayTons = 0;
  let peakTons = 0;
  let hitStop = 0;
  let shakeMag = 0;
  let flashAlpha = 0;
  let wiperAnim = 0;
  let lastTime = performance.now();

  let particles = [];
  let shards = [];
  let glassDrops = [];
  let objState = null;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);

  // ---------------- 창 크기 대응 960x600 스케일링 ----------------
  function fitStage() {
    const sw = window.innerWidth;
    const sh = window.innerHeight;
    const scale = Math.min(sw / STAGE_W, sh / STAGE_H);
    stageEl.style.transform = `scale(${scale})`;

    const dpr = Math.min(2, (window.devicePixelRatio || 1) * Math.max(1, scale));
    if (press3d) {
      press3d.resize(CW, CH, dpr);
    }
  }
  window.addEventListener('resize', fitStage);
  fitStage();

  // ---------------- 시편 상태 초기화 ----------------
  function createSpecimenState(spec) {
    const state = {
      spec,
      curHeight: spec.restHeight,
      plasticRestH: spec.restHeight,
      velH: 0,
      wobble: 0,
      wobbleVel: 0,
      squish: 0,
      maxSquish: 0,
      broken: false,
      ruptured: false,
      shattered: false,
      snapped: false,
      buckleLevel: 0,
      fizzed: false,
      paperTorn: false,
      extrusions: [],
      cracks: [],
      lastCrackTons: 19,
      bubbles: [],
      verdictShown: false,
      reboundNotified: false,
      residueStamped: false,
      dropAnim: 1.0,
      pokePhase: 0,
      waxNextEmit: 0.16,
      lastWetSquish: 0.08
    };

    if (spec.id === 'crayon') {
      const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7'];
      for (let i = 0; i < 14; i++) {
        const side = i < 7 ? -1 : 1;
        const slot = i % 7;
        state.extrusions.push({
          side,
          color: colors[slot],
          len: 0,
          pts: [],
          angle: rand(-0.22, 0.25),
          curl: rand(-0.18, 0.24),
          width: rand(4.5, 6.2),
          yOffset: (slot - 3) * 0.11
        });
      }
    } else if (spec.id === 'slime') {
      for (let i = 0; i < 9; i++) {
        state.bubbles.push({
          rx: rand(-0.55, 0.55),
          ry: rand(0.18, 0.78),
          r: rand(4, 8),
          popped: false,
          popAt: rand(0.22, 0.78)
        });
      }
    }
    return state;
  }

  function buildProgressDots() {
    stageProgressEl.innerHTML = '';
    window.SPECIMENS.forEach((spec, idx) => {
      const dot = document.createElement('span');
      dot.className = 'prog-dot';
      dot.dataset.idx = String(idx);
      stageProgressEl.appendChild(dot);
    });
  }

  function selectSpecimen(idx) {
    currentSpecIdx = clamp(idx, 0, window.SPECIMENS.length - 1);
    const spec = window.SPECIMENS[currentSpecIdx];
    objState = createSpecimenState(spec);

    const safeRamTop = ANVIL_Y - spec.restHeight - 24;
    if (ramY > safeRamTop) {
      ramY = Math.max(RAM_MIN_Y + 8, safeRamTop);
    }
    ramVel = 0;
    currentTons = 0;
    peakTons = 0;
    updateSpecimenUI();
    hideVerdict();
    if (started) window.pressAudio.playPlace();
  }

  function updateSpecimenUI() {
    const spec = objState.spec;
    const total = window.SPECIMENS.length;
    hudSpecNameEl.textContent = `${currentSpecIdx + 1}/${total} ${spec.name}`;
    hudSpecTagEl.textContent = spec.tag;
    crushedCountEl.textContent = String(crushedSet.size);

    stageProgressEl.querySelectorAll('.prog-dot').forEach((el, i) => {
      el.classList.toggle('current', i === currentSpecIdx);
      el.classList.toggle('done', crushedSet.has(window.SPECIMENS[i].id));
    });

    const clearedCurrent = crushedSet.has(spec.id);
    const allCleared = crushedSet.size === total;
    if (clearedCurrent) {
      btnNextSpecEl.classList.remove('hidden');
      if (currentSpecIdx < total - 1) {
        btnNextSpecEl.textContent = `다음 시편 (${currentSpecIdx + 2}/${total})`;
      } else if (allCleared) {
        btnNextSpecEl.textContent = '초기 시편 복귀';
      }
    } else {
      btnNextSpecEl.classList.add('hidden');
    }
  }

  function markCrushed(id) {
    const wasNew = !crushedSet.has(id);
    if (wasNew) {
      crushedSet.add(id);
    }
    updateSpecimenUI();
    if (wasNew && crushedSet.size === window.SPECIMENS.length) {
      hudSpecTagEl.textContent = '전 시편 시험 종결';
      if (!finalePlayed) triggerFinale();
    }
  }

  function spawnFinaleBurst(wave) {
    const palette = ['#f59e0b', '#ef4444', '#0ea5e9', '#22c55e', '#fef3c7'];
    particles.push({
      type: 'ring',
      x: CX,
      y: ANVIL_Y - 62,
      r: 14,
      maxR: 250 + wave * 35,
      color: palette[wave % palette.length],
      life: 0.9,
      maxLife: 0.9
    });
    [-1, 1].forEach(side => {
      const originX = CX + side * 134;
      const originY = ANVIL_Y - 12;
      for (let i = 0; i < 16; i++) {
        const ang = (side < 0 ? -Math.PI * 0.68 : -Math.PI * 0.32) + rand(-0.42, 0.42);
        const spd = rand(180, 420);
        particles.push({
          type: 'confetti',
          x: originX + rand(-6, 6),
          y: originY + rand(-10, 4),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          w: rand(7, 13),
          h: rand(4, 7),
          rot: rand(0, Math.PI * 2),
          vr: rand(-11, 11),
          r: 4,
          color: palette[Math.floor(rand(0, palette.length))],
          life: rand(1.6, 2.5),
          maxLife: 2.5,
          gravity: 430
        });
      }
    });
  }

  function triggerFinale() {
    finalePlayed = true;
    finaleTimer = FINALE_DURATION_S;
    finaleElapsed = 0;
    finaleWaveIdx = 1;
    const stageEl = document.getElementById('press-stage');
    if (stageEl) stageEl.classList.add('mastered');
    finaleAudio = window.pressAudio.playFinale();
    spawnFinaleBurst(0);
  }

  function skipFinale() {
    if (finaleTimer <= 0) return;
    finaleTimer = 0;
    if (finaleAudio && window.pressAudio.ctx) {
      finaleAudio.gain.gain.setTargetAtTime(0, window.pressAudio.ctx.currentTime, 0.04);
      finaleAudio = null;
    }
  }

  function showVerdict(text, tone = '') {
    verdictTextEl.textContent = text;
    verdictEl.className = 'visible' + (tone ? ' ' + tone : '');
  }

  function hideVerdict() {
    verdictTextEl.textContent = '';
    verdictEl.className = '';
  }

  // ---------------- 잔해/유리/파편 생성 헬퍼 ----------------
  function spawnBurstParticles(x, y, count, color, opts = {}) {
    const speedLo = opts.speedLo || 80;
    const speedHi = opts.speedHi || 340;
    const rLo = opts.rLo || 2.5;
    const rHi = opts.rHi || 6.5;
    const gravity = opts.gravity != null ? opts.gravity : 520;
    const life = opts.life || 0.75;
    const spread = opts.spread || Math.PI * 2;
    const baseAngle = opts.baseAngle != null ? opts.baseAngle : -Math.PI / 2;

    for (let i = 0; i < count; i++) {
      const ang = baseAngle + rand(-spread / 2, spread / 2);
      const spd = rand(speedLo, speedHi);
      particles.push({
        type: opts.type || 'drop',
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: rand(rLo, rHi),
        color,
        alpha: 1,
        life: rand(life * 0.65, life * 1.25),
        maxLife: life,
        gravity
      });
    }
  }

  function spawnShockRing(x, y, color, maxR = 130) {
    particles.push({
      type: 'ring',
      x, y,
      r: 12,
      maxR,
      color,
      life: 0.34,
      maxLife: 0.34
    });
  }

  function spawnShards(x, y, count, palette, opts = {}) {
    for (let i = 0; i < count; i++) {
      const ang = rand(-Math.PI * 0.96, -Math.PI * 0.04);
      const spd = rand(opts.speedLo || 140, opts.speedHi || 520);
      const size = rand(opts.sizeLo || 5, opts.sizeHi || 15);
      const verts = [];
      const nVerts = opts.nVerts || (Math.random() < 0.5 ? 3 : 4);
      for (let v = 0; v < nVerts; v++) {
        const va = (v / nVerts) * Math.PI * 2 + rand(-0.3, 0.3);
        const vr = size * rand(0.55, 1.05);
        verts.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
      }
      shards.push({
        x: x + rand(-24, 24),
        y: y + rand(-18, 6),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - rand(40, 140),
        rot: rand(0, Math.PI * 2),
        omega: rand(-14, 14),
        color: palette[i % palette.length],
        shine: opts.shine || false,
        verts,
        size,
        settled: false
      });
    }
    if (shards.length > 150) shards = shards.slice(-150);
  }

  function splatGlass(count, color, sizeLo = 7, sizeHi = 20) {
    for (let i = 0; i < count; i++) {
      glassDrops.push({
        x: rand(65, CW - 65),
        y: rand(120, ANVIL_Y - 35),
        r: rand(sizeLo, sizeHi),
        vy: rand(6, 22),
        color,
        alpha: rand(0.65, 0.92),
        tail: 0
      });
    }
    if (glassDrops.length > 48) glassDrops = glassDrops.slice(-48);
  }

  function stampResidue(drawFn) {
    rCtx.save();
    drawFn(rCtx);
    rCtx.restore();
    residueDirty = true;
  }

  function stampSplatResidue(color, spreadW, height = 8) {
    stampResidue(rc => {
      const grad = rc.createRadialGradient(CX, ANVIL_Y - 1, 6, CX, ANVIL_Y - 1, spreadW);
      grad.addColorStop(0, color);
      grad.addColorStop(0.75, color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      rc.fillStyle = grad;
      rc.beginPath();
      rc.ellipse(CX + rand(-10, 10), ANVIL_Y - 1, spreadW, height, 0, 0, Math.PI * 2);
      rc.fill();
    });
  }

  // ---------------- 물성별 저항(톤수) 계산 ----------------
  function computeResistance(st) {
    const s = st.squish;
    if (s <= 0.002) return 0;

    switch (st.spec.id) {
      case 'duck':
        if (st.ruptured) return 2 + s * 14;
        return 3.5 + Math.pow(s, 1.75) * 62;
      case 'can':
        if (s < 0.14) return 4 + (s / 0.14) * 20;
        if (s < 0.36) return 11 + Math.sin(s * 34) * 3.5 + s * 22;
        return 6 + Math.pow(s, 2.2) * 32;
      case 'crayon':
        if (s < 0.16) return 5 + (s / 0.16) * 14;
        return 14 + Math.pow(s, 1.4) * 28;
      case 'slime':
        return 2.2 + Math.pow(s, 1.35) * 16;
      case 'bowling':
        if (st.shattered) return 4 + s * 18;
        return 18 + Math.pow(s / 0.34, 0.75) * 207;
      case 'cake':
        return 0.6 + s * 5.8;
      case 'crystal':
        if (st.shattered) return 5 + s * 20;
        return 14 + Math.pow(s / 0.40, 0.8) * 134;
      case 'spring':
        if (st.snapped) return 3 + s * 16;
        return 10 + (s / 0.88) * 176;
      default:
        return s * 40;
    }
  }

  function addCrackLine(st, radius) {
    const ang = rand(-Math.PI * 0.9, -Math.PI * 0.1);
    const len1 = radius * rand(0.28, 0.55);
    const len2 = radius * rand(0.25, 0.52);
    const x0 = rand(-radius * 0.45, radius * 0.45);
    const y0 = rand(-radius * 0.35, radius * 0.2);
    const x1 = x0 + Math.cos(ang) * len1;
    const y1 = y0 + Math.sin(ang) * len1;
    const ang2 = ang + rand(-0.65, 0.65);
    st.cracks.push({
      x0, y0, x1, y1,
      x2: x1 + Math.cos(ang2) * len2,
      y2: y1 + Math.sin(ang2) * len2
    });
  }

  function triggerDuckRupture(st) {
    if (st.ruptured) return;
    st.ruptured = true;
    st.broken = true;
    st.plasticRestH = 14;
    shakeMag = 7;
    spawnShockRing(CX, ANVIL_Y - st.curHeight * 0.5, '#f59e0b', 115);
    spawnBurstParticles(CX - 36, ANVIL_Y - 16, 14, '#fde047', {
      baseAngle: Math.PI, spread: 0.9, speedLo: 140, speedHi: 320, rLo: 2, rHi: 5
    });
    spawnBurstParticles(CX + 36, ANVIL_Y - 16, 14, '#fb923c', {
      baseAngle: 0, spread: 0.9, speedLo: 140, speedHi: 320, rLo: 2, rHi: 5
    });
    spawnShards(CX, ANVIL_Y - 18, 5, ['#facc15', '#18181b', '#f97316'], {
      speedLo: 110, speedHi: 260, sizeLo: 3, sizeHi: 6
    });
    stampSplatResidue('rgba(250, 204, 21, 0.35)', 84, 7);
    window.pressAudio.playFizzBurst();
    window.pressAudio.playSqueezeRubber(1.42);
    showVerdict(st.spec.verdictFail, 'danger');
    markCrushed(st.spec.id);
  }

  function triggerCanFizzBurst(st) {
    if (st.fizzed) return;
    st.fizzed = true;
    st.broken = true;
    shakeMag = 9;
    flashAlpha = 0.20;
    spawnShockRing(CX, ANVIL_Y - st.curHeight * 0.5, '#ef4444', 140);
    spawnBurstParticles(CX - 38, ANVIL_Y - st.curHeight * 0.45, 32, 'rgba(255, 244, 232, 0.92)', {
      baseAngle: Math.PI, spread: 0.55, speedLo: 220, speedHi: 520, rLo: 2.5, rHi: 6.5, gravity: 380, life: 0.9
    });
    spawnBurstParticles(CX + 38, ANVIL_Y - st.curHeight * 0.45, 32, 'rgba(254, 202, 202, 0.92)', {
      baseAngle: 0, spread: 0.55, speedLo: 220, speedHi: 520, rLo: 2.5, rHi: 6.5, gravity: 380, life: 0.9
    });
    splatGlass(10, 'rgba(255, 236, 224, 0.78)', 5, 14);
    stampSplatResidue('rgba(185, 28, 28, 0.38)', 118, 9);
    window.pressAudio.playFizzBurst();
    window.pressAudio.playMetalBuckle(1.25);
    showVerdict(st.spec.verdictFail, 'danger');
    markCrushed(st.spec.id);
  }

  function triggerBowlingExplosion(st) {
    if (st.shattered) return;
    st.shattered = true;
    st.broken = true;
    st.plasticRestH = 15;
    st.curHeight = 16;
    hitStop = 0.045;
    shakeMag = 20;
    flashAlpha = 0.55;
    const cy = ANVIL_Y - 46;
    spawnShockRing(CX, cy, '#3b82f6', 220);
    spawnShockRing(CX, cy, '#18181b', 165);
    spawnBurstParticles(CX, cy, 38, '#94a3b8', {
      speedLo: 150, speedHi: 560, rLo: 2, rHi: 6, gravity: 460, life: 0.9
    });
    spawnShards(CX, cy, 48, ['#1e3a8a', '#1d4ed8', '#334155', '#e11d48', '#111827'], {
      speedLo: 200, speedHi: 640, sizeLo: 6, sizeHi: 18
    });
    splatGlass(6, 'rgba(71, 85, 105, 0.42)', 4, 9);
    stampSplatResidue('rgba(30, 58, 138, 0.42)', 130, 8);
    window.pressAudio.playShatterHeavy();
    showVerdict(st.spec.verdictFail, 'danger');
    markCrushed(st.spec.id);
  }

  function triggerCrystalShatter(st) {
    if (st.shattered) return;
    st.shattered = true;
    st.broken = true;
    st.plasticRestH = 12;
    st.curHeight = 14;
    hitStop = 0.035;
    shakeMag = 13;
    flashAlpha = 0.38;
    const cy = ANVIL_Y - 40;
    spawnShockRing(CX, cy, '#a855f7', 180);
    spawnBurstParticles(CX, cy, 34, '#e9d5ff', {
      speedLo: 140, speedHi: 480, rLo: 1.5, rHi: 4.5, gravity: 380, life: 0.85
    });
    spawnShards(CX, cy, 52, ['#a855f7', '#c084fc', '#e9d5ff', '#7e22ce', '#1f2937'], {
      speedLo: 180, speedHi: 560, sizeLo: 5, sizeHi: 14, nVerts: 3, shine: true
    });
    stampSplatResidue('rgba(168, 85, 247, 0.34)', 116, 7);
    window.pressAudio.playShatterHeavy();
    window.pressAudio.playCrystalPing();
    showVerdict(st.spec.verdictFail, 'danger');
    markCrushed(st.spec.id);
  }

  function triggerSpringSnap(st) {
    if (st.snapped) return;
    st.snapped = true;
    st.broken = true;
    st.plasticRestH = 26;
    st.curHeight = 26;
    hitStop = 0.032;
    shakeMag = 15;
    flashAlpha = 0.36;
    const cy = ANVIL_Y - 22;
    spawnShockRing(CX, cy, '#f97316', 175);
    spawnBurstParticles(CX, cy, 26, '#facc15', {
      speedLo: 220, speedHi: 580, rLo: 1.8, rHi: 4, gravity: 320, life: 0.55
    });
    spawnShards(CX, cy, 20, ['#475569', '#94a3b8', '#1e293b', '#f97316'], {
      speedLo: 240, speedHi: 620, sizeLo: 6, sizeHi: 14
    });
    stampSplatResidue('rgba(71, 85, 105, 0.40)', 96, 6);
    window.pressAudio.playSpringSnap();
    window.pressAudio.playShatterHeavy();
    showVerdict(st.spec.verdictFail, 'danger');
    markCrushed(st.spec.id);
  }

  // ---------------- 매 프레임 물리 업데이트 ----------------
  function stepPhysics(dt) {
    const st = objState;
    const spec = st.spec;

    let targetLever = leverVal;
    if (keyPressDown || btnPressDown) targetLever = 1.0;
    else if (keyRetractUp || btnRetractUp) targetLever = -1.0;

    if (dragRam) targetLever = 0;

    if (st.dropAnim > 0) st.dropAnim = Math.max(0, st.dropAnim - dt * 4.2);
    st.pokePhase *= Math.exp(-dt * 8);
    st.wobbleVel += (-st.wobble * 160 - st.wobbleVel * 7.5) * dt;
    st.wobble += st.wobbleVel * dt;

    const gap = ANVIL_Y - st.curHeight;
    const inContact = ramY >= gap - 0.5;
    const prevHeight = st.curHeight;
    let moveAmount = 0;

    if (!dragRam) {
      if (targetLever > 0.04) {
        let speed = targetLever * 195;
        if (inContact) {
          const availTons = pumpCap * Math.max(0.28, targetLever);
          const res = computeResistance(st);
          if (res >= availTons) {
            speed = 0;
            currentTons = availTons;
            if (pumpCap < 150 && (spec.id === 'bowling' || spec.id === 'crystal' || spec.id === 'spring')) {
              hudSpecTagEl.textContent = '80T 한계 · 250T 전환';
            }
          } else {
            const loadRatio = clamp(res / availTons, 0, 0.96);
            speed *= (1 - loadRatio * 0.82);
            if (spec.id === 'bowling' && !st.shattered && res >= 18) {
              speed *= BOWLING_BRACE_SLOW;
            }
            currentTons = res + targetLever * 4.5 * (1 - loadRatio);
          }
        } else {
          currentTons = 0;
        }
        ramVel = lerp(ramVel, speed, dt * 15);
        ramY = clamp(ramY + ramVel * dt, RAM_MIN_Y, RAM_MAX_Y);
        moveAmount = Math.abs(ramVel) / 195;
      } else if (targetLever < -0.04) {
        const speed = targetLever * 240;
        ramVel = lerp(ramVel, speed, dt * 16);
        ramY = clamp(ramY + ramVel * dt, RAM_MIN_Y, RAM_MAX_Y);
        moveAmount = Math.abs(ramVel) / 240;
        currentTons = inContact ? computeResistance(st) * 0.45 : 0;
      } else {
        ramVel = lerp(ramVel, 0, dt * 18);
        currentTons = inContact ? computeResistance(st) : 0;
      }
    } else {
      const res = computeResistance(st);
      if (inContact && res >= pumpCap) {
        ramY = Math.min(ramY, ANVIL_Y - st.curHeight + 0.5);
        currentTons = pumpCap;
      } else {
        currentTons = inContact ? res : 0;
      }
    }

    const minAllowedHeight = Math.max(spec.minThickness, ANVIL_Y - ramY);
    if (minAllowedHeight < st.curHeight) {
      st.curHeight = minAllowedHeight;
      st.velH = 0;
      st.reboundNotified = false;
      if (spec.id === 'can' || spec.id === 'crayon' || spec.id === 'cake') {
        st.plasticRestH = Math.min(st.plasticRestH, st.curHeight);
      } else if (spec.id === 'slime') {
        st.plasticRestH = Math.min(st.plasticRestH, lerp(st.plasticRestH, st.curHeight + 18, 0.45));
      } else if ((spec.id === 'bowling' || spec.id === 'crystal') && !st.shattered) {
        st.plasticRestH = Math.min(st.plasticRestH, lerp(st.plasticRestH, st.curHeight + 8, 0.2));
      }
    } else {
      const targetRest = st.broken ? st.plasticRestH : (spec.elasticity > 0.5 ? spec.restHeight : st.plasticRestH);
      const ceilingH = Math.max(spec.minThickness, ANVIL_Y - ramY);
      const goalH = Math.min(ceilingH, targetRest);

      if (st.curHeight < goalH - 0.1) {
        const k = spec.id === 'spring' ? 190 : spec.id === 'duck' ? 140 : 28;
        const damp = spec.id === 'spring' ? 7.5 : spec.id === 'duck' ? 9.5 : 10;
        st.velH += ((goalH - st.curHeight) * k - st.velH * damp) * dt;
        st.curHeight = Math.min(ceilingH, st.curHeight + st.velH * dt);
        if (st.curHeight >= ceilingH - 0.2 && st.velH > 40) {
          st.velH = -st.velH * 0.25;
        }
        if (!st.reboundNotified && st.velH > 35 && st.maxSquish > 0.22) {
          if (spec.id === 'duck' && !st.ruptured) {
            st.reboundNotified = true;
            window.pressAudio.playSqueezeRubber(1.1);
            st.wobbleVel += 12;
            showVerdict(spec.verdictPass, 'elastic');
          } else if (spec.id === 'spring' && !st.snapped) {
            st.reboundNotified = true;
            window.pressAudio.playSpringBoing(st.maxSquish);
            st.wobbleVel += 18;
            showVerdict(spec.verdictPass, 'elastic');
          }
        }
      }
    }

    const span = Math.max(1, spec.restHeight - spec.minThickness);
    st.squish = clamp((spec.restHeight - st.curHeight) / span, 0, 1);
    st.maxSquish = Math.max(st.maxSquish, st.squish);
    const deltaDown = Math.max(0, prevHeight - st.curHeight);

    // 물성별 이벤트
    if (spec.id === 'duck') {
      if (deltaDown > 0.4 && st.squish > 0.12 && !st.ruptured) {
        window.pressAudio.playSqueezeRubber(0.85 + st.squish * 0.55);
      }
      if (!st.ruptured && st.squish >= spec.ruptureSquish) {
        triggerDuckRupture(st);
      }
    } else if (spec.id === 'can') {
      const nextBuckle = Math.floor(st.squish / 0.14);
      if (nextBuckle > st.buckleLevel && deltaDown > 0.1) {
        st.buckleLevel = nextBuckle;
        window.pressAudio.playMetalBuckle(0.92 + nextBuckle * 0.1);
        shakeMag = Math.max(shakeMag, 3);
      }
      if (!st.fizzed && st.squish >= spec.ruptureSquish) {
        triggerCanFizzBurst(st);
      }
    } else if (spec.id === 'crayon') {
      if (!st.paperTorn && st.squish >= 0.14) {
        st.paperTorn = true;
        spawnShards(CX, ANVIL_Y - st.curHeight * 0.5, 6, ['#fef3c7', '#cbd5e1', '#18181b'], {
          speedLo: 90, speedHi: 220, sizeLo: 4, sizeHi: 8
        });
        window.pressAudio.playWaxExtrude();
      }
      const extrudeDrive = deltaDown > 0.15 ? deltaDown * 1.45 : (inContact && currentTons > 15 && st.squish > 0.2 ? dt * 4.5 : 0);
      if (extrudeDrive > 0 && st.squish >= spec.extrudeSquish) {
        if (st.squish >= st.waxNextEmit) {
          st.waxNextEmit = st.squish + 0.08;
          window.pressAudio.playWaxExtrude();
        }
        st.extrusions.forEach(ex => {
          if (ex.len < 138) {
            ex.len += extrudeDrive * rand(0.95, 1.45);
            const segCount = Math.floor(ex.len / 6);
            while (ex.pts.length < segCount) {
              const i = ex.pts.length;
              const t = i * 6;
              const startX = CX + ex.side * (spec.baseWidth * 0.45);
              const startY = ANVIL_Y - st.curHeight * (0.22 + Math.abs(ex.yOffset));
              const vx = ex.side * (t * 0.92);
              const droop = Math.pow(t * 0.09, 1.75) + Math.sin(t * 0.12 + ex.curl * 10) * 5;
              const py = Math.min(ANVIL_Y - ex.width * 0.45, startY + droop + ex.angle * t * 0.25);
              ex.pts.push({ x: startX + vx, y: py });
            }
          }
        });
        if (!st.residueStamped && st.squish > 0.52) {
          st.residueStamped = true;
          ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7'].forEach((c, idx) => {
            stampResidue(rc => {
              rc.fillStyle = c + '66';
              rc.beginPath();
              rc.ellipse(CX + (idx - 2.5) * 32, ANVIL_Y - 1, 24, 5, 0, 0, Math.PI * 2);
              rc.fill();
            });
          });
          showVerdict(spec.verdictFail);
          markCrushed(spec.id);
        }
      }
    } else if (spec.id === 'slime') {
      st.bubbles.forEach(b => {
        if (!b.popped && st.squish >= b.popAt) {
          b.popped = true;
          const bx = CX + b.rx * spec.baseWidth * (0.5 + st.squish * 0.5);
          const by = ANVIL_Y - st.curHeight * b.ry;
          spawnBurstParticles(bx, by, 7, '#4ade80', {
            speedLo: 70, speedHi: 210, rLo: 2, rHi: 5, life: 0.55
          });
          window.pressAudio.playSquishWet(0.75);
        }
      });
      if (deltaDown > 0.2 && st.squish >= st.lastWetSquish) {
        st.lastWetSquish = st.squish + 0.14;
        window.pressAudio.playSquishWet(0.9);
      }
      if (!st.residueStamped && st.squish > 0.65) {
        st.residueStamped = true;
        stampSplatResidue('rgba(34, 197, 94, 0.36)', 134, 9);
        splatGlass(4, 'rgba(74, 222, 128, 0.68)', 5, 13);
        showVerdict(spec.verdictFail);
        markCrushed(spec.id);
      }
    } else if (spec.id === 'cake') {
      if (deltaDown > 0.2 && st.squish >= st.lastWetSquish) {
        st.lastWetSquish = st.squish + 0.12;
        window.pressAudio.playSquishWet(0.65);
        spawnBurstParticles(CX + rand(-48, 48), ANVIL_Y - st.curHeight * 0.5, 5, '#fef3c7', {
          speedLo: 80, speedHi: 240, rLo: 3, rHi: 7, life: 0.65
        });
      }
      if (!st.residueStamped && st.squish > 0.68) {
        st.residueStamped = true;
        splatGlass(10, 'rgba(254, 243, 199, 0.88)', 8, 22);
        splatGlass(4, 'rgba(225, 29, 72, 0.78)', 5, 11);
        stampSplatResidue('rgba(254, 243, 199, 0.52)', 128, 10);
        stampSplatResidue('rgba(225, 29, 72, 0.40)', 68, 7);
        showVerdict(spec.verdictFail);
        markCrushed(spec.id);
      }
    } else if (spec.id === 'bowling') {
      if (!st.shattered) {
        if (currentTons > st.lastCrackTons && st.cracks.length < 28) {
          st.lastCrackTons = currentTons + 10;
          addCrackLine(st, spec.baseWidth * 0.45);
          window.pressAudio.playCrackStress(0.82 + currentTons / 280);
          shakeMag = Math.max(shakeMag, 2.2 + (currentTons / 214) * 2.2);
          spawnBurstParticles(CX + rand(-36, 36), ANVIL_Y - st.curHeight * 0.55, 3, '#93c5fd', {
            speedLo: 50, speedHi: 150, rLo: 1.2, rHi: 2.8, life: 0.32
          });
        }
        if (inContact && currentTons >= 120) {
          shakeMag = Math.max(shakeMag, 1.4 + ((currentTons - 120) / 94) * 2.4);
        }
        if (st.squish >= spec.shatterSquish || currentTons >= 214) {
          triggerBowlingExplosion(st);
        }
      }
    } else if (spec.id === 'crystal') {
      if (!st.shattered) {
        if (currentTons > st.lastCrackTons && st.cracks.length < 18) {
          st.lastCrackTons = currentTons + 16;
          addCrackLine(st, spec.baseWidth * 0.40);
          window.pressAudio.playCrystalPing();
          window.pressAudio.playCrackStress(1.1);
          spawnBurstParticles(CX + rand(-30, 30), ANVIL_Y - st.curHeight * 0.7, 5, '#e9d5ff', {
            speedLo: 80, speedHi: 220, rLo: 1.5, rHi: 3.5, life: 0.45
          });
        }
        if (st.squish >= spec.shatterSquish || currentTons >= 142) {
          triggerCrystalShatter(st);
        }
      }
    } else if (spec.id === 'spring') {
      if (!st.snapped) {
        if (currentTons > 95 && Math.random() < dt * 3.5 && deltaDown > 0.1) {
          window.pressAudio.playCrackStress(1.3);
        }
        if (st.squish >= spec.snapSquish || currentTons >= 182) {
          triggerSpringSnap(st);
        }
      }
    }

    peakTons = Math.max(peakTons, currentTons);
    displayTons = lerp(displayTons, currentTons, dt * 16);
    if (started) {
      window.pressAudio.updateHydraulics(moveAmount, clamp(currentTons / 220, 0, 1));
    }

    updateFX(dt);
  }

  function updateFX(dt) {
    if (finaleTimer > 0) {
      finaleElapsed += dt;
      finaleTimer = Math.max(0, finaleTimer - dt);
      if (finaleWaveIdx === 1 && finaleElapsed >= 0.70) {
        finaleWaveIdx = 2;
        spawnFinaleBurst(1);
      } else if (finaleWaveIdx === 2 && finaleElapsed >= 1.45) {
        finaleWaveIdx = 3;
        spawnFinaleBurst(2);
      }
    }

    shakeMag *= Math.exp(-dt * 12);
    if (shakeMag < 0.1) shakeMag = 0;
    flashAlpha *= Math.exp(-dt * 10);
    if (wiperAnim > 0) wiperAnim = Math.max(0, wiperAnim - dt * 2.2);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      if (p.type === 'ring') {
        const t = 1 - p.life / p.maxLife;
        p.r = lerp(12, p.maxR, 1 - Math.pow(1 - t, 2));
      } else {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.vr) p.rot += p.vr * dt;
        const pFloor = p.type === 'confetti' && Math.abs(p.x - CX) > ANVIL_W * 0.52 ? ANVIL_Y + 46 : ANVIL_Y - 2;
        if (p.y > pFloor) {
          p.y = pFloor;
          p.vy *= p.type === 'confetti' ? -0.22 : -0.35;
          p.vx *= 0.72;
          if (p.vr) p.vr *= 0.6;
        }
      }
    }

    for (const sh of shards) {
      if (sh.settled) continue;
      sh.vy += 880 * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.rot += sh.omega * dt;

      if (sh.x < 68) {
        sh.x = 68;
        sh.vx = Math.abs(sh.vx) * 0.55;
      } else if (sh.x > CW - 68) {
        sh.x = CW - 68;
        sh.vx = -Math.abs(sh.vx) * 0.55;
      }

      const floorY = Math.abs(sh.x - CX) < ANVIL_W * 0.52 ? ANVIL_Y - 3 : ANVIL_Y + 46;
      if (sh.y >= floorY) {
        sh.y = floorY;
        if (Math.abs(sh.vy) > 95) {
          sh.vy = -sh.vy * 0.36;
          sh.vx *= 0.74;
          sh.omega *= 0.6;
        } else {
          sh.vy = 0;
          sh.vx *= 0.65;
          sh.omega = 0;
          if (Math.abs(sh.vx) < 8) sh.settled = true;
        }
      }
    }

    for (const gd of glassDrops) {
      gd.y += gd.vy * dt;
      gd.tail = Math.min(26, gd.tail + gd.vy * dt * 0.7);
      gd.alpha = Math.max(0, gd.alpha - dt * 0.13);
      if (gd.y > CH + 20) gd.alpha = 0;
    }
    glassDrops = glassDrops.filter(g => g.alpha > 0.04);
  }

  // ---------------- 렌더링: 하프톤 작업실 + 모루 + 실린더 + 시편 스프라이트 ----------------
  function drawMachineFrame() {
    if (bgWorkshopImg.complete && bgWorkshopImg.naturalWidth > 0) {
      // bg_workshop.png (960x600) 비율을 보존해 확장된 중앙 무대(744x544)에 맞춰 그림
      const srcW = 821;
      ctx.drawImage(bgWorkshopImg, 70, 0, srcW, 600, 0, 0, CW, CH);
    } else {
      ctx.fillStyle = '#f3e7cb';
      ctx.fillRect(0, 0, CW, CH);
    }

    // 좌우 가이드 강철 레일 (프레스 헤드 가이드 봉)
    [CX - 142, CX + 130].forEach(rx => {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(rx, 40, 12, ANVIL_Y - 12);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(rx + 2, 40, 3, ANVIL_Y - 12);
      ctx.strokeStyle = '#141619';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, 40, 12, ANVIL_Y - 12);
    });

    // 하프톤 강철 모루 받침대 (press_anvil.png 원본 가로세로비 보존)
    if (pressAnvilImg.complete && pressAnvilImg.naturalWidth > 0) {
      const aw = 240;
      const ah = aw * (pressAnvilImg.naturalHeight / pressAnvilImg.naturalWidth);
      ctx.drawImage(pressAnvilImg, CX - aw / 2, ANVIL_Y - ah * 0.22, aw, ah);
    }

    // 8/8 전 물성 완파 시 모루 정면 황동 명판 영구 각인
    if (finalePlayed) {
      ctx.save();
      const pw = 104;
      const ph = 22;
      const px = CX - pw / 2;
      const py = ANVIL_Y + 34;
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#141619';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 3);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(px + 3, py + 2, pw - 6, 4);
      ctx.stroke();
      [px + 8, px + pw - 8].forEach(rx => {
        ctx.fillStyle = '#141619';
        ctx.beginPath();
        ctx.arc(rx, py + ph / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#141619';
      ctx.font = 'bold 10.5px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('8/8 PASS', CX, py + ph / 2 + 1);
      ctx.restore();
    }

    // 누적 모루 잔해 레이어
    ctx.drawImage(residueCanvas, 0, 0);
  }

  function drawHydraulicRam(vibX, vibY) {
    const ry = ramY + vibY;

    // 하프톤 유압프레스 헤드 스프라이트 (press_ram.png 원본 가로세로비 보존)
    const rw = 218;
    const rh = (pressRamImg.complete && pressRamImg.naturalWidth > 0)
      ? rw * (pressRamImg.naturalHeight / pressRamImg.naturalWidth)
      : 222;

    // 상단 천장에서 실린더 상단 보스까지 연결되는 유압 샤프트
    const shaftW = 44;
    const shaftBottom = ry - rh + 22;
    const shaftH = Math.max(0, shaftBottom - 34);
    if (shaftH > 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(CX - shaftW / 2 + vibX, 34, shaftW, shaftH);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(CX - shaftW / 2 + 6 + vibX, 34, 10, shaftH);
      ctx.strokeStyle = '#141619';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(CX - shaftW / 2 + vibX, 34, shaftW, shaftH);
    }

    if (pressRamImg.complete && pressRamImg.naturalWidth > 0) {
      ctx.drawImage(pressRamImg, CX - rw / 2 + vibX, ry - rh + 3, rw, rh);
    }
  }

  function drawSpecimen() {
    const st = objState;
    const spec = st.spec;
    const img = loadImage(spec.sprite);
    const bounceY = st.dropAnim * st.dropAnim * -44;
    const h = Math.max(4, st.curHeight);
    const s = st.squish;
    const baseY = ANVIL_Y + bounceY;

    // 접촉 그림자
    const shadowW = spec.baseWidth * (0.55 + s * 0.55);
    ctx.fillStyle = 'rgba(20, 16, 12, 0.36)';
    ctx.beginPath();
    ctx.ellipse(CX, ANVIL_Y + 2, shadowW, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 크레용 왁스 국수 (시편 뒤/양옆 압출)
    if (spec.id === 'crayon') {
      for (const ex of st.extrusions) {
        if (ex.pts.length < 2) continue;
        ctx.save();
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = ex.width + 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(ex.pts[0].x, ex.pts[0].y);
        for (let i = 1; i < ex.pts.length; i++) ctx.lineTo(ex.pts[i].x, ex.pts[i].y);
        ctx.stroke();

        ctx.strokeStyle = ex.color;
        ctx.lineWidth = ex.width;
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(CX, baseY);
    const wobX = 1 + st.wobble * 0.015 + st.pokePhase * 0.08;
    const wobY = 1 - st.wobble * 0.015 - st.pokePhase * 0.08;
    ctx.scale(wobX, wobY);

    if (st.shattered || st.snapped) {
      // 산산조각난/파단된 잔해 더미 (원본 가로세로비 보존 후 납작 변형)
      if (img.complete && img.naturalWidth > 0) {
        const natW = spec.drawH * (img.naturalWidth / img.naturalHeight);
        ctx.save();
        ctx.scale(1.22, 0.14);
        ctx.drawImage(img, -natW / 2, -spec.drawH, natW, spec.drawH);
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // 슬라임 점탄성 끈적 가닥 (피스톤 상승 시)
    if (spec.id === 'slime') {
      const gapTop = ANVIL_Y - ramY;
      if (st.maxSquish > 0.2 && gapTop > h + 2 && gapTop < h + 65) {
        const pullH = gapTop - h;
        const w = spec.baseWidth * (1 + s * 1.1);
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#141619';
        ctx.lineWidth = 2;
        [-w * 0.2, 0, w * 0.18].forEach((sx, idx) => {
          const thick = Math.max(1.5, (6.5 - pullH * 0.08) * (idx === 1 ? 1.2 : 0.85));
          ctx.beginPath();
          ctx.moveTo(sx - thick, -h + 2);
          ctx.quadraticCurveTo(sx, -h - pullH * 0.5, sx - thick * 0.4, -gapTop);
          ctx.lineTo(sx + thick * 0.4, -gapTop);
          ctx.quadraticCurveTo(sx, -h - pullH * 0.5, sx + thick, -h + 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
      }
    }

    if (img.complete && img.naturalWidth > 0) {
      const natW = spec.drawH * (img.naturalWidth / img.naturalHeight);
      if (spec.id === 'can' && s > 0.06) {
        // 탄산 캔: 수평 다중 슬라이스 좌굴 주름 변형
        const slices = 7;
        const sw = img.naturalWidth;
        const sh = img.naturalHeight / slices;
        const drawSliceH = h / slices;
        const wScale = 1 + s * 0.48;
        for (let i = 0; i < slices; i++) {
          const foldOffset = Math.sin(i * 1.9 + s * 8) * s * 12;
          const dw = natW * wScale + (i % 2 === 0 ? s * 10 : -s * 8);
          ctx.drawImage(
            img,
            0, i * sh, sw, sh,
            -dw / 2 + foldOffset, -h + i * drawSliceH, dw, drawSliceH + 0.8
          );
        }
      } else {
        // 일반 물성 변형: 원본 가로세로비 보존 후 물리 변형만 반영
        const scaleY = h / spec.restHeight;
        let stretchX = 1;
        if (spec.id === 'duck') stretchX = 1 + s * (st.ruptured ? 1.15 : 0.72);
        else if (spec.id === 'slime') stretchX = 1 + s * 1.35;
        else if (spec.id === 'cake') stretchX = 1 + s * 1.15;
        else if (spec.id === 'crayon') stretchX = 1 + s * 0.65;
        else if (spec.id === 'bowling' || spec.id === 'crystal') stretchX = 1 + s * 0.16;
        else if (spec.id === 'spring') stretchX = 1 + s * 0.12;

        const buckleSkew = spec.id === 'spring' && s > 0.68 ? Math.sin(s * 24) * 0.18 : 0;
        ctx.transform(stretchX, 0, buckleSkew, scaleY, 0, 0);
        ctx.drawImage(img, -natW / 2, -spec.drawH, natW, spec.drawH);

        // 고무오리 파열 시 빨간 찢어짐/X자 효과
        if (spec.id === 'duck' && st.ruptured) {
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(-18, -36); ctx.lineTo(18, -24);
          ctx.moveTo(14, -38); ctx.lineTo(-10, -20);
          ctx.stroke();
        }
      }
    }

    // 고압 응력 균열선 (볼링공 / 크리스탈)
    if (st.cracks.length > 0 && (spec.id === 'bowling' || spec.id === 'crystal')) {
      ctx.strokeStyle = currentTons > 150 ? '#fb923c' : '#fef08a';
      ctx.lineWidth = currentTons > 165 ? 2.6 : 1.8;
      for (const c of st.cracks) {
        ctx.beginPath();
        ctx.moveTo(c.x0, -h * 0.5 + c.y0);
        ctx.lineTo(c.x1, -h * 0.5 + c.y1);
        ctx.lineTo(c.x2, -h * 0.5 + c.y2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  // ---------------- 전경 파편, 방탄유리 얼룩, 플래시 ----------------
  function drawForegroundFX(vibX, vibY) {
    for (const sh of shards) {
      ctx.save();
      ctx.translate(sh.x + vibX * 0.5, sh.y + vibY * 0.5);
      ctx.rotate(sh.rot);
      ctx.fillStyle = sh.color;
      ctx.beginPath();
      sh.verts.forEach((v, idx) => (idx === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#141619';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.restore();
    }

    if (finaleTimer > 0) {
      const tNorm = clamp(finaleTimer / FINALE_DURATION_S, 0, 1);
      const pulse = Math.sin(finaleElapsed * 6.5) * 0.5 + 0.5;
      const beamAlpha = Math.min(1, finaleElapsed * 4) * Math.min(1, tNorm * 3.2) * (0.16 + pulse * 0.08);
      ctx.save();
      ctx.translate(CX, ANVIL_Y - 70);
      ctx.rotate(finaleElapsed * 0.18);
      ctx.fillStyle = `rgba(245, 158, 11, ${beamAlpha})`;
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 420, a0, a0 + 0.18);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    for (const p of particles) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.type === 'ring') {
        ctx.setLineDash([12, 6]);
        ctx.strokeStyle = '#141619';
        ctx.lineWidth = 6 * alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.type === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#141619';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
      } else {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#141619';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const gd of glassDrops) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, gd.alpha * 1.15);
      const w = gd.r * 0.78;
      const topY = gd.y - gd.r * 1.25 - gd.tail * 0.45;
      const botY = gd.y + gd.r * 0.85;
      ctx.fillStyle = gd.color;
      ctx.strokeStyle = '#141619';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(gd.x, topY);
      ctx.quadraticCurveTo(gd.x + w * 1.35, gd.y + gd.r * 0.15, gd.x, botY);
      ctx.quadraticCurveTo(gd.x - w * 1.35, gd.y + gd.r * 0.15, gd.x, topY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
      ctx.beginPath();
      ctx.arc(gd.x - w * 0.28, gd.y + gd.r * 0.15, Math.max(1.3, gd.r * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (wiperAnim > 0) {
      const wx = lerp(-20, CW + 20, 1 - wiperAnim);
      ctx.save();
      ctx.strokeStyle = '#141619';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx, 48);
      ctx.lineTo(wx, CH - 12);
      ctx.stroke();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.moveTo(wx - 6, 54);
      ctx.lineTo(wx - 6, CH - 16);
      ctx.stroke();
      ctx.restore();
    }

    if (flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 248, 225, ${flashAlpha})`;
      ctx.fillRect(0, 0, CW, CH);
    }
  }

  // ---------------- 아날로그 압력 게이지 (ui_gauge_frame.png 내부 다이얼) ----------------
  function drawGauge() {
    const W = gaugeCanvas.width;
    const H = gaugeCanvas.height;
    gCtx.clearRect(0, 0, W, H);

    const cx = W / 2;
    const cy = H / 2;
    const r = 98;

    // 크림색 인쇄 문자판
    gCtx.fillStyle = '#f8ebd0';
    gCtx.beginPath();
    gCtx.arc(cx, cy, r, 0, Math.PI * 2);
    gCtx.fill();

    const startA = Math.PI * 0.88;
    const endA = Math.PI * 2.12;
    const spanA = endA - startA;

    // 위험 압력(150~250T) 빨간 아크
    gCtx.lineWidth = 11;
    gCtx.strokeStyle = '#d97706';
    gCtx.beginPath();
    gCtx.arc(cx, cy, r - 12, startA, startA + spanA * 0.6);
    gCtx.stroke();

    gCtx.strokeStyle = '#dc2626';
    gCtx.beginPath();
    gCtx.arc(cx, cy, r - 12, startA + spanA * 0.6, endA);
    gCtx.stroke();

    for (let t = 0; t <= 250; t += 25) {
      const a = startA + (t / 250) * spanA;
      const major = t % 50 === 0;
      const rIn = major ? r - 25 : r - 19;
      gCtx.strokeStyle = '#18181b';
      gCtx.lineWidth = major ? 3 : 1.5;
      gCtx.beginPath();
      gCtx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      gCtx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
      gCtx.stroke();

      if (major) {
        gCtx.fillStyle = t >= 150 ? '#b91c1c' : '#18181b';
        gCtx.font = 'bold 15px Consolas, monospace';
        gCtx.textAlign = 'center';
        gCtx.textBaseline = 'middle';
        gCtx.fillText(String(t), cx + Math.cos(a) * (r - 42), cy + Math.sin(a) * (r - 42));
      }
    }

    // 피크 홀드 주황 바늘
    const peakA = startA + clamp(peakTons / 250, 0, 1) * spanA;
    gCtx.strokeStyle = 'rgba(234, 88, 12, 0.75)';
    gCtx.lineWidth = 3;
    gCtx.beginPath();
    gCtx.moveTo(cx, cy);
    gCtx.lineTo(cx + Math.cos(peakA) * (r - 14), cy + Math.sin(peakA) * (r - 14));
    gCtx.stroke();

    // 메인 실시간 바늘
    const jitter = currentTons > 90 ? rand(-0.02, 0.02) : 0;
    const needleA = startA + clamp(displayTons / 250, 0, 1) * spanA + jitter;
    gCtx.strokeStyle = '#111827';
    gCtx.lineWidth = 5.5;
    gCtx.lineCap = 'round';
    gCtx.beginPath();
    gCtx.moveTo(cx - Math.cos(needleA) * 16, cy - Math.sin(needleA) * 16);
    gCtx.lineTo(cx + Math.cos(needleA) * (r - 12), cy + Math.sin(needleA) * (r - 12));
    gCtx.stroke();

    // 아날로그 게이지 하단 중앙 창(가독성 확대: 112x54px, 큰 톤수/PK 숫자)
    gCtx.fillStyle = '#14171d';
    gCtx.beginPath();
    gCtx.roundRect(cx - 56, cy + 30, 112, 54, 5);
    gCtx.fill();

    gCtx.fillStyle = displayTons >= 140 ? '#f87171' : '#fde047';
    gCtx.font = 'bold 22px Consolas, monospace';
    gCtx.textAlign = 'center';
    gCtx.textBaseline = 'middle';
    gCtx.fillText(`${displayTons.toFixed(1)}T`, cx, cy + 47);

    gCtx.fillStyle = '#f8fafc';
    gCtx.font = 'bold 18.5px Consolas, monospace';
    gCtx.fillText(`PK ${Math.round(peakTons)}T`, cx, cy + 71);

    // 바늘 중심 캡
    gCtx.fillStyle = '#dc2626';
    gCtx.beginPath();
    gCtx.arc(cx, cy, 9, 0, Math.PI * 2);
    gCtx.fill();
    gCtx.strokeStyle = '#111827';
    gCtx.lineWidth = 2.5;
    gCtx.stroke();
  }

  // ---------------- HUD & 레버 시각 갱신 ----------------
  function syncUI() {
    const pct = Math.round(objState.squish * 100);
    teleSquishEl.textContent = `${pct}%`;

    let stateTxt = '대기';
    if (objState.shattered) stateTxt = '산산조각';
    else if (objState.ruptured) stateTxt = '파열';
    else if (objState.snapped) stateTxt = '파단';
    else if (objState.fizzed) stateTxt = '분사 붕괴';
    else if (pct > 65) stateTxt = '고압 압축';
    else if (pct > 10) stateTxt = '변형 중';
    teleStateEl.textContent = stateTxt;

    const effectiveLever = (keyPressDown || btnPressDown) ? 1 : (keyRetractUp || btnRetractUp) ? -1 : leverVal;
    const knobTopPct = 34 + effectiveLever * 18;
    leverKnobEl.style.top = `${knobTopPct}%`;
  }

  // ---------------- 입력 바인딩 ----------------
  function updateLeverFromPointer(clientY) {
    const rect = leverTrackEl.getBoundingClientRect();
    const rel = ((clientY - rect.top) / rect.height) * 2 - 1;
    leverVal = clamp(rel * 1.25, -1, 1);
    if (Math.abs(leverVal) < 0.14) leverVal = 0;
  }

  leverTrackEl.addEventListener('pointerdown', e => {
    e.preventDefault();
    dragLever = true;
    leverTrackEl.setPointerCapture(e.pointerId);
    updateLeverFromPointer(e.clientY);
  });
  leverTrackEl.addEventListener('pointermove', e => {
    if (dragLever) updateLeverFromPointer(e.clientY);
  });
  const endLeverDrag = () => { dragLever = false; };
  leverTrackEl.addEventListener('pointerup', endLeverDrag);
  leverTrackEl.addEventListener('pointercancel', endLeverDrag);

  function canvasCoords(e) {
    const rect = simCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (CW / rect.width),
      y: (e.clientY - rect.top) * (CH / rect.height)
    };
  }

  simCanvas.addEventListener('pointerdown', e => {
    if (!started) return;
    if (finaleTimer > 0 && finaleElapsed > 0.25) skipFinale();
    const pt = canvasCoords(e);
    if (Math.abs(pt.x - CX) <= RAM_W * 0.55 && pt.y <= ramY + 14) {
      dragRam = true;
      dragRamStartY = pt.y;
      dragRamAnchorY = ramY;
      simCanvas.setPointerCapture(e.pointerId);
      return;
    }

    const spec = objState.spec;
    if (Math.abs(pt.x - CX) <= spec.baseWidth * 0.7 && pt.y >= ANVIL_Y - objState.curHeight - 16 && pt.y <= ANVIL_Y + 6) {
      objState.pokePhase = 1;
      objState.wobbleVel += 14;
      if (spec.id === 'duck' && !objState.ruptured) window.pressAudio.playSqueezeRubber(1.18);
      else if (spec.id === 'slime' || spec.id === 'cake') window.pressAudio.playSquishWet(0.6);
      else if (spec.id === 'spring' && !objState.snapped) window.pressAudio.playSpringBoing(0.5);
      else window.pressAudio.playClick();
    }
  });

  simCanvas.addEventListener('pointermove', e => {
    if (!dragRam) return;
    const pt = canvasCoords(e);
    const desired = clamp(dragRamAnchorY + (pt.y - dragRamStartY), RAM_MIN_Y, RAM_MAX_Y);
    ramVel = (desired - ramY) * 18;
    ramY = desired;
  });

  const endRamDrag = () => { dragRam = false; };
  simCanvas.addEventListener('pointerup', endRamDrag);
  simCanvas.addEventListener('pointercancel', endRamDrag);

  function bindHoldBtn(el, setter) {
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      setter(true);
      el.classList.add('pressed');
    });
    const off = () => {
      setter(false);
      el.classList.remove('pressed');
    };
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  }
  bindHoldBtn(btnPressHoldEl, v => { btnPressDown = v; if (v) leverVal = 0; });
  bindHoldBtn(btnRetractHoldEl, v => { btnRetractUp = v; if (v) leverVal = 0; });

  [modeNormalEl, modeTurboEl].forEach(btn => {
    btn.addEventListener('click', () => {
      pumpCap = Number(btn.dataset.cap);
      modeNormalEl.classList.toggle('active', pumpCap === 80);
      modeTurboEl.classList.toggle('active', pumpCap === 250);
      hudSpecTagEl.textContent = objState.spec.tag;
      window.pressAudio.playClick();
    });
  });

  btnResetEl.addEventListener('click', () => {
    window.pressAudio.playClick();
    leverVal = 0;
    ramY = RAM_MIN_Y + 10;
    selectSpecimen(currentSpecIdx);
  });

  btnCleanEl.addEventListener('click', () => {
    rCtx.clearRect(0, 0, CW, CH);
    residueDirty = true;
    shards = [];
    glassDrops = [];
    wiperAnim = 1.0;
    window.pressAudio.playClean();
  });

  btnSoundEl.addEventListener('click', () => {
    const next = !window.pressAudio.enabled;
    window.pressAudio.setEnabled(next);
    btnSoundEl.classList.toggle('is-off', !next);
    btnSoundEl.setAttribute('aria-pressed', String(next));
    if (next) window.pressAudio.playClick();
  });

  btnNextSpecEl.addEventListener('click', () => {
    if (!crushedSet.has(objState.spec.id)) return;
    window.pressAudio.playClick();
    if (currentSpecIdx < window.SPECIMENS.length - 1) {
      selectSpecimen(currentSpecIdx + 1);
    } else if (crushedSet.size === window.SPECIMENS.length) {
      selectSpecimen(0);
    }
  });

  window.addEventListener('keydown', e => {
    if (!started) {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        startGame();
      }
      return;
    }
    if (finaleTimer > 0 && finaleElapsed > 0.25 && (e.code === 'Escape' || (!e.repeat && (e.code === 'Space' || e.code === 'Enter')))) {
      skipFinale();
      if (e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        return;
      }
    }
    if (e.code === 'Enter' && !btnNextSpecEl.classList.contains('hidden')) {
      e.preventDefault();
      btnNextSpecEl.click();
      return;
    }
    if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      keyPressDown = true;
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      keyRetractUp = true;
    } else if (e.code === 'KeyR') {
      btnResetEl.click();
    } else if (e.code === 'KeyC') {
      btnCleanEl.click();
    } else if (e.code === 'KeyM') {
      btnSoundEl.click();
    }
  });

  window.addEventListener('keyup', e => {
    if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') keyPressDown = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') keyRetractUp = false;
  });

  function startGame() {
    if (started) return;
    started = true;
    window.pressAudio.init();
    setTimeout(() => window.pressAudio.playPlace(), 80);
    startOverlayEl.classList.add('fade-out');
    setTimeout(() => startOverlayEl.classList.add('hidden'), 280);
  }
  btnStartEl.addEventListener('click', startGame);

  // ---------------- 메인 루프 ----------------
  function render() {
    const vibPower = clamp((currentTons - 75) / 140, 0, 1);
    const vibX = rand(-1, 1) * (shakeMag + vibPower * 1.4);
    const vibY = rand(-1, 1) * (shakeMag + vibPower * 1.4);

    if (press3d) {
      press3d.render({
        ramY,
        currentTons,
        objState,
        particles,
        shards,
        vibX,
        vibY,
        wiperAnim,
        finaleTimer,
        mastered: crushedSet.size === window.SPECIMENS.length,
        residueDirty
      });
      residueDirty = false;
    }

    drawGauge();
    syncUI();
  }

  function loop(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (hitStop > 0) {
      hitStop -= dt;
      render();
      requestAnimationFrame(loop);
      return;
    }

    if (started) {
      stepPhysics(dt);
    }
    render();
    requestAnimationFrame(loop);
  }

  buildProgressDots();
  selectSpecimen(0);
  requestAnimationFrame(loop);
})();
