// 금단의 망가뜨리기 — nkido OGG 오디오 재생기 (WebAudio 합성 금지, sound/sfx_map.json 기반)
(() => {
  'use strict';

  const STORAGE_KEY = 'forbidden_ruin_muted';
  let ctx = null;
  let masterGain = null;
  let bgmGain = null;
  let sfxGain = null;

  let mapData = null;
  let mapPromise = null;
  const buffers = new Map();
  const loading = new Map();
  const lastPick = new Map();
  const lastPlayAt = new Map();

  let bgmSource = null;
  let bgmFadeGain = null;
  let bgmStarted = false;
  let muted = false;
  try {
    muted = localStorage.getItem(STORAGE_KEY) === '1';
  } catch (_) {}

  const listeners = new Set();

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      bgmGain = ctx.createGain();
      sfxGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 1;
      bgmGain.gain.value = 1;
      sfxGain.gain.value = 1;
      bgmGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  async function loadMap() {
    if (mapData) return mapData;
    if (!mapPromise) {
      mapPromise = fetch('sound/sfx_map.json')
        .then((res) => {
          if (!res.ok) throw new Error('sfx_map load failed: ' + res.status);
          return res.json();
        })
        .then((data) => {
          mapData = data;
          return data;
        })
        .catch((err) => {
          console.warn('[ForbiddenAudio]', err);
          return null;
        });
    }
    return mapPromise;
  }

  async function loadBuffer(id) {
    if (buffers.has(id)) return buffers.get(id);
    if (loading.has(id)) return loading.get(id);
    const p = (async () => {
      const ac = ensureContext();
      if (!ac) return null;
      const res = await fetch(`assets/audio/${id}.ogg`);
      if (!res.ok) throw new Error(`audio fetch failed: ${id}`);
      const arr = await res.arrayBuffer();
      const decoded = await ac.decodeAudioData(arr);
      buffers.set(id, decoded);
      return decoded;
    })().catch((err) => {
      loading.delete(id);
      console.warn('[ForbiddenAudio]', err);
      return null;
    });
    loading.set(id, p);
    return p;
  }

  // tools/README.md 규격 SfxBank: sound/sfx_map.json 을 읽어 nkido OGG 버퍼만 재생
  const SfxBank = {
    async preload() {
      const m = await loadMap();
      if (!m || !ensureContext()) return;
      const ids = new Set();
      if (m.bgm) {
        Object.values(m.bgm).forEach((entry) => entry && entry.id && ids.add(entry.id));
      }
      if (m.sfx) {
        Object.values(m.sfx).forEach((entry) => {
          if (!entry) return;
          if (entry.id) ids.add(entry.id);
          if (Array.isArray(entry.ids)) entry.ids.forEach((id) => ids.add(id));
        });
      }
      const list = [...ids];
      let idx = 0;
      await Promise.all(
        Array.from({ length: Math.min(4, list.length) }, async () => {
          while (idx < list.length) {
            await loadBuffer(list[idx++]);
          }
        })
      );
    },

    pickId(key, spec) {
      if (Array.isArray(spec.ids) && spec.ids.length > 0) {
        if (spec.ids.length === 1) return spec.ids[0];
        const prev = lastPick.get(key);
        let choice = spec.ids[Math.floor(Math.random() * spec.ids.length)];
        if (choice === prev) {
          choice = spec.ids[(spec.ids.indexOf(choice) + 1) % spec.ids.length];
        }
        lastPick.set(key, choice);
        return choice;
      }
      return spec.id;
    },

    play(key, opts = {}) {
      const ac = ensureContext();
      if (!ac || ac.state !== 'running' || !mapData || !mapData.sfx) return;
      const spec = mapData.sfx[key];
      if (!spec) return;
      const id = this.pickId(key, spec);
      if (!id) return;
      const buf = buffers.get(id);
      if (!buf) {
        loadBuffer(id);
        return;
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      let rate = 1;
      if (Array.isArray(spec.rate) && spec.rate.length === 2) {
        rate = spec.rate[0] + Math.random() * (spec.rate[1] - spec.rate[0]);
      } else if (typeof spec.rate === 'number') {
        rate = spec.rate;
      }
      if (opts.rateMul) rate *= opts.rateMul;
      src.playbackRate.value = Math.max(0.55, Math.min(1.85, rate));

      const g = ac.createGain();
      const baseGain = typeof spec.gain === 'number' ? spec.gain : 0.65;
      g.gain.value = baseGain * (opts.volMul != null ? opts.volMul : 1);
      src.connect(g).connect(sfxGain);
      src.start();
    },
  };

  async function startBgm(trackKey = 'main') {
    if (bgmStarted && bgmSource) return;
    const ac = ensureContext();
    if (!ac) return;
    const m = await loadMap();
    if (!m || !m.bgm || !m.bgm[trackKey]) return;
    const spec = m.bgm[trackKey];
    const buf = await loadBuffer(spec.id);
    if (!buf || ac.state !== 'running') return;
    if (bgmSource) {
      try { bgmSource.stop(); } catch (_) {}
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const fg = ac.createGain();
    const target = typeof spec.gain === 'number' ? spec.gain : 0.42;
    const now = ac.currentTime;
    fg.gain.setValueAtTime(0.0001, now);
    fg.gain.linearRampToValueAtTime(target, now + 0.45);
    src.connect(fg).connect(bgmGain);
    src.start(now);
    bgmSource = src;
    bgmFadeGain = fg;
    bgmStarted = true;
  }

  function unlock() {
    const ac = ensureContext();
    if (!ac) return;
    SfxBank.preload().then(() => {
      if (!bgmStarted) startBgm('main');
    });
    if (ac.state === 'running' && !bgmStarted) {
      startBgm('main');
    }
  }

  function setMuted(next) {
    muted = !!next;
    try {
      localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
    } catch (_) {}
    if (masterGain && ctx) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.03);
    }
    listeners.forEach((cb) => cb(muted));
  }

  function toggleMuted() {
    setMuted(!muted);
    return muted;
  }

  function play(key, opts = {}) {
    SfxBank.play(key, opts);
  }

  function playThrottled(key, minMs = 90, opts = {}) {
    const now = performance.now();
    const prev = lastPlayAt.get(key) || 0;
    if (now - prev < minMs) return false;
    lastPlayAt.set(key, now);
    SfxBank.play(key, opts);
    return true;
  }

  window.ForbiddenAudio = {
    unlock,
    startBgm,
    play,
    playThrottled,
    setMuted,
    toggleMuted,
    isMuted: () => muted,
    onMuteChange: (cb) => listeners.add(cb),
  };
})();
