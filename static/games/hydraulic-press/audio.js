// nkido로 렌더한 OGG 파일만 재생한다 (WebAudio 오실레이터/코드 합성 일체 없음).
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
      this.map = await (await fetch('sound/sfx_map.json')).json();
    } catch (e) {
      console.warn('sfx_map.json 로드 실패', e);
      return;
    }
    const ids = [...new Set(Object.values(this.map).flatMap(m => m.ids || []))];
    await Promise.all(ids.map(async id => {
      try {
        const res = await fetch(`assets/audio/${id}.ogg`);
        if (!res.ok) throw new Error(res.status);
        this.buf[id] = await this.ctx.decodeAudioData(await res.arrayBuffer());
      } catch (e) {
        console.warn('오디오 파일 로드 실패', id, e);
      }
    }));
  }

  gainOf(fn) {
    return (this.map[fn] && this.map[fn].gain) || 0.55;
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

class PressAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.bgmSrc = null;
    this.sfx = null;
    this.hydLoops = null;
    this.enabled = true;
    this.lastAt = {};
    this.bgmLevel = 0.36;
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

    this.sfx = new SfxBank(this.ctx, this.master);
    this.sfx.ready.then(() => {
      const idle = this.sfx.play('amb_hyd_idle', { loop: true, gain: 0 });
      const strain = this.sfx.play('amb_hyd_strain', { loop: true, gain: 0 });
      if (idle && strain) {
        this.hydLoops = [idle, strain];
      }
    });

    this._setupBgm();
  }

  async _setupBgm() {
    try {
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmLevel;
      this.bgmGain.connect(this.master);
      const res = await fetch('assets/audio/bgm_workshop.ogg');
      if (!res.ok) return;
      const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(this.bgmGain);
      src.start();
      this.bgmSrc = src;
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

  /**
   * 유압 피스톤 이동 속도와 현재 톤수 부하에 따라 유압 펌프 2종 연속음을 블렌딩한다.
   * @param {number} moveAmount 0..1 (이동 크기)
   * @param {number} loadRatio 0..1 (압력 부하 비율)
   */
  updateHydraulics(moveAmount, loadRatio) {
    if (!this.ctx || !this.hydLoops) return;
    const now = this.ctx.currentTime;
    const active = moveAmount > 0.02 || loadRatio > 0.03;
    const baseGain = this.sfx.gainOf('updateHydraulics');
    const level = active ? baseGain * Math.min(1.0, 0.25 + moveAmount * 0.45 + loadRatio * 0.65) : 0;
    const strainMix = Math.max(0, Math.min(1, (loadRatio - 0.12) / 0.72));
    const rateIdle = 0.90 + moveAmount * 0.22 + loadRatio * 0.14;
    const rateStrain = 0.88 + loadRatio * 0.48;

    const [idle, strain] = this.hydLoops;
    idle.gain.gain.setTargetAtTime(level * (1 - strainMix * 0.65), now, 0.06);
    idle.src.playbackRate.setTargetAtTime(rateIdle, now, 0.08);
    strain.gain.gain.setTargetAtTime(level * strainMix, now, 0.06);
    strain.src.playbackRate.setTargetAtTime(rateStrain, now, 0.08);
  }

  _throttle(key, ms) {
    const now = performance.now();
    if (now - (this.lastAt[key] || 0) < ms) return true;
    this.lastAt[key] = now;
    return false;
  }

  _rand(lo, hi) {
    return lo + Math.random() * (hi - lo);
  }

  _play(fn, id, opts = {}) {
    if (!this.ctx || !this.sfx) return;
    this.sfx.play(id, { gain: this.sfx.gainOf(fn), ...opts });
  }

  playClick() { this._play('playClick', 'sfx_click', { rate: this._rand(0.96, 1.05) }); }
  playPlace() { this._play('playPlace', 'sfx_place', { rate: this._rand(0.95, 1.06) }); }
  playClean() { this._play('playClean', 'sfx_clean'); }

  playSqueezeRubber(pitchScale = 1) {
    if (this._throttle('rubber', 145)) return;
    this._play('playSqueezeRubber', 'sfx_squeeze_rubber', {
      rate: Math.max(0.75, Math.min(1.5, pitchScale * this._rand(0.95, 1.06)))
    });
  }

  playSquishWet(intensity = 1) {
    if (this._throttle('wet', 120)) return;
    this._play('playSquishWet', 'sfx_squish_wet', {
      rate: this._rand(0.88, 1.15),
      gain: this.sfx.gainOf('playSquishWet') * Math.min(1.15, 0.6 + intensity * 0.45)
    });
  }

  playWaxExtrude() {
    if (this._throttle('wax', 170)) return;
    this._play('playWaxExtrude', 'sfx_wax_extrude', { rate: this._rand(0.9, 1.12) });
  }

  playMetalBuckle(pitchScale = 1) {
    if (this._throttle('buckle', 130)) return;
    this._play('playMetalBuckle', 'sfx_metal_buckle', {
      rate: pitchScale * this._rand(0.92, 1.12)
    });
  }

  playFizzBurst() {
    this._play('playFizzBurst', 'sfx_fizz_burst', { rate: this._rand(0.96, 1.04) });
  }

  playCrackStress(pitchScale = 1) {
    if (this._throttle('crack', 90)) return;
    this._play('playCrackStress', 'sfx_crack_stress', {
      rate: Math.max(0.75, Math.min(1.45, pitchScale * this._rand(0.92, 1.1)))
    });
  }

  playCrystalPing() {
    if (this._throttle('ping', 85)) return;
    this._play('playCrystalPing', 'sfx_crystal_ping', { rate: this._rand(0.86, 1.24) });
  }

  playShatterHeavy() {
    this._play('playShatterHeavy', 'sfx_shatter_heavy', { rate: this._rand(0.96, 1.03) });
  }

  playSpringBoing(intensity = 1) {
    if (this._throttle('boing', 200)) return;
    this._play('playSpringBoing', 'sfx_spring_boing', {
      rate: Math.max(0.8, Math.min(1.35, 0.9 + intensity * 0.28))
    });
  }

  playSpringSnap() {
    this._play('playSpringSnap', 'sfx_spring_snap');
  }

  playFinale() {
    if (!this.ctx || !this.sfx) return null;
    return this.sfx.play('sfx_finale', { gain: this.sfx.gainOf('playFinale') });
  }
}

window.pressAudio = new PressAudio();
