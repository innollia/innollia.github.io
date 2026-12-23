// Stage 4: 새 카빙 비누 — soap_bar.png + soap_dish.png 기반 칼날 리본 슬라이스·중앙 반동강 파단·접시 탈출·화장대 문지르기
(() => {
  'use strict';

  const { clamp, createLayer, walkSegment, DamageGrid, AssetBank } = window.TactileUtils;

  // soap_dish.png (428x258 at 338,198): 거울 오른쪽·하단 트레이 위 여유 확보
  const DISH_X = 338;
  const DISH_Y = 198;
  const DISH_W = 428;
  const DISH_H = 258;
  const SOAP_X = 412;
  const SOAP_Y = 224;
  const SOAP_W = 280;
  const SOAP_H = 168;
  const SOAP_R = 22;
  const SOAP_TAPER = 10;

  class StageSoap {
    constructor(fx) {
      this.fx = fx;
      this.id = 'soap';
      this.name = '04 비누';
      this.iconSrc = 'assets/ui/ico_soap.png';
      this.tools = [
        { id: 'blade', label: '커터 슬라이스', iconSrc: 'assets/ui/ico_blade.png' },
        { id: 'nail', label: '손톱 파내기', iconSrc: 'assets/ui/ico_nail.png' },
      ];
      this.tool = 'blade';

      // 비누 자체 로컬 캔버스 (SOAP_W x SOAP_H) + 반쪽 분리용 캔버스 2개
      this.barLayer = createLayer(SOAP_W, SOAP_H);
      this.leftLayer = createLayer(SOAP_W, SOAP_H);
      this.rightLayer = createLayer(SOAP_W, SOAP_H);
      this.barMask = new Uint8Array(SOAP_W * SOAP_H);
      this.depth = new Float32Array(SOAP_W * SOAP_H);

      // 화장대·접시 위 쌓이는 리본 조각 및 미끄러운 비누 문지름 자국
      this.tableSmear = createLayer(960, 600);
      this.shavingsLayer = createLayer(960, 600);

      this.grid = new DamageGrid(SOAP_X + 12, SOAP_Y + 12, SOAP_W - 24, SOAP_H - 24, 14, (px, py) => {
        const lx = Math.floor(px - SOAP_X);
        const ly = Math.floor(py - SOAP_Y);
        if (lx < 0 || lx >= SOAP_W || ly < 0 || ly >= SOAP_H) return false;
        return this.barMask[ly * SOAP_W + lx] === 1;
      });

      this.reset(true);
    }

    _fallbackSoapPath(ctx, ox = 0, oy = 0) {
      const r = SOAP_R;
      const t = SOAP_TAPER;
      const x0 = 6 + ox;
      const y0 = 10 + oy;
      const x1 = SOAP_W - 6 + ox;
      const y1 = SOAP_H - 18 + oy;
      ctx.beginPath();
      ctx.moveTo(x0 + t + r, y0);
      ctx.lineTo(x1 - t - r, y0);
      ctx.quadraticCurveTo(x1 - t, y0, x1 - t + 2, y0 + r);
      ctx.lineTo(x1, y1 - r);
      ctx.quadraticCurveTo(x1, y1, x1 - r, y1);
      ctx.lineTo(x0 + r, y1);
      ctx.quadraticCurveTo(x0, y1, x0, y1 - r);
      ctx.lineTo(x0 + t - 2, y0 + r);
      ctx.quadraticCurveTo(x0 + t, y0, x0 + t + r, y0);
      ctx.closePath();
    }

    _renderFreshBar() {
      const bc = this.barLayer.ctx;
      bc.clearRect(0, 0, SOAP_W, SOAP_H);
      const img = AssetBank.get('soap_bar');
      if (img && img.naturalWidth > 0) {
        // 등비율 contain으로 비누 캔버스 중앙 배치
        const scale = Math.min((SOAP_W - 8) / img.naturalWidth, (SOAP_H - 8) / img.naturalHeight);
        const dw = Math.round(img.naturalWidth * scale);
        const dh = Math.round(img.naturalHeight * scale);
        const dx = Math.round((SOAP_W - dw) * 0.5);
        const dy = Math.round((SOAP_H - dh) * 0.5);
        bc.drawImage(img, dx, dy, dw, dh);
      } else {
        // 에셋 폴백
        bc.fillStyle = '#d3cfb8';
        bc.strokeStyle = '#331c12';
        bc.lineWidth = 2.4;
        this._fallbackSoapPath(bc, 0, 11);
        bc.fill();
        bc.stroke();

        bc.save();
        this._fallbackSoapPath(bc, 0, 0);
        bc.fillStyle = '#efeadd';
        bc.fill();
        bc.stroke();
        bc.clip();
        const midX = SOAP_W * 0.5;
        const midY = SOAP_H * 0.46;
        bc.strokeStyle = 'rgba(51, 28, 18, 0.34)';
        bc.lineWidth = 1.6;
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2;
          bc.beginPath();
          bc.ellipse(midX + Math.cos(ang) * 14, midY + Math.sin(ang) * 9, 11, 6, ang, 0, Math.PI * 2);
          bc.stroke();
        }
        bc.restore();
      }

      const pxData = bc.getImageData(0, 0, SOAP_W, SOAP_H).data;
      for (let i = 0; i < SOAP_W * SOAP_H; i++) {
        this.barMask[i] = pxData[i * 4 + 3] > 28 ? 1 : 0;
      }
      this.barReady = !!(img && img.naturalWidth > 0);
    }

    reset(silent = false) {
      this._renderFreshBar();
      this.grid = new DamageGrid(SOAP_X + 12, SOAP_Y + 12, SOAP_W - 24, SOAP_H - 24, 14, (px, py) => {
        const lx = Math.floor(px - SOAP_X);
        const ly = Math.floor(py - SOAP_Y);
        if (lx < 0 || lx >= SOAP_W || ly < 0 || ly >= SOAP_H) return false;
        return this.barMask[ly * SOAP_W + lx] === 1;
      });
      this.depth.fill(1.0);
      this.tableSmear.ctx.clearRect(0, 0, 960, 600);
      this.shavingsLayer.ctx.clearRect(0, 0, 960, 600);
      this.leftLayer.ctx.clearRect(0, 0, SOAP_W, SOAP_H);
      this.rightLayer.ctx.clearRect(0, 0, SOAP_W, SOAP_H);

      // 비누 통째 위치·각도 (접시 밖으로 끌어내기 가능)
      this.barPos = { x: SOAP_X + SOAP_W * 0.5, y: SOAP_Y + SOAP_H * 0.5, angle: 0 };
      this.outOfDish = false;

      // 중앙 파단(두 동강) 상태
      this.splitStress = 0;
      this.isSplit = false;
      this.splitLine = [];
      this.halves = []; // [{ side: -1|1, x, y, vx, vy, angle, va, layer }]

      // 상호작용 가능한 리본 조각
      this.ribbons = [];

      this.dragActive = false;
      this.dragMode = null; // 'carve' | 'bar' | 'half' | 'ribbon'
      this.activeHalf = null;
      this.activeRibbon = null;
      this.dragOffset = { x: 0, y: 0 };
      this.lastPtr = null;
      this.liveCurl = 0;
      this.sliceDist = 0;
      this.smearBonus = 0;

      if (!silent) {
        this.fx.spawnSparkles(SOAP_X + SOAP_W * 0.5, SOAP_Y + SOAP_H * 0.5, 16, 85, '#f4f7dc');
      }
    }

    setTool(id) {
      this.tool = id;
    }

    getProgress() {
      const splitBonus = this.isSplit ? 0.24 : this.splitStress * 0.14;
      const dishBonus = this.outOfDish ? 0.10 : 0;
      return clamp(this.grid.progress() * 1.18 + splitBonus + dishBonus + this.smearBonus, 0, 1);
    }

    _worldToLocal(wx, wy, pose) {
      const dx = wx - pose.x;
      const dy = wy - pose.y;
      const ca = Math.cos(-pose.angle);
      const sa = Math.sin(-pose.angle);
      return {
        lx: dx * ca - dy * sa + SOAP_W * 0.5,
        ly: dx * sa + dy * ca + SOAP_H * 0.5,
      };
    }

    _inActiveMask(lx, ly, side = 0) {
      const ix = Math.floor(lx);
      const iy = Math.floor(ly);
      if (ix < 0 || ix >= SOAP_W || iy < 0 || iy >= SOAP_H) return false;
      if (this.barMask[iy * SOAP_W + ix] !== 1) return false;
      if (side === 0) return true;
      const splitX = this._splitXAt(iy);
      return side < 0 ? lx <= splitX : lx >= splitX;
    }

    _splitXAt(ly) {
      if (!this.splitLine.length) return SOAP_W * 0.5;
      const idx = clamp(Math.floor((ly / SOAP_H) * (this.splitLine.length - 1)), 0, this.splitLine.length - 1);
      return this.splitLine[idx];
    }

    _hitBarEdge(wx, wy) {
      const { lx, ly } = this._worldToLocal(wx, wy, this.barPos);
      if (!this._inActiveMask(lx, ly, 0)) return false;
      // 비누 테두리 근처(안쪽 24px 띠)를 잡으면 통째로 끌어 접시 밖으로 뺄 수 있음
      const edgeDist = Math.min(lx, SOAP_W - lx, ly, SOAP_H - ly);
      return edgeDist < 34;
    }

    _findHitHalf(wx, wy) {
      for (let i = this.halves.length - 1; i >= 0; i--) {
        const h = this.halves[i];
        const { lx, ly } = this._worldToLocal(wx, wy, h);
        if (this._inActiveMask(lx, ly, h.side)) return h;
      }
      return null;
    }

    _findHitRibbon(wx, wy) {
      for (let i = this.ribbons.length - 1; i >= 0; i--) {
        const r = this.ribbons[i];
        if (Math.hypot(wx - r.x, wy - r.y) <= r.size + 10) return r;
      }
      return null;
    }

    _paintTableSoapStreak(x0, y0, x1, y1, width = 14) {
      const tc = this.tableSmear.ctx;
      const d = Math.hypot(x1 - x0, y1 - y0);
      if (d < 4) return;
      tc.save();
      const count = Math.min(3, 1 + Math.floor(d / 18));
      for (let i = 0; i < count; i++) {
        const t = Math.random();
        const px = x0 + (x1 - x0) * t + (Math.random() - 0.5) * width * 0.7;
        const py = y0 + (y1 - y0) * t + (Math.random() - 0.5) * 10;
        const rx = 2.4 + Math.random() * 3.4;
        const ry = 1.6 + Math.random() * 2.2;
        tc.fillStyle = Math.random() < 0.5 ? '#f5f1e2' : '#e4dec9';
        tc.strokeStyle = '#331c12';
        tc.lineWidth = 1.1;
        tc.beginPath();
        tc.ellipse(px, py, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
        tc.fill();
        tc.stroke();
      }
      tc.restore();
      this.smearBonus = Math.min(0.14, this.smearBonus + 0.0028);
    }

    _splitSoap() {
      if (this.isSplit) return;
      this.isSplit = true;
      this.splitStress = 1.0;

      // 지그재그 파단선 생성
      this.splitLine = [];
      let curX = SOAP_W * 0.5 + (Math.random() - 0.5) * 14;
      for (let i = 0; i <= 16; i++) {
        curX = clamp(curX + (Math.random() - 0.5) * 14, SOAP_W * 0.42, SOAP_W * 0.58);
        this.splitLine.push(curX);
      }

      // 좌/우 반쪽 캔버스 분리 복사 + 파단면 세피아 선 강조
      const buildHalf = (targetLayer, isLeft) => {
        const ctx = targetLayer.ctx;
        ctx.clearRect(0, 0, SOAP_W, SOAP_H);
        ctx.save();
        ctx.beginPath();
        if (isLeft) {
          ctx.moveTo(0, 0);
          ctx.lineTo(this.splitLine[0], 0);
          for (let i = 1; i < this.splitLine.length; i++) {
            ctx.lineTo(this.splitLine[i], (i / (this.splitLine.length - 1)) * SOAP_H);
          }
          ctx.lineTo(0, SOAP_H);
        } else {
          ctx.moveTo(SOAP_W, 0);
          ctx.lineTo(this.splitLine[0], 0);
          for (let i = 1; i < this.splitLine.length; i++) {
            ctx.lineTo(this.splitLine[i], (i / (this.splitLine.length - 1)) * SOAP_H);
          }
          ctx.lineTo(SOAP_W, SOAP_H);
        }
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(this.barLayer.canvas, 0, 0);

        // 쪼개진 단면 밝은 속살 + 세피아 윤곽선 (비누 알파 안쪽에만 정확히 마스킹)
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.strokeStyle = '#faf6e8';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        for (let i = 0; i < this.splitLine.length; i++) {
          const sx = this.splitLine[i];
          const sy = (i / (this.splitLine.length - 1)) * SOAP_H;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.restore();
        ctx.restore();
      };

      buildHalf(this.leftLayer, true);
      buildHalf(this.rightLayer, false);

      this.halves = [
        {
          side: -1,
          x: this.barPos.x - 10,
          y: this.barPos.y + 4,
          vx: -105,
          vy: 14,
          angle: this.barPos.angle - 0.05,
          va: -0.75,
          layer: this.leftLayer,
        },
        {
          side: 1,
          x: this.barPos.x + 10,
          y: this.barPos.y + 6,
          vx: 95,
          vy: 18,
          angle: this.barPos.angle + 0.06,
          va: 0.72,
          layer: this.rightLayer,
        },
      ];

      this.fx.shake(7.5);
      window.ForbiddenAudio.play('soapSplit');
      this.fx.spawnSoapChips(this.barPos.x, this.barPos.y, 18, '#f5f1e2');
      this.fx.spawnSparkles(this.barPos.x, this.barPos.y, 12, 70, '#faf6e8');
    }

    _carveLocal(targetLayer, pose, side, wx, wy, radius, cutAmount, mode, vx = 0, vy = 0) {
      const { lx, ly } = this._worldToLocal(wx, wy, pose);
      const x0 = Math.max(0, Math.floor(lx - radius - 2));
      const x1 = Math.min(SOAP_W - 1, Math.ceil(lx + radius + 2));
      const y0 = Math.max(0, Math.floor(ly - radius - 2));
      const y1 = Math.min(SOAP_H - 1, Math.ceil(ly + radius + 2));
      if (x1 < x0 || y1 < y0) return false;

      const sc = targetLayer.ctx;
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const img = sc.getImageData(x0, y0, w, h);
      const data = img.data;
      let carved = false;

      for (let py = y0; py <= y1; py++) {
        const splitX = side !== 0 ? this._splitXAt(py) : -999;
        for (let px = x0; px <= x1; px++) {
          if (!this._inActiveMask(px, py, side)) continue;
          if (side !== 0 && Math.abs(px - splitX) < 8) continue;
          const d = Math.hypot(px - lx, py - ly);
          if (d > radius) continue;

          const idx = py * SOAP_W + px;
          const prev = this.depth[idx];
          if (prev <= 0.14) continue;

          const edge = 1 - d / radius;
          const stepCut = mode === 'blade' ? cutAmount * (edge > 0.2 ? 1 : 0.55) : cutAmount * edge;
          const next = clamp(prev - stepCut, 0.12, 1.0);

          if (next < prev - 0.005) {
            carved = true;
            this.depth[idx] = next;
            const pIdx = ((py - y0) * w + (px - x0)) * 4;
            if (data[pIdx + 3] < 24) continue;
            if (mode === 'blade') {
              const wob = ((px * 7 + py * 13) % 5) * 0.03;
              const isRim = edge < 0.22 - wob && py < ly;
              data[pIdx] = isRim ? 148 : (next < 0.45 ? 184 : 216);
              data[pIdx + 1] = isRim ? 128 : (next < 0.45 ? 178 : 210);
              data[pIdx + 2] = isRim ? 102 : (next < 0.45 ? 148 : 178);
              data[pIdx + 3] = 255;
            } else {
              const rough = 186 + (Math.random() - 0.5) * 26;
              data[pIdx] = clamp(rough + 6, 0, 255);
              data[pIdx + 1] = clamp(rough + 2, 0, 255);
              data[pIdx + 2] = clamp(rough - 16, 0, 255);
              data[pIdx + 3] = 255;
            }
          }
        }
      }

      if (carved) {
        sc.putImageData(img, x0, y0);
        this.grid.markCircle(SOAP_X + lx, SOAP_Y + ly, radius * 0.95, cutAmount * 0.85);

        // 중앙선 근처를 깊게 파면 반동강 파단 응력 축적
        if (!this.isSplit && Math.abs(lx - SOAP_W * 0.5) < 48) {
          const stressAdd = mode === 'nail' ? 0.055 : 0.026;
          this.splitStress = clamp(this.splitStress + stressAdd, 0, 1.0);
          if (this.splitStress >= 1.0) {
            this._splitSoap();
            return true;
          }
        }

        if (mode === 'blade') {
          this.liveCurl = clamp(this.liveCurl + 0.18, 0, 1.0);
          this.sliceDist += Math.hypot(vx, vy) * 0.02 + 2;
          if (this.sliceDist > 36) {
            this.sliceDist = 0;
            this.fx.spawnSoapCurl(wx, wy, vx * 0.45, vy * 0.45, '#f2eee0');
            // 잡아서 밀어볼 수 있는 비누 리본 조각 생성 (최대 26개, 초과는 정적 레이어로 베이크)
            const rx = clamp(wx + (Math.random() - 0.5) * 90, 260, 820);
            const ry = clamp(DISH_Y + DISH_H - 54 + Math.random() * 44, DISH_Y + 150, 480);
            const sz = 8 + Math.random() * 6;
            if (this.ribbons.length < 26) {
              this.ribbons.push({
                x: rx,
                y: ry,
                rot: Math.random() * Math.PI * 2,
                size: sz,
                color: Math.random() < 0.5 ? '#f5f1e2' : '#e4dec9',
              });
            } else {
              this._bakeRibbon(rx, ry, Math.random() * Math.PI * 2, sz, '#f5f1e2');
            }
          }
        }
      }
      return carved;
    }

    _bakeRibbon(x, y, rot, s, color) {
      const sh = this.shavingsLayer.ctx;
      sh.save();
      sh.translate(x, y);
      sh.rotate(rot);
      sh.fillStyle = color;
      sh.strokeStyle = '#331c12';
      sh.lineWidth = 1.6;
      sh.beginPath();
      sh.moveTo(-s, 0);
      sh.quadraticCurveTo(0, -s * 0.95, s, -s * 0.12);
      sh.quadraticCurveTo(s * 0.55, s * 0.55, -s * 0.35, s * 0.32);
      sh.quadraticCurveTo(0, -s * 0.25, s * 0.32, -s * 0.08);
      sh.closePath();
      sh.fill();
      sh.stroke();
      sh.restore();
    }

    onPointerDown(x, y) {
      if (!this.barReady && AssetBank.get('soap_bar')) {
        this._renderFreshBar();
      }
      this.dragActive = true;
      this.lastPtr = { x, y };
      this.liveCurl = 0;
      this.dragMode = null;
      this.activeHalf = null;
      this.activeRibbon = null;

      // 1) 반동강 갈라진 상태면: 반쪽 조각을 칼/손톱으로 깎거나, 테두리 잡으면 화장대로 끌기
      if (this.isSplit) {
        const half = this._findHitHalf(x, y);
        if (half) {
          const { lx, ly } = this._worldToLocal(x, y, half);
          const edgeDist = Math.min(lx, SOAP_W - lx, ly, SOAP_H - ly);
          if (edgeDist < 36 || this.tool === 'nail') {
            this.dragMode = 'half';
            this.activeHalf = half;
            this.dragOffset = { x: x - half.x, y: y - half.y };
            half.vx = 0;
            half.vy = 0;
            half.va = 0;
            window.ForbiddenAudio.playThrottled('soapGouge', 95, { rateMul: 1.08 });
            return;
          }
          this.dragMode = 'carve';
          this.activeHalf = half;
          const hit = this._carveLocal(half.layer, half, half.side, x, y, 13, 0.38, this.tool);
          if (hit) {
            window.ForbiddenAudio.playThrottled('soapSlice', 80);
            this.fx.spawnSoapChips(x, y, 4, '#f7f4e4');
          }
          return;
        }
      } else {
        // 2) 통비누 상태: 비누 안쪽이면 깎기/파내기, 가장자리 34px 띠를 잡으면 통째로 끌기
        const { lx, ly } = this._worldToLocal(x, y, this.barPos);
        if (this._inActiveMask(lx, ly, 0)) {
          if (this._hitBarEdge(x, y) && this.tool === 'nail') {
            this.dragMode = 'bar';
            this.dragOffset = { x: x - this.barPos.x, y: y - this.barPos.y };
            window.ForbiddenAudio.playThrottled('soapGouge', 95, { rateMul: 0.92 });
            return;
          }
          this.dragMode = 'carve';
          if (this.tool === 'nail') {
            const hit = this._carveLocal(this.barLayer, this.barPos, 0, x, y, 16, 0.58, 'nail');
            if (hit) {
              this.fx.shake(3.2);
              window.ForbiddenAudio.play('soapGouge');
              this.fx.spawnSoapChips(x, y, 8, '#f4f0e0');
            }
          } else {
            const hit = this._carveLocal(this.barLayer, this.barPos, 0, x, y, 13, 0.34, 'blade');
            if (hit) {
              window.ForbiddenAudio.playThrottled('soapSlice', 85);
              this.fx.spawnSoapChips(x, y, 3, '#f7f4e4');
            }
          }
          return;
        }
      }

      // 3) 떨어져 나온 리본 조각 잡아서 밀기/으깨기
      const rib = this._findHitRibbon(x, y);
      if (rib) {
        this.dragMode = 'ribbon';
        this.activeRibbon = rib;
        this._paintTableSoapStreak(x, y, x + 2, y + 2, 10);
        window.ForbiddenAudio.playThrottled('soapSlice', 90, { rateMul: 1.18 });
      }
    }

    onPointerMove(x, y) {
      if (!this.dragActive || !this.lastPtr) return;
      const dx = x - this.lastPtr.x;
      const dy = y - this.lastPtr.y;
      const d = Math.hypot(dx, dy);
      if (d < 1.5) return;

      if (this.dragMode === 'bar') {
        const nx = clamp(x - this.dragOffset.x, 120, 840);
        const ny = clamp(y - this.dragOffset.y, 110, 490);
        this._paintTableSoapStreak(this.barPos.x, this.barPos.y + 24, nx, ny + 24, 24);
        this.barPos.x = nx;
        this.barPos.y = ny;
        this.barPos.angle = clamp(this.barPos.angle + dx * 0.0022, -0.45, 0.45);
        if (Math.hypot(nx - (SOAP_X + SOAP_W * 0.5), ny - (SOAP_Y + SOAP_H * 0.5)) > 110) {
          this.outOfDish = true;
        }
        window.ForbiddenAudio.playThrottled('soapSlice', 95, { rateMul: 0.85 });
        this.lastPtr = { x, y };
        return;
      }

      if (this.dragMode === 'half' && this.activeHalf) {
        const h = this.activeHalf;
        const nx = clamp(x - this.dragOffset.x, 100, 860);
        const ny = clamp(y - this.dragOffset.y, 100, 500);
        this._paintTableSoapStreak(h.x, h.y + 18, nx, ny + 18, 18);
        h.x = nx;
        h.y = ny;
        h.angle = clamp(h.angle + dx * 0.004, -1.2, 1.2);
        if (Math.hypot(nx - (SOAP_X + SOAP_W * 0.5), ny - (SOAP_Y + SOAP_H * 0.5)) > 115) {
          this.outOfDish = true;
        }
        window.ForbiddenAudio.playThrottled('soapSlice', 95, { rateMul: 0.96 });
        this.lastPtr = { x, y };
        return;
      }

      if (this.dragMode === 'ribbon' && this.activeRibbon) {
        this._paintTableSoapStreak(this.activeRibbon.x, this.activeRibbon.y, x, y, 10);
        this.activeRibbon.x = clamp(x, 80, 880);
        this.activeRibbon.y = clamp(y, 80, 520);
        this.activeRibbon.rot += d * 0.04;
        this.lastPtr = { x, y };
        return;
      }

      // 깎기/파내기 모드
      let anyCarved = false;
      walkSegment(this.lastPtr.x, this.lastPtr.y, x, y, 5, (px, py) => {
        if (this.isSplit) {
          const half = this.activeHalf || this._findHitHalf(px, py);
          if (!half) return;
          if (this._carveLocal(half.layer, half, half.side, px, py, this.tool === 'blade' ? 12.5 : 13, this.tool === 'blade' ? 0.34 : 0.44, this.tool, dx * 4, dy * 4)) {
            anyCarved = true;
            if (this.tool === 'nail' && Math.random() < 0.35) this.fx.spawnSoapChips(px, py, 2, '#f2eee0');
          }
        } else {
          if (this.tool === 'blade') {
            if (this._carveLocal(this.barLayer, this.barPos, 0, px, py, 12.5, 0.32, 'blade', dx * 4, dy * 4)) anyCarved = true;
          } else {
            if (this._carveLocal(this.barLayer, this.barPos, 0, px, py, 13, 0.42, 'nail')) {
              anyCarved = true;
              if (Math.random() < 0.35) this.fx.spawnSoapChips(px, py, 2, '#f2eee0');
            }
          }
        }
      });

      if (anyCarved) {
        if (this.tool === 'blade') {
          window.ForbiddenAudio.playThrottled('soapSlice', 80, { rateMul: 0.94 + Math.min(0.24, d * 0.008) });
        } else {
          window.ForbiddenAudio.playThrottled('soapGouge', 105, { rateMul: 0.95 + Math.random() * 0.12 });
        }
      } else {
        this.liveCurl = Math.max(0, this.liveCurl - 0.15);
      }

      this.lastPtr = { x, y };
    }

    onPointerUp() {
      if (this.liveCurl > 0.3 && this.lastPtr) {
        this.fx.spawnSoapCurl(this.lastPtr.x, this.lastPtr.y, 20, -25, '#f2eee0');
      }
      this.dragActive = false;
      this.dragMode = null;
      this.activeHalf = null;
      this.activeRibbon = null;
      this.liveCurl = 0;
      this.lastPtr = null;
    }

    update(dt) {
      if (!this.barReady && AssetBank.get('soap_bar')) {
        this._renderFreshBar();
      }
      if (!this.isSplit) return;
      for (const h of this.halves) {
        if (h === this.activeHalf) continue;
        if (Math.hypot(h.vx, h.vy) > 1.2 || Math.abs(h.va) > 0.01) {
          h.x = clamp(h.x + h.vx * dt, 100, 860);
          h.y = clamp(h.y + h.vy * dt, 110, 495);
          h.angle += h.va * dt;
          h.vx *= Math.pow(0.06, dt);
          h.vy *= Math.pow(0.06, dt);
          h.va *= Math.pow(0.06, dt);
        }
      }
    }

    render(ctx, pointer) {
      const bg = AssetBank.get('bg_vanity');
      if (bg) ctx.drawImage(bg, 0, 0, 960, 600);
      ctx.fillStyle = 'rgba(32, 14, 22, 0.24)';
      ctx.fillRect(0, 0, 960, 600);

      // 화장대 테이블 비누 문지름 자국
      ctx.drawImage(this.tableSmear.canvas, 0, 0);

      const dish = AssetBank.get('soap_dish');
      if (dish) ctx.drawImage(dish, DISH_X, DISH_Y, DISH_W, DISH_H);

      // 비누 본체 또는 쪼개진 두 반쪽
      if (!this.isSplit) {
        ctx.save();
        ctx.translate(this.barPos.x, this.barPos.y);
        ctx.rotate(this.barPos.angle);
        // 접시 위 그림자
        ctx.fillStyle = 'rgba(51, 28, 18, 0.22)';
        ctx.beginPath();
        ctx.ellipse(2, SOAP_H * 0.34, SOAP_W * 0.42, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(this.barLayer.canvas, -SOAP_W * 0.5, -SOAP_H * 0.5);

        // 중앙 파단 임박 시 미세한 세피아 균열선 표시
        if (this.splitStress > 0.22) {
          ctx.strokeStyle = `rgba(51, 28, 18, ${clamp(this.splitStress * 0.9, 0.25, 0.9)})`;
          ctx.lineWidth = 1.4 + this.splitStress * 1.4;
          ctx.beginPath();
          const crackH = SOAP_H * 0.68 * this.splitStress;
          ctx.moveTo(0, -crackH * 0.5);
          ctx.lineTo(-5, -crackH * 0.15);
          ctx.lineTo(4, crackH * 0.15);
          ctx.lineTo(-2, crackH * 0.5);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        for (const h of this.halves) {
          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.rotate(h.angle);
          ctx.fillStyle = 'rgba(51, 28, 18, 0.2)';
          ctx.beginPath();
          ctx.ellipse(h.side * 40, SOAP_H * 0.34, SOAP_W * 0.22, 14, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.drawImage(h.layer.canvas, -SOAP_W * 0.5, -SOAP_H * 0.5);
          ctx.restore();
        }
      }

      // 베이크된 리본 조각 + 움직이는 리본 조각들
      ctx.drawImage(this.shavingsLayer.canvas, 0, 0);
      for (const r of this.ribbons) {
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.rot);
        ctx.fillStyle = r.color;
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 1.6;
        const s = r.size;
        ctx.beginPath();
        ctx.moveTo(-s, 0);
        ctx.quadraticCurveTo(0, -s * 0.95, s, -s * 0.12);
        ctx.quadraticCurveTo(s * 0.55, s * 0.55, -s * 0.35, s * 0.32);
        ctx.quadraticCurveTo(0, -s * 0.25, s * 0.32, -s * 0.08);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 칼날 끝에서 실시간으로 말리는 비누 리본 컬
      if (this.tool === 'blade' && this.dragActive && this.liveCurl > 0.15 && pointer.inside) {
        ctx.save();
        ctx.translate(pointer.x - 4, pointer.y - 6);
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 5.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const turns = 1.6 + this.liveCurl * 1.8;
        for (let a = 0; a < turns * Math.PI; a += 0.28) {
          const r = 3 + a * 2.1;
          const rx = Math.cos(a) * r;
          const ry = Math.sin(a) * r - 4;
          if (a === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.stroke();
        ctx.strokeStyle = '#f6f2e2';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.restore();
      }

      if (pointer.inside) {
        this._drawCursor(ctx, pointer);
      }
    }

    _drawCursor(ctx, pointer) {
      const ico = AssetBank.get(this.tool === 'blade' ? 'ico_blade' : 'ico_nail');
      ctx.save();
      ctx.translate(pointer.x, pointer.y);
      if (ico) ctx.drawImage(ico, -14, -6, 52, 52);
      ctx.restore();
    }
  }

  window.StageSoap = StageSoap;
})();
