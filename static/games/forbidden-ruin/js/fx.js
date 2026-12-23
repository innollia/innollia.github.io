// 공용 파티클 · 화면 미세 흔들림 (효과 텍스트 없음)
(() => {
  'use strict';

  class TactileFX {
    constructor() {
      this.particles = [];
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    clear() {
      this.particles.length = 0;
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    shake(amount) {
      this.shakeMag = Math.max(this.shakeMag, amount);
    }

    spawnSparkles(x, y, count = 12, spread = 45, color = '#ffdf9e') {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * spread * 1.4;
        this.particles.push({
          kind: 'sparkle',
          x: x + (Math.random() - 0.5) * 20,
          y: y + (Math.random() - 0.5) * 20,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          size: 4 + Math.random() * 6,
          color,
          rot: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 5,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
        });
      }
    }

    spawnWaxCrumbs(x, y, count = 5, color = '#c42b33') {
      for (let i = 0; i < count; i++) {
        const ang = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
        const spd = 40 + Math.random() * 130;
        this.particles.push({
          kind: 'crumb',
          x,
          y,
          vx: Math.cos(ang) * spd + (Math.random() - 0.5) * 50,
          vy: Math.sin(ang) * spd - 20,
          gravity: 480,
          size: 2.5 + Math.random() * 4.2,
          color,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.45,
          floorY: 455 + Math.random() * 35,
        });
      }
    }

    spawnPowderDust(x, y, color, count = 6) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 22 + Math.random() * 82;
        this.particles.push({
          kind: 'dust',
          x: x + (Math.random() - 0.5) * 12,
          y: y + (Math.random() - 0.5) * 12,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 24,
          size: 2.5 + Math.random() * 3.8,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 8,
          color,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.34,
        });
      }
    }

    spawnCreamBlobs(x, y, count = 6, color = '#fbf5ea') {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 145;
        this.particles.push({
          kind: 'blob',
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 55,
          gravity: 520,
          size: 3 + Math.random() * 5.2,
          color,
          life: 0,
          maxLife: 0.48 + Math.random() * 0.35,
          floorY: 420 + Math.random() * 60,
        });
      }
    }

    spawnSoapCurl(x, y, vx, vy, color = '#efeadd') {
      this.particles.push({
        kind: 'curl',
        x,
        y,
        vx: vx + (Math.random() - 0.5) * 45,
        vy: vy - 35 - Math.random() * 45,
        gravity: 420,
        size: 8 + Math.random() * 7,
        color,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        life: 0,
        maxLife: 0.78 + Math.random() * 0.35,
        floorY: 410 + Math.random() * 55,
      });
    }

    spawnSoapChips(x, y, count = 5, color = '#f6f5ea') {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 55 + Math.random() * 125;
        this.particles.push({
          kind: 'crumb',
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          gravity: 520,
          size: 2.5 + Math.random() * 4.5,
          color,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 14,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.35,
          floorY: 415 + Math.random() * 50,
        });
      }
    }

    update(dt) {
      if (this.shakeMag > 0.05) {
        this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
        this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
        this.shakeMag *= Math.pow(0.001, dt);
      } else {
        this.shakeMag = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        if (p.gravity) p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'dust') {
          p.vx *= Math.pow(0.28, dt);
          p.vy *= Math.pow(0.28, dt);
        } else {
          p.vx *= Math.pow(0.55, dt);
        }
        if (p.vRot) p.rot += p.vRot * dt;
        if (p.floorY && p.y > p.floorY) {
          p.y = p.floorY;
          p.vy *= -0.22;
          p.vx *= 0.55;
        }
      }
    }

    render(ctx) {
      ctx.clearRect(0, 0, 960, 600);

      for (const p of this.particles) {
        const t = p.life / p.maxLife;
        const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);

        if (p.kind === 'dust') {
          // 아서 래컴 건식 파우더 입자 (블러 그라데이션 제거)
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = '#331c12';
          ctx.lineWidth = 0.9;
          const r = p.size;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.85, -r * 0.15);
          ctx.lineTo(r * 0.4, r * 0.9);
          ctx.lineTo(-r * 0.75, r * 0.35);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (p.kind === 'sparkle') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          const r = p.size;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
          ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
          ctx.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
          ctx.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
          ctx.fill();
        } else if (p.kind === 'blob') {
          // 불투명 펜선 과슈 크림·잼 덩어리
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.fillStyle = p.color;
          ctx.strokeStyle = '#331c12';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 1.25, p.size * 0.78, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (p.kind === 'curl') {
          // 채색된 비누 리본 컬 (단순 나선 선 제거)
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = '#331c12';
          ctx.lineWidth = 1.6;
          const s = p.size * 0.72;
          ctx.beginPath();
          ctx.moveTo(-s, 0);
          ctx.quadraticCurveTo(0, -s * 1.1, s, -s * 0.15);
          ctx.quadraticCurveTo(s * 0.55, s * 0.55, -s * 0.35, s * 0.3);
          ctx.quadraticCurveTo(0, -s * 0.25, s * 0.35, -s * 0.1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = '#331c12';
          ctx.lineWidth = 1.2;
          ctx.fillRect(-p.size * 0.6, -p.size * 0.45, p.size * 1.2, p.size * 0.9);
          ctx.strokeRect(-p.size * 0.6, -p.size * 0.45, p.size * 1.2, p.size * 0.9);
        }
        ctx.restore();
      }
    }
  }

  window.TactileFX = TactileFX;
})();
