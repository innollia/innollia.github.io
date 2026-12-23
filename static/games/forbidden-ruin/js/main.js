// 금단의 망가뜨리기 — 메인 컨트롤러 (무문자 미니멀 상용 UI · 960x600 스케일링)
(() => {
  'use strict';

  const STAGE_W = 960;
  const STAGE_H = 600;
  const RUINED_THRESHOLD = 0.85;
  const FINALE_DURATION_S = 3.2;

  const stageEl = document.getElementById('stage');
  const gameCanvas = document.getElementById('game-canvas');
  const fxCanvas = document.getElementById('fx-canvas');
  const gameCtx = gameCanvas.getContext('2d');
  const fxCtx = fxCanvas.getContext('2d');

  const dotsEl = document.getElementById('stage-dots');
  const toolBarEl = document.getElementById('tool-bar');
  const ruinRing = document.getElementById('ruin-ring');
  const ringCtx = ruinRing.getContext('2d');
  const ruinSealEl = document.getElementById('ruin-seal-stamp');
  const nextBtn = document.getElementById('btn-next-stage');
  const soundBtn = document.getElementById('btn-sound');
  const soundIconImg = document.getElementById('sound-icon-img');
  const resetBtn = document.getElementById('btn-reset');
  const startOverlay = document.getElementById('start-overlay');
  const startBtn = document.getElementById('btn-start');

  const { AssetBank } = window.TactileUtils;
  const fx = new window.TactileFX();
  let stages = [];
  const ruinedMap = new Map();
  let currentIndex = 0;
  let started = false;
  let allRuined = false;
  let finale = { active: false, t: 0, ch1: false, ch2: false, lastSparkIdx: -1 };
  let pointer = { x: 480, y: 300, inside: false, down: false };

  function triggerFinale() {
    allRuined = true;
    stageEl.classList.add('all-ruined');
    finale = { active: true, t: 0, ch1: false, ch2: false, lastSparkIdx: -1 };
    fx.shake(6.8);
    window.ForbiddenAudio.play('sealBreak');
    fx.spawnSparkles(144, 172, 20, 120, '#ffd996');
    fx.spawnSparkles(480, 220, 24, 160, '#ff85a8');
  }

  function skipFinale() {
    if (finale.active) {
      finale.active = false;
    }
  }

  function currentStage() {
    return stages[currentIndex];
  }

  function fitStage() {
    const scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    stageEl.style.transform = `scale(${scale})`;
  }
  window.addEventListener('resize', fitStage);
  fitStage();

  function toStageCoords(clientX, clientY) {
    const rect = gameCanvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * STAGE_W,
      y: ((clientY - rect.top) / rect.height) * STAGE_H,
    };
  }

  // 우하단 읽기 전용 진행 도트 (클릭 전환 없음 — 현재 물건 85% 완파 시 다음 화살표로만 순차 진행)
  function renderStageDots() {
    dotsEl.innerHTML = '';
    stages.forEach((st, idx) => {
      const dot = document.createElement('span');
      const isRuined = !!ruinedMap.get(st.id);
      dot.className = 'stage-dot' + (idx === currentIndex ? ' current' : '') + (isRuined ? ' ruined' : '');
      if (isRuined) {
        dot.innerHTML = '<img src="assets/ui/seal_filled.png" class="stage-dot-seal" alt="">';
      }
      dotsEl.appendChild(dot);
    });
  }

  // 복수 도구가 필요한 스테이지만 글자 없는 원형 도구 아이콘 표시
  function renderTools() {
    const st = currentStage();
    toolBarEl.innerHTML = '';
    const tools = st.tools || [];
    toolBarEl.classList.toggle('hidden', tools.length <= 1);
    if (tools.length <= 1) return;
    tools.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'coin-btn' + (st.tool === t.id ? ' active' : '');
      btn.setAttribute('aria-label', t.label);
      btn.innerHTML = `<img src="${t.iconSrc}" class="coin-icon" alt="">`;
      btn.addEventListener('click', () => {
        window.ForbiddenAudio.play('uiClick');
        st.setTool(t.id);
        renderTools();
      });
      toolBarEl.appendChild(btn);
    });
  }

  // 현재 단계 85% 클리어 시에만 다음 물건으로 순차 진행 (5/5 완파 후 순환 허용)
  function advanceNextStage() {
    const st = currentStage();
    if (!st || st.getProgress() < RUINED_THRESHOLD) return;
    if (currentIndex >= stages.length - 1 && !allRuined) return;
    skipFinale();
    currentIndex = (currentIndex + 1) % stages.length;
    fx.clear();
    window.ForbiddenAudio.play('uiClick');
    renderStageDots();
    renderTools();
    updateProgressUI();
  }

  function drawProgressRing(p) {
    const w = 48;
    const h = 48;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = 19;
    ringCtx.clearRect(0, 0, w, h);

    // 바탕 원형 메달
    const medal = AssetBank.get('medallion_plum');
    if (medal) {
      ringCtx.drawImage(medal, 2, 2, w - 4, h - 4);
    }

    // 얇은 진행 링 트랙
    ringCtx.strokeStyle = 'rgba(230, 186, 108, 0.28)';
    ringCtx.lineWidth = 3.5;
    ringCtx.beginPath();
    ringCtx.arc(cx, cy, r, 0, Math.PI * 2);
    ringCtx.stroke();

    // 진행도 호
    if (p > 0.01) {
      ringCtx.strokeStyle = p >= RUINED_THRESHOLD ? '#d83852' : '#efc06e';
      ringCtx.lineWidth = 4;
      ringCtx.lineCap = 'round';
      ringCtx.beginPath();
      ringCtx.arc(cx, cy, r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, p));
      ringCtx.stroke();
    }
  }

  function updateProgressUI() {
    const st = currentStage();
    if (!st) return;
    const p = st.getProgress();
    drawProgressRing(p);
    ruinSealEl.classList.toggle('hidden', p < RUINED_THRESHOLD);
    if (p >= RUINED_THRESHOLD && !ruinedMap.get(st.id)) {
      ruinedMap.set(st.id, true);
      window.ForbiddenAudio.play('ruinedFanfare');
      fx.spawnSparkles(480, 280, 22, 140, '#ff85a8');
      if (!allRuined && ruinedMap.size === stages.length) {
        triggerFinale();
      }
      renderStageDots();
    }

    const canAdvance = p >= RUINED_THRESHOLD && (currentIndex < stages.length - 1 || allRuined);
    nextBtn.classList.toggle('hidden', !canAdvance);
  }

  function updateSoundBtn() {
    const muted = window.ForbiddenAudio.isMuted();
    soundIconImg.src = muted ? 'assets/ui/ico_sound_off.png' : 'assets/ui/ico_sound_on.png';
    soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  soundBtn.addEventListener('click', () => {
    window.ForbiddenAudio.unlock();
    window.ForbiddenAudio.toggleMuted();
    window.ForbiddenAudio.play('uiClick');
    updateSoundBtn();
  });
  window.ForbiddenAudio.onMuteChange(updateSoundBtn);
  updateSoundBtn();

  resetBtn.addEventListener('click', () => {
    skipFinale();
    window.ForbiddenAudio.unlock();
    window.ForbiddenAudio.play('reset');
    const st = currentStage();
    ruinedMap.delete(st.id);
    allRuined = ruinedMap.size === stages.length;
    stageEl.classList.toggle('all-ruined', allRuined);
    fx.clear();
    st.reset(false);
    renderStageDots();
    updateProgressUI();
  });

  nextBtn.addEventListener('click', () => {
    advanceNextStage();
  });

  startBtn.addEventListener('click', () => {
    if (started) return;
    started = true;
    stageEl.classList.remove('is-start');
    window.ForbiddenAudio.unlock();
    window.ForbiddenAudio.play('sealBreak');
    fx.spawnSparkles(480, 300, 26, 150, '#ffe09c');
    startOverlay.classList.add('closing');
    setTimeout(() => startOverlay.classList.add('hidden'), 360);
  });

  gameCanvas.addEventListener('pointerdown', (e) => {
    if (!started || !currentStage()) return;
    if (finale.active && finale.t >= 0.75) {
      skipFinale();
    }
    window.ForbiddenAudio.unlock();
    gameCanvas.setPointerCapture(e.pointerId);
    const pt = toStageCoords(e.clientX, e.clientY);
    pointer.x = pt.x;
    pointer.y = pt.y;
    pointer.inside = true;
    pointer.down = true;
    currentStage().onPointerDown(pt.x, pt.y);
    updateProgressUI();
  });

  gameCanvas.addEventListener('pointermove', (e) => {
    const pt = toStageCoords(e.clientX, e.clientY);
    pointer.x = pt.x;
    pointer.y = pt.y;
    pointer.inside = true;
    if (started && pointer.down && currentStage()) {
      currentStage().onPointerMove(pt.x, pt.y);
      updateProgressUI();
    }
  });

  function endPointer(e) {
    if (pointer.down && currentStage()) {
      pointer.down = false;
      currentStage().onPointerUp();
      updateProgressUI();
    }
    try {
      if (e && e.pointerId != null && gameCanvas.hasPointerCapture(e.pointerId)) {
        gameCanvas.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}
  }

  gameCanvas.addEventListener('pointerup', endPointer);
  gameCanvas.addEventListener('pointercancel', endPointer);
  gameCanvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
  });

  gameCanvas.addEventListener('wheel', (e) => {
    if (!started || !currentStage()) return;
    const st = currentStage();
    if (typeof st.onWheel === 'function') {
      e.preventDefault();
      const pt = toStageCoords(e.clientX, e.clientY);
      st.onWheel(pt.x, pt.y, e.deltaY);
      updateProgressUI();
    }
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (!started) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        startBtn.click();
      }
      return;
    }
    const st = currentStage();
    if (!st) return;
    if (finale.active && (e.key === 'Escape' || e.key === ' ')) {
      e.preventDefault();
      skipFinale();
      return;
    }
    const tools = st.tools || [];
    const num = Number(e.key);
    if (tools.length > 1 && num >= 1 && num <= tools.length) {
      window.ForbiddenAudio.play('uiClick');
      st.setTool(tools[num - 1].id);
      renderTools();
    } else if (e.key === 'r' || e.key === 'R') {
      resetBtn.click();
    }
  });

  // 5종 전체 훼손 달성 후 화장대에 영구 잔존하는 파손·잔해 흔적 (실제 거울 내측 프레임 기점 세피아 균열·좌전면 테이블 가장자리)
  function drawVanityRuinedAftermath(ctx) {
    ctx.save();
    // 1) 좌측 앤티크 거울 유리: 내측 프레임 경계(144, 172, rx 76, ry 114)에서 안쪽으로 뻗는 세피아 금 균열
    ctx.beginPath();
    ctx.ellipse(144, 172, 75, 113, 0, 0, Math.PI * 2);
    ctx.clip();

    const cracks = [
      [[78, 114], [100, 128], [116, 146], [124, 162]],
      [[78, 114], [106, 117], [128, 108]],
      [[78, 114], [91, 136], [85, 158]],
      [[216, 225], [193, 214], [176, 198]],
      [[216, 225], [195, 236], [178, 241]],
      [[216, 225], [202, 200], [206, 183]],
    ];
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 246, 230, 0.55)';
    ctx.lineWidth = 1.6;
    for (const poly of cracks) {
      ctx.beginPath();
      ctx.moveTo(poly[0][0] + 1, poly[0][1] + 1);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0] + 1, poly[i][1] + 1);
      ctx.stroke();
    }
    ctx.strokeStyle = '#331c12';
    ctx.lineWidth = 1.25;
    for (const poly of cracks) {
      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      ctx.stroke();
    }

    // 거울 가장자리 립스틱·로즈밤 얼룩 잔재
    ctx.fillStyle = 'rgba(196, 43, 51, 0.84)';
    ctx.beginPath();
    ctx.ellipse(194, 122, 9, 4.5, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(217, 108, 121, 0.78)';
    ctx.beginPath();
    ctx.ellipse(90, 224, 7.5, 4, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2) 좌측 거울 받침대 앞 테이블 모서리에 흩어진 파우더·왁스·비누 리본 잔해
    ctx.save();
    const crumbs = [
      { x: 108, y: 416, r: 3.4, c: '#c42b33' },
      { x: 122, y: 423, r: 2.6, c: '#d49a43' },
      { x: 204, y: 412, r: 3.1, c: '#d47463' },
      { x: 224, y: 420, r: 2.8, c: '#d96c79' },
      { x: 242, y: 414, r: 2.5, c: '#8b141c' },
    ];
    for (const k of crumbs) {
      ctx.fillStyle = k.c;
      ctx.strokeStyle = '#331c12';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(k.x, k.y, k.r * 1.25, k.r * 0.72, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const curls = [[158, 419, 0.35], [254, 424, -0.55]];
    for (const [cx, cy, rot] of curls) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = '#efeadd';
      ctx.strokeStyle = '#331c12';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.quadraticCurveTo(0, -5, 6, -1);
      ctx.quadraticCurveTo(2.5, 3.5, -2.5, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 5종 전체 완파 시 ~3.2초 무문자·조작 비차단·건너뛰기 가능한 피날레 연출
  function drawFinale(ctx, t) {
    const u = Math.min(1, t / FINALE_DURATION_S);
    const fadeOut = u > 0.78 ? Math.max(0, 1 - (u - 0.78) / 0.22) : 1;
    const bell = Math.sin(u * Math.PI);
    const goldMedal = AssetBank.get('medallion_gold');
    const seal = AssetBank.get('seal_filled');

    ctx.save();
    // 상단 부두아르 분위기 음영 (직선 경계 없이 y=240까지 자연 소실, 중앙 조작 영역 비차단)
    const veilAlpha = (0.24 * bell * fadeOut).toFixed(3);
    const veilGrad = ctx.createLinearGradient(0, 0, 0, 240);
    veilGrad.addColorStop(0, `rgba(34, 10, 22, ${veilAlpha})`);
    veilGrad.addColorStop(1, 'rgba(34, 10, 22, 0)');
    ctx.fillStyle = veilGrad;
    ctx.fillRect(0, 0, STAGE_W, 240);

    // 5개 사물 메달과 붉은 밀랍 인장이 순차로 수관(冠) 호를 그리며 찍힘 (글자 0개)
    const xs = [292, 386, 480, 574, 668];
    const ys = [112, 92, 84, 92, 112];
    for (let i = 0; i < stages.length; i++) {
      const startAt = 0.14 + i * 0.34;
      const local = Math.min(1, Math.max(0, (t - startAt) / 0.48));
      if (local <= 0) continue;

      const ease = 1 - Math.pow(1 - local, 3);
      const dropY = ys[i] - (1 - ease) * 26;
      const sc = 0.65 + ease * 0.35;

      ctx.save();
      ctx.globalAlpha = Math.min(1, local * 2.2) * fadeOut;
      ctx.translate(xs[i], dropY);
      ctx.scale(sc, sc);
      if (goldMedal) ctx.drawImage(goldMedal, -28, -28, 56, 56);
      const iconKey = stages[i].iconSrc.replace('assets/ui/', '').replace('.png', '');
      const ico = AssetBank.get(iconKey);
      if (ico) ctx.drawImage(ico, -17, -17, 34, 34);

      if (local > 0.45 && seal) {
        const sPop = Math.min(1, (local - 0.45) / 0.32);
        const sScale = 1.45 - 0.45 * sPop;
        ctx.save();
        ctx.translate(18, 18);
        ctx.scale(sScale, sScale);
        ctx.drawImage(seal, -15, -15, 30, 30);
        ctx.restore();
      }
      ctx.restore();
    }

    // 좌측 거울 영구 금 균열 각인 순간의 세피아-황금 섬광 링
    if (t >= 1.75) {
      const mU = Math.min(1, (t - 1.75) / 0.95);
      ctx.save();
      ctx.globalAlpha = (1 - mU) * fadeOut * 0.85;
      ctx.strokeStyle = '#efc06e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(144, 172, 68 + mU * 42, 102 + mU * 52, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  AssetBank.loadAll().then(() => {
    stages = [
      new window.StageLipstick(fx),
      new window.StagePalette(fx),
      new window.StageCake(fx),
      new window.StageSoap(fx),
      new window.StageLipbalm(fx),
    ];

    renderStageDots();
    renderTools();
    updateProgressUI();

    let prevTs = performance.now();
    function frame(ts) {
      const dt = Math.min(0.05, (ts - prevTs) / 1000);
      prevTs = ts;

      const st = currentStage();
      st.update(dt);
      fx.update(dt);

      if (finale.active) {
        finale.t += dt;
        const sparkSlot = Math.floor((finale.t - 0.25) / 0.34);
        if (sparkSlot >= 0 && sparkSlot < stages.length && sparkSlot > finale.lastSparkIdx) {
          finale.lastSparkIdx = sparkSlot;
          const xs = [292, 386, 480, 574, 668];
          const ys = [112, 92, 84, 92, 112];
          fx.spawnSparkles(xs[sparkSlot], ys[sparkSlot], 12, 55, '#ffe09c');
        }
        if (!finale.ch1 && finale.t >= 0.95) {
          finale.ch1 = true;
          window.ForbiddenAudio.play('ruinedFanfare', { rateMul: 1.15 });
        }
        if (!finale.ch2 && finale.t >= 1.85) {
          finale.ch2 = true;
          window.ForbiddenAudio.play('ruinedFanfare', { rateMul: 1.32 });
          fx.shake(4.5);
          fx.spawnSparkles(144, 172, 22, 110, '#ffd996');
        }
        if (finale.t >= FINALE_DURATION_S) {
          finale.active = false;
        }
      }

      gameCtx.save();
      gameCtx.clearRect(0, 0, STAGE_W, STAGE_H);
      gameCtx.translate(fx.shakeX, fx.shakeY);
      st.render(gameCtx, pointer);
      if (allRuined) {
        drawVanityRuinedAftermath(gameCtx);
      }
      gameCtx.restore();

      fx.render(fxCtx);
      if (finale.active) {
        drawFinale(fxCtx, finale.t);
      }

      if (started && pointer.down) {
        updateProgressUI();
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
})();
