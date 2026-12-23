// Stage 5: 거울광 유리병 립밤 — 금색 뚜껑 돌려 열기('퐁') + 뚜껑 팽개치기·안쪽 바르기 + 거울광 젤리 파열 + 묵직한 덩어리 스쿱 + 유리병 전복·금가기
(() => {
  'use strict';

  const { clamp, lerp, dist, createLayer, walkSegment, DamageGrid, AssetBank } = window.TactileUtils;

  // balm_jar_only.png (674x839 -> 196x244 등비율), balm_lid_only.png (873x713 -> 182x148 등비율)
  const JAR_X = 438;
  const JAR_Y = 216;
  const JAR_W = 196;
  const JAR_H = 244;
  const LID_W = 182;
  const LID_H = 148;
  const BALM_CX = 536;
  const BALM_CY = 258;
  const BALM_RX = 64;
  const BALM_RY = 24;

  class StageLipbalm {
    constructor(fx) {
      this.fx = fx;
      this.id = 'lipbalm';
      this.name = '05 립밤';
      this.iconSrc = 'assets/ui/ico_soap_balm.png';
      this.tools = [
        { id: 'finger', label: '손가락 파기', iconSrc: 'assets/ui/ico_finger.png' },
        { id: 'spoon', label: '스푼 파헤치기', iconSrc: 'assets/ui/ico_spoon.png' },
      ];
      this.tool = 'finger';

      this.balmLayer = createLayer(960, 600);
      this.smearLayer = createLayer(960, 600);
      this.lidSmearLayer = createLayer(LID_W, LID_H);

      this.boxW = BALM_RX * 2 + 8;
      this.boxH = BALM_RY * 2 + 8;
      this.boxX = BALM_CX - BALM_RX - 4;
      this.boxY = BALM_CY - BALM_RY - 4;
      this.depth = new Float32Array(this.boxW * this.boxH);

      this.grid = new DamageGrid(
        BALM_CX - BALM_RX,
        BALM_CY - BALM_RY,
        BALM_RX * 2,
        BALM_RY * 2,
        10,
        (px, py) => this._inBalm(px, py)
      );

      this.jarFillLayer = createLayer(JAR_W, JAR_H);
      this.propAlpha = new Uint8Array(JAR_W * JAR_H);
      this._buildJarBodyMask();
      this.reset(true);
    }

    _buildJarBodyMask() {
      const jar = AssetBank.get('balm_jar_only');
      if (!jar) return;
      const tmp = createLayer(JAR_W, JAR_H);
      tmp.ctx.drawImage(jar, 0, 0, JAR_W, JAR_H);
      const data = tmp.ctx.getImageData(0, 0, JAR_W, JAR_H).data;

      for (let i = 0; i < JAR_W * JAR_H; i++) {
        this.propAlpha[i] = data[i * 4 + 3] > 55 ? 1 : 0;
      }

      const out = this.jarFillLayer.ctx.createImageData(JAR_W, JAR_H);
      const dst = out.data;
      for (let y = 78; y < JAR_H - 12; y++) {
        for (let x = 14; x < JAR_W - 14; x++) {
          const idx = (y * JAR_W + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          if (a > 180 && r > 125 && Math.max(r, g, b) - Math.min(r, g, b) < 28) {
            dst[idx] = 217;
            dst[idx + 1] = 104;
            dst[idx + 2] = 122;
            dst[idx + 3] = 128;
          }
        }
      }
      this.jarFillLayer.ctx.putImageData(out, 0, 0);
    }

    _inBalm(x, y) {
      const dx = (x - BALM_CX) / BALM_RX;
      const dy = (y - BALM_CY) / BALM_RY;
      return dx * dx + dy * dy <= 1.0;
    }

    reset(silent = false) {
      this.grid.reset();
      this.depth.fill(1.0);
      this.smearLayer.ctx.clearRect(0, 0, 960, 600);
      this.lidSmearLayer.ctx.clearRect(0, 0, LID_W, LID_H);
      const lidImg = AssetBank.get('balm_lid_only');
      if (lidImg) {
        this.lidSmearLayer.ctx.drawImage(lidImg, 0, 0, LID_W, LID_H);
      }

      this.dragMode = null;
      this.dragOffset = { x: 0, y: 0 };
      this.lastPtr = null;
      this.carryBalm = 0;
      this.wobble = 0;
      this.wobblePos = null;
      this.skinBroken = false;

      // 1단계: 닫힌 금색 뚜껑 돌려 열기
      this.lidTwist = 0;
      this.lastTickTwist = 0;
      this.lidOff = false;
      this.lidPos = { x: BALM_CX, y: JAR_Y + 20, vx: 0, vy: 0, angle: 0, vAngle: 0, floorY: 404, landed: true };

      // 4단계: 유리병 넘어뜨리기 & 금가기
      this.jarTilt = 0;
      this.jarTipped = false;
      this.jarTipDir = 1;
      this.jarPos = { x: 0, y: 0, rot: 0, vx: 0, vy: 0, vRot: 0, landed: true };

      // 매끈한 립밤 윗면 그리기
      const bc = this.balmLayer.ctx;
      bc.clearRect(0, 0, 960, 600);
      bc.save();
      bc.beginPath();
      bc.ellipse(BALM_CX, BALM_CY, BALM_RX, BALM_RY, 0, 0, Math.PI * 2);
      bc.clip();

      bc.fillStyle = '#d96c79';
      bc.fillRect(this.boxX, this.boxY, this.boxW, this.boxH);

      // 매끈한 대각선 거울 반사창
      bc.fillStyle = 'rgba(255, 240, 236, 0.48)';
      bc.beginPath();
      bc.moveTo(BALM_CX - 50, BALM_CY - 30);
      bc.lineTo(BALM_CX - 14, BALM_CY - 30);
      bc.lineTo(BALM_CX - 42, BALM_CY + 30);
      bc.lineTo(BALM_CX - 78, BALM_CY + 30);
      bc.closePath();
      bc.fill();

      bc.strokeStyle = '#331c12';
      bc.lineWidth = 2.2;
      bc.beginPath();
      bc.ellipse(BALM_CX, BALM_CY, BALM_RX - 1, BALM_RY - 1, 0, 0, Math.PI * 2);
      bc.stroke();
      bc.restore();

      if (!silent) {
        this.fx.spawnSparkles(BALM_CX, BALM_CY - 12, 16, 85, '#ffd4e0');
      }
    }

    setTool(id) {
      this.tool = id;
    }

    getProgress() {
      const lidBonus = this.lidOff ? 0.14 : this.lidTwist * 0.1;
      const tipBonus = this.jarTipped ? 0.22 : Math.abs(this.jarTilt) * 0.12;
      return clamp(this.grid.progress() * 1.25 + lidBonus + tipBonus, 0, 1);
    }

    _advanceLidTwist(delta) {
      if (this.lidOff) return;
      this.lidTwist = clamp(this.lidTwist + delta, 0, 1.0);
      if (Math.abs(this.lidTwist - this.lastTickTwist) >= 0.14) {
        this.lastTickTwist = this.lidTwist;
        window.ForbiddenAudio.play('twistTick', { rateMul: 0.88 + this.lidTwist * 0.3 });
      }
      if (this.lidTwist >= 1.0) {
        this.lidOff = true;
        this.fx.shake(4.2);
        window.ForbiddenAudio.play('lidPop');
        this.fx.spawnSparkles(BALM_CX, JAR_Y + 6, 16, 75, '#ffe09c');
        this.lidPos = {
          x: BALM_CX + 18,
          y: JAR_Y - 10,
          vx: 190,
          vy: -120,
          angle: 0.25,
          vAngle: 4.5,
          floorY: 404,
          landed: false,
        };
      }
    }

    _tipJar(dir) {
      if (this.jarTipped) return;
      this.jarTipped = true;
      this.jarTipDir = dir >= 0 ? 1 : -1;
      this.jarPos = {
        x: this.jarTipDir * 28,
        y: 12,
        rot: this.jarTipDir * 0.65,
        vx: this.jarTipDir * 140,
        vy: -30,
        vRot: this.jarTipDir * 3.8,
        landed: false,
      };
      this.fx.shake(7.6);
      window.ForbiddenAudio.play('glassClink');
      this.fx.spawnCreamBlobs(BALM_CX + this.jarTipDir * 40, BALM_CY + 40, 14, '#e27482');
      // 엎어지며 테이블 위로 분홍 립밤 덩어리 쏟아짐
      const sc = this.smearLayer.ctx;
      const sx = BALM_CX + this.jarTipDir * 115;
      const sy = 418;
      sc.save();
      sc.fillStyle = '#d96c79';
      sc.strokeStyle = '#331c12';
      sc.lineWidth = 1.6;
      sc.beginPath();
      sc.ellipse(sx, sy, 34, 16, this.jarTipDir * 0.2, 0, Math.PI * 2);
      sc.fill();
      sc.stroke();
      sc.fillStyle = 'rgba(255, 224, 230, 0.65)';
      sc.beginPath();
      sc.ellipse(sx - 6, sy - 4, 11, 3.5, this.jarTipDir * 0.2, 0, Math.PI * 2);
      sc.fill();
      sc.restore();
    }

    _worldToJarLocal(wx, wy) {
      if (!this.jarTipped) return { x: wx, y: wy };
      const ox = BALM_CX + this.jarPos.x;
      const oy = JAR_Y + JAR_H * 0.55 + this.jarPos.y;
      const dx = wx - ox;
      const dy = wy - oy;
      const c = Math.cos(-this.jarPos.rot);
      const s = Math.sin(-this.jarPos.rot);
      return {
        x: BALM_CX + dx * c - dy * s,
        y: JAR_Y + JAR_H * 0.55 + dx * s + dy * c,
      };
    }

    _scoopBalm(wx, wy, radius, power) {
      const loc = this._worldToJarLocal(wx, wy);
      const cx = loc.x;
      const cy = loc.y;
      const bc = this.balmLayer.ctx;
      const x0 = Math.max(0, Math.floor(cx - this.boxX - radius - 3));
      const x1 = Math.min(this.boxW - 1, Math.ceil(cx - this.boxX + radius + 3));
      const y0 = Math.max(0, Math.floor(cy - this.boxY - radius - 3));
      const y1 = Math.min(this.boxH - 1, Math.ceil(cy - this.boxY + radius + 3));
      if (x1 < x0 || y1 < y0) return false;

      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const img = bc.getImageData(this.boxX + x0, this.boxY + y0, w, h);
      const data = img.data;
      let changed = false;

      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const sx = this.boxX + px;
          const sy = this.boxY + py;
          if (!this._inBalm(sx, sy)) continue;

          const d = Math.hypot(sx - cx, (sy - cy) * 1.45);
          if (d > radius + 3) continue;

          const idx = py * this.boxW + px;
          const pIdx = ((py - y0) * w + (px - x0)) * 4;
          const prev = this.depth[idx];

          if (d < radius * 0.72) {
            const cut = (1 - d / (radius * 0.72)) * power;
            const next = clamp(prev - cut, 0.08, 1.35);
            if (next < prev) {
              changed = true;
              this.depth[idx] = next;
              const shade = 0.5 + next * 0.5;
              data[pIdx] = clamp(Math.round(205 * shade), 0, 255);
              data[pIdx + 1] = clamp(Math.round(84 * shade), 0, 255);
              data[pIdx + 2] = clamp(Math.round(98 * shade), 0, 255);
              data[pIdx + 3] = Math.round(255 * clamp(0.28 + next * 0.72, 0, 1));
            }
          } else {
            this.depth[idx] = clamp(prev + 0.14, 0.1, 1.35);
            const rim = d > radius * 0.85 ? 242 : 222;
            data[pIdx] = rim;
            data[pIdx + 1] = rim - 96;
            data[pIdx + 2] = rim - 78;
            data[pIdx + 3] = Math.max(data[pIdx + 3], 240);
          }
        }
      }

      if (changed) {
        bc.putImageData(img, this.boxX + x0, this.boxY + y0);
        bc.save();
        bc.beginPath();
        bc.ellipse(BALM_CX, BALM_CY, BALM_RX, BALM_RY, 0, 0, Math.PI * 2);
        bc.clip();
        bc.strokeStyle = '#331c12';
        bc.lineWidth = 1.4;
        bc.beginPath();
        bc.ellipse(cx + (Math.random() - 0.5) * 4, cy + 2, radius * 0.55, radius * 0.32, (Math.random() - 0.5) * 0.5, 0, Math.PI * 1.4);
        bc.stroke();
        bc.restore();

        this.grid.markCircle(cx, cy, radius * 0.9, power * 0.9);
      }
      return changed;
    }

    _isOnPhysicalProp(x, y) {
      const dx = (x - 144) / 72;
      const dy = (y - 172) / 110;
      if (dx * dx + dy * dy <= 1.0) return true;
      if (x >= 24 && x <= 936 && y >= 318 && y <= 505) return true;
      return false;
    }

    _smearOutside(x0, y0, x1, y1) {
      if (this.carryBalm <= 0.05) return;
      const sc = this.smearLayer.ctx;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      walkSegment(x0, y0, x1, y1, 5, (px, py) => {
        if (this.carryBalm <= 0.05) return;

        // 열린 금색 뚜껑 위를 문지르면 뚜껑 자체(source-atop)에 진득하게 발림
        if (this.lidOff && dist(px, py, this.lidPos.x, this.lidPos.y) < 82) {
          const dx = px - this.lidPos.x;
          const dy = py - this.lidPos.y;
          const c = Math.cos(-this.lidPos.angle);
          const s = Math.sin(-this.lidPos.angle);
          const llx = LID_W * 0.5 + dx * c - dy * s;
          const lly = LID_H * 0.5 + dx * s + dy * c;
          const lc = this.lidSmearLayer.ctx;
          lc.save();
          lc.globalCompositeOperation = 'source-atop';
          lc.fillStyle = '#d96c79';
          lc.beginPath();
          lc.ellipse(llx, lly, 9, 6, ang, 0, Math.PI * 2);
          lc.fill();
          lc.fillStyle = 'rgba(255, 224, 230, 0.58)';
          lc.fillRect(llx - 2, lly - 1.5, 4, 2);
          lc.restore();
          this.carryBalm = clamp(this.carryBalm - 0.014, 0, 1);
          return;
        }

        if (!this._isOnPhysicalProp(px, py)) return;
        sc.save();
        sc.fillStyle = '#d96c79';
        sc.beginPath();
        sc.ellipse(px, py, 5.2, 3.6, ang, 0, Math.PI * 2);
        sc.fill();
        sc.fillStyle = 'rgba(255, 224, 230, 0.58)';
        sc.fillRect(px - 1.5, py - 1, 2.4, 1.2);
        if (Math.random() < 0.25) {
          sc.strokeStyle = '#5c1824';
          sc.lineWidth = 1.0;
          sc.beginPath();
          sc.arc(px, py, 4.0, ang - 0.5, ang + 0.6);
          sc.stroke();
        }
        sc.restore();
        this.carryBalm = clamp(this.carryBalm - 0.012, 0, 1);
      });
    }

    onPointerDown(x, y) {
      this.lastPtr = { x, y };

      // 1) 닫힌 뚜껑 돌려 열기
      if (!this.lidOff && dist(x, y, this.lidPos.x, this.lidPos.y - this.lidTwist * 24) < 92) {
        this.dragMode = 'twistLid';
        return;
      }

      // 2) 열린 뚜껑 집어 던지기/옮기기 (립밤을 들고 있으면 바로 바르기!)
      if (this.lidOff && dist(x, y, this.lidPos.x, this.lidPos.y) < 76) {
        if (this.carryBalm > 0.15) {
          this.dragMode = 'scoop';
          this._smearOutside(x, y, x + 1, y + 1);
          return;
        }
        this.dragMode = 'moveLid';
        this.lidPos.landed = true;
        this.dragOffset = { x: x - this.lidPos.x, y: y - this.lidPos.y };
        window.ForbiddenAudio.play('uiClick', { rateMul: 1.05 });
        return;
      }

      // 3) 열린 유리병 안의 립밤 파내기
      const loc = this._worldToJarLocal(x, y);
      if (this.lidOff && this._inBalm(loc.x, loc.y)) {
        this.dragMode = 'scoop';
        const rad = this.tool === 'finger' ? 20 : 24;
        const pow = this.tool === 'finger' ? 0.68 : 0.78;
        this._scoopBalm(x, y, rad, pow);
        this.carryBalm = 1.0;
        this.wobble = 1.0;
        this.wobblePos = { x: loc.x, y: loc.y };
        this.fx.shake(2.8);
        window.ForbiddenAudio.play('balmScoop', { rateMul: this.tool === 'spoon' ? 1.12 : 0.96 });
        this.fx.spawnCreamBlobs(x, y, 5, '#e27482');
        return;
      }

      // 4) 유리병 아래 몸통을 옆으로 밀어 넘어뜨리기 & 금가기!
      if (!this.jarTipped && x >= JAR_X + 10 && x <= JAR_X + JAR_W - 10 && y >= JAR_Y + 75 && y <= JAR_Y + JAR_H) {
        this.dragMode = 'pushJar';
        return;
      }

      // 닫혀 있을 때 병 주변을 드래그해도 뚜껑 회전 유도
      if (!this.lidOff) {
        this.dragMode = 'twistLid';
        return;
      }

      this.dragMode = 'scoop';
      this._smearOutside(x, y, x + 1, y + 1);
    }

    onPointerMove(x, y) {
      if (!this.dragMode || !this.lastPtr) return;
      const dx = x - this.lastPtr.x;
      const dy = y - this.lastPtr.y;
      const d = Math.hypot(dx, dy);
      if (d < 1.5) return;

      if (this.dragMode === 'twistLid' && !this.lidOff) {
        const delta = Math.abs(dx) * 0.0052 + Math.max(0, -dy) * 0.0058;
        this._advanceLidTwist(delta);
      } else if (this.dragMode === 'moveLid' && this.lidOff) {
        this.lidPos.x = clamp(x - this.dragOffset.x, 80, 880);
        this.lidPos.y = clamp(y - this.dragOffset.y, 120, 480);
        this.lidPos.angle += dx * 0.012;
      } else if (this.dragMode === 'pushJar' && !this.jarTipped) {
        this.jarTilt = clamp(this.jarTilt + dx * 0.0046, -0.42, 0.42);
        if (Math.abs(dx) > 4) {
          window.ForbiddenAudio.playThrottled('waxBend', 150, { rateMul: 0.9 + Math.abs(this.jarTilt) });
        }
        if (Math.abs(this.jarTilt) >= 0.32) {
          this._tipJar(this.jarTilt >= 0 ? 1 : -1);
          this.dragMode = null;
        }
      } else if (this.dragMode === 'scoop') {
        let scooped = false;
        walkSegment(this.lastPtr.x, this.lastPtr.y, x, y, 5, (px, py) => {
          const loc = this._worldToJarLocal(px, py);
          if (this.lidOff && this._inBalm(loc.x, loc.y)) {
            const rad = this.tool === 'finger' ? 17 : 21;
            if (this._scoopBalm(px, py, rad, 0.44)) {
              scooped = true;
              this.carryBalm = clamp(this.carryBalm + 0.08, 0, 1);
            }
          } else {
            this._smearOutside(this.lastPtr.x, this.lastPtr.y, px, py);
          }
        });

        if (scooped) {
          window.ForbiddenAudio.playThrottled('balmScoop', 110, { rateMul: 0.95 + Math.min(0.25, d * 0.008) });
          if (Math.random() < 0.25) this.fx.spawnCreamBlobs(x, y, 2, '#e27482');
        }
      }

      this.lastPtr = { x, y };
    }

    onPointerUp() {
      this.dragMode = null;
      this.lastPtr = null;
    }

    onWheel(_x, _y, deltaY) {
      if (!this.lidOff) {
        this._advanceLidTwist(deltaY < 0 ? 0.14 : -0.06);
      }
    }

    update(dt) {
      if (this.wobble > 0) {
        this.wobble = Math.max(0, this.wobble - dt * 3.8);
      }
      if (!this.jarTipped && this.dragMode !== 'pushJar') {
        this.jarTilt = lerp(this.jarTilt, 0, clamp(dt * 8, 0, 1));
      }
      if (this.lidOff && !this.lidPos.landed && this.dragMode !== 'moveLid') {
        const lp = this.lidPos;
        lp.vy += 680 * dt;
        lp.x = clamp(lp.x + lp.vx * dt, 90, 860);
        lp.y += lp.vy * dt;
        lp.angle += lp.vAngle * dt;
        if (lp.y >= lp.floorY) {
          lp.y = lp.floorY;
          lp.landed = true;
          this.fx.shake(2.5);
          window.ForbiddenAudio.play('panMetalTink', { rateMul: 0.82 });
        }
      }
      if (this.jarTipped && !this.jarPos.landed) {
        const jp = this.jarPos;
        jp.vy += 520 * dt;
        jp.x = clamp(jp.x + jp.vx * dt, -140, 140);
        jp.y = clamp(jp.y + jp.vy * dt, -20, 48);
        jp.rot = clamp(jp.rot + jp.vRot * dt, -1.22, 1.22);
        if (Math.abs(jp.rot) >= 1.18) {
          jp.landed = true;
        }
      }
    }

    render(ctx, pointer) {
      const bg = AssetBank.get('bg_vanity');
      if (bg) ctx.drawImage(bg, 0, 0, 960, 600);
      ctx.fillStyle = 'rgba(32, 14, 22, 0.24)';
      ctx.fillRect(0, 0, 960, 600);

      // 1) 유리병 + 내부 로즈 립밤 잔량 + 윗면 립밤 (기울임·전복 적용)
      ctx.save();
      if (this.jarTipped) {
        ctx.translate(BALM_CX + this.jarPos.x, JAR_Y + JAR_H * 0.55 + this.jarPos.y);
        ctx.rotate(this.jarPos.rot);
        ctx.translate(-BALM_CX, -(JAR_Y + JAR_H * 0.55));
      } else if (Math.abs(this.jarTilt) > 0.002) {
        ctx.translate(BALM_CX, JAR_Y + JAR_H - 12);
        ctx.rotate(this.jarTilt);
        ctx.translate(-BALM_CX, -(JAR_Y + JAR_H - 12));
      }

      const jar = AssetBank.get('balm_jar_only');
      if (jar) ctx.drawImage(jar, JAR_X, JAR_Y, JAR_W, JAR_H);

      const remain = 1 - this.grid.progress() * 0.55;
      const clipTopY = BALM_CY + 14 + (1 - remain) * 62;
      ctx.save();
      ctx.beginPath();
      ctx.rect(JAR_X, clipTopY, JAR_W, JAR_Y + JAR_H - clipTopY);
      ctx.clip();
      ctx.drawImage(this.jarFillLayer.canvas, JAR_X, JAR_Y);
      ctx.restore();

      ctx.drawImage(this.balmLayer.canvas, 0, 0);

      // 유리병 전복 시 외벽 세피아 유리 금 균열 + 밝은 유리 반사선
      if (this.jarTipped) {
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(JAR_X + 66, JAR_Y + 126);
        ctx.lineTo(JAR_X + 96, JAR_Y + 152);
        ctx.lineTo(JAR_X + 130, JAR_Y + 146);
        ctx.moveTo(JAR_X + 96, JAR_Y + 152);
        ctx.lineTo(JAR_X + 84, JAR_Y + 194);
        ctx.stroke();

        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(JAR_X + 64, JAR_Y + 128);
        ctx.lineTo(JAR_X + 94, JAR_Y + 154);
        ctx.lineTo(JAR_X + 128, JAR_Y + 148);
        ctx.moveTo(JAR_X + 94, JAR_Y + 154);
        ctx.lineTo(JAR_X + 82, JAR_Y + 196);
        ctx.stroke();
      }

      if (this.wobble > 0.05 && this.wobblePos) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(BALM_CX, BALM_CY, BALM_RX, BALM_RY, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = `rgba(255, 226, 234, ${this.wobble * 0.55})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(this.wobblePos.x, this.wobblePos.y, 14 + (1 - this.wobble) * 24, 7 + (1 - this.wobble) * 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 닫힌 상태의 금색 뚜껑 (돌릴수록 위로 올라오며 회전)
      if (!this.lidOff) {
        ctx.save();
        ctx.translate(BALM_CX, JAR_Y + 34 - this.lidTwist * 26);
        ctx.rotate(Math.sin(this.lidTwist * Math.PI * 3) * 0.08);
        ctx.drawImage(this.lidSmearLayer.canvas, -LID_W * 0.5, -LID_H * 0.5);
        ctx.restore();

        // 뚜껑 회전 안내 호 (립스틱 회전 가이드와 대칭)
        const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.0045);
        ctx.save();
        ctx.translate(BALM_CX, JAR_Y + 6 - this.lidTwist * 26);
        ctx.strokeStyle = `rgba(51, 28, 18, ${0.42 + pulse * 0.35})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 48, 0.35, Math.PI - 0.35);
        ctx.stroke();
        ctx.fillStyle = '#e6ba6c';
        ctx.beginPath();
        ctx.moveTo(46, 12);
        ctx.lineTo(38, 22);
        ctx.lineTo(52, 21);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 2) 화장대·거울 위 영구 립밤 번짐
      ctx.drawImage(this.smearLayer.canvas, 0, 0);

      // 3) 열려 떨어진 금색 뚜껑 (잡아 옮기거나 안쪽에 립밤 바르기 가능)
      if (this.lidOff) {
        ctx.save();
        ctx.translate(this.lidPos.x, this.lidPos.y);
        ctx.rotate(this.lidPos.angle);
        ctx.drawImage(this.lidSmearLayer.canvas, -LID_W * 0.5, -LID_H * 0.5);
        ctx.restore();
      }

      if (pointer.inside) {
        this._drawCursor(ctx, pointer);
      }
    }

    _drawCursor(ctx, pointer) {
      const ico = AssetBank.get(this.tool === 'finger' ? 'ico_finger' : 'ico_spoon');
      ctx.save();
      ctx.translate(pointer.x, pointer.y);
      if (this.carryBalm > 0.05) {
        ctx.fillStyle = 'rgba(217, 108, 121, 0.9)';
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, 5.5 + this.carryBalm * 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (ico) ctx.drawImage(ico, -14, -6, 54, 54);
      ctx.restore();
    }
  }

  window.StageLipbalm = StageLipbalm;
})();
