// nkido로 렌더한 OGG 파일만 재생한다 (WebAudio 오실레이터/노이즈 직접 합성 금지).

class SfxBank {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = out;
    this.buf = {};
    this.map = {};
    this.last = {};
    this.ready = this._load();
  }

  async _load() {
    try {
      const res = await fetch('sound/sfx_map.json');
      if (res.ok) this.map = await res.json();
    } catch (e) {
      console.warn('sfx_map.json 로드 실패', e);
      return;
    }
    const ids = [...new Set(Object.values(this.map).flatMap(m => m.ids || []))];
    await Promise.all(ids.map(async (id) => {
      try {
        const res = await fetch(`assets/audio/${id}.ogg`);
        if (!res.ok) return;
        this.buf[id] = await this.ctx.decodeAudioData(await res.arrayBuffer());
      } catch (e) {
        console.warn('오디오 디코딩 실패:', id, e);
      }
    }));
  }

  gainOf(fn) {
    return (this.map[fn] && this.map[fn].gain != null) ? this.map[fn].gain : 0.6;
  }

  pick(ids, key) {
    if (!ids || !ids.length) return null;
    if (ids.length < 2) return ids[0];
    let id;
    do {
      id = ids[Math.floor(Math.random() * ids.length)];
    } while (id === this.last[key]);
    this.last[key] = id;
    return id;
  }

  play(id, opts = {}) {
    const b = this.buf[id];
    if (!b) return null;
    const t = this.ctx.currentTime + (opts.delay || 0);
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = opts.rate || 1;
    src.loop = !!opts.loop;
    const g = this.ctx.createGain();
    g.gain.value = opts.gain == null ? 1 : opts.gain;
    src.connect(g).connect(this.out);
    src.start(t);
    return { src, gain: g };
  }
}

export class PigParkourAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.sfx = null;
    this.enabled = true;
    this.windVoice = null;
    this.zipVoice = null;
    this.lastAt = {};
    this.initialized = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 1 : 0;
    this.master.connect(this.ctx.destination);

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.42;
    this.bgmGain.connect(this.master);

    this.sfx = new SfxBank(this.ctx, this.master);
    this.sfx.ready.then(() => {
      this._startBgm();
      this.windVoice = this.sfx.play('amb_wind', { loop: true, gain: 0 });
      this.zipVoice = this.sfx.play('zipline_loop', { loop: true, gain: 0 });
    });
    this.initialized = true;
  }

  async _startBgm() {
    if (!this.ctx) return;
    try {
      const res = await fetch('assets/audio/bgm_parkour.ogg');
      if (!res.ok) return;
      const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(this.bgmGain);
      src.start();
    } catch (e) {
      console.warn('BGM 로드 실패', e);
    }
  }

  setEnabled(val) {
    this.enabled = !!val;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 1 : 0, this.ctx.currentTime, 0.04);
    }
  }

  updateContinuous(speed, onZipline) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.windVoice) {
      const spdNorm = Math.max(0, Math.min(1, (speed - 6) / 18));
      const g = this.sfx.gainOf('updateWind') * (0.08 + spdNorm * 0.92);
      const rate = 0.85 + spdNorm * 0.55;
      this.windVoice.gain.gain.setTargetAtTime(g, now, 0.08);
      this.windVoice.src.playbackRate.setTargetAtTime(rate, now, 0.1);
    }
    if (this.zipVoice) {
      const g = onZipline ? this.sfx.gainOf('updateZipline') : 0;
      this.zipVoice.gain.gain.setTargetAtTime(g, now, 0.05);
      if (onZipline) {
        const rate = 0.95 + Math.min(0.35, speed / 45);
        this.zipVoice.src.playbackRate.setTargetAtTime(rate, now, 0.08);
      }
    }
  }

  _throttle(key, ms) {
    const t = performance.now();
    if (t - (this.lastAt[key] || 0) < ms) return true;
    this.lastAt[key] = t;
    return false;
  }

  _play(fn, id, opts = {}) {
    if (!this.ctx || !this.sfx) return;
    this.sfx.play(id, { gain: this.sfx.gainOf(fn), ...opts });
  }

  playHoof(speed = 14) {
    if (!this.sfx || this._throttle('hoof', 85)) return;
    const ids = (this.sfx.map.playHoof && this.sfx.map.playHoof.ids) || ['hoof_1', 'hoof_2', 'hoof_3'];
    const id = this.sfx.pick(ids, 'hoof');
    const rate = 0.94 + Math.random() * 0.12 + Math.min(0.14, Math.max(0, (speed - 14) * 0.018));
    this._play('playHoof', id, { rate });
  }

  playWallStep() {
    if (!this.sfx || this._throttle('wallstep', 95)) return;
    const ids = (this.sfx.map.playWallStep && this.sfx.map.playWallStep.ids) || ['wall_step_1', 'wall_step_2'];
    const id = this.sfx.pick(ids, 'wallstep');
    this._play('playWallStep', id, { rate: 0.96 + Math.random() * 0.1 });
  }

  playJump() {
    this._play('playJump', 'jump', { rate: 0.97 + Math.random() * 0.07 });
  }

  playLand(impact = 8) {
    if (!this.sfx || this._throttle('land', 120)) return;
    const id = impact > 14 ? 'land_heavy' : 'land_soft';
    const g = this.sfx.gainOf('playLand') * Math.min(1.15, 0.55 + impact / 22);
    this._play('playLand', id, { gain: g, rate: 0.95 + Math.random() * 0.08 });
  }

  playVault() {
    if (this._throttle('vault', 180)) return;
    this._play('playVault', 'vault', { rate: 0.97 + Math.random() * 0.08 });
  }

  playSlide() {
    if (this._throttle('slide', 260)) return;
    this._play('playSlide', 'slide', { rate: 0.96 + Math.random() * 0.08 });
  }

  playSpringPad() {
    if (this._throttle('spring', 200)) return;
    this._play('playSpringPad', 'spring_pad');
  }

  playOinkHappy() {
    if (!this.sfx || this._throttle('oink', 240)) return;
    const ids = (this.sfx.map.playOinkHappy && this.sfx.map.playOinkHappy.ids) || ['oink_happy_1', 'oink_happy_2'];
    this._play('playOinkHappy', this.sfx.pick(ids, 'oink'), { rate: 0.96 + Math.random() * 0.1 });
  }

  playOinkBonk() {
    if (this._throttle('bonk', 280)) return;
    this._play('playOinkBonk', 'oink_bonk', { rate: 0.96 + Math.random() * 0.08 });
  }

  playCarrotChime() {
    this._play('playCarrotChime', 'carrot_chime', { rate: 0.98 + Math.random() * 0.08 });
  }

  playCheckpoint() {
    this._play('playCheckpoint', 'checkpoint');
  }

  playGoalFanfare() {
    this._play('playGoalFanfare', 'goal_fanfare');
  }
}
