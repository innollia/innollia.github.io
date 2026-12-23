// SWALLOW 화면·조작. 계산 규칙은 engine.js, 스테이지는 stages.js.
// 그림은 전부 assets/sprites/*.png (agy가 hwapongstuy로 생성). 코드로 도형을 칠하지 않는다.
// 주소 끝에 ?debug=1 을 붙이면, 아직 없는 그림 자리를 확인용 상자로 보여 준다(출시 화면에서는 안 보임).
(function () {
  'use strict';
  const E = window.SwallowEngine;
  const { STAGES, SANDBOX } = window.SwallowStages;
  const DEBUG = /[?&]debug=1/.test(location.search);
  const SFX = window.SwallowAudio || { play() {}, mood() {}, setMuted() {} };

  const W = 960, H = 600;
  const canvas = document.getElementById('view');
  const ctx = canvas.getContext('2d');

  // ---------- 화면 맞춤 (960×600 등비율) ----------
  function fit() {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    document.getElementById('stage').style.setProperty('--s', s);
  }
  window.addEventListener('resize', fit);
  fit();

  // ---------- 그림 ----------
  const SPRITE_NAMES = ['icon_sandbox', 'body_sac', 'mouth_closed', 'mouth_open', 'slot_empty', 'vein_segment',
    'core_A', 'core_B', 'shell_P', 'shell_S', 'nest', 'pedestal', 'ring_loop', 'bg_stage',
    'icon_sound', 'icon_undo', 'icon_reset'];
  const IMG = {};
  for (const n of SPRITE_NAMES) {
    const img = new Image();
    img.onload = () => { img.crop = trimBox(img); img.ok = true; };
    img.onerror = () => { img.ok = false; if (DEBUG) console.warn('그림 없음:', n); };
    img.src = (n.startsWith('icon_') ? 'assets/ui/' : 'assets/sprites/') + n + '.png';
    IMG[n] = img;
  }

  // 그림 파일마다 투명 여백이 달라서, 불투명한 부분만 잘라 쓴다.
  function trimBox(img) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    let d;
    try { d = g.getImageData(0, 0, c.width, c.height).data; } catch (e) { return { x: 0, y: 0, w: c.width, h: c.height }; }
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      if (d[(y * c.width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return { x: 0, y: 0, w: c.width, h: c.height };
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  // w×h 칸 안에 그림을 등비율로 최대한 크게(가운데 정렬) 그린다. 늘려 찌그러뜨리지 않는다.
  function sprite(name, cx, cy, w, h, alpha = 1) {
    const img = IMG[name];
    ctx.globalAlpha = alpha;
    if (img && img.ok) {
      const c = img.crop;
      const k = Math.min(w / c.w, h / c.h);
      const dw = c.w * k, dh = c.h * k;
      ctx.drawImage(img, c.x, c.y, c.w, c.h, cx - dw / 2, cy - dh / 2, dw, dh);
    } else if (DEBUG) {
      ctx.strokeStyle = '#c33'; ctx.lineWidth = 1;
      ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
      ctx.fillStyle = '#c33'; ctx.font = '10px monospace';
      ctx.fillText(name, cx - w / 2 + 2, cy - h / 2 + 11);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- 항 → 생명체 배치 ----------
  // 크기는 그림의 화면 표시 크기(배율 1). 입이 있는 몸은 크기가 고정이라 안쪽으로 갈수록 작아진다.
  const SZ = {
    var: [64, 64], A: [96, 96], B: [96, 96], P: [256, 160], S: [160, 160], lam: [256, 256],
  };
  const SOCKETS = { P: [[-64, 8], [64, 8]], S: [[0, 6]] };

  function measure(t) {
    if (t.t === 'var') return SZ.var;
    if (t.t === 'con') return SZ[t.c] || SZ.A;
    if (t.t === 'lam') return SZ.lam;
    const { head, args } = E.spine(t);
    if (head.t === 'con' && args <= (E.ARITY[head.c] || 0)) return SZ[head.c];
    const f = measure(t.f), a = measure(t.a);
    return [f[0] + a[0] * 0.6, Math.max(f[1], a[1] * 0.6)];
  }
  const fitIn = (m, bw, bh) => Math.min(bw / m[0], bh / m[1], 1);

  function argsOf(t) {
    const out = [];
    while (t.t === 'app') { out.unshift(t.a); t = t.f; }
    return out;
  }

  // 화면에 그릴 목록을 만든다. out = { sprites, mouths, slots, nextId }
  // path: 항 안에서의 위치('f'·'a'·'b'의 줄). engine.step이 돌려주는 환원 자리와 같은 표기라서
  // 한 걸음 연출 때 "어느 그림이 먹이이고 어느 입이 먹는가"를 찾는 데 쓴다.
  function place(t, cx, cy, s, binders, out, mouthOpen, path = '') {
    if (t.t === 'var') {
      out.sprites.push(['slot_empty', cx, cy, 64 * s, 64 * s, path]);
      out.slots.push({ b: binders[binders.length - 1 - t.i], x: cx, y: cy, s, path });
      return;
    }
    if (t.t === 'con') {
      out.sprites.push([IMG['core_' + t.c] ? 'core_' + t.c : 'shell_' + t.c, cx, cy, SZ[t.c][0] * s, SZ[t.c][1] * s, path]);
      return;
    }
    if (t.t === 'lam') {
      const id = out.nextId++;
      out.sprites.push(['body_sac', cx, cy, 256 * s, 256 * s, path]);
      const my = cy - 98 * s;
      out.sprites.push([mouthOpen && out.nextId === 1 ? 'mouth_open' : 'mouth_closed', cx, my, 128 * s, 96 * s, path]);
      out.mouths.push({ id, x: cx, y: my, s, path });
      const m = measure(t.b);
      const k = fitIn(m, 170, 140);
      place(t.b, cx, cy + 30 * s, s * k, binders.concat(id), out, false, path + 'b');
      return;
    }
    const { head, args } = E.spine(t);
    if (head.t === 'con' && args <= (E.ARITY[head.c] || 0)) {
      out.sprites.push(['shell_' + head.c, cx, cy, SZ[head.c][0] * s, SZ[head.c][1] * s, path]);
      const list = argsOf(t);
      list.forEach((a, i) => {
        const [dx, dy] = SOCKETS[head.c][i];
        const k = fitIn(measure(a), head.c === 'P' ? 104 : 100, 104);
        place(a, cx + dx * s, cy + dy * s, s * k, binders, out, false, path + 'f'.repeat(list.length - 1 - i) + 'a');
      });
      return;
    }
    // 일반 삼킴: 왼쪽이 먹는 쪽, 오른쪽에 물린 먹이(작게).
    const mf = measure(t.f), ma = measure(t.a), w = mf[0] + ma[0] * 0.6;
    place(t.f, cx - w * s / 2 + mf[0] * s / 2, cy, s, binders, out, mouthOpen, path + 'f');
    place(t.a, cx + w * s / 2 - ma[0] * 0.6 * s / 2, cy, s * 0.6, binders, out, false, path + 'a');
  }

  function build(t, mouthOpen) {
    const out = { sprites: [], mouths: [], slots: [], nextId: 0 };
    place(t, 0, 0, 1, [], out, mouthOpen);
    return out;
  }

  // 핏줄: 입에서 빈 자리까지. 그림 조각(vein_segment)을 곡선을 따라 찍는다([H] 승인 대기).
  function veinCurve(m, sl, ox, oy, k) {
    const x0 = ox + m.x * k, y0 = oy + m.y * k, x1 = ox + sl.x * k, y1 = oy + sl.y * k;
    return [x0, y0, (x0 + x1) / 2 + (y1 - y0) * 0.25, (y0 + y1) / 2 - (x1 - x0) * 0.25, x1, y1];
  }

  function drawVeins(g, ox, oy, k, bright, time, hot, hidePath) {
    const seg = IMG.vein_segment;
    for (const sl of g.slots) {
      const m = g.mouths.find((q) => q.id === sl.b);
      if (!m) continue;
      if (hidePath !== undefined && m.path.startsWith(hidePath)) continue; // 삼켜지는 먹이 속 핏줄은 몸과 함께 사라진다
      const [x0, y0, cxp, cyp, x1, y1] = veinCurve(m, sl, ox, oy, k);
      // 깊이가 얕은(바깥) 입일수록 굵고 느리게 맥동.
      const depthScale = m.s;
      const pulse = 1 + 0.15 * Math.sin(time * (2 + (1 - depthScale) * 4));
      const width = 14 * k * depthScale * pulse;
      const alpha = bright || (hot && hot === m.path) ? 1 : 0.35;
      if (seg && seg.ok) {
        const len = Math.hypot(x1 - x0, y1 - y0) * 1.2;
        const n = Math.max(2, Math.ceil(len / (width * 1.6)));
        ctx.globalAlpha = alpha;
        for (let i = 0; i < n; i++) {
          const u = i / n, v = (i + 1) / n;
          const p = bez(x0, y0, cxp, cyp, x1, y1, u), q = bez(x0, y0, cxp, cyp, x1, y1, v);
          const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
          const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
          ctx.save();
          ctx.translate(p[0], p[1]);
          ctx.rotate(ang);
          // 이어 붙여도 되는 띠라서, 비율을 지키려고 원본에서 짧은 구간만 잘라 쓴다.
          const c = seg.crop, sw = Math.min(c.w, c.h * (d + 1) / width);
          ctx.drawImage(seg, c.x + ((i * sw) % Math.max(1, c.w - sw)), c.y, sw, c.h, 0, -width / 2, d + 1, width);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      } else if (DEBUG) {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#c33'; ctx.lineWidth = Math.max(1, width / 3);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cxp, cyp, x1, y1); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }
  function bez(x0, y0, cx, cy, x1, y1, u) {
    const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    return [a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1];
  }

  // ---------- 월드 ----------
  const SCALE = 0.75, NEST_SCALE = 0.3;
  const PEDESTAL = { x: 830, y: 500, w: 220, h: 82 };
  const SILHOUETTE = { x: 830, y: 405 };
  const ICONS = [
    { name: 'icon_sound', x: 34, y: 34, act: () => { muted = !muted; SFX.setMuted(muted); } },
    { name: 'icon_undo', x: 90, y: 34, act: () => undo() },
    { name: 'icon_reset', x: 146, y: 34, act: () => loadStage(stageIndex) },
    { name: 'icon_sandbox', x: 202, y: 34, act: () => toggleSandbox() },
  ];
  let muted = false;
  let stageIndex = Math.min(Number(localStorage.getItem('swallow.stage') || 0), STAGES.length);
  let stage, ents, history, cleared, uid = 0;
  let drag = null, pointer = { x: 0, y: 0 };

  const isSandbox = () => stageIndex >= STAGES.length;

  // 샌드박스는 언제나 드나들 수 있다(사용자 지시). 나오면 하던 스테이지로 돌아간다.
  function toggleSandbox() {
    if (isSandbox()) {
      loadStage(Math.min(Number(localStorage.getItem('swallow.last') || STAGES.length - 1), STAGES.length - 1));
    } else {
      localStorage.setItem('swallow.last', String(stageIndex));
      loadStage(STAGES.length);
    }
  }

  function makeEnt(term, x, y, supply) {
    return { id: ++uid, term, x, y, supply, vx: 0, vy: 0, phase: Math.random() * 6.28, play: null, pop: 0, dead: false };
  }

  function loadStage(i) {
    stageIndex = i;
    localStorage.setItem('swallow.stage', String(i));
    stage = isSandbox() ? SANDBOX : STAGES[i];
    cleared = null; history = []; drag = null;
    ents = [];
    if (isSandbox()) {
      stage.items.forEach((it, k) => {
        const col = k % 3, row = Math.floor(k / 3);
        ents.push(makeEnt(it.term, 52 + col * 84, 112 + row * 96, 'nest'));
      });
    } else {
      const n = stage.items.length;
      stage.items.forEach((it, k) => {
        const x = 150 + (n === 1 ? 230 : (k * 460) / (n - 1));
        ents.push(makeEnt(it.term, x, 300 + (k % 2) * 40, it.supply));
      });
    }
  }

  const snap = () => ents.map((e) => ({ ...e, play: null }));
  function undo() {
    if (!history.length || cleared) return;
    ents = history.pop();
  }

  function entScale(e) {
    if (e.supply === 'nest') return NEST_SCALE;
    if (isSandbox()) return SCALE * 0.7;
    return SCALE;
  }
  // 샌드박스에서 둥지 띠(왼쪽) 위로는 생명체가 머물지 않게 민다.
  const NEST_STRIP = 270;
  function shownTerm(e) { return e.play ? e.play.trace[e.play.idx].term : e.term; }
  function bounds(e) {
    const m = measure(shownTerm(e)), k = entScale(e);
    return { x: e.x - m[0] * k / 2, y: e.y - m[1] * k / 2, w: m[0] * k, h: m[1] * k };
  }
  const inside = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

  function entAt(p, except) {
    for (let i = ents.length - 1; i >= 0; i--) {
      const e = ents[i];
      if (e === except || e.dead) continue;
      if (inside(bounds(e), p)) return e;
    }
    return null;
  }

  // 먹이기: 결과를 한 걸음씩 보여 준다.
  function feed(eater, food) {
    history.push(snap());
    const r = E.feed(eater.term, food.term);
    const host = eater.supply === 'nest' ? makeEnt(eater.term, eater.x + 70, eater.y + 40, 'one') : eater;
    if (eater.supply === 'nest') ents.push(host);
    ents = ents.filter((e) => e !== food || food.supply === 'nest');
    if (food.supply === 'nest' && food === drag?.ent) { /* 둥지 원본은 그대로 */ }
    host.play = { trace: r.trace, idx: 0, t: 0, status: r.status, final: r.term };
    host.term = r.term;
    host.pop = 1;
    SFX.play('swallow');
  }

  // 한 걸음의 성격: 삼킨 것이 몇 군데로 퍼졌나(0 = 소멸, 1 = 전달·변태, 2+ = 복제).
  function stepKind(prev, path) {
    let n = prev;
    for (const k of path) n = n[k];
    if (!n || n.t !== 'app' || n.f.t !== 'lam') return 'molt';
    const count = (t, d) => t.t === 'var' ? (t.i === d ? 1 : 0) : t.t === 'lam' ? count(t.b, d + 1) : t.t === 'app' ? count(t.f, d) + count(t.a, d) : 0;
    const c = count(n.f.b, 0);
    return c === 0 ? 'vanish' : c >= 2 ? 'duplicate' : 'molt';
  }

  // 한 걸음 = 삼킴(0~35%) → 핏줄 타고 흐름 + 허물 녹음(35~80%) → 새 모양(80%~). 10걸음부터 빠르게 감는다.
  const SLOW_STEPS = 10;
  function stepDur(idx) { return idx < SLOW_STEPS ? 0.8 : 0.12; }

  let freezeU = null; // 확인·캡처용: SWALLOW.freeze(0.5) 이면 한 걸음 연출을 그 순간에 멈춘다
  function tickPlay(e, dt) {
    const p = e.play;
    if (freezeU !== null) { p.t = freezeU * stepDur(p.idx); return; }
    p.t += dt;
    const hasNext = p.idx < p.trace.length - 1;
    if (hasNext && !p.cued && p.t >= stepDur(p.idx) * (p.idx < SLOW_STEPS ? 0.35 : 0)) {
      p.cued = true;
      if (p.idx < SLOW_STEPS || p.idx % 4 === 0) {
        SFX.play(stepKind(p.trace[p.idx].term, p.trace[p.idx + 1].path), { gain: p.idx >= SLOW_STEPS ? 0.35 : 1 });
      }
    }
    if (p.t < stepDur(p.idx)) return;
    p.t = 0; p.cued = false;
    if (hasNext) {
      p.idx++; e.pop = 1;
      return;
    }
    if (p.status === 'loop') {
      // 끝없는 고리: 마지막 두 모양을 계속 되풀이한다.
      p.idx = Math.max(0, p.trace.length - 3);
      if (!isSandbox() && stage.goalKind === 'loop' && !cleared) win(e);
      return;
    }
    if (p.status !== 'normal') { burst(e); e.dead = true; e.play = null; return; } // 폭주: 터져 흩어짐
    e.play = null;
  }

  // ---------- 폭주 파편 ----------
  let shards = [];
  function burst(e) {
    const g = build(shownTerm(e), false), k = entScale(e);
    const parts = g.sprites.filter((sp) => sp[0] !== 'slot_empty');
    const pick = parts.length > 60 ? parts.filter((_, i) => i % Math.ceil(parts.length / 60) === 0) : parts;
    for (const [n, x, y, w, h] of pick) {
      const ang = Math.random() * Math.PI * 2, sp = 250 + Math.random() * 650;
      shards.push({ n, x: e.x + x * k, y: e.y + y * k, w: Math.max(18, w * k), h: Math.max(18, h * k),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, rot: 0, vr: (Math.random() - 0.5) * 8, life: 1.6 });
    }
    SFX.play('burst');
  }
  function tickShards(dt) {
    for (const s of shards) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.pow(0.15, dt); s.vy *= Math.pow(0.15, dt);
      s.rot += s.vr * dt; s.life -= dt;
    }
    shards = shards.filter((s) => s.life > 0);
  }
  function drawShards() {
    for (const s of shards) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      sprite(s.n, 0, 0, s.w, s.h, Math.min(1, s.life));
      ctx.restore();
    }
  }

  function dropOnPedestal(e) {
    if (isSandbox() || stage.goalKind === 'loop' || e.play) return false;
    if (!inside({ x: PEDESTAL.x - PEDESTAL.w / 2, y: PEDESTAL.y - 160, w: PEDESTAL.w, h: 200 }, pointer)) return false;
    if (E.equal(e.term, stage.goal)) {
      history.push(snap());
      e.x = SILHOUETTE.x; e.y = SILHOUETTE.y; e.supply = 'one';
      win(e);
    } else {
      e.vx = -900; e.vy = -200; e.pop = 1; // 뱉어냄
      SFX.play('reject');
    }
    return true;
  }

  function win(e) {
    cleared = { t: 0, ent: e };
    SFX.play('clear');
  }

  // ---------- 입력 (포인터 하나: 마우스·터치 공통) ----------
  function toStage(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * (W / r.width), y: (ev.clientY - r.top) * (H / r.height) };
  }
  canvas.addEventListener('pointerdown', (ev) => {
    pointer = toStage(ev);
    for (const ic of ICONS) if (Math.hypot(pointer.x - ic.x, pointer.y - ic.y) < 24) { ic.act(); return; }
    if (cleared) return;
    let e = entAt(pointer);
    if (!e || e.play) return;
    if (e.supply === 'nest') { // 둥지에서는 복제본을 끌어낸다
      const c = makeEnt(e.term, e.x, e.y, 'one');
      ents.push(c);
      e = c;
    } else {
      ents = ents.filter((q) => q !== e).concat(e); // 맨 위로
    }
    drag = { ent: e, dx: e.x - pointer.x, dy: e.y - pointer.y, hover: null };
    SFX.play('pickup');
    try { canvas.setPointerCapture(ev.pointerId); } catch (err) { /* 일부 환경은 캡처를 막는다: 없어도 동작 */ }
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', (ev) => {
    pointer = toStage(ev);
    if (!drag) return;
    drag.ent.x = pointer.x + drag.dx;
    drag.ent.y = pointer.y + drag.dy;
    const h = entAt(pointer, drag.ent);
    const mouth = h && !h.play && E.hasMouth(h.term) ? h : null;
    if (mouth && mouth !== drag.hover) SFX.play('hover_mouth');
    drag.hover = mouth;
  });
  canvas.addEventListener('pointerup', (ev) => {
    pointer = toStage(ev);
    canvas.classList.remove('dragging');
    if (!drag) return;
    const e = drag.ent;
    drag = null;
    if (dropOnPedestal(e)) return;
    const target = entAt(pointer, e);
    if (target && !target.play && E.hasMouth(target.term)) feed(target, e);
  });

  // ---------- 그리기 ----------
  function drawEnt(e, time, hoverMouth) {
    const t = shownTerm(e);
    const g = build(t, hoverMouth);
    const k = entScale(e);
    const breathe = Math.sin(time * 2 + e.phase) * 0.025;
    const pop = e.pop * 0.12;
    const sx = k * (1 - breathe + pop), sy = k * (1 + breathe - pop);
    if (e.supply === 'nest') sprite('nest', e.x, e.y + 8, 192 * k * 1.4, 192 * k * 1.4);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(sx / k, sy / k);
    ctx.translate(-e.x, -e.y);
    const an = stepAnim(e, g);
    for (const sp of g.sprites) {
      let [n, x, y, w, h, path] = sp;
      let a = 1;
      if (an) {
        if (path.startsWith(an.argPath)) {
          // 먹이: 입으로 빨려 들어가며 작아진다. 다 들어가면 안 보인다.
          if (an.u >= 0.35) continue;
          const v = ease(an.u / 0.35);
          x += (an.mouth.x - x) * v; y += (an.mouth.y - y) * v; w *= 1 - 0.7 * v; h *= 1 - 0.7 * v;
        } else if (path === an.lamPath && (n === 'body_sac' || n.startsWith('mouth'))) {
          // 먹은 쪽의 외피와 입: 삼키는 동안 벌어지고, 그다음 허물처럼 부풀며 녹는다.
          if (n.startsWith('mouth') && an.u < 0.35) n = 'mouth_open';
          if (an.u >= 0.35) { const v = Math.min(1, (an.u - 0.35) / 0.45); a = 1 - v; w *= 1 + 0.18 * v; h *= 1 + 0.18 * v; }
        }
      }
      sprite(n, e.x + x * k, e.y + y * k, w * k, h * k, e.dead ? 0 : a);
    }
    const bright = drag && drag.ent === e || inside(bounds(e), pointer);
    drawVeins(g, e.x, e.y, k, bright, time, an && an.lamPath, an ? an.argPath : undefined);
    if (an && an.u >= 0.35 && an.u < 0.85) drawBolus(an, e, k);
    ctx.restore();
  }

  const ease = (v) => v * v * (3 - 2 * v);

  // 지금 보이는 모양에서 다음 걸음으로 넘어가는 중이면, 어느 입이 무엇을 먹는지 찾아 준다.
  function stepAnim(e, g) {
    const p = e.play;
    if (!p || p.idx >= p.trace.length - 1 || p.idx >= SLOW_STEPS) return null;
    const redex = p.trace[p.idx + 1].path.join('');
    const lamPath = redex + 'f', argPath = redex + 'a';
    const mouth = g.mouths.find((m) => m.path === lamPath);
    if (!mouth) return null;
    const food = g.sprites.find((sp) => sp[5].startsWith(argPath));
    return { u: p.t / stepDur(p.idx), lamPath, argPath, mouth, food,
      slots: g.slots.filter((sl) => sl.b === mouth.id) };
  }

  // 볼러스: 삼킨 먹이 덩어리가 핏줄을 따라 빈 자리마다 흘러간다. 빈 자리가 없으면 입 안에서 녹아 사라진다.
  function drawBolus(an, e, k) {
    if (!an.food) return;
    const v = ease((an.u - 0.35) / 0.5);
    const [n, , , fw, fh] = an.food;
    const size = Math.max(40, Math.min(90, Math.max(fw, fh) * k * 0.85));
    if (!an.slots.length) {
      sprite(n, e.x + an.mouth.x * k, e.y + an.mouth.y * k, size * (1 - v), size * (1 - v), 1 - v);
      return;
    }
    for (const sl of an.slots) {
      const c = veinCurve(an.mouth, sl, e.x, e.y, k);
      const [bx, by] = bez(c[0], c[1], c[2], c[3], c[4], c[5], v);
      sprite(n, bx, by, size * (0.6 + 0.4 * v), size * (0.6 + 0.4 * v));
    }
  }

  function drawGoal(time) {
    if (isSandbox()) return;
    sprite('pedestal', PEDESTAL.x, PEDESTAL.y, PEDESTAL.w, PEDESTAL.h);
    if (stage.goalKind === 'loop') {
      ctx.save();
      ctx.translate(SILHOUETTE.x, SILHOUETTE.y);
      ctx.rotate(time * 0.6);
      sprite('ring_loop', 0, 0, 150, 150, cleared ? 1 : 0.35);
      ctx.restore();
      return;
    }
    if (cleared) return;
    const g = build(stage.goal, false);
    const m = measure(stage.goal), k = Math.min(0.55, 180 / m[0], 150 / m[1]);
    for (const [n, x, y, w, h] of g.sprites) sprite(n, SILHOUETTE.x + x * k, SILHOUETTE.y + y * k, w * k, h * k, 0.28);
  }

  let last = performance.now();
  let timeScale = 1; // 확인용: SWALLOW.speed(10) 이면 10배 빠르게
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000) * timeScale;
    last = now;
    const time = now / 1000;

    for (const e of ents) {
      if (e.play) tickPlay(e, dt);
      e.pop = Math.max(0, e.pop - dt * 3);
      if (e !== drag?.ent) {
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.vx *= Math.pow(0.02, dt); e.vy *= Math.pow(0.02, dt);
        e.x = Math.max(isSandbox() && e.supply !== 'nest' ? NEST_STRIP : 40, Math.min(W - 40, e.x));
        e.y = Math.max(80, Math.min(H - 40, e.y));
      }
    }
    ents = ents.filter((e) => !e.dead);
    tickShards(dt);
    SFX.mood(shards.length || ents.some((e) => e.play && (e.play.status !== 'normal' || e.play.idx >= SLOW_STEPS)) ? 'swarm' : 'main');

    if (cleared) {
      cleared.t += dt;
      if (cleared.t > 1.6) {
        if (stageIndex + 1 >= STAGES.length) localStorage.setItem('swallow.last', String(STAGES.length - 1));
        loadStage(stageIndex + 1);
      }
    }

    ctx.clearRect(0, 0, W, H);
    sprite('bg_stage', W / 2, H / 2, W, H);
    drawGoal(time);
    const hover = drag ? entAt(pointer, drag.ent) : null;
    for (const e of ents) drawEnt(e, time, e === hover && E.hasMouth(e.term));
    drawShards();
    for (const ic of ICONS) sprite(ic.name, ic.x, ic.y, 34, 34, ic.name === 'icon_sound' && muted ? 0.4 : 1);
    requestAnimationFrame(frame);
  }

  // 확인용(콘솔): SWALLOW.go(3) 으로 스테이지 이동
  window.SWALLOW = { go: loadStage, freeze: (u) => { freezeU = u; }, speed: (k) => { timeScale = k; }, get state() { return { stageIndex, ents, cleared, shards: shards.length }; } };

  loadStage(stageIndex);
  requestAnimationFrame(frame);
})();
