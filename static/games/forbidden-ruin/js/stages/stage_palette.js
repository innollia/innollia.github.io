// Stage 2: 새 9구 아이섀도우 팔레트 — 뚜껑 개봉·경첩 파단 + 9구 파쇄·파우더 덩어리 + 은색 팬 탈거 + 케이스 흔들어 쏟기
(() => {
  'use strict';

  const { clamp, lerp, dist, createLayer, walkSegment, mulberry32, AssetBank } = window.TactileUtils;

  const CASE_X = 335;
  const CASE_Y = 56;
  const CASE_W = 420;
  const CASE_H = 420;

  const SHADES = [
    { base: '#d98a92', hi: '#f2b5bc', lo: '#9e545d', pattern: 'chevron', shimmer: 0.25 },
    { base: '#dfc4a4', hi: '#f7e6cf', lo: '#a68764', pattern: 'star', shimmer: 0.75 },
    { base: '#783c5c', hi: '#a35d82', lo: '#471e34', pattern: 'diamond', shimmer: 0.25 },
    { base: '#cf9e4c', hi: '#efd08a', lo: '#8c621d', pattern: 'rings', shimmer: 0.65 },
    { base: '#d47463', hi: '#f09f90', lo: '#944335', pattern: 'rosette', shimmer: 0.35 },
    { base: '#507279', hi: '#789fa8', lo: '#2b454b', pattern: 'chevron', shimmer: 0.45 },
    { base: '#eadfcb', hi: '#faf4e8', lo: '#b5a58d', pattern: 'rings', shimmer: 0.55 },
    { base: '#b05e47', hi: '#d6826b', lo: '#703220', pattern: 'diamond', shimmer: 0.2 },
    { base: '#8a6258', hi: '#b5877b', lo: '#57362e', pattern: 'star', shimmer: 0.7 },
  ];

  // 팔레트 경첩 사선 (로컬 420x420 기준)
  function hingeYAt(lx) {
    return 198 - (lx - 150) * 0.165;
  }

  class StagePalette {
    constructor(fx) {
      this.fx = fx;
      this.id = 'palette';
      this.name = '02 섀도우';
      this.iconSrc = 'assets/ui/ico_palette.png';
      this.tools = [
        { id: 'knife', label: '칼날 긁기', iconSrc: 'assets/ui/ico_spatula.png' },
        { id: 'thumb', label: '엄지 누르기', iconSrc: 'assets/ui/ico_finger.png' },
        { id: 'smudge', label: '브러시 섞기', iconSrc: 'assets/ui/ico_brush.png' },
      ];
      this.tool = 'knife';

      this.baseLayer = createLayer(CASE_W, CASE_H);
      this.lidLayer = createLayer(CASE_W, CASE_H);
      this.powderLayer = createLayer(CASE_W, CASE_H);
      this.smudgeLayer = createLayer(960, 600);
      this.panMask = new Int8Array(CASE_W * CASE_H).fill(-1);
      this.caseAlpha = new Uint8Array(CASE_W * CASE_H);
      this.pans = [];

      this._extractPanMasks();
      this.reset(true);
    }

    _extractPanMasks() {
      const caseImg = AssetBank.get('palette_case');
      if (!caseImg) return;

      const tmp = createLayer(CASE_W, CASE_H);
      tmp.ctx.drawImage(caseImg, 0, 0, CASE_W, CASE_H);
      const src = tmp.ctx.getImageData(0, 0, CASE_W, CASE_H);
      const data = src.data;

      // 상단 거울 뚜껑과 하단 9구 본체를 경첩선 기준으로 정밀 분리
      const lidImg = this.lidLayer.ctx.createImageData(CASE_W, CASE_H);
      const baseImg = this.baseLayer.ctx.createImageData(CASE_W, CASE_H);
      for (let y = 0; y < CASE_H; y++) {
        for (let x = 0; x < CASE_W; x++) {
          const i = y * CASE_W + x;
          const p = i * 4;
          const a = data[p + 3];
          this.caseAlpha[i] = a > 55 ? 1 : 0;
          if (a === 0) continue;
          const dst = y < hingeYAt(x) ? lidImg.data : baseImg.data;
          dst[p] = data[p];
          dst[p + 1] = data[p + 1];
          dst[p + 2] = data[p + 2];
          dst[p + 3] = a;
        }
      }
      this.lidLayer.ctx.putImageData(lidImg, 0, 0);
      this.baseLayer.ctx.putImageData(baseImg, 0, 0);

      const vis = new Uint8Array(CASE_W * CASE_H);
      const found = [];

      for (let y = Math.floor(CASE_H * 0.38); y < CASE_H; y++) {
        for (let x = 0; x < CASE_W; x++) {
          const idx = y * CASE_W + x;
          if (vis[idx]) continue;
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const a = data[p + 3];
          if (a > 200 && Math.max(r, g, b) - Math.min(r, g, b) < 24 && r >= 135 && r <= 220) {
            const q = [idx];
            vis[idx] = 1;
            const pixels = [];
            let minX = x;
            let maxX = x;
            let minY = y;
            let maxY = y;

            while (q.length) {
              const cur = q.pop();
              pixels.push(cur);
              const cx = cur % CASE_W;
              const cy = (cur - cx) / CASE_W;
              if (cx < minX) minX = cx;
              if (cx > maxX) maxX = cx;
              if (cy < minY) minY = cy;
              if (cy > maxY) maxY = cy;

              const neigh = [cur - 1, cur + 1, cur - CASE_W, cur + CASE_W];
              for (const n of neigh) {
                if (n < 0 || n >= CASE_W * CASE_H || vis[n]) continue;
                const np = n * 4;
                const nr = data[np];
                const ng = data[np + 1];
                const nb = data[np + 2];
                const na = data[np + 3];
                if (na > 200 && Math.max(nr, ng, nb) - Math.min(nr, ng, nb) < 24 && nr >= 135 && nr <= 220) {
                  vis[n] = 1;
                  q.push(n);
                }
              }
            }

            if (pixels.length > 900) {
              found.push({
                pixels,
                minX,
                maxX,
                minY,
                maxY,
                cx: (minX + maxX) * 0.5,
                cy: (minY + maxY) * 0.5,
              });
            }
          }
        }
      }

      found.sort((a, b) => Math.floor(a.cy / 42) - Math.floor(b.cy / 42) || a.cx - b.cx);
      found.forEach((p, idx) => {
        const shade = SHADES[idx % SHADES.length];
        for (const pix of p.pixels) {
          this.panMask[pix] = idx;
        }
        this.pans.push({
          index: idx,
          pixels: p.pixels,
          minX: p.minX,
          maxX: p.maxX,
          minY: p.minY,
          maxY: p.maxY,
          cx: p.cx,
          cy: p.cy,
          shade,
          depth: new Float32Array(CASE_W * CASE_H),
          metalHitOnce: false,
          pry: 0,
          popped: false,
        });
      });
    }

    reset(silent = false) {
      this.smudgeLayer.ctx.clearRect(0, 0, 960, 600);
      const pc = this.powderLayer.ctx;
      pc.clearRect(0, 0, CASE_W, CASE_H);
      this.carriedColor = null;
      this.dragMode = null;
      this.dragTarget = null;
      this.dragOffset = { x: 0, y: 0 };
      this.lastPtr = null;

      // 뚜껑 개봉/경첩 파단 상태 (살짝 열려 속이 비치는 상태에서 직접 젖혀 열거나 부러뜨림)
      this.lidOpen = 0.42;
      this.lidStress = 0;
      this.lidSnapped = false;
      this.lidPiece = null;
      this.lastLidTick = 0.42;

      // 케이스 흔들기 상태
      this.caseOff = { x: 0, y: 0 };
      this.caseAngle = 0;
      this.shakeEnergy = 0;
      this.spillBonus = 0;

      // 물리 파편(파우더 덩어리 + 탈거된 은색 팬)
      this.chunks = [];
      this.poppedPans = [];

      const rand = mulberry32(44092);
      const stampLayer = createLayer(CASE_W, CASE_H);
      const sc = stampLayer.ctx;
      const dstImg = pc.createImageData(CASE_W, CASE_H);

      for (const pan of this.pans) {
        pan.depth.fill(0);
        for (const pix of pan.pixels) pan.depth[pix] = 1.0;
        pan.metalHitOnce = false;
        pan.pry = 0;
        pan.popped = false;

        sc.clearRect(0, 0, CASE_W, CASE_H);
        sc.fillStyle = pan.shade.base;
        sc.fillRect(pan.minX, pan.minY, pan.maxX - pan.minX + 1, pan.maxY - pan.minY + 1);

        sc.strokeStyle = 'rgba(43, 24, 16, 0.28)';
        sc.lineWidth = 1.3;
        if (pan.shade.pattern === 'chevron') {
          for (let ox = -18; ox <= 18; ox += 10) {
            sc.beginPath();
            sc.moveTo(pan.cx + ox - 6, pan.cy - 16);
            sc.lineTo(pan.cx + ox, pan.cy);
            sc.lineTo(pan.cx + ox - 6, pan.cy + 16);
            sc.stroke();
          }
        } else if (pan.shade.pattern === 'star') {
          for (let a = 0; a < Math.PI; a += Math.PI / 5) {
            sc.beginPath();
            sc.moveTo(pan.cx + Math.cos(a) * 16, pan.cy + Math.sin(a) * 13);
            sc.lineTo(pan.cx - Math.cos(a) * 16, pan.cy - Math.sin(a) * 13);
            sc.stroke();
          }
        } else if (pan.shade.pattern === 'rings') {
          for (let rr = 6; rr <= 18; rr += 6) {
            sc.beginPath();
            sc.ellipse(pan.cx, pan.cy, rr * 1.15, rr * 0.85, -0.15, 0, Math.PI * 2);
            sc.stroke();
          }
        } else if (pan.shade.pattern === 'rosette') {
          for (let k = 0; k < 5; k++) {
            const ang = (k / 5) * Math.PI * 2;
            sc.beginPath();
            sc.ellipse(pan.cx + Math.cos(ang) * 8, pan.cy + Math.sin(ang) * 6.5, 6.5, 4.2, ang, 0, Math.PI * 2);
            sc.stroke();
          }
        } else {
          for (let ox = -20; ox <= 20; ox += 12) {
            sc.beginPath();
            sc.moveTo(pan.cx + ox - 15, pan.cy - 20);
            sc.lineTo(pan.cx + ox + 15, pan.cy + 20);
            sc.stroke();
          }
        }

        const nSp = Math.floor(14 * pan.shade.shimmer);
        for (let s = 0; s < nSp; s++) {
          sc.fillStyle = `rgba(255, 248, 232, ${0.4 + rand() * 0.4})`;
          sc.fillRect(
            pan.minX + 6 + rand() * Math.max(4, pan.maxX - pan.minX - 12),
            pan.minY + 6 + rand() * Math.max(4, pan.maxY - pan.minY - 12),
            1.6,
            1.6
          );
        }

        const srcImg = sc.getImageData(0, 0, CASE_W, CASE_H);
        for (const pix of pan.pixels) {
          const p = pix * 4;
          dstImg.data[p] = srcImg.data[p];
          dstImg.data[p + 1] = srcImg.data[p + 1];
          dstImg.data[p + 2] = srcImg.data[p + 2];
          dstImg.data[p + 3] = 255;
        }
      }
      pc.putImageData(dstImg, 0, 0);

      if (!silent) {
        this.fx.spawnSparkles(CASE_X + CASE_W * 0.5, CASE_Y + CASE_H * 0.65, 18, 100, '#ffdf9e');
      }
    }

    setTool(id) {
      this.tool = id;
    }

    getProgress() {
      if (!this.pans.length) return 0;
      let total = 0;
      let ruined = 0;
      let poppedCount = 0;
      for (const pan of this.pans) {
        total += pan.pixels.length;
        if (pan.popped) {
          ruined += pan.pixels.length;
          poppedCount++;
        } else {
          for (let i = 0; i < pan.pixels.length; i += 2) {
            ruined += (1 - pan.depth[pan.pixels[i]]) * 2;
          }
        }
      }
      const lidBonus = this.lidSnapped ? 0.14 : (this.lidOpen > 0.85 ? 0.04 : 0);
      const popBonus = Math.min(0.24, poppedCount * 0.06);
      return clamp((ruined / total) * 1.75 + lidBonus + popBonus + this.spillBonus, 0, 1);
    }

    _worldToCase(wx, wy) {
      return {
        lx: wx - (CASE_X + this.caseOff.x),
        ly: wy - (CASE_Y + this.caseOff.y),
      };
    }

    _panAt(wx, wy) {
      const { lx, ly } = this._worldToCase(wx, wy);
      const ix = Math.round(lx);
      const iy = Math.round(ly);
      if (ix < 0 || ix >= CASE_W || iy < 0 || iy >= CASE_H) return null;
      const pid = this.panMask[iy * CASE_W + ix];
      if (pid < 0) return null;
      const pan = this.pans[pid];
      return pan && !pan.popped ? pan : null;
    }

    _isOnLid(wx, wy) {
      if (this.lidSnapped) return false;
      const { lx, ly } = this._worldToCase(wx, wy);
      if (lx < 40 || lx > 345) return false;
      const hy = hingeYAt(lx);
      const lidTop = hy - 180 * this.lidOpen;
      return ly >= lidTop - 16 && ly <= hy + 18;
    }

    _isOnCaseRim(wx, wy) {
      const { lx, ly } = this._worldToCase(wx, wy);
      const ix = Math.round(lx);
      const iy = Math.round(ly);
      if (ix < 0 || ix >= CASE_W || iy < 0 || iy >= CASE_H) return false;
      return ly >= hingeYAt(lx) - 8 && this.caseAlpha[iy * CASE_W + ix] === 1 && !this._panAt(wx, wy);
    }

    _spawnChunk(wx, wy, shade) {
      if (this.chunks.length >= 16) this.chunks.shift();
      const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const spd = 70 + Math.random() * 140;
      this.chunks.push({
        x: wx,
        y: wy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        r: 6.5 + Math.random() * 5,
        color: shade.base,
        hi: shade.hi,
        lo: shade.lo,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        size: 1.0,
        floorY: 395 + Math.random() * 75,
        landed: false,
      });
    }

    _snapLid() {
      if (this.lidSnapped) return;
      this.lidSnapped = true;
      this.lidStress = 0;
      this.fx.shake(7.8);
      window.ForbiddenAudio.play('hingeSnap');
      this.fx.spawnWaxCrumbs(CASE_X + 195, CASE_Y + 190, 10, '#f4ebd8');
      this.fx.spawnSparkles(CASE_X + 195, CASE_Y + 185, 12, 80, '#ffd996');
      this.lidPiece = {
        x: CASE_X + 185,
        y: CASE_Y + 110,
        vx: -120 + Math.random() * 60,
        vy: -90,
        angle: -0.18,
        vAngle: -2.4,
        floorY: 368,
        landed: false,
      };
    }

    _popPan(pan) {
      if (pan.popped) return;
      pan.popped = true;
      pan.depth.fill(0);
      // 파우더 레이어에서 해당 팬 잔여 픽셀 제거
      const pc = this.powderLayer.ctx;
      const img = pc.getImageData(pan.minX, pan.minY, pan.maxX - pan.minX + 1, pan.maxY - pan.minY + 1);
      const w = pan.maxX - pan.minX + 1;
      for (let py = pan.minY; py <= pan.maxY; py++) {
        for (let px = pan.minX; px <= pan.maxX; px++) {
          if (this.panMask[py * CASE_W + px] === pan.index) {
            img.data[((py - pan.minY) * w + (px - pan.minX)) * 4 + 3] = 0;
          }
        }
      }
      pc.putImageData(img, pan.minX, pan.minY);

      const wx = CASE_X + this.caseOff.x + pan.cx;
      const wy = CASE_Y + this.caseOff.y + pan.cy;
      this.fx.shake(5.2);
      window.ForbiddenAudio.play('panPop');
      this.fx.spawnPowderDust(wx, wy, pan.shade.hi, 8);
      this._spawnChunk(wx, wy, pan.shade);

      const dir = Math.random() < 0.5 ? -1 : 1;
      this.poppedPans.push({
        x: wx,
        y: wy,
        vx: dir * (135 + Math.random() * 90),
        vy: -140 - Math.random() * 60,
        w: Math.max(36, pan.maxX - pan.minX),
        h: Math.max(30, pan.maxY - pan.minY),
        angle: (Math.random() - 0.5) * 0.4,
        vAngle: dir * (4 + Math.random() * 4),
        shade: pan.shade,
        floorY: 385 + Math.random() * 70,
        landed: false,
      });
    }

    _carvePan(pan, wx, wy, radius, strength, toolMode) {
      if (pan.popped) return false;
      const { lx, ly } = this._worldToCase(wx, wy);
      const pc = this.powderLayer.ctx;
      const x0 = Math.max(0, Math.floor(lx - radius - 2));
      const x1 = Math.min(CASE_W - 1, Math.ceil(lx + radius + 2));
      const y0 = Math.max(0, Math.floor(ly - radius - 2));
      const y1 = Math.min(CASE_H - 1, Math.ceil(ly + radius + 2));
      if (x1 < x0 || y1 < y0) return false;

      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const img = pc.getImageData(x0, y0, w, h);
      const data = img.data;
      let hitMetalNow = false;
      let changed = false;

      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const idx = py * CASE_W + px;
          if (this.panMask[idx] !== pan.index) continue;
          const r = Math.hypot(px - lx, py - ly);
          if (r > radius) continue;

          const pIdx = ((py - y0) * w + (px - x0)) * 4;
          const falloff = 1 - r / radius;
          const prev = pan.depth[idx];
          const next = clamp(prev - strength * falloff * (0.8 + Math.random() * 0.4), 0, 1);
          if (next < prev) {
            changed = true;
            pan.depth[idx] = next;
            if (next <= 0.09) {
              data[pIdx + 3] = 0;
              if (!pan.metalHitOnce) {
                pan.metalHitOnce = true;
                hitMetalNow = true;
              }
            } else {
              const shadeMul = 0.65 + next * 0.4;
              data[pIdx] = clamp(data[pIdx] * shadeMul, 0, 255);
              data[pIdx + 1] = clamp(data[pIdx + 1] * shadeMul, 0, 255);
              data[pIdx + 2] = clamp(data[pIdx + 2] * shadeMul, 0, 255);
              data[pIdx + 3] = Math.round(255 * clamp(0.45 + next * 0.55, 0, 1));
            }
          }
        }
      }

      if (changed) {
        pc.putImageData(img, x0, y0);
        if (toolMode === 'thumb') {
          this._drawCrackLines(pan, lx, ly);
        }
        if (Math.random() < (toolMode === 'thumb' ? 0.45 : 0.14)) {
          this._spawnChunk(wx, wy, pan.shade);
        }
      }

      // 은색 바닥이 노출된 팬을 칼날로 계속 지렛대질하면 팬 자체가 '팅!' 튕겨 탈거됨
      if (toolMode === 'knife' && pan.metalHitOnce) {
        pan.pry += 0.14;
        if (pan.pry >= 1.0) {
          this._popPan(pan);
        }
      }

      if (hitMetalNow) {
        window.ForbiddenAudio.play('panMetalTink');
      }
      return changed;
    }

    _drawCrackLines(pan, lx, ly) {
      const pc = this.powderLayer.ctx;
      pc.save();
      pc.strokeStyle = 'rgba(43, 24, 16, 0.65)';
      pc.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        let ang = Math.random() * Math.PI * 2;
        let px = lx + Math.cos(ang) * 7;
        let py = ly + Math.sin(ang) * 7;
        pc.beginPath();
        pc.moveTo(px, py);
        for (let s = 0; s < 3; s++) {
          ang += (Math.random() - 0.5) * 0.8;
          const nx = px + Math.cos(ang) * (6 + Math.random() * 8);
          const ny = py + Math.sin(ang) * (6 + Math.random() * 8);
          const ix = clamp(Math.round(nx), 0, CASE_W - 1);
          const iy = clamp(Math.round(ny), 0, CASE_H - 1);
          if (this.panMask[iy * CASE_W + ix] !== pan.index) break;
          px = nx;
          py = ny;
          pc.lineTo(px, py);
        }
        pc.stroke();
      }
      pc.restore();
    }

    _isOnPhysicalProp(x, y) {
      const { lx, ly } = this._worldToCase(x, y);
      const ix = Math.round(lx);
      const iy = Math.round(ly);
      if (ix >= 0 && ix < CASE_W && iy >= 0 && iy < CASE_H && this.caseAlpha[iy * CASE_W + ix]) return true;
      if (this.lidPiece && dist(x, y, this.lidPiece.x, this.lidPiece.y) < 115) return true;
      const dx = (x - 154) / 68;
      const dy = (y - 175) / 106;
      if (dx * dx + dy * dy <= 1.0) return true;
      if (x >= 24 && x <= 936 && y >= 318 && y <= 505) return true;
      return false;
    }

    _smearOutside(x0, y0, x1, y1, color, radius = 13) {
      if (!color) return;
      const sc = this.smudgeLayer.ctx;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      walkSegment(x0, y0, x1, y1, 7, (px, py) => {
        if (!this._isOnPhysicalProp(px, py)) return;
        sc.save();
        sc.fillStyle = color;
        sc.globalAlpha = 0.62;
        for (let k = 0; k < 3; k++) {
          const sx = px + (Math.random() - 0.5) * radius * 1.1;
          const sy = py + (Math.random() - 0.5) * radius * 0.9;
          const sr = 2.2 + Math.random() * 4.2;
          sc.beginPath();
          sc.ellipse(sx, sy, sr * 1.25, sr * 0.68, ang + (Math.random() - 0.5) * 0.8, 0, Math.PI * 2);
          sc.fill();
        }
        sc.globalAlpha = 0.52;
        sc.fillStyle = '#331c12';
        for (let d = 0; d < 2; d++) {
          sc.fillRect(px + (Math.random() - 0.5) * radius * 1.5, py + (Math.random() - 0.5) * radius * 1.3, 1.8, 1.8);
        }
        sc.restore();
      });
    }

    onPointerDown(x, y) {
      this.lastPtr = { x, y };

      // 1) 떨어진 파우더 덩어리 집어 거울·화장대에 으깨기
      for (let i = this.chunks.length - 1; i >= 0; i--) {
        const ch = this.chunks[i];
        if (ch.size > 0.15 && dist(x, y, ch.x, ch.y) < ch.r + 14) {
          this.dragMode = 'chunk';
          this.dragTarget = ch;
          ch.landed = true;
          this.carriedColor = ch.color;
          window.ForbiddenAudio.play('uiClick', { rateMul: 1.18 });
          return;
        }
      }

      // 2) 탈거된 은색 팬 집어 던지기·문지르기
      for (let i = this.poppedPans.length - 1; i >= 0; i--) {
        const pp = this.poppedPans[i];
        if (dist(x, y, pp.x, pp.y) < 30) {
          this.dragMode = 'poppedPan';
          this.dragTarget = pp;
          pp.landed = true;
          this.carriedColor = pp.shade.base;
          window.ForbiddenAudio.play('panMetalTink', { rateMul: 1.08 });
          return;
        }
      }

      // 3) 부러져 떨어진 뚜껑 거울 집어 옮기기
      if (this.lidPiece && dist(x, y, this.lidPiece.x, this.lidPiece.y) < 75) {
        this.dragMode = 'lidPiece';
        this.lidPiece.landed = true;
        this.dragOffset = { x: x - this.lidPiece.x, y: y - this.lidPiece.y };
        window.ForbiddenAudio.play('uiClick', { rateMul: 0.92 });
        return;
      }

      // 4) 뚜껑 직접 잡아 젖혀 열기 / 경첩 파단
      if (this._isOnLid(x, y)) {
        this.dragMode = 'lid';
        return;
      }

      // 5) 9구 팬 파쇄 (뚜껑이 덜 열렸더라도 팬을 직접 누르면 자연스럽게 열리며 파쇄 가능)
      const pan = this._panAt(x, y);
      if (pan) {
        if (!this.lidSnapped && this.lidOpen < 0.88) {
          this.lidOpen = 0.95;
          window.ForbiddenAudio.play('twistTick', { rateMul: 1.15 });
        }
        this.dragMode = 'pan';
        this.carriedColor = pan.shade.base;
        if (this.tool === 'thumb') {
          this._carvePan(pan, x, y, 20, 0.58, 'thumb');
          window.ForbiddenAudio.play('powderCrack');
          this.fx.shake(2.5);
          this.fx.spawnPowderDust(x, y, pan.shade.hi, 8);
          this.fx.spawnWaxCrumbs(x, y, 5, pan.shade.base);
        } else if (this.tool === 'knife') {
          this._carvePan(pan, x, y, 8.5, 0.68, 'knife');
          window.ForbiddenAudio.playThrottled('powderScrape', 85);
          this.fx.spawnPowderDust(x, y, pan.shade.hi, 5);
          this.fx.spawnWaxCrumbs(x, y, 4, pan.shade.base);
        } else {
          this._carvePan(pan, x, y, 15, 0.34, 'smudge');
          this._smearOutside(x, y, x + 1, y + 1, pan.shade.base, 14);
          window.ForbiddenAudio.playThrottled('powderScrape', 100, { rateMul: 0.85 });
          this.fx.spawnPowderDust(x, y, pan.shade.hi, 6);
        }
        return;
      }

      // 6) 케이스 테두리 잡아 기울여 흔들기 (부서진 가루 쏟아붓기)
      if (this._isOnCaseRim(x, y)) {
        this.dragMode = 'case';
        window.ForbiddenAudio.play('uiClick', { rateMul: 0.96 });
        return;
      }

      // 7) 그 외 거울·화장대 위 문지르기
      this.dragMode = 'pan';
      if (this.carriedColor) {
        this._smearOutside(x, y, x + 1, y + 1, this.carriedColor, 13);
      }
    }

    onPointerMove(x, y) {
      if (!this.dragMode || !this.lastPtr) return;
      const dx = x - this.lastPtr.x;
      const dy = y - this.lastPtr.y;
      const d = Math.hypot(dx, dy);
      if (d < 1.5) return;

      if (this.dragMode === 'lid' && !this.lidSnapped) {
        if (this.lidOpen < 1.0) {
          this.lidOpen = clamp(this.lidOpen - dy * 0.0065, 0.28, 1.0);
          if (Math.abs(this.lidOpen - this.lastLidTick) >= 0.14) {
            this.lastLidTick = this.lidOpen;
            window.ForbiddenAudio.play('twistTick', { rateMul: 0.9 + this.lidOpen * 0.25 });
          }
        } else if (dy < -1) {
          this.lidStress = clamp(this.lidStress + (-dy) * 0.007, 0, 0.5);
          window.ForbiddenAudio.playThrottled('waxBend', 150, { rateMul: 1.05 + this.lidStress });
          if (this.lidStress >= 0.34) {
            this._snapLid();
            this.dragMode = null;
          }
        } else if (dy > 4) {
          this.lidOpen = clamp(this.lidOpen - dy * 0.005, 0.3, 1.0);
        }
      } else if (this.dragMode === 'lidPiece' && this.lidPiece) {
        this.lidPiece.x = clamp(x - this.dragOffset.x, 80, 880);
        this.lidPiece.y = clamp(y - this.dragOffset.y, 80, 485);
        this.lidPiece.angle = clamp(this.lidPiece.angle + dx * 0.008, -1.2, 1.2);
      } else if (this.dragMode === 'chunk' && this.dragTarget) {
        const ch = this.dragTarget;
        const px = ch.x;
        const py = ch.y;
        ch.x = clamp(x, 40, 920);
        ch.y = clamp(y, 40, 520);
        ch.rot += dx * 0.05;
        this._smearOutside(px, py, ch.x, ch.y, ch.color, 13 * ch.size + 4);
        ch.size = clamp(ch.size - d * 0.0022, 0.08, 1.0);
        this.spillBonus = clamp(this.spillBonus + d * 0.00025, 0, 0.12);
        window.ForbiddenAudio.playThrottled('powderScrape', 90, { rateMul: 0.88 });
        if (Math.random() < 0.35) this.fx.spawnPowderDust(ch.x, ch.y, ch.hi, 2);
      } else if (this.dragMode === 'poppedPan' && this.dragTarget) {
        const pp = this.dragTarget;
        const px = pp.x;
        const py = pp.y;
        pp.x = clamp(x, 60, 900);
        pp.y = clamp(y, 60, 490);
        pp.angle += dx * 0.025;
        this._smearOutside(px, py, pp.x, pp.y, pp.shade.base, 11);
        window.ForbiddenAudio.playThrottled('panMetalTink', 180, { rateMul: 0.95 + Math.random() * 0.2 });
      } else if (this.dragMode === 'case') {
        this.caseOff.x = clamp(this.caseOff.x + dx * 0.55, -75, 75);
        this.caseOff.y = clamp(this.caseOff.y + dy * 0.45, -45, 35);
        this.caseAngle = clamp(dx * 0.012, -0.26, 0.26);
        this.shakeEnergy += d;
        if (this.shakeEnergy > 32) {
          this.shakeEnergy = 0;
          const pick = this.pans[Math.floor(Math.random() * this.pans.length)];
          if (pick) {
            const sx = CASE_X + this.caseOff.x + pick.cx;
            const sy = CASE_Y + this.caseOff.y + pick.cy;
            this._spawnChunk(sx, sy, pick.shade);
            this._smearOutside(sx, sy, sx + (Math.random() - 0.5) * 90, clamp(sy + 85, 330, 470), pick.shade.base, 15);
            this.fx.spawnPowderDust(sx, sy, pick.shade.hi, 6);
            this.spillBonus = clamp(this.spillBonus + 0.02, 0, 0.14);
            window.ForbiddenAudio.playThrottled('powderCrack', 130, { rateMul: 1.05 });
          }
        }
      } else if (this.dragMode === 'pan') {
        walkSegment(this.lastPtr.x, this.lastPtr.y, x, y, 5, (px, py) => {
          const pan = this._panAt(px, py);
          if (pan) {
            this.carriedColor = pan.shade.base;
            if (this.tool === 'knife') {
              const changed = this._carvePan(pan, px, py, 10.5, 0.62, 'knife');
              if (changed && Math.random() < 0.28) {
                this.fx.spawnPowderDust(px, py, pan.shade.hi, 2);
                this.fx.spawnWaxCrumbs(px, py, 2, pan.shade.base);
              }
            } else if (this.tool === 'thumb') {
              this._carvePan(pan, px, py, 18, 0.3, 'thumb');
            } else {
              this._carvePan(pan, px, py, 17, 0.28, 'smudge');
              this._smearOutside(px - 3, py - 3, px, py, pan.shade.base, 12);
              if (Math.random() < 0.3) this.fx.spawnPowderDust(px, py, pan.shade.hi, 2);
            }
          } else if (this.carriedColor) {
            this._smearOutside(this.lastPtr.x, this.lastPtr.y, px, py, this.carriedColor, this.tool === 'smudge' ? 15 : 8);
          }
        });

        if (this._panAt(x, y)) {
          window.ForbiddenAudio.playThrottled('powderScrape', 80, { rateMul: 0.92 + Math.min(0.28, d * 0.008) });
        }
      }

      this.lastPtr = { x, y };
    }

    onPointerUp() {
      this.dragMode = null;
      this.dragTarget = null;
      this.lastPtr = null;
    }

    update(dt) {
      if (this.dragMode !== 'case') {
        this.caseOff.x = lerp(this.caseOff.x, 0, clamp(dt * 10, 0, 1));
        this.caseOff.y = lerp(this.caseOff.y, 0, clamp(dt * 10, 0, 1));
        this.caseAngle = lerp(this.caseAngle, 0, clamp(dt * 10, 0, 1));
      }
      if (this.dragMode !== 'lid' && !this.lidSnapped) {
        this.lidStress = lerp(this.lidStress, 0, clamp(dt * 6, 0, 1));
      }

      if (this.lidPiece && !this.lidPiece.landed && this.dragMode !== 'lidPiece') {
        const lp = this.lidPiece;
        lp.vy += 640 * dt;
        lp.x = clamp(lp.x + lp.vx * dt, 100, 860);
        lp.y += lp.vy * dt;
        lp.angle += lp.vAngle * dt;
        if (lp.y >= lp.floorY) {
          lp.y = lp.floorY;
          lp.landed = true;
          this.fx.shake(3.2);
          window.ForbiddenAudio.play('uiClick', { rateMul: 0.75 });
        }
      }

      for (const ch of this.chunks) {
        if (ch.landed || this.dragTarget === ch) continue;
        ch.vy += 580 * dt;
        ch.x = clamp(ch.x + ch.vx * dt, 60, 900);
        ch.y += ch.vy * dt;
        ch.rot += ch.vRot * dt;
        if (ch.y >= ch.floorY) {
          ch.y = ch.floorY;
          ch.landed = true;
          this._smearOutside(ch.x - 5, ch.y, ch.x + 5, ch.y, ch.color, 9);
        }
      }

      for (const pp of this.poppedPans) {
        if (pp.landed || this.dragTarget === pp) continue;
        pp.vy += 620 * dt;
        pp.x = clamp(pp.x + pp.vx * dt, 80, 880);
        pp.y += pp.vy * dt;
        pp.angle += pp.vAngle * dt;
        if (pp.y >= pp.floorY) {
          pp.y = pp.floorY;
          pp.landed = true;
          window.ForbiddenAudio.play('panMetalTink', { rateMul: 0.92 });
        }
      }
    }

    render(ctx, pointer) {
      const bg = AssetBank.get('bg_vanity');
      if (bg) ctx.drawImage(bg, 0, 0, 960, 600);
      ctx.fillStyle = 'rgba(32, 14, 22, 0.34)';
      ctx.fillRect(0, 0, 960, 600);

      // 1) 팔레트 본체 + 파우더 (흔들기 오프셋·기울기 적용)
      ctx.save();
      const pivotX = CASE_X + this.caseOff.x + CASE_W * 0.5;
      const pivotY = CASE_Y + this.caseOff.y + CASE_H * 0.65;
      ctx.translate(pivotX, pivotY);
      ctx.rotate(this.caseAngle);
      ctx.translate(-CASE_W * 0.5, -CASE_H * 0.65);

      ctx.drawImage(this.baseLayer.canvas, 0, 0);

      // 탈거된 팬의 빈 검은 접착 소켓 표시
      for (const pan of this.pans) {
        if (!pan.popped) continue;
        ctx.fillStyle = '#2b1915';
        ctx.strokeStyle = '#180d0b';
        ctx.lineWidth = 1.6;
        ctx.fillRect(pan.minX + 4, pan.minY + 4, pan.maxX - pan.minX - 8, pan.maxY - pan.minY - 8);
        ctx.strokeRect(pan.minX + 4, pan.minY + 4, pan.maxX - pan.minX - 8, pan.maxY - pan.minY - 8);
      }

      ctx.drawImage(this.powderLayer.canvas, 0, 0);

      // 경첩이 살아 있을 때: 뚜껑을 경첩축 기준으로 열고 젖힘
      if (!this.lidSnapped) {
        const hy = 190;
        const scaleY = clamp(this.lidOpen + this.lidStress * 0.22, 0.28, 1.08);
        const jitterX = this.lidStress > 0.08 ? (Math.random() - 0.5) * this.lidStress * 9 : 0;
        ctx.save();
        ctx.translate(jitterX, hy);
        ctx.scale(1, scaleY);
        ctx.translate(0, -hy);
        ctx.drawImage(this.lidLayer.canvas, 0, 0);
        ctx.restore();

        // 뚜껑 덜 열렸을 때만 은은한 위로 젖히기 안내 호
        if (this.lidOpen < 0.72) {
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.005);
          ctx.save();
          ctx.strokeStyle = `rgba(51, 28, 18, ${0.42 + pulse * 0.35})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(195, hy - 55);
          ctx.lineTo(195, hy - 82);
          ctx.stroke();
          ctx.fillStyle = '#e6ba6c';
          ctx.beginPath();
          ctx.moveTo(195, hy - 90);
          ctx.lineTo(188, hy - 78);
          ctx.lineTo(202, hy - 78);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();

      // 2) 부러져 떨어진 뚜껑 거울 조각
      if (this.lidPiece) {
        const lp = this.lidPiece;
        ctx.save();
        ctx.translate(lp.x, lp.y);
        ctx.rotate(lp.angle);
        ctx.drawImage(this.lidLayer.canvas, -190, -110);
        ctx.restore();
      }

      // 3) 영구 가루 번짐 레이어
      ctx.drawImage(this.smudgeLayer.canvas, 0, 0);

      // 4) 탈거된 은색 팬 (아서 래컴 둥근 모서리 + 세피아 펜선 + 불규칙 잔여 안료)
      for (const pp of this.poppedPans) {
        ctx.save();
        ctx.translate(pp.x, pp.y);
        ctx.rotate(pp.angle);
        const rw = pp.w * 0.9;
        const rh = pp.h * 0.9;
        const x0 = -rw * 0.5;
        const y0 = -rh * 0.5;
        const rr = 7;
        ctx.beginPath();
        ctx.moveTo(x0 + rr, y0);
        ctx.lineTo(x0 + rw - rr, y0);
        ctx.quadraticCurveTo(x0 + rw, y0, x0 + rw, y0 + rr);
        ctx.lineTo(x0 + rw, y0 + rh - rr);
        ctx.quadraticCurveTo(x0 + rw, y0 + rh, x0 + rw - rr, y0 + rh);
        ctx.lineTo(x0 + rr, y0 + rh);
        ctx.quadraticCurveTo(x0, y0 + rh, x0, y0 + rh - rr);
        ctx.lineTo(x0, y0 + rr);
        ctx.quadraticCurveTo(x0, y0, x0 + rr, y0);
        ctx.closePath();
        ctx.fillStyle = '#d5cfc2';
        ctx.fill();
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // 내부 얇은 세피아 테두리 + 불규칙 잔여 안료 얼룩
        ctx.fillStyle = pp.shade.base;
        ctx.beginPath();
        ctx.ellipse(-2, 1, rw * 0.30, rh * 0.24, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(51, 28, 18, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }

      // 5) 부서져 나온 파우더 덩어리 (집어 으깰 수 있음)
      for (const ch of this.chunks) {
        if (ch.size <= 0.12) continue;
        ctx.save();
        ctx.translate(ch.x, ch.y);
        ctx.rotate(ch.rot);
        ctx.scale(ch.size, ch.size);
        ctx.fillStyle = ch.color;
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-ch.r, -ch.r * 0.2);
        ctx.lineTo(-ch.r * 0.3, -ch.r * 0.9);
        ctx.lineTo(ch.r * 0.8, -ch.r * 0.4);
        ctx.lineTo(ch.r * 0.9, ch.r * 0.5);
        ctx.lineTo(-ch.r * 0.1, ch.r * 0.85);
        ctx.lineTo(-ch.r * 0.85, ch.r * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (pointer.inside) {
        this._drawCursor(ctx, pointer);
      }
    }

    _drawCursor(ctx, pointer) {
      const key = this.tool === 'knife' ? 'ico_spatula' : (this.tool === 'thumb' ? 'ico_finger' : 'ico_brush');
      const ico = AssetBank.get(key);
      ctx.save();
      ctx.translate(pointer.x, pointer.y);
      if (ico) {
        if (this.carriedColor && this.tool !== 'knife') {
          ctx.fillStyle = this.carriedColor;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.arc(0, 0, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.drawImage(ico, -12, -10, 56, 56);
      }
      ctx.restore();
    }
  }

  window.StagePalette = StagePalette;
})();
