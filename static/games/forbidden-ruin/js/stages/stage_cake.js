// Stage 3: 순백 생크림 딸기 홀케이크 — cake_whole.png 원화 다층 파괴 + 딸기 집기·터뜨리기·투척 + 스탠드 전복 대참사
(() => {
  'use strict';

  const { clamp, lerp, dist, createLayer, roundRectPath, walkSegment, mulberry32, DamageGrid, AssetBank } = window.TactileUtils;

  // cake_stand.png (402x306 at 344,186) + cake_whole.png (961x968 -> 236x238 등비율 배치)
  const STAND_X = 344;
  const STAND_Y = 186;
  const STAND_W = 402;
  const STAND_H = 306;
  const CAKE_W = 236;
  const CAKE_H = 238;
  const CAKE_X = 425;
  const CAKE_Y = 64;
  const CX = 543;
  const CY = 184;
  const RX = 123;
  const RY = 66;
  const WALL_H = 56;

  class StageCake {
    constructor(fx) {
      this.fx = fx;
      this.id = 'cake';
      this.name = '03 케이크';
      this.iconSrc = 'assets/ui/ico_cake.png';
      this.tools = [
        { id: 'finger', label: '손가락 찌르기', iconSrc: 'assets/ui/ico_finger.png' },
        { id: 'spatula', label: '주걱 휘젓기', iconSrc: 'assets/ui/ico_spatula.png' },
        { id: 'palm', label: '손바닥 퍽!', iconSrc: 'assets/ui/ico_palm.png' },
      ];
      this.tool = 'finger';

      this.spongeLayer = createLayer(960, 600);
      this.creamLayer = createLayer(960, 600);
      this.tableSmear = createLayer(960, 600);
      this.creamMask = new Float32Array(960 * 600);
      this.cakeAlpha = new Uint8Array(960 * 600);

      this.grid = new DamageGrid(CAKE_X + 12, CAKE_Y + 24, CAKE_W - 24, CAKE_H - 36, 14, (px, py) => {
        return this._isInCakeBody(px, py);
      });

      this._buildSpongeCore();
      this.reset(true);
    }

    _isInCakeTop(x, y) {
      const dx = (x - CX) / (RX * 0.96);
      const dy = (y - (CY - 12)) / RY;
      return dx * dx + dy * dy <= 1.0;
    }

    _isInCakeBody(x, y) {
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix >= 0 && ix < 960 && iy >= 0 && iy < 600 && this.cakeAlpha[iy * 960 + ix]) return true;
      if (this._isInCakeTop(x, y)) return true;
      if (y > CY - 12 && x >= CX - RX && x <= CX + RX) {
        const dx = (x - CX) / RX;
        const dy = (y - (CY + WALL_H)) / RY;
        return dx * dx + dy * dy <= 1.0;
      }
      return false;
    }

    _buildSpongeCore() {
      const sp = this.spongeLayer.ctx;
      sp.clearRect(0, 0, 960, 600);
      const cakeImg = AssetBank.get('cake_whole');
      if (cakeImg) {
        const tmp = createLayer(960, 600);
        tmp.ctx.drawImage(cakeImg, CAKE_X, CAKE_Y, CAKE_W, CAKE_H);
        const d = tmp.ctx.getImageData(0, 0, 960, 600).data;
        for (let i = 0; i < 960 * 600; i++) {
          this.cakeAlpha[i] = d[i * 4 + 3] > 60 ? 1 : 0;
        }
      }

      const rand = mulberry32(99173);
      sp.save();
      sp.beginPath();
      sp.ellipse(CX, CY + WALL_H, RX - 10, RY - 10, 0, 0, Math.PI);
      sp.lineTo(CX - RX + 10, CY - 8);
      sp.ellipse(CX, CY - 8, RX - 10, RY - 10, 0, Math.PI, 0, false);
      sp.closePath();
      sp.clip();

      sp.fillStyle = '#e2b665';
      sp.fillRect(CX - RX, CY - RY - 20, RX * 2, RY * 2 + WALL_H + 30);

      for (let i = 0; i < 620; i++) {
        const px = CX - RX + rand() * RX * 2;
        const py = CY - RY + rand() * (RY * 2 + WALL_H);
        sp.fillStyle = rand() > 0.5 ? 'rgba(95, 55, 22, 0.25)' : 'rgba(255, 238, 192, 0.28)';
        sp.fillRect(px, py, 2 + rand() * 2, 2 + rand() * 2);
      }

      // 옆면 딸기잼 샌드 띠 (아서 래컴 세피아 펜선 + 불규칙 스폰지 결)
      sp.fillStyle = '#b42938';
      sp.beginPath();
      sp.moveTo(CX - RX + 12, CY + WALL_H * 0.45);
      for (let x = CX - RX + 12; x <= CX + RX - 12; x += 18) {
        sp.lineTo(x, CY + WALL_H * 0.48 + Math.sin(x * 0.09) * 5);
      }
      for (let x = CX + RX - 12; x >= CX - RX + 12; x -= 18) {
        sp.lineTo(x, CY + WALL_H * 0.62 + Math.cos(x * 0.08) * 5);
      }
      sp.closePath();
      sp.fill();
      sp.strokeStyle = '#331c12';
      sp.lineWidth = 1.6;
      sp.stroke();

      // 정중앙 불규칙 딸기 잼 코어 + 세피아 펜 해칭선
      sp.fillStyle = '#a41c2f';
      sp.beginPath();
      sp.ellipse(CX, CY - 4, 42, 22, -0.08, 0, Math.PI * 2);
      sp.fill();
      sp.stroke();
      sp.strokeStyle = 'rgba(51, 28, 18, 0.32)';
      sp.lineWidth = 1.2;
      for (let k = -4; k <= 4; k++) {
        sp.beginPath();
        sp.moveTo(CX + k * 20, CY - 26);
        sp.lineTo(CX + k * 20 - 8, CY + 24);
        sp.stroke();
      }
      sp.restore();
    }

    reset(silent = false) {
      this.grid.reset();
      this.creamMask.fill(0);
      this.tableSmear.ctx.clearRect(0, 0, 960, 600);
      this.plungeTimer = 0;
      this.plunged = false;
      this.dimplePos = null;
      this.dragMode = null;
      this.dragTarget = null;
      this.lastPtr = null;
      this.carryCream = 0;

      // 스탠드 기울임·전복 상태
      this.standTilt = 0;
      this.toppled = false;
      this.toppleDir = 1;
      this.cakePos = { x: 0, y: 0, rot: 0, vx: 0, vy: 0, vRot: 0, landed: true };

      const cc = this.creamLayer.ctx;
      cc.clearRect(0, 0, 960, 600);

      const cakeImg = AssetBank.get('cake_whole');
      if (cakeImg) {
        cc.drawImage(cakeImg, CAKE_X, CAKE_Y, CAKE_W, CAKE_H);
        const img = cc.getImageData(CAKE_X, CAKE_Y, CAKE_W, CAKE_H).data;
        for (let py = 0; py < CAKE_H; py++) {
          for (let px = 0; px < CAKE_W; px++) {
            if (img[(py * CAKE_W + px) * 4 + 3] > 60) {
              this.creamMask[(CAKE_Y + py) * 960 + (CAKE_X + px)] = 1.0;
            }
          }
        }
      }

      // 집어 던지고 터뜨릴 수 있는 인터랙티브 딸기 5알(원화 위 딸기와 1:1 매칭, 떼어낼 때 실체화) + 무언 초콜릿 웨이퍼
      this.toppings = [
        { kind: 'strawberry', x: CX - 26, y: CY - 34, vx: 0, vy: 0, r: 17, rot: -0.15, vRot: 0, squashed: 0, burst: false, detached: false },
        { kind: 'strawberry', x: CX + 28, y: CY - 32, vx: 0, vy: 0, r: 17, rot: 0.22, vRot: 0, squashed: 0, burst: false, detached: false },
        { kind: 'strawberry', x: CX - 48, y: CY - 4, vx: 0, vy: 0, r: 16, rot: -0.2, vRot: 0, squashed: 0, burst: false, detached: false },
        { kind: 'strawberry', x: CX, y: CY + 4, vx: 0, vy: 0, r: 18, rot: 0.06, vRot: 0, squashed: 0, burst: false, detached: false },
        { kind: 'strawberry', x: CX + 48, y: CY - 2, vx: 0, vy: 0, r: 16, rot: 0.18, vRot: 0, squashed: 0, burst: false, detached: false },
        { kind: 'plaque', x: CX, y: CY + 36, vx: 0, vy: 0, r: 20, rot: -0.04, vRot: 0, squashed: 0, burst: false, detached: true },
      ];

      if (!silent) {
        this.fx.spawnSparkles(CX, CY, 16, 100, '#fff7dc');
      }
    }

    setTool(id) {
      this.tool = id;
    }

    getProgress() {
      let knocked = 0;
      for (const top of this.toppings) {
        if (top.burst || top.squashed > 0.25 || !this._isInCakeTop(top.x, top.y)) knocked++;
      }
      const topRatio = knocked / Math.max(1, this.toppings.length);
      const toppleBonus = this.toppled ? 0.26 : Math.abs(this.standTilt) * 0.15;
      return clamp(this.grid.progress() * 0.96 + topRatio * 0.32 + toppleBonus, 0, 1);
    }

    _worldToCakeLocal(wx, wy) {
      if (!this.toppled) return { x: wx, y: wy };
      const ox = CX + this.cakePos.x;
      const oy = CY + this.cakePos.y;
      const dx = wx - ox;
      const dy = wy - oy;
      const c = Math.cos(-this.cakePos.rot);
      const s = Math.sin(-this.cakePos.rot);
      return {
        x: CX + dx * c - dy * s,
        y: CY + dx * s + dy * c,
      };
    }

    _burstBerry(top, wx, wy) {
      if (top.kind !== 'strawberry' || top.burst) return;
      top.burst = true;
      top.squashed = 1.0;
      this.fx.shake(4.2);
      window.ForbiddenAudio.play('berrySquish');
      this.fx.spawnCreamBlobs(wx, wy, 12, '#c42b33');
      this._paintJuiceSplash(wx, wy, 24);
    }

    _paintJuiceSplash(wx, wy, rad = 20) {
      const onMirror = Math.hypot((wx - 144) / 72, (wy - 172) / 110) <= 1.0;
      if (wy < 345 && !onMirror) return;
      const tc = this.tableSmear.ctx;
      tc.save();
      tc.fillStyle = '#b41c2f';
      tc.strokeStyle = '#4f0d15';
      tc.lineWidth = 1.4;
      tc.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = rad * (0.55 + Math.random() * 0.65);
        const px = wx + Math.cos(a) * r;
        const py = wy + Math.sin(a) * r * 0.72;
        if (i === 0) tc.moveTo(px, py);
        else tc.lineTo(px, py);
      }
      tc.closePath();
      tc.fill();
      tc.stroke();
      for (let k = 0; k < 5; k++) {
        tc.fillStyle = '#331c12';
        tc.fillRect(wx + (Math.random() - 0.5) * rad * 1.2, wy + (Math.random() - 0.5) * rad * 0.9, 2, 2.6);
      }
      tc.restore();
    }

    _triggerTopple(dir) {
      if (this.toppled) return;
      this.toppled = true;
      this.toppleDir = dir >= 0 ? 1 : -1;
      this.standTilt = this.toppleDir * 0.24;
      this.cakePos = {
        x: this.toppleDir * 35,
        y: 20,
        rot: this.toppleDir * 0.45,
        vx: this.toppleDir * 285,
        vy: -80,
        vRot: this.toppleDir * 4.2,
        landed: false,
      };
      this.fx.shake(9.5);
      window.ForbiddenAudio.play('cakeTopple');
      this.fx.spawnCreamBlobs(CX, CY + 20, 22, '#fbf5ea');
      this.fx.spawnCreamBlobs(CX, CY + 20, 12, '#c42b33');

      for (const top of this.toppings) {
        top.vx += this.toppleDir * (140 + Math.random() * 110);
        top.vy -= 60 + Math.random() * 90;
        top.vRot += this.toppleDir * (5 + Math.random() * 6);
        top.landY = null;
      }
    }

    _disruptCream(wx, wy, radius, depthCut, jamAmount = 0.22) {
      const local = this._worldToCakeLocal(wx, wy);
      const cx = local.x;
      const cy = local.y;
      const cc = this.creamLayer.ctx;
      const x0 = Math.max(0, Math.floor(cx - radius - 4));
      const x1 = Math.min(959, Math.ceil(cx + radius + 4));
      const y0 = Math.max(0, Math.floor(cy - radius - 4));
      const y1 = Math.min(599, Math.ceil(cy + radius + 4));
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      if (w <= 0 || h <= 0) return;

      const img = cc.getImageData(x0, y0, w, h);
      const data = img.data;

      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          if (!this._isInCakeBody(px, py)) continue;
          const d = Math.hypot(px - cx, py - cy);
          const wobble = Math.sin(Math.atan2(py - cy, px - cx) * 5 + cx * 0.13) * 0.14;
          const cutRad = radius * (0.76 + wobble);
          if (d > radius + 3) continue;
          const pIdx = ((py - y0) * w + (px - x0)) * 4;
          const mIdx = py * 960 + px;

          if (d < cutRad) {
            const cut = (1 - d / cutRad) * depthCut * 1.6;
            this.creamMask[mIdx] = clamp(this.creamMask[mIdx] - cut, 0, 1.2);
            data[pIdx + 3] = Math.min(data[pIdx + 3], Math.round(255 * clamp(this.creamMask[mIdx], 0, 1)));
          } else if (this.creamMask[mIdx] >= 0.42) {
            const edgeFade = 1 - (d - cutRad) / Math.max(1, radius + 3 - cutRad);
            this.creamMask[mIdx] = clamp(this.creamMask[mIdx] + 0.06 * edgeFade, 0, 1.15);
            const rimShade = edgeFade < 0.35 ? 216 : 244;
            data[pIdx] = rimShade;
            data[pIdx + 1] = rimShade - 10;
            data[pIdx + 2] = rimShade - 24;
            data[pIdx + 3] = Math.max(data[pIdx + 3], Math.round(215 * clamp(edgeFade + 0.35, 0, 1)));
          }
        }
      }
      cc.putImageData(img, x0, y0);

      cc.save();
      cc.beginPath();
      cc.ellipse(CX, CY + WALL_H, RX + 2, RY + 2, 0, 0, Math.PI);
      cc.lineTo(CX - RX - 2, CY - 8);
      cc.ellipse(CX, CY - 8, RX + 2, RY + 2, 0, Math.PI, 0, false);
      cc.closePath();
      cc.clip();

      const lumps = Math.max(2, Math.round(radius / 18));
      for (let i = 0; i < lumps; i++) {
        const ang = Math.random() * Math.PI * 2;
        const distRim = radius * (0.76 + Math.random() * 0.22);
        const lx = cx + Math.cos(ang) * distRim;
        const ly = cy + Math.sin(ang) * distRim * 0.65;
        const mAt = this.creamMask[clamp(Math.round(ly), 0, 599) * 960 + clamp(Math.round(lx), 0, 959)];
        if (mAt < 0.35) continue;
        const lr = 3.5 + Math.random() * 4.5;
        cc.fillStyle = Math.random() < 0.5 ? '#f5ebda' : '#e4d5bc';
        cc.strokeStyle = '#331c12';
        cc.lineWidth = 1.5;
        cc.beginPath();
        for (let v = 0; v < 6; v++) {
          const va = (v / 6) * Math.PI * 2;
          const vr = lr * (0.65 + Math.random() * 0.45);
          const vx = lx + Math.cos(va) * vr;
          const vy = ly + Math.sin(va) * vr * 0.72;
          if (v === 0) cc.moveTo(vx, vy);
          else cc.lineTo(vx, vy);
        }
        cc.closePath();
        cc.fill();
        cc.stroke();
      }

      if (jamAmount > 0.12) {
        cc.fillStyle = '#b41c2f';
        cc.strokeStyle = '#4f0d15';
        cc.lineWidth = 1.4;
        cc.beginPath();
        const pts = 7;
        for (let v = 0; v < pts; v++) {
          const va = (v / pts) * Math.PI * 2;
          const vr = radius * (0.28 + Math.random() * 0.32);
          const vx = cx + Math.cos(va) * vr;
          const vy = cy + Math.sin(va) * vr * 0.66;
          if (v === 0) cc.moveTo(vx, vy);
          else cc.lineTo(vx, vy);
        }
        cc.closePath();
        cc.fill();
        cc.stroke();
      }
      cc.restore();

      for (const top of this.toppings) {
        if (this.dragTarget === top) continue;
        const td = dist(wx, wy, top.x, top.y);
        if (td < radius + top.r * 0.7) {
          const ang = Math.atan2(top.y - wy, top.x - wx) + (Math.random() - 0.5) * 0.5;
          const force = (1 - td / (radius + top.r + 1)) * (depthCut * 250);
          top.vx += Math.cos(ang) * force;
          top.vy += Math.sin(ang) * force;
          top.vRot += (Math.random() - 0.5) * 9;
          top.squashed = clamp(top.squashed + depthCut * 0.48, 0, 1);
          if (top.kind === 'strawberry' && top.squashed > 0.75 && !top.burst) {
            this._burstBerry(top, top.x, top.y);
          }
        }
      }

      this.grid.markCircle(cx, cy, radius * 0.9, depthCut * 0.88);
    }

    _smearOutside(x0, y0, x1, y1) {
      if (!this.carryCream || this.carryCream <= 0.05) return;
      const tc = this.tableSmear.ctx;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      walkSegment(x0, y0, x1, y1, 8, (px, py) => {
        if (this.carryCream <= 0.05) return;
        const onMirror = Math.hypot((px - 144) / 72, (py - 172) / 110) <= 1.0;
        const onTable = px >= 24 && px <= 936 && py >= 348 && py <= 505;
        if (!onMirror && !onTable) return;
        tc.save();
        tc.fillStyle = Math.random() < 0.32 ? '#b41c2f' : '#fbf4e7';
        tc.strokeStyle = '#331c12';
        tc.lineWidth = 1.3;
        tc.beginPath();
        tc.ellipse(px, py, 6 + Math.random() * 4.5, 3.8 + Math.random() * 2.5, ang, 0, Math.PI * 2);
        tc.fill();
        tc.stroke();
        tc.restore();
        this.carryCream = clamp(this.carryCream - 0.015, 0, 1);
      });
    }

    onPointerDown(x, y) {
      this.lastPtr = { x, y };

      // 1) 딸기·초콜릿 장식 직접 집기 (손가락/주걱일 때 바로 집어 던지거나 터뜨리기 가능)
      if (this.tool !== 'palm') {
        for (let i = this.toppings.length - 1; i >= 0; i--) {
          const top = this.toppings[i];
          if (dist(x, y, top.x, top.y) < top.r + 8) {
            this.dragMode = 'topping';
            this.dragTarget = top;
            if (!top.detached) { top.detached = true; this._disruptCream(top.x, top.y, 16, 0.55, 0.2); }
            top.vx = 0;
            top.vy = 0;
            top.landY = null;
            if (top.kind === 'strawberry' && this.tool === 'spatula') {
              this._burstBerry(top, top.x, top.y);
            } else {
              window.ForbiddenAudio.play('uiClick', { rateMul: 1.15 });
            }
            return;
          }
        }
      }

      // 2) 스탠드 기둥·받침 잡기 -> 기울여 통째로 엎기!
      if (!this.toppled && x >= 440 && x <= 646 && y >= 295 && y <= 485) {
        this.dragMode = 'stand';
        return;
      }

      const local = this._worldToCakeLocal(x, y);
      if (!this._isInCakeBody(local.x, local.y)) {
        this.dragMode = 'smear';
        this._smearOutside(x, y, x + 1, y + 1);
        return;
      }

      this.dragMode = 'cake';
      this.carryCream = 1.0;
      if (this.tool === 'finger') {
        this.dimplePos = { x, y, t: 0 };
        this.plunged = false;
      } else if (this.tool === 'spatula') {
        this._disruptCream(x, y, 25, 0.62, 0.25);
        window.ForbiddenAudio.playThrottled('creamSquish', 90);
        this.fx.spawnCreamBlobs(x, y, 6, '#fbf5ea');
      } else if (this.tool === 'palm') {
        this._disruptCream(x, y, 58, 0.82, 0.32);
        this.fx.shake(7);
        window.ForbiddenAudio.play('creamPlunge', { rateMul: 0.85 });
        this.fx.spawnCreamBlobs(x, y, 16, '#fbf5ea');
        this.fx.spawnCreamBlobs(x, y, 6, '#c42b33');
      }
    }

    onPointerMove(x, y) {
      if (!this.dragMode || !this.lastPtr) return;
      const dx = x - this.lastPtr.x;
      const dy = y - this.lastPtr.y;
      const d = Math.hypot(dx, dy);
      if (d < 2) return;

      if (this.dragMode === 'topping' && this.dragTarget) {
        const top = this.dragTarget;
        top.x = clamp(x, 60, 900);
        top.y = clamp(y, 60, 490);
        top.vx = dx * 16;
        top.vy = dy * 16;
        top.rot += dx * 0.03;
        if (top.kind === 'strawberry' && (top.burst || d > 28)) {
          this._burstBerry(top, top.x, top.y);
          this._paintJuiceSplash(top.x, top.y, 12);
        }
      } else if (this.dragMode === 'stand' && !this.toppled) {
        this.standTilt = clamp(this.standTilt + dx * 0.0042, -0.38, 0.38);
        if (Math.abs(dx) > 4) {
          window.ForbiddenAudio.playThrottled('waxBend', 150, { rateMul: 0.85 + Math.abs(this.standTilt) });
        }
        if (Math.abs(this.standTilt) >= 0.28) {
          this._triggerTopple(this.standTilt >= 0 ? 1 : -1);
          this.dragMode = null;
        }
      } else if (this.dragMode === 'cake' || this.dragMode === 'smear') {
        const local = this._worldToCakeLocal(x, y);
        if (this.tool === 'finger' && !this.plunged && d > 10 && this._isInCakeBody(local.x, local.y)) {
          this._triggerPlunge(x, y);
        }

        // 옆으로 강하게 밀어젖히면 케이크 스탠드도 기울다 전복 가능!
        if (!this.toppled && this.tool === 'palm' && Math.abs(dx) > 14) {
          this.standTilt = clamp(this.standTilt + dx * 0.0032, -0.38, 0.38);
          if (Math.abs(this.standTilt) >= 0.28) {
            this._triggerTopple(this.standTilt >= 0 ? 1 : -1);
          }
        }

        walkSegment(this.lastPtr.x, this.lastPtr.y, x, y, 6, (px, py) => {
          const loc = this._worldToCakeLocal(px, py);
          if (!this._isInCakeBody(loc.x, loc.y)) {
            this._smearOutside(this.lastPtr.x, this.lastPtr.y, px, py);
            return;
          }
          this.carryCream = clamp(this.carryCream + 0.08, 0, 1);
          if (this.tool === 'finger') this._disruptCream(px, py, 19, 0.55, 0.28);
          else if (this.tool === 'spatula') this._disruptCream(px, py, 28, 0.45, 0.32);
          else this._disruptCream(px, py, 40, 0.35, 0.26);
        });

        if (this._isInCakeBody(local.x, local.y)) {
          window.ForbiddenAudio.playThrottled('creamSquish', 95, { rateMul: 0.9 + Math.min(0.25, d * 0.008) });
          if (Math.random() < 0.38) this.fx.spawnCreamBlobs(x, y, 2, '#fbf5ea');
        }
      }
      this.lastPtr = { x, y };
    }

    onPointerUp() {
      if (this.dimplePos && !this.plunged) {
        this._triggerPlunge(this.dimplePos.x, this.dimplePos.y);
      }
      this.dragMode = null;
      this.dragTarget = null;
      this.dimplePos = null;
      this.plunged = false;
      this.lastPtr = null;
    }

    _triggerPlunge(x, y) {
      this.plunged = true;
      this.dimplePos = null;
      this._disruptCream(x, y, 32, 0.92, 0.28);
      this.fx.shake(4.5);
      window.ForbiddenAudio.play('creamPlunge');
      this.fx.spawnCreamBlobs(x, y, 12, '#fbf5ea');
      this.fx.spawnCreamBlobs(x, y, 4, '#c42b33');
    }

    update(dt) {
      if (this.dimplePos && !this.plunged) {
        this.dimplePos.t += dt;
        if (this.dimplePos.t >= 0.065) {
          this._triggerPlunge(this.dimplePos.x, this.dimplePos.y);
        }
      }

      if (!this.toppled && this.dragMode !== 'stand') {
        this.standTilt = lerp(this.standTilt, 0, clamp(dt * 7, 0, 1));
      }

      if (this.toppled && !this.cakePos.landed) {
        const cp = this.cakePos;
        cp.vy += 680 * dt;
        cp.x = clamp(cp.x + cp.vx * dt, -220, 255);
        cp.y += cp.vy * dt;
        cp.rot += cp.vRot * dt;
        if (cp.y >= 186) {
          cp.y = 186;
          cp.landed = true;
          cp.vx = 0;
          cp.vy = 0;
          cp.vRot = 0;
          this.fx.shake(6.5);
          this._paintJuiceSplash(CX + cp.x, CY + cp.y + 30, 38);
        }
      }

      for (const top of this.toppings) {
        if (this.dragTarget === top) continue;
        if (this.toppled || !this._isInCakeTop(top.x, top.y)) {
          if (top.landY == null) {
            const onWing = !this.toppled && Math.abs(top.x - CX) >= 108 && Math.abs(top.x - CX) <= 136 && top.y < 284;
            if (onWing) {
              top.landY = 262 + Math.random() * 14;
            } else {
              if (Math.abs(top.x - CX) < 62) {
                top.vx += (top.x >= CX ? 1 : -1) * 95;
              }
              top.landY = 406 + Math.random() * 26;
            }
          }
          if (top.y < top.landY || top.vy < 0) {
            top.vy += 760 * dt;
            top.x = clamp(top.x + top.vx * dt, 90, 860);
            top.y += top.vy * dt;
            top.rot += top.vRot * dt;
            top.vx *= Math.pow(0.18, dt);
            top.vRot *= Math.pow(0.22, dt);
            if (top.y >= top.landY && top.vy > 0) {
              top.y = top.landY;
              top.vy = 0;
              top.vx *= 0.25;
              top.vRot = 0;
              top.squashed = clamp(top.squashed + 0.18, 0, 1);
              if (top.kind === 'strawberry' && Math.abs(top.vx) + top.squashed > 0.65) {
                this._burstBerry(top, top.x, top.y);
              }
            }
          }
        } else if (Math.abs(top.vx) > 0.5 || Math.abs(top.vy) > 0.5) {
          top.x = clamp(top.x + top.vx * dt, 410, 680);
          top.y = clamp(top.y + top.vy * dt, CY - RY - 6, CY + RY + 18);
          top.rot += top.vRot * dt;
          top.vx *= Math.pow(0.03, dt);
          top.vy *= Math.pow(0.03, dt);
          top.vRot *= Math.pow(0.03, dt);
        }
      }
    }

    render(ctx, pointer) {
      const bg = AssetBank.get('bg_vanity');
      if (bg) ctx.drawImage(bg, 0, 0, 960, 600);
      ctx.fillStyle = 'rgba(32, 14, 22, 0.24)';
      ctx.fillRect(0, 0, 960, 600);

      // 거울·테이블 위 튄 딸기즙·생크림 레이어
      ctx.drawImage(this.tableSmear.canvas, 0, 0);

      // 케이크 스탠드 (기울임 적용)
      const stand = AssetBank.get('cake_stand');
      if (stand) {
        ctx.save();
        ctx.translate(CX, 468);
        ctx.rotate(this.standTilt);
        ctx.drawImage(stand, STAND_X - CX, STAND_Y - 468, STAND_W, STAND_H);
        ctx.restore();
      }

      // 케이크 본체 (스폰지 + 크림 원화, 전복 시 함께 기울어 떨어짐)
      ctx.save();
      if (this.toppled) {
        ctx.translate(CX + this.cakePos.x, CY + this.cakePos.y);
        ctx.rotate(this.cakePos.rot);
        ctx.translate(-CX, -CY);
      } else if (Math.abs(this.standTilt) > 0.002) {
        ctx.translate(CX, 468);
        ctx.rotate(this.standTilt);
        ctx.translate(-CX, -468);
      }
      ctx.drawImage(this.spongeLayer.canvas, 0, 0);
      ctx.drawImage(this.creamLayer.canvas, 0, 0);
      ctx.restore();

      for (const top of this.toppings) {
        if (top.detached || this.toppled || top.squashed > 0 || Math.hypot(top.vx, top.vy) > 4) this._drawTopping(ctx, top);
      }

      if (this.dimplePos && !this.plunged) {
        const k = clamp(this.dimplePos.t / 0.065, 0, 1);
        ctx.save();
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(this.dimplePos.x, this.dimplePos.y, 16 + k * 8, 10 + k * 5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (pointer.inside) {
        this._drawCursor(ctx, pointer);
      }
    }

    _drawTopping(ctx, t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot);
      ctx.scale(1 + t.squashed * 0.42, 1 - t.squashed * 0.48);

      if (t.kind === 'strawberry') {
        ctx.fillStyle = t.burst ? '#9e1925' : '#c42b33';
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, t.r);
        ctx.quadraticCurveTo(t.r, t.r * 0.2, t.r * 0.78, -t.r * 0.65);
        ctx.quadraticCurveTo(0, -t.r * 0.98, -t.r * 0.78, -t.r * 0.65);
        ctx.quadraticCurveTo(-t.r, t.r * 0.2, 0, t.r);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#331c12';
        for (let k = -2; k <= 2; k++) {
          ctx.fillRect(k * 3.5 - 0.5, -2 + Math.abs(k) * 2, 1.4, 2.2);
        }

        ctx.fillStyle = '#5a6e3e';
        for (let k = 0; k < 5; k++) {
          const a = -Math.PI / 2 + (k - 2) * 0.48;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * 6, -t.r * 0.68 + Math.sin(a) * 2.5, 6, 2.6, a, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // 무언 초콜릿 장식 웨이퍼
        ctx.fillStyle = '#3b211a';
        ctx.strokeStyle = '#1f100c';
        ctx.lineWidth = 2;
        roundRectPath(ctx, -26, -10, 52, 20, 8);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#e6ba6c';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-16, 2);
        ctx.quadraticCurveTo(-8, -6, 0, 1);
        ctx.quadraticCurveTo(8, 7, 16, -2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawCursor(ctx, pointer) {
      const key = this.tool === 'finger' ? 'ico_finger' : (this.tool === 'spatula' ? 'ico_spatula' : 'ico_palm');
      const ico = AssetBank.get(key);
      ctx.save();
      ctx.translate(pointer.x, pointer.y);
      if (this.carryCream > 0.08 && this.dragMode !== 'topping') {
        ctx.fillStyle = '#fbf5ea';
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(2, 2, 5 + this.carryCream * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (ico) ctx.drawImage(ico, -16, -6, 54, 54);
      ctx.restore();
    }
  }

  window.StageCake = StageCake;
})();
