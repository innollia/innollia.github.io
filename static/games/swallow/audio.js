// SWALLOW 소리 재생. 소리는 전부 agy가 nkido로 만든 .ogg (코드로 소리를 합성하지 않는다).
// SfxBank: sound/sfx_map.json 기준 미리 읽기 + 재생할 때마다 빠르기·크기를 조금씩 흔든다.
// BGM: bgm_main / bgm_swarm 두 루프를 소리 없이 동시에 틀어 두고 크기만 엇갈려 바꾼다(크로스페이드).
(function () {
  'use strict';
  const AC = window.AudioContext || window.webkitAudioContext;
  let ac = null, master = null, map = {}, buffers = {}, bgm = {}, muted = false, current = 'main';
  const lastPick = {};

  async function load(name) {
    const res = await fetch('assets/audio/' + name + '.ogg');
    const data = await res.arrayBuffer();
    buffers[name] = await ac.decodeAudioData(data);
  }

  async function init() {
    if (ac) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ac.destination);
    try { map = await (await fetch('sound/sfx_map.json')).json(); } catch (e) { map = {}; }
    const names = new Set(['bgm_main', 'bgm_swarm']);
    for (const k of Object.keys(map)) for (const id of map[k].ids) names.add(id);
    await Promise.all([...names].map((n) => load(n).catch(() => console.warn('소리 없음:', n))));
    startBgm();
  }

  function startBgm() {
    const t = ac.currentTime + 0.05;
    for (const [key, name, vol] of [['main', 'bgm_main', 0.55], ['swarm', 'bgm_swarm', 0]]) {
      if (!buffers[name]) continue;
      const src = ac.createBufferSource();
      src.buffer = buffers[name];
      src.loop = true;
      const g = ac.createGain();
      g.gain.value = vol;
      src.connect(g).connect(master);
      src.start(t);
      bgm[key] = g;
    }
  }

  // 'main' 또는 'swarm'(폭주·고리 때)으로 2초에 걸쳐 넘어간다.
  function mood(which) {
    if (!ac || which === current) return;
    current = which;
    const t = ac.currentTime;
    for (const key of ['main', 'swarm']) {
      const g = bgm[key];
      if (!g) continue;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(key === which ? 0.55 : 0, t + 2);
    }
  }

  function play(event, opts = {}) {
    if (!ac || !map[event]) return;
    const { ids, gain = 0.7 } = map[event];
    let pool = ids.filter((id) => buffers[id]);
    if (pool.length > 1) pool = pool.filter((id) => id !== lastPick[event]);
    if (!pool.length) return;
    const id = pool[Math.floor(Math.random() * pool.length)];
    lastPick[event] = id;
    const src = ac.createBufferSource();
    src.buffer = buffers[id];
    src.playbackRate.value = (opts.rate || 1) * (0.94 + Math.random() * 0.12);
    const g = ac.createGain();
    g.gain.value = gain * (0.9 + Math.random() * 0.1) * (opts.gain ?? 1);
    src.connect(g).connect(master);
    src.start();
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.setTargetAtTime(m ? 0 : 1, ac.currentTime, 0.05);
  }

  // 브라우저는 첫 터치·클릭 전에는 소리를 막는다.
  function unlock() {
    init();
    if (ac && ac.state === 'suspended') ac.resume();
  }
  window.addEventListener('pointerdown', unlock, { capture: true });

  window.SwallowAudio = { play, mood, setMuted, get muted() { return muted; } };
})();
