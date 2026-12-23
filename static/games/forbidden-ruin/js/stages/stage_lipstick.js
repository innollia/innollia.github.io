// Stage 1: 새 루비 립스틱 — arthur_rackham 화장대·케이스 에셋 기반, 돌려 뽑기·꺾기·거울/테이블 뭉개기
(() => {
  'use strict';

  const { clamp, lerp, dist, createLayer, walkSegment, DamageGrid, AssetBank } = window.TactileUtils;

  // bg_vanity.png 안의 왼쪽 타원 거울 & 중앙 크림 대리석 상판 영역
  const MIRROR = { cx: 154, cy: 175, rx: 63, ry: 101, rot: -0.05 };

  class StageLipstick {
    constructor(fx) {
      this.fx = fx;
      this.id = 'lipstick';
      this.name = '01 립스틱';
      this.iconSrc = 'assets/ui/ico_lipstick.png';
      this.tools = [];
      this.tool = 'direct';

      this.smearLayer = createLayer(960, 600);
      this.capLayer = createLayer(78, 130);
      this.grid = new DamageGrid(64, 52, 780, 438, 18, (px, py) => {
        return this._isOnMirror(px, py) || this._isOnTable(px, py) || (px >= 758 && px <= 836 && py >= 326 && py <= 456);
      });

      this.reset(true);
    }

    _isOnMirror(x, y) {
      const dx = x - MIRROR.cx;
      const dy = y - MIRROR.cy;
      const c = Math.cos(-MIRROR.rot);
      const s = Math.sin(-MIRROR.rot);
      const rx = (dx * c - dy * s) / MIRROR.rx;
      const ry = (dx * s + dy * c) / MIRROR.ry;
      return rx * rx + ry * ry <= 1.0;
    }

    _isOnTable(x, y) {
      return x >= 68 && x <= 740 && y >= 342 && y <= 462;
    }

    _isOnSurface(x, y) {
      return this._isOnMirror(x, y) || this._isOnTable(x, y);
    }

    _isOnPhysicalProp(x, y) {
      // 거울 + 황동 테두리, 테이블 상판 + 천 드레이프, 립스틱 뚜껑만 허용 (허공 벽지 제외)
      const dx = (x - MIRROR.cx) / (MIRROR.rx + 28);
      const dy = (y - MIRROR.cy) / (MIRROR.ry + 32);
      if (dx * dx + dy * dy <= 1.0) return true;
      if (x >= 24 && x <= 936 && y >= 318 && y <= 505) return true;
      return false;
    }

    _inCapBox(x, y) {
      return x >= 758 && x <= 836 && y >= 326 && y <= 456;
    }

    _hasSmearNear(x, y) {
      const sx = Math.round(clamp(x - 10, 0, 938));
      const sy = Math.round(clamp(y - 10, 0, 578));
      const data = this.smearLayer.ctx.getImageData(sx, sy, 21, 21).data;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 35) return true;
      }
      return false;
    }

    reset(silent = false) {
      this.smearLayer.ctx.clearRect(0, 0, 960, 600);
      this.capLayer.ctx.clearRect(0, 0, 78, 130);
      const capImg = AssetBank.get('lipstick_cap');
      if (capImg) {
        this.capLayer.ctx.drawImage(capImg, 0, 0, 78, 130);
      }
      this.grid.reset();

      this.ext = 0.08;
      this.twistPhase = 0;
      this.lastTickExt = 0.08;
      this.announcedMax = false;

      this.bend = 0;
      this.tipWear = 0;
      this.mushroom = 0;
      this.snapped = false;

      // lipstick_case.png (150x300 -> 0.72x: 108x216) 하단 중심
      this.standPos = { x: 678, y: 446 };
      this.tubePos = { x: 678, y: 446 };
      this.tubeAngle = -0.02;
      this.held = false;
      this.broken = null;
      this.dragMode = null;
      this.dragOffset = { x: 0, y: 0 };
      this.lastPtr = null;

      if (!silent) {
        this.fx.spawnSparkles(678, 250, 14, 55, '#ffe0a3');
        this.fx.spawnSparkles(MIRROR.cx, MIRROR.cy, 10, 65, '#ffffff');
      }
    }

    setTool(id) {
      this.tool = id;
    }

    getProgress() {
      const extBonus = this.ext > 0.25 ? clamp((this.ext - 0.1) * 0.12, 0, 0.11) : 0;
      const snapBonus = this.snapped ? 0.24 : Math.abs(this.bend) * 0.18;
      const wearBonus = this.tipWear * 0.16;
      return clamp(extBonus + snapBonus + wearBonus + this.grid.progress() * 0.88, 0, 1);
    }

    _bulletGeometry() {
      const scale = 0.72;
      // lipstick_case.png (150x300 -> 108x216) 상단 금색 목 입구 중심 (높이 280px, x +7.5px)
      const collarDist = 280 * scale;
      const baseLen = 84;
      const exposedLen = Math.max(6, this.ext * baseLen * (1 - this.tipWear * 0.68));
      const snapCut = this.snapped ? 0.38 : 1.0;
      const visibleLen = Math.max(7, exposedLen * snapCut);

      const cos = Math.cos(this.tubeAngle);
      const sin = Math.sin(this.tubeAngle);
      const collarX = this.tubePos.x + sin * collarDist + cos * 7.2;
      const collarY = this.tubePos.y - cos * collarDist + sin * 7.2;

      let tx = collarX;
      let ty = collarY;
      const segs = 8;
      const segLen = visibleLen / segs;
      for (let i = 1; i <= segs; i++) {
        const f = i / segs;
        const ang = this.tubeAngle + this.bend * Math.pow(f, 1.35);
        tx += Math.sin(ang) * segLen;
        ty -= Math.cos(ang) * segLen;
      }
      return { collarX, collarY, tipX: tx, tipY: ty, visibleLen };
    }

    _paintSmear(x0, y0, x1, y1, radius = 14, alpha = 0.9, streakMode = false) {
      const ctx = this.smearLayer.ctx;
      const distSeg = Math.max(1, dist(x0, y0, x1, y1));
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);

      if (!streakMode) {
        // 아서 래컴 펜화·과슈 질감의 불투명 왁스 자국 (에어브러시 소시지 마디 제거)
        walkSegment(x0, y0, x1, y1, 5, (px, py) => {
          if (!this._isOnPhysicalProp(px, py)) return;
          const r = radius * (0.78 + Math.random() * 0.34);
          ctx.save();
          ctx.fillStyle = '#c42b33';
          ctx.beginPath();
          const pts = 7;
          for (let i = 0; i < pts; i++) {
            const a = (i / pts) * Math.PI * 2 + ang;
            const jitter = (0.72 + Math.random() * 0.42) * r;
            const rx = px + Math.cos(a) * jitter * 1.05;
            const ry = py + Math.sin(a) * jitter * 0.72;
            if (i === 0) ctx.moveTo(rx, ry);
            else ctx.lineTo(rx, ry);
          }
          ctx.closePath();
          ctx.fill();

          if (Math.random() < 0.65) {
            ctx.strokeStyle = '#6f1419';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(px + nx * r * 0.55, py + ny * r * 0.55);
            ctx.lineTo(px + Math.cos(ang) * r * 0.8 + nx * r * 0.45, py + Math.sin(ang) * r * 0.8 + ny * r * 0.45);
            ctx.stroke();
          }
          if (Math.random() < 0.32) {
            ctx.fillStyle = '#e87976';
            ctx.fillRect(px - r * 0.25, py - r * 0.15, 3, 2);
          }
          if (Math.random() < 0.38) {
            ctx.fillStyle = '#331c12';
            ctx.fillRect(px + (Math.random() - 0.5) * r * 1.4, py + (Math.random() - 0.5) * r * 1.2, 2, 2);
          }
          ctx.restore();
          this.grid.markCircle(px, py, r * 1.15, 0.78);

          // 전경 뚜껑(capLayer) 실루엣 내부에만 분리 마스킹 -> 테이블 자국이 뚜껑을 2D로 반토막 내지 않음
          if (this._inCapBox(px, py)) {
            const cc = this.capLayer.ctx;
            cc.save();
            cc.globalCompositeOperation = 'source-atop';
            cc.fillStyle = '#c42b33';
            cc.beginPath();
            cc.ellipse(px - 758, py - 326, r * 0.75, r * 0.5, ang, 0, Math.PI * 2);
            cc.fill();
            cc.restore();
          }
        });
      } else {
        // 손가락 번지기: 가느다란 드라이브러시·지문 선 묶음
        walkSegment(x0, y0, x1, y1, 5, (px, py) => {
          if (!this._isOnPhysicalProp(px, py)) return;
          ctx.save();
          ctx.globalAlpha = 0.58;
          ctx.strokeStyle = '#b42029';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          for (let k = -2; k <= 2; k++) {
            const off = k * (radius * 0.22);
            ctx.beginPath();
            ctx.moveTo(px + nx * off - Math.cos(ang) * 4, py + ny * off - Math.sin(ang) * 4);
            ctx.lineTo(px + nx * off + Math.cos(ang) * 5, py + ny * off + Math.sin(ang) * 5);
            ctx.stroke();
          }
          ctx.globalAlpha = 0.4;
          ctx.strokeStyle = '#4a1216';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(px, py, radius * 0.45, ang - 0.6, ang + 0.6);
          ctx.stroke();
          ctx.restore();
          this.grid.markCircle(px, py, radius * 1.1, Math.min(0.65, 0.38 + distSeg * 0.01));
        });
      }
    }

    _snapBullet(dirSign = -1, impactX = null, impactY = null) {
      if (this.snapped) return;
      const geo = this._bulletGeometry();
      this.snapped = true;
      this.bend *= 0.25;
      this.fx.shake(7.5);
      window.ForbiddenAudio.play('waxSnap');
      this.fx.spawnWaxCrumbs(geo.tipX, geo.tipY, 12, '#c42b33');

      const dropX = impactX != null ? impactX : clamp(geo.tipX + dirSign * 44, 150, 620);
      const dropY = impactY != null ? impactY : clamp(geo.tipY + 45, 360, 445);

      this.broken = {
        x: geo.tipX,
        y: geo.tipY,
        vx: dirSign * 140,
        vy: -70,
        angle: this.tubeAngle + dirSign * 0.7,
        vAngle: dirSign * 6.5,
        size: 1.0,
        targetFloorY: clamp(dropY, 355, 448),
        landed: false,
      };
    }

    _advanceTwist(delta, fxX = 678, fxY = 300, keepPhase = false) {
      const prev = this.ext;
      this.ext = clamp(this.ext + delta, 0.06, 1.0);
      if (!keepPhase) this.twistPhase += delta * 18;
      if (Math.abs(this.ext - this.lastTickExt) >= 0.065) {
        this.lastTickExt = this.ext;
        window.ForbiddenAudio.play('twistTick', { rateMul: 0.92 + this.ext * 0.25 });
      }
      if (!this.announcedMax && prev < 0.92 && this.ext >= 0.92) {
        this.announcedMax = true;
        this.fx.spawnSparkles(fxX, fxY - 80, 14, 50, '#ffd98a');
      }
    }

    onPointerDown(x, y) {
      this.lastPtr = { x, y };
      const geo = this._bulletGeometry();

      if (this.broken && dist(x, y, this.broken.x, this.broken.y) < 34) {
        this.dragMode = 'broken';
        this.broken.landed = true;
        this.dragOffset = { x: x - this.broken.x, y: y - this.broken.y };
        return;
      }

      // 금색 회전 링 주변 히트 (y: 250..360 근처)
      const cos = Math.cos(this.tubeAngle);
      const sin = Math.sin(this.tubeAngle);
      const twistCx = this.tubePos.x + sin * 145;
      const twistCy = this.tubePos.y - cos * 145;
      if (!this.held && dist(x, y, twistCx, twistCy) < 46) {
        this.dragMode = 'twist';
        return;
      }

      // 붉은 심 직접 꺾기
      const tipMidX = lerp(geo.collarX, geo.tipX, 0.6);
      const tipMidY = lerp(geo.collarY, geo.tipY, 0.6);
      if (!this.held && !this.snapped && this.ext >= 0.32 && (dist(x, y, geo.tipX, geo.tipY) < 36 || dist(x, y, tipMidX, tipMidY) < 32)) {
        this.dragMode = 'bend';
        return;
      }

      // 튜브 케이스 몸통 잡아 거울/테이블로 옮겨 뭉개기
      const bodyCx = this.tubePos.x + sin * 82;
      const bodyCy = this.tubePos.y - cos * 82;
      if (dist(x, y, bodyCx, bodyCy) < 68 || dist(x, y, geo.collarX, geo.collarY) < 44) {
        if (this.ext < 0.22) {
          this.dragMode = 'twist';
        } else {
          this.dragMode = 'tube';
          this.held = true;
          this.tubeAngle = lerp(this.tubeAngle, -0.82, 0.72);
          const gNow = this._bulletGeometry();
          this.dragOffset = { x: gNow.tipX - this.tubePos.x, y: gNow.tipY - this.tubePos.y };
          window.ForbiddenAudio.play('uiClick', { rateMul: 1.1 });
        }
        return;
      }

      // 이미 번진 자국 위를 맨손으로 누르면 자동으로 손가락 번지기 (거울 테두리·뚜껑·화장대 포함 어디서나)
      if (!this.held && this._hasSmearNear(x, y)) {
        this.dragMode = 'finger';
        this._paintSmear(x, y, x + 0.1, y + 0.1, 17, 0.44, true);
        window.ForbiddenAudio.playThrottled('waxSmear', 110, { rateMul: 0.92 });
        return;
      }

      // 뽑혀 있으면 화면 어디서나(거울·테두리·뚜껑·화장대) 즉시 립스틱 심을 꽂아 뭉갠다
      if (this.ext >= 0.3) {
        this.dragMode = 'tube';
        this.held = true;
        this.tubeAngle = -0.85;
        const gNow = this._bulletGeometry();
        const dx = gNow.tipX - this.tubePos.x;
        const dy = gNow.tipY - this.tubePos.y;
        this.tubePos.x = x - dx;
        this.tubePos.y = y - dy;
        this.dragOffset = { x: dx, y: dy };
        this._paintSmear(x, y, x + 1, y + 1, 15, 0.92, false);
        this.tipWear = clamp(this.tipWear + 0.025, 0, 0.82);
        this.mushroom = clamp(this.mushroom + 0.08, 0, 1);
        window.ForbiddenAudio.playThrottled('waxSmear', 95);
        this.fx.spawnWaxCrumbs(x, y, 4, '#c42b33');
      } else {
        this.dragMode = 'twist';
      }
    }

    onPointerMove(x, y) {
      if (!this.dragMode || !this.lastPtr) return;
      const dx = x - this.lastPtr.x;
      const dy = y - this.lastPtr.y;

      if (this.dragMode === 'twist') {
        const delta = Math.abs(dx) * 0.0038 + Math.max(0, -dy) * 0.0042 - (dy > 6 && Math.abs(dx) < 2 ? dy * 0.002 : 0);
        this.twistPhase += dx * 0.14 - dy * 0.08;
        this._advanceTwist(delta, x, y, true);
      } else if (this.dragMode === 'bend') {
        const torque = dx * 0.0044 + Math.max(0, dy) * 0.0022 * (dx >= 0 ? 1 : -1);
        this.bend = clamp(this.bend + torque, -0.46, 0.46);
        this.mushroom = clamp(this.mushroom + Math.abs(dy) * 0.002, 0, 1);
        if (Math.abs(dx) + Math.abs(dy) > 2.5) {
          window.ForbiddenAudio.playThrottled('waxBend', 170, { rateMul: 0.9 + Math.abs(this.bend) });
        }
        if (Math.abs(this.bend) >= 0.31) {
          this._snapBullet(this.bend >= 0 ? 1 : -1);
          this.dragMode = null;
        }
      } else if (this.dragMode === 'tube') {
        const prevGeo = this._bulletGeometry();
        this.tubePos.x = clamp(x - this.dragOffset.x, 40, 910);
        this.tubePos.y = clamp(y - this.dragOffset.y, 60, 580);
        this.tubeAngle = clamp(lerp(this.tubeAngle, -0.82 + dx * 0.01, 0.35), -1.18, -0.35);
        const curGeo = this._bulletGeometry();
        const moveDist = dist(prevGeo.tipX, prevGeo.tipY, curGeo.tipX, curGeo.tipY);

        const r = this.snapped ? 11 + this.mushroom * 4 : 13 + this.mushroom * 5;
        this._paintSmear(prevGeo.tipX, prevGeo.tipY, curGeo.tipX, curGeo.tipY, r, 0.94, false);
        this.tipWear = clamp(this.tipWear + moveDist * 0.00055, 0, 0.85);
        this.mushroom = clamp(this.mushroom + moveDist * 0.002, 0, 1);

        if (!this.snapped) {
          this.bend = clamp(this.bend + dx * 0.0028, -0.45, 0.45);
          if (Math.abs(this.bend) >= 0.32 || (moveDist > 28 && this.ext > 0.68 && Math.random() < 0.25)) {
            this._snapBullet(dx >= 0 ? 1 : -1, curGeo.tipX, curGeo.tipY);
          }
        }
        if (moveDist > 2) {
          window.ForbiddenAudio.playThrottled('waxSmear', 85, { rateMul: 0.94 + Math.min(0.25, moveDist * 0.006) });
          if (Math.random() < 0.38) this.fx.spawnWaxCrumbs(curGeo.tipX, curGeo.tipY, 2, '#c42b33');
        }
      } else if (this.dragMode === 'broken' && this.broken) {
        const px = this.broken.x;
        const py = this.broken.y;
        this.broken.x = clamp(x - this.dragOffset.x, 40, 920);
        this.broken.y = clamp(y - this.dragOffset.y, 40, 560);
        this.broken.angle += dx * 0.02;
        const moveDist = dist(px, py, this.broken.x, this.broken.y);
        if (this.broken.size > 0.08) {
          this._paintSmear(px, py, this.broken.x, this.broken.y, 13 * this.broken.size + 4, 0.92, false);
          this.broken.size = clamp(this.broken.size - moveDist * 0.00045, 0.06, 1.0);
          if (moveDist > 2) {
            window.ForbiddenAudio.playThrottled('waxSmear', 88, { rateMul: 0.86 });
            if (Math.random() < 0.32) this.fx.spawnWaxCrumbs(this.broken.x, this.broken.y, 2, '#c42b33');
          }
        }
      } else if (this.dragMode === 'finger') {
        const moveDist = dist(this.lastPtr.x, this.lastPtr.y, x, y);
        this._paintSmear(this.lastPtr.x, this.lastPtr.y, x, y, 17, 0.45, true);
        if (moveDist > 2.5) window.ForbiddenAudio.playThrottled('waxSmear', 100, { rateMul: 1.08 });
      }

      this.lastPtr = { x, y };
    }

    onPointerUp() {
      if (this.dragMode === 'tube' && dist(this.tubePos.x, this.tubePos.y, this.standPos.x, this.standPos.y) < 115) {
        this.held = false;
      }
      this.dragMode = null;
      this.lastPtr = null;
    }

    onWheel(x, y, deltaY) {
      this._advanceTwist(deltaY < 0 ? 0.09 : -0.06, x, y);
    }

    update(dt) {
      if (!this.held && this.dragMode !== 'tube') {
        this.tubePos.x = lerp(this.tubePos.x, this.standPos.x, clamp(dt * 12, 0, 1));
        this.tubePos.y = lerp(this.tubePos.y, this.standPos.y, clamp(dt * 12, 0, 1));
        this.tubeAngle = lerp(this.tubeAngle, -0.02, clamp(dt * 12, 0, 1));
      }

      if (this.dragMode !== 'bend' && this.dragMode !== 'tube' && !this.snapped) {
        const plasticTarget = clamp(this.bend * 0.65, -0.22, 0.22);
        this.bend = lerp(this.bend, plasticTarget, clamp(dt * 4, 0, 1));
      }

      if (this.broken && !this.broken.landed && this.dragMode !== 'broken') {
        const b = this.broken;
        const px = b.x;
        const py = b.y;
        b.vy += 680 * dt;
        b.x = clamp(b.x + b.vx * dt, 100, 740);
        b.y += b.vy * dt;
        b.angle += b.vAngle * dt;
        if (this._isOnSurface(b.x, b.y) && Math.random() < 0.5) {
          this._paintSmear(px, py, b.x, b.y, 10, 0.65, false);
        }
        if (b.y >= b.targetFloorY) {
          b.y = b.targetFloorY;
          b.landed = true;
          this._paintSmear(px, py, b.x + 14, b.y + 4, 15, 0.9, false);
          this.fx.spawnWaxCrumbs(b.x, b.y, 5, '#c42b33');
        }
      }
    }

    render(ctx, pointer) {
      const bg = AssetBank.get('bg_vanity');
      if (bg) ctx.drawImage(bg, 0, 0, 960, 600);

      // 거울 안쪽 은은한 유광 반사 선 (원화 거울 위)
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(MIRROR.cx, MIRROR.cy, MIRROR.rx - 4, MIRROR.ry - 4, MIRROR.rot, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(MIRROR.cx - 32, MIRROR.cy - 45);
      ctx.lineTo(MIRROR.cx + 15, MIRROR.cy - 85);
      ctx.moveTo(MIRROR.cx - 24, MIRROR.cy - 22);
      ctx.lineTo(MIRROR.cx + 28, MIRROR.cy - 68);
      ctx.stroke();
      ctx.restore();

      // 영구 립스틱 뭉개짐 레이어 (테이블·거울 뒤쪽 자국)
      ctx.drawImage(this.smearLayer.canvas, 0, 0);

      // 립스틱 뚜껑 (오른쪽 앞 전경 레이어 — 자체 source-atop 얼룩만 포함)
      ctx.drawImage(this.capLayer.canvas, 758, 326);

      // 부러진 심 조각
      if (this.broken && this.broken.size > 0.05) {
        this._drawBrokenPiece(ctx, this.broken);
      }

      // 립스틱 케이스 & 돌출·꺾이는 루비 심
      this._drawLipstickTube(ctx);

      const stageEl = document.getElementById('stage');
      if (this.ext < 0.86 && !this.held && !this.snapped && !(stageEl && stageEl.classList.contains('is-start'))) {
        this._drawTwistGuide(ctx);
      }

      if (pointer.inside) {
        this._drawCursor(ctx, pointer);
      }
    }

    _drawBrokenPiece(ctx, b) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.scale(b.size, b.size);

      ctx.fillStyle = '#c42b33';
      ctx.strokeStyle = '#331c12';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-12, 16);
      ctx.lineTo(-11, -13);
      ctx.quadraticCurveTo(-2, -26, 11, -9);
      ctx.lineTo(12, 14);
      ctx.lineTo(2, 19);
      ctx.lineTo(-6, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawLipstickTube(ctx) {
      const geo = this._bulletGeometry();
      const caseImg = AssetBank.get('lipstick_case');

      // 1) 휘어지는 립스틱 심 먼저 (금색 통 입구에서 솟아나오도록 케이스 위/입구에 맞춰 그림)
      const segs = 10;
      const segLen = geo.visibleLen / segs;
      const pts = [];
      let cx = geo.collarX;
      let cy = geo.collarY;
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const ang = this.tubeAngle + this.bend * Math.pow(f, 1.35);
        const radius = 13.5 - f * 1.2 + (f > 0.7 ? this.mushroom * 4.2 * ((f - 0.7) / 0.3) : 0);
        pts.push({ x: cx, y: cy, ang, r: radius });
        cx += Math.sin(ang) * segLen;
        cy -= Math.cos(ang) * segLen;
      }

      // 케이스 그리기 (원화 케이스의 금색 통 안에서 심이 그대로 올라오게 함)
      ctx.save();
      ctx.translate(this.tubePos.x, this.tubePos.y);
      ctx.rotate(this.tubeAngle);
      if (caseImg) {
        const cw = 108;
        const ch = 216;
        ctx.fillStyle = 'rgba(43, 24, 16, 0.25)';
        ctx.beginPath();
        ctx.ellipse(2, -4, 34, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(caseImg, -cw / 2, -ch, cw, ch);
      }
      // 원화 금색 목 부분에 회전 애니메이션용 세로 널링 표시만 자연스럽게 얹기
      ctx.save();
      ctx.beginPath();
      ctx.rect(-12, -198, 36, 48);
      ctx.clip();
      ctx.strokeStyle = 'rgba(51, 28, 18, 0.32)';
      ctx.lineWidth = 1.5;
      const offset = ((this.twistPhase % 1) + 1) % 1;
      for (let i = -2; i <= 6; i++) {
        const kx = -9 + (i + offset) * 6.5;
        ctx.beginPath();
        ctx.moveTo(kx, -194);
        ctx.lineTo(kx, -154);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();

      // 휘어지는 루비 심 (세피아 펜 외곽선 + 아서 래컴 톤 채색)
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const nx = Math.cos(p.ang);
        const ny = Math.sin(p.ang);
        const px = p.x - nx * p.r;
        const py = p.y - ny * p.r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      const last = pts[pts.length - 1];
      const lnx = Math.cos(last.ang);
      const lny = Math.sin(last.ang);
      if (this.snapped) {
        ctx.lineTo(last.x - lnx * last.r * 0.3 + Math.sin(last.ang) * 5, last.y - lny * last.r * 0.3 - Math.cos(last.ang) * 5);
        ctx.lineTo(last.x + lnx * last.r * 0.35 - Math.sin(last.ang) * 3, last.y + lny * last.r * 0.35 + Math.cos(last.ang) * 3);
      } else {
        const bevel = 14 * (1 - this.tipWear * 0.75);
        ctx.quadraticCurveTo(
          last.x + Math.sin(last.ang) * bevel,
          last.y - Math.cos(last.ang) * bevel,
          last.x + lnx * last.r,
          last.y + lny * last.r
        );
      }
      for (let i = pts.length - 1; i >= 0; i--) {
        const p = pts[i];
        const nx = Math.cos(p.ang);
        const ny = Math.sin(p.ang);
        ctx.lineTo(p.x + nx * p.r, p.y + ny * p.r);
      }
      ctx.closePath();
      ctx.fillStyle = '#c42b33';
      ctx.fill();
      ctx.strokeStyle = '#331c12';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // 펜화 해칭 몇 줄
      ctx.beginPath();
      for (let i = 1; i < pts.length - 1; i += 2) {
        const p = pts[i];
        const nx = Math.cos(p.ang);
        const ny = Math.sin(p.ang);
        ctx.moveTo(p.x + nx * p.r * 0.35, p.y + ny * p.r * 0.35);
        ctx.lineTo(p.x + nx * p.r * 0.85, p.y + ny * p.r * 0.85);
      }
      ctx.strokeStyle = '#4a1216';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // 사선 컷 단면
      if (!this.snapped) {
        ctx.save();
        ctx.translate(last.x, last.y);
        ctx.rotate(last.ang);
        ctx.fillStyle = this.tipWear > 0.25 ? '#9d1b23' : '#db3c44';
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, -4 * (1 - this.tipWear * 0.6), last.r * 0.78, 5.2, -0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    _drawTwistGuide(ctx) {
      const t = performance.now() * 0.004;
      const pulse = 0.55 + 0.45 * Math.sin(t);
      ctx.save();
      ctx.translate(678, 252);
      ctx.strokeStyle = `rgba(51, 28, 18, ${0.42 + pulse * 0.35})`;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0.25, Math.PI - 0.25);
      ctx.stroke();
      ctx.fillStyle = '#e6ba6c';
      ctx.strokeStyle = '#331c12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(32, 7);
      ctx.lineTo(25, 16);
      ctx.lineTo(38, 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawCursor(ctx, pointer) {
      const ico = AssetBank.get('ico_finger');
      const isFinger = !this.held && (
        this.dragMode === 'finger' ||
        (!this.dragMode && this._hasSmearNear(pointer.x, pointer.y))
      );
      ctx.save();
      ctx.translate(pointer.x, pointer.y);
      if (isFinger && ico) {
        ctx.drawImage(ico, -16, -6, 54, 54);
      } else if (!this.held) {
        ctx.strokeStyle = '#331c12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#c42b33';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  window.StageLipstick = StageLipstick;
})();
