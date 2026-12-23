/* Audio player for 01-scalp-wire-mill — nkido OGG playback only (no WebAudio synth). */
(function () {
  const SFX_MAP_URL = 'sound/sfx_map.json';
  const BGM_VOLUME = 0.34;
  const SFX_VOLUME = 0.58;

  class MillAudio {
    constructor() {
      this.muted = false;
      this.unlocked = false;
      this.map = {};
      this.bgm = null;
      this.pools = new Map();
      this._loadMap();
    }

    async _loadMap() {
      try {
        const res = await fetch(SFX_MAP_URL);
        if (res.ok) this.map = await res.json();
      } catch (_) {}
    }

    unlock() {
      if (this.unlocked) return;
      this.unlocked = true;
      if (!this.bgm && this.map.bgm_mill) {
        this.bgm = new Audio(this.map.bgm_mill);
        this.bgm.loop = true;
        this.bgm.volume = this.muted ? 0 : BGM_VOLUME;
      }
      if (this.bgm && !this.muted) {
        this.bgm.play().catch(() => {});
      }
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.bgm) {
        this.bgm.volume = this.muted ? 0 : BGM_VOLUME;
        if (this.muted) this.bgm.pause();
        else if (this.unlocked) this.bgm.play().catch(() => {});
      }
    }

    toggle() {
      this.setMuted(!this.muted);
      return !this.muted;
    }

    play(id, rate = 1.0, volMul = 1.0) {
      if (this.muted || !this.unlocked) return;
      const src = this.map[id] || `assets/audio/${id}.ogg`;
      let pool = this.pools.get(id);
      if (!pool) {
        pool = [];
        this.pools.set(id, pool);
      }
      let el = pool.find((a) => a.paused || a.ended);
      if (!el && pool.length < 5) {
        el = new Audio(src);
        pool.push(el);
      }
      if (!el) {
        el = pool[0];
        el.currentTime = 0;
      }
      el.volume = Math.min(1, SFX_VOLUME * volMul);
      try {
        el.playbackRate = Math.max(0.6, Math.min(1.6, rate));
      } catch (_) {}
      el.currentTime = 0;
      el.play().catch(() => {});
    }
  }

  window.MillAudio = new MillAudio();
})();
