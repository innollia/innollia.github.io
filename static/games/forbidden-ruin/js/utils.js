// 공용 유틸리티 · 에셋 프리로더 · 캔버스 보간 · 파괴도 커버리지 트래커
(() => {
  'use strict';

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function dist(x0, y0, x1, y1) {
    return Math.hypot(x1 - x0, y1 - y0);
  }

  function createLayer(w = 960, h = 600) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    return { canvas: c, ctx };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function walkSegment(x0, y0, x1, y1, step, cb) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const d = Math.hypot(dx, dy);
    const n = Math.max(1, Math.ceil(d / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      cb(x0 + dx * t, y0 + dy * t, t, d);
    }
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class DamageGrid {
    constructor(x, y, w, h, cell = 12, maskFn = null) {
      this.x = x;
      this.y = y;
      this.w = w;
      this.h = h;
      this.cell = cell;
      this.cols = Math.max(1, Math.ceil(w / cell));
      this.rows = Math.max(1, Math.ceil(h / cell));
      this.values = new Float32Array(this.cols * this.rows);
      this.activeMask = new Uint8Array(this.cols * this.rows);
      this.activeCount = 0;
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cx = x + (c + 0.5) * cell;
          const cy = y + (r + 0.5) * cell;
          const ok = maskFn ? maskFn(cx, cy) : true;
          const idx = r * this.cols + c;
          this.activeMask[idx] = ok ? 1 : 0;
          if (ok) this.activeCount++;
        }
      }
      if (this.activeCount === 0) this.activeCount = 1;
      this.sum = 0;
    }

    reset() {
      this.values.fill(0);
      this.sum = 0;
    }

    markCircle(px, py, radius, amount = 1) {
      const c0 = Math.max(0, Math.floor((px - radius - this.x) / this.cell));
      const c1 = Math.min(this.cols - 1, Math.floor((px + radius - this.x) / this.cell));
      const r0 = Math.max(0, Math.floor((py - radius - this.y) / this.cell));
      const r1 = Math.min(this.rows - 1, Math.floor((py + radius - this.y) / this.cell));
      const r2 = radius * radius;
      let added = 0;
      for (let r = r0; r <= r1; r++) {
        const cy = this.y + (r + 0.5) * this.cell;
        for (let c = c0; c <= c1; c++) {
          const idx = r * this.cols + c;
          if (!this.activeMask[idx]) continue;
          const cx = this.x + (c + 0.5) * this.cell;
          const d2 = (cx - px) * (cx - px) + (cy - py) * (cy - py);
          if (d2 <= r2) {
            const falloff = 1 - (Math.sqrt(d2) / (radius + 0.001)) * 0.45;
            const prev = this.values[idx];
            const next = Math.min(1, prev + amount * falloff);
            if (next > prev) {
              this.values[idx] = next;
              const delta = next - prev;
              this.sum += delta;
              added += delta;
            }
          }
        }
      }
      return added;
    }

    progress() {
      return clamp(this.sum / this.activeCount, 0, 1);
    }
  }

  // hwapong_gen PNG 에셋 로더
  const ASSET_PATHS = {
    bg_vanity: 'assets/ui/bg_vanity.png',
    lipstick_case: 'assets/props/lipstick_case.png',
    lipstick_cap: 'assets/props/lipstick_cap.png',
    palette_case: 'assets/props/palette_case.png',
    cake_stand: 'assets/props/cake_stand.png',
    cake_whole: 'assets/props/cake_whole.png',
    soap_dish: 'assets/props/soap_dish.png',
    soap_bar: 'assets/props/soap_bar.png',
    balm_jar_lid: 'assets/props/balm_jar_lid.png',
    balm_jar_only: 'assets/props/balm_jar_only.png',
    balm_lid_only: 'assets/props/balm_lid_only.png',
    ico_lipstick: 'assets/ui/ico_lipstick.png',
    ico_palette: 'assets/ui/ico_palette.png',
    ico_cake: 'assets/ui/ico_cake.png',
    ico_soap: 'assets/ui/ico_soap.png',
    ico_soap_balm: 'assets/ui/ico_soap_balm.png',
    ico_spatula: 'assets/ui/ico_spatula.png',
    ico_finger: 'assets/ui/ico_finger.png',
    ico_blade: 'assets/ui/ico_blade.png',
    ico_nail: 'assets/ui/ico_nail.png',
    ico_spoon: 'assets/ui/ico_spoon.png',
    ico_brush: 'assets/ui/ico_brush.png',
    ico_palm: 'assets/ui/ico_palm.png',
    seal_filled: 'assets/ui/seal_filled.png',
    medallion_plum: 'assets/ui/medallion_plum.png',
    medallion_gold: 'assets/ui/medallion_gold.png',
  };

  const loaded = new Map();
  const AssetBank = {
    get(key) {
      return loaded.get(key) || null;
    },
    loadAll() {
      return Promise.all(
        Object.entries(ASSET_PATHS).map(
          ([key, src]) =>
            new Promise((resolve) => {
              const img = new Image();
              img.onload = () => {
                loaded.set(key, img);
                resolve(img);
              };
              img.onerror = () => resolve(null);
              img.src = src;
            })
        )
      );
    },
  };

  window.TactileUtils = {
    clamp,
    lerp,
    dist,
    createLayer,
    roundRectPath,
    walkSegment,
    mulberry32,
    DamageGrid,
    AssetBank,
  };
})();
