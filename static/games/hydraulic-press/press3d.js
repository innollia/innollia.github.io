// =====================================================================
// 유압프레스 시뮬 — 실시간 WebGL 3D 렌더러 (Three.js r149)
// 브러시드 강철 유압 프레스, 8종 3D 조형 시편, 실시간 변형·파편·잔해 데칼
// =====================================================================
(() => {
  'use strict';

  const WORLD_SCALE = 1 / 52; // 52px = 1.0 3D unit
  const ANVIL_Y_PX = 446;
  const CW_PX = 744;
  const CX_PX = CW_PX / 2;

  function pxToX(px) {
    return (px - CX_PX) * WORLD_SCALE;
  }
  function pxToY(py) {
    return (ANVIL_Y_PX - py) * WORLD_SCALE;
  }

  // 부드러운 미세 브러시드 메탈 텍스처 (무망점·무디더링)
  function makeBrushedMetalTexture(baseHex, streakAlpha) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const v = Math.sin(y * 1.9 + 0.4) * 0.45 + Math.cos(y * 4.7) * 0.35 + Math.sin(y * 11.3) * 0.2;
      g.fillStyle = v > 0
        ? `rgba(255,255,255,${(v * streakAlpha * 0.38).toFixed(3)})`
        : `rgba(0,0,0,${(-v * streakAlpha * 0.38).toFixed(3)})`;
      g.fillRect(0, y, 256, 1);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // 공업 안전 대각선 줄무늬 텍스처 (상단 크로스헤드 포인트용)
  function makeHazardTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#d99b1e';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#1e242b';
    for (let x = -64; x < 320; x += 36) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 18, 0);
      g.lineTo(x - 14, 64);
      g.lineTo(x - 32, 64);
      g.closePath();
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(2.5, 1);
    return tex;
  }

  // 스튜디오 PBR 환경맵 (외부 HDR 없이 크롬·볼링공·자수정 반사 구현)
  function createStudioEnvMap(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x1f2630);

    const softboxMat = new THREE.MeshBasicMaterial({ color: 0xfff6e5 });
    const topBox = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), softboxMat);
    topBox.position.set(0, 9, 2);
    topBox.rotation.x = Math.PI / 2;
    envScene.add(topBox);

    const leftStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe4c4 })
    );
    leftStrip.position.set(-11, 3, 4);
    leftStrip.rotation.y = Math.PI / 2;
    envScene.add(leftStrip);

    const rightStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 12),
      new THREE.MeshBasicMaterial({ color: 0x9ec5e8 })
    );
    rightStrip.position.set(11, 4, 2);
    rightStrip.rotation.y = -Math.PI / 2;
    envScene.add(rightStrip);

    const floorBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshBasicMaterial({ color: 0x2d3642 })
    );
    floorBounce.position.set(0, -6, 0);
    floorBounce.rotation.x = -Math.PI / 2;
    envScene.add(floorBounce);

    const rt = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    return rt.texture;
  }

  // 3D 8/8 완파 황동 명판 텍스처
  function makeMasterPlaqueTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 512, 128);
    grad.addColorStop(0, '#c89b3c');
    grad.addColorStop(0.5, '#f5d77f');
    grad.addColorStop(1, '#a97922');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#3b2608';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 492, 108);
    g.fillStyle = '#291a04';
    g.font = '900 54px "Gowun Dodum", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('8 / 8  PASS', 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  // ---------------- 8종 3D 시편 빌더 ----------------
  function buildDuckMesh() {
    const g = new THREE.Group();
    const rubberMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6b800,
      roughness: 0.26,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22
    });
    const beakMat = new THREE.MeshPhysicalMaterial({
      color: 0xec5b17,
      roughness: 0.3,
      metalness: 0.02,
      clearcoat: 0.35
    });
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0x111317,
      roughness: 0.08,
      clearcoat: 1.0
    });
    const eyeShineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // 통통한 몸통
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.82, 28, 20), rubberMat);
    body.scale.set(1.16, 0.78, 0.92);
    body.position.set(0.08, 0.62, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // 꼬리 돌출
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.52, 16), rubberMat);
    tail.rotation.z = -1.05;
    tail.position.set(0.92, 0.88, 0);
    tail.castShadow = true;
    g.add(tail);

    // 좌우 날개
    [-1, 1].forEach(s => {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14), rubberMat);
      wing.scale.set(1.15, 0.62, 0.38);
      wing.position.set(0.14, 0.7, s * 0.66);
      wing.rotation.y = s * 0.18;
      wing.castShadow = true;
      g.add(wing);
    });

    // 목 + 머리
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.56, 26, 20), rubberMat);
    head.position.set(-0.46, 1.44, 0);
    head.castShadow = true;
    head.receiveShadow = true;
    g.add(head);

    // 주둥이
    const beakTop = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 12), beakMat);
    beakTop.scale.set(1.3, 0.44, 0.85);
    beakTop.position.set(-1.02, 1.42, 0);
    beakTop.rotation.z = 0.08;
    beakTop.castShadow = true;
    g.add(beakTop);

    const beakBot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 10), beakMat);
    beakBot.scale.set(1.15, 0.36, 0.76);
    beakBot.position.set(-0.98, 1.29, 0);
    beakBot.rotation.z = -0.14;
    g.add(beakBot);

    // 눈 (양쪽)
    [-1, 1].forEach(s => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), eyeMat);
      eye.position.set(-0.74, 1.58, s * 0.38);
      g.add(eye);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeShineMat);
      shine.position.set(-0.79, 1.62, s * 0.43);
      g.add(shine);
    });

    return { group: g, restH: 2.0, type: 'duck' };
  }

  function buildCanMesh() {
    const g = new THREE.Group();
    // 캔 라벨 텍스처
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c81e24';
    ctx.fillRect(0, 0, 512, 256);
    // 대각선 화이트 밴드
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, 155);
    ctx.lineTo(512, 65);
    ctx.lineTo(512, 118);
    ctx.lineTo(0, 208);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 22, 512, 10);
    ctx.fillRect(0, 224, 512, 10);
    const labelTex = new THREE.CanvasTexture(c);

    const bodyGeo = new THREE.CylinderGeometry(0.68, 0.68, 2.06, 28, 18, false);
    const basePositions = new Float32Array(bodyGeo.attributes.position.array);
    const bodyMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      metalness: 0.72,
      roughness: 0.24
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 1.13;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xdce3ea,
      metalness: 0.92,
      roughness: 0.16
    });
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.055, 10, 28), rimMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = 2.18;
    g.add(topRim);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.63, 0.04, 24), rimMat);
    topCap.position.y = 2.17;
    g.add(topCap);

    const tab = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), rimMat);
    tab.rotation.x = Math.PI / 2;
    tab.position.set(0.12, 2.21, 0);
    g.add(tab);

    const botRim = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.055, 10, 28), rimMat);
    botRim.rotation.x = Math.PI / 2;
    botRim.position.y = 0.08;
    g.add(botRim);

    return {
      group: g,
      restH: 2.26,
      type: 'can',
      bodyGeo,
      basePositions,
      topRim,
      topCap,
      tab
    };
  }

  function buildCrayonMesh() {
    const g = new THREE.Group();
    const colors = [0xef4444, 0xf97316, 0xeab308, 0x22c55e, 0x06b6d4, 0x3b82f6, 0xa855f7];
    const offsets = [
      [0, 0],
      [0.44, 0], [-0.44, 0],
      [0.22, 0.38], [-0.22, 0.38],
      [0.22, -0.38], [-0.22, -0.38]
    ];
    const sticksGroup = new THREE.Group();
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72, metalness: 0.02 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });

    offsets.forEach(([ox, oz], idx) => {
      const waxMat = new THREE.MeshStandardMaterial({
        color: colors[idx],
        roughness: 0.42,
        metalness: 0.04
      });
      const stick = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 1.66, 14), waxMat);
      shaft.position.y = 0.83;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      stick.add(shaft);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.48, 14), waxMat);
      tip.position.y = 1.9;
      tip.castShadow = true;
      stick.add(tip);

      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 1.05, 14), paperMat);
      wrap.position.y = 0.82;
      stick.add(wrap);

      const stripe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.204, 0.204, 0.08, 14), bandMat);
      stripe1.position.y = 1.24;
      stick.add(stripe1);
      const stripe2 = stripe1.clone();
      stripe2.position.y = 0.40;
      stick.add(stripe2);

      stick.position.set(ox, 0, oz);
      sticksGroup.add(stick);
    });
    g.add(sticksGroup);

    // 종이 묶음 띠
    const tie = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 0.28, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xe5d5b3, roughness: 0.8, side: THREE.DoubleSide })
    );
    tie.position.y = 0.82;
    g.add(tie);

    // 3D 압출 왁스 국수 그룹 (동적 갱신)
    const noodleGroup = new THREE.Group();
    g.add(noodleGroup);

    return { group: g, sticksGroup, tie, noodleGroup, restH: 2.15, type: 'crayon' };
  }

  function buildSlimeMesh() {
    const g = new THREE.Group();
    const slimeMat = new THREE.MeshPhysicalMaterial({
      color: 0x1fd158,
      emissive: 0x052e16,
      emissiveIntensity: 0.35,
      roughness: 0.08,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.88
    });

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.62),
      slimeMat
    );
    dome.scale.set(1.06, 1.48, 1.02);
    dome.position.y = 0.32;
    dome.castShadow = true;
    dome.receiveShadow = true;
    g.add(dome);

    const basePad = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.34, 28), slimeMat);
    basePad.position.y = 0.17;
    basePad.castShadow = true;
    g.add(basePad);

    // 내부 기포 10개
    const bubbleMat = new THREE.MeshPhysicalMaterial({
      color: 0xbbf7d0,
      roughness: 0.06,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72
    });
    const bubbleMeshes = [];
    for (let i = 0; i < 10; i++) {
      const ang = i * 2.39996;
      const rad = 0.2 + (i % 4) * 0.19;
      const bm = new THREE.Mesh(new THREE.SphereGeometry(0.08 + (i % 3) * 0.035, 12, 10), bubbleMat);
      bm.position.set(Math.cos(ang) * rad, 0.3 + (i % 5) * 0.26, Math.sin(ang) * rad * 0.8);
      g.add(bm);
      bubbleMeshes.push(bm);
    }

    return { group: g, bubbleMeshes, restH: 1.96, type: 'slime' };
  }

  function buildBowlingMesh() {
    const g = new THREE.Group();
    const ballMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      roughness: 0.12,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    });
    const r = 1.18;
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 28), ballMat);
    sphere.position.y = r;
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    g.add(sphere);

    // 3개 손가락 구멍
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.85 });
    [
      [-0.22, r + 0.56, 0.96],
      [0.20, r + 0.58, 0.95],
      [0.0, r + 0.14, 1.12]
    ].forEach(([hx, hy, hz]) => {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.18, 16), holeMat);
      hole.position.set(hx, hy, hz);
      hole.lookAt(hx * 2, hy * 1.4, hz * 2);
      hole.rotateX(Math.PI / 2);
      g.add(hole);
    });

    // 균열선 그룹 (고압 응력 경고 시각화)
    const crackGroup = new THREE.Group();
    crackGroup.position.y = r;
    g.add(crackGroup);

    return { group: g, sphere, crackGroup, radius: r, restH: r * 2, type: 'bowling', lastCrackCount: 0 };
  }

  function buildCakeMesh() {
    const g = new THREE.Group();
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff5e4, roughness: 0.62, metalness: 0.0 });
    const spongeMat = new THREE.MeshStandardMaterial({ color: 0xf4c87a, roughness: 0.78 });
    const jamMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.28, metalness: 0.05 });
    const berryMat = new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.22, clearcoat: 0.65 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 });

    // 하단 시트
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.18, 1.05, 32), creamMat);
    tier1.position.y = 0.525;
    tier1.castShadow = true;
    tier1.receiveShadow = true;
    g.add(tier1);

    const jamBand = new THREE.Mesh(new THREE.CylinderGeometry(1.17, 1.17, 0.14, 32), jamMat);
    jamBand.position.y = 0.52;
    g.add(jamBand);

    // 상단 2단 시트
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.86, 0.86, 28), creamMat);
    tier2.position.y = 1.48;
    tier2.castShadow = true;
    tier2.receiveShadow = true;
    g.add(tier2);

    const spongeStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.12, 28), spongeMat);
    spongeStripe.position.y = 1.46;
    g.add(spongeStripe);

    // 크림 로제트 장식
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), creamMat);
      puff.position.set(Math.cos(a) * 0.72, 1.94, Math.sin(a) * 0.72);
      g.add(puff);
    }

    // 상단 딸기 5알
    [[0, 0], [0.42, 0.28], [-0.42, 0.28], [0.36, -0.34], [-0.36, -0.34]].forEach(([bx, bz]) => {
      const berry = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 14), berryMat);
      berry.position.set(bx, 2.08, bz);
      berry.castShadow = true;
      g.add(berry);
      const leaf = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.06, 0.05, 6), leafMat);
      leaf.position.set(bx, 1.93, bz);
      g.add(leaf);
    });

    return { group: g, restH: 2.23, type: 'cake' };
  }

  function buildCrystalMesh() {
    const g = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x333842, roughness: 0.88, flatShading: true });
    const rockBase = new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 0), rockMat);
    rockBase.scale.set(1.22, 0.44, 1.02);
    rockBase.position.y = 0.28;
    rockBase.castShadow = true;
    rockBase.receiveShadow = true;
    g.add(rockBase);

    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x9333ea,
      emissive: 0x3b0764,
      emissiveIntensity: 0.28,
      roughness: 0.1,
      metalness: 0.08,
      clearcoat: 1.0,
      flatShading: true,
      transparent: true,
      opacity: 0.92
    });

    const spikes = [
      [0, 1.85, 0, 0.34, 0, 0],
      [-0.46, 1.48, 0.18, 0.26, 0.22, -0.26],
      [0.48, 1.56, -0.14, 0.27, -0.18, 0.24],
      [-0.18, 1.32, -0.42, 0.23, -0.28, -0.12],
      [0.24, 1.24, 0.44, 0.22, 0.3, 0.16],
      [-0.64, 1.02, -0.22, 0.2, -0.15, -0.42],
      [0.62, 0.98, 0.25, 0.19, 0.2, 0.44]
    ];

    spikes.forEach(([x, h, z, rad, rx, rz]) => {
      const spire = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.06, h * 0.72, 6), crystalMat);
      shaft.position.y = h * 0.36;
      shaft.castShadow = true;
      spire.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(rad, h * 0.34, 6), crystalMat);
      tip.position.y = h * 0.72 + h * 0.17;
      tip.castShadow = true;
      spire.add(tip);
      spire.position.set(x, 0.26, z);
      spire.rotation.set(rx, 0, rz);
      g.add(spire);
    });

    const crackGroup = new THREE.Group();
    crackGroup.position.y = 1.15;
    g.add(crackGroup);

    return { group: g, crackGroup, restH: 2.26, type: 'crystal', lastCrackCount: 0 };
  }

  function buildSpringMesh() {
    const g = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.22
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.86,
      roughness: 0.32
    });

    // 나선 코일 곡선
    const pts = [];
    const turns = 6.5;
    const steps = 96;
    const h = 2.18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = t * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.62, 0.12 + t * h, Math.sin(a) * 0.62));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const coilMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 110, 0.115, 10, false), steelMat);
    coilMesh.castShadow = true;
    coilMesh.receiveShadow = true;
    g.add(coilMesh);

    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.76, 0.14, 24), capMat);
    botCap.position.y = 0.07;
    botCap.castShadow = true;
    g.add(botCap);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.14, 24), capMat);
    topCap.position.y = 2.34;
    topCap.castShadow = true;
    g.add(topCap);

    // 파단 시 튕겨 나간 두 조각용
    const brokenGroup = new THREE.Group();
    brokenGroup.visible = false;
    const half1 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.1, 8, 20, Math.PI * 1.4), steelMat);
    half1.position.set(-1.35, 0.26, 0.2);
    half1.rotation.set(1.2, 0.4, 0.5);
    half1.castShadow = true;
    brokenGroup.add(half1);
    const half2 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.1, 8, 20, Math.PI * 1.3), steelMat);
    half2.position.set(1.42, 0.22, -0.25);
    half2.rotation.set(1.35, -0.6, -0.4);
    half2.castShadow = true;
    brokenGroup.add(half2);
    g.add(brokenGroup);

    return { group: g, coilMesh, botCap, topCap, brokenGroup, restH: 2.35, type: 'spring' };
  }

  // ---------------- 메인 3D 렌더러 클래스 ----------------
  class Press3DRenderer {
    constructor(canvas, residueCanvas, opts = {}) {
      this.canvas = canvas;
      this.residueCanvas = residueCanvas;

      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: !!opts.alpha,
        preserveDrawingBuffer: true
      });
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.outputEncoding = THREE.sRGBEncoding;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x11151b);
      this.scene.fog = new THREE.Fog(0x11151b, 16, 32);
      this.scene.environment = createStudioEnvMap(this.renderer);

      this.camera = new THREE.PerspectiveCamera(36, CW_PX / 544, 0.1, 60);
      this.baseCamPos = new THREE.Vector3(0, 3.35, 13.8);
      this.baseCamLook = new THREE.Vector3(0, 2.48, 0);
      this.camera.position.copy(this.baseCamPos);
      this.camera.lookAt(this.baseCamLook);

      this._setupLights();
      this._buildWorkshopAndPress();
      this._setupResidueDecal();
      this._setupFXPools();

      this.currentSpecId = null;
      this.specModel = null;
      this.specContainer = new THREE.Group();
      this.scene.add(this.specContainer);

      this.time = 0;
    }

    resize(w, h, dpr) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    _setupLights() {
      const hemi = new THREE.HemisphereLight(0xdbe8f7, 0x12161d, 0.34);
      this.scene.add(hemi);

      // 메인 오버헤드 산업 소프트박스 키 라이트
      const key = new THREE.DirectionalLight(0xfff1d6, 1.48);
      key.position.set(-4.2, 11.0, 6.8);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 2;
      key.shadow.camera.far = 26;
      key.shadow.camera.left = -6.5;
      key.shadow.camera.right = 6.5;
      key.shadow.camera.top = 9;
      key.shadow.camera.bottom = -4;
      key.shadow.bias = -0.0005;
      this.scene.add(key);

      // 중앙 시편·프레스 집중 스포트라이트
      const focusSpot = new THREE.SpotLight(0xfff7e6, 1.2, 22, Math.PI / 4.2, 0.45, 1.2);
      focusSpot.position.set(0.5, 9.2, 5.5);
      focusSpot.target.position.set(0, 1.2, 0);
      this.scene.add(focusSpot);
      this.scene.add(focusSpot.target);

      // 우측 쿨 스틸 림 라이트
      const rim = new THREE.DirectionalLight(0x6ea8e5, 0.88);
      rim.position.set(6.8, 5.5, -3.2);
      this.scene.add(rim);

      // 하단 반사광 (모루 전면 디테일 보강)
      const fill = new THREE.PointLight(0xffd7a8, 0.32, 12);
      fill.position.set(2.2, 1.2, 5.0);
      this.scene.add(fill);

      // 8/8 완파 피날레 스포트라이트
      this.finaleLight = new THREE.SpotLight(0xfbbf24, 0, 18, Math.PI / 5, 0.5, 1);
      this.finaleLight.position.set(0, 8.5, 4.5);
      this.scene.add(this.finaleLight);
    }

    _buildWorkshopAndPress() {
      const brushedSteel = makeBrushedMetalTexture('#566270', 0.12);
      const darkIronTex = makeBrushedMetalTexture('#212832', 0.08);
      const hazardTex = makeHazardTexture();

      const frameMat = new THREE.MeshStandardMaterial({
        map: darkIronTex,
        metalness: 0.72,
        roughness: 0.44
      });
      const steelMat = new THREE.MeshStandardMaterial({
        map: brushedSteel,
        metalness: 0.84,
        roughness: 0.28
      });
      const chromeMat = new THREE.MeshStandardMaterial({
        color: 0xe8eff6,
        metalness: 0.96,
        roughness: 0.10
      });
      const redEnamelMat = new THREE.MeshPhysicalMaterial({
        color: 0xb2301e,
        metalness: 0.28,
        roughness: 0.28,
        clearcoat: 0.65
      });
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0x151a22,
        roughness: 0.92,
        metalness: 0.05
      });
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x12161c,
        roughness: 0.82,
        metalness: 0.14
      });

      // 공방 배경 벽 + 바닥 (깔끔한 3D 시험실 챔버)
      const backWall = new THREE.Mesh(new THREE.PlaneGeometry(24, 15), wallMat);
      backWall.position.set(0, 3.2, -4.4);
      backWall.receiveShadow = true;
      this.scene.add(backWall);

      // 배경 벽 수직 리브 (깊이감)
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x1f2630, roughness: 0.75, metalness: 0.25 });
      for (let x = -7.5; x <= 7.5; x += 2.5) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 13, 0.26), ribMat);
        rib.position.set(x, 3.2, -4.25);
        this.scene.add(rib);
      }
      // 배경 수평 철제 띠
      const hBeam = new THREE.Mesh(new THREE.BoxGeometry(20, 0.32, 0.3), ribMat);
      hBeam.position.set(0, 1.8, -4.2);
      this.scene.add(hBeam);

      const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, -1.65, 0);
      floor.receiveShadow = true;
      this.scene.add(floor);

      // H-프레임 좌우 강철 기둥
      const colGeo = new THREE.BoxGeometry(0.68, 9.6, 0.92);
      const boltGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.14, 6);
      [-3.75, 3.75].forEach(cx => {
        const col = new THREE.Mesh(colGeo, frameMat);
        col.position.set(cx, 3.1, -0.2);
        col.castShadow = true;
        col.receiveShadow = true;
        this.scene.add(col);

        // 기둥 전면 리브
        const flange = new THREE.Mesh(new THREE.BoxGeometry(0.24, 9.4, 1.04), steelMat);
        flange.position.set(cx, 3.1, -0.2);
        this.scene.add(flange);

        // 기둥 볼트
        [-0.4, 1.4, 3.2, 5.0].forEach(by => {
          const bolt = new THREE.Mesh(boltGeo, chromeMat);
          bolt.rotation.x = Math.PI / 2;
          bolt.position.set(cx, by, 0.34);
          this.scene.add(bolt);
        });
      });

      // 상단 크로스헤드 보 + 위험 줄무늬 띠
      const crosshead = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.88, 1.25), frameMat);
      crosshead.position.set(0, 6.25, -0.15);
      crosshead.castShadow = true;
      this.scene.add(crosshead);

      const hazardStrip = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 0.22, 1.28),
        new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.45, metalness: 0.2 })
      );
      hazardStrip.position.set(0, 5.92, -0.15);
      this.scene.add(hazardStrip);

      // 상단 유압 실린더 배럴 (적갈색 공업 에나멜)
      const cylBarrel = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 2.2, 28), redEnamelMat);
      cylBarrel.position.set(0, 7.1, 0);
      cylBarrel.castShadow = true;
      this.scene.add(cylBarrel);

      const cylCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.32, 28), steelMat);
      cylCollar.position.set(0, 5.85, 0);
      this.scene.add(cylCollar);

      // 하단 강철 모루 (Anvil — 윗면이 정확히 y = 0.0)
      const anvilTop = new THREE.Mesh(new THREE.BoxGeometry(5.38, 0.46, 3.1), steelMat);
      anvilTop.position.set(0, -0.23, 0);
      anvilTop.castShadow = true;
      anvilTop.receiveShadow = true;
      this.scene.add(anvilTop);

      // T-슬롯 홈 2줄
      const slotMat = new THREE.MeshStandardMaterial({ color: 0x15191f, roughness: 0.9 });
      [-0.85, 0.85].forEach(sz => {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.04, 0.14), slotMat);
        slot.position.set(0, -0.01, sz);
        this.scene.add(slot);
      });

      const anvilBase = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.18, 3.4), frameMat);
      anvilBase.position.set(0, -1.05, 0);
      anvilBase.castShadow = true;
      anvilBase.receiveShadow = true;
      this.scene.add(anvilBase);

      // 8/8 완파 시 노출되는 황동 인증 명판
      this.masterPlaque = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.52, 0.08),
        new THREE.MeshStandardMaterial({
          map: makeMasterPlaqueTexture(),
          metalness: 0.72,
          roughness: 0.25
        })
      );
      this.masterPlaque.position.set(0, -1.02, 1.72);
      this.masterPlaque.visible = false;
      this.scene.add(this.masterPlaque);

      // 이동식 유압 피스톤 + 플래튼(Ram)
      this.ramGroup = new THREE.Group();
      this.scene.add(this.ramGroup);

      // 크롬 피스톤 로드 (위쪽 실린더에서 내려옴)
      const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 7.2, 28), chromeMat);
      pistonRod.position.y = 4.25;
      pistonRod.castShadow = true;
      this.ramGroup.add(pistonRod);

      // 플래튼 장착 칼라
      const ramNeck = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.28, 0.42, 24), frameMat);
      ramNeck.position.y = 0.86;
      ramNeck.castShadow = true;
      this.ramGroup.add(ramNeck);

      // 메인 강철 압착판 (바닥면이 로컬 y = 0.0)
      this.ramPlatenMat = new THREE.MeshStandardMaterial({
        map: brushedSteel,
        metalness: 0.86,
        roughness: 0.26,
        emissive: 0x000000
      });
      const platen = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.66, 2.74), this.ramPlatenMat);
      platen.position.y = 0.33;
      platen.castShadow = true;
      platen.receiveShadow = true;
      this.ramGroup.add(platen);

      // 압착판 하단 베벨 립
      const platenLip = new THREE.Mesh(new THREE.BoxGeometry(4.24, 0.08, 2.58), chromeMat);
      platenLip.position.y = 0.04;
      this.ramGroup.add(platenLip);

      // 잔해 청소용 3D 와이퍼 바
      this.wiperMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.32, 3.05),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.45 })
      );
      this.wiperMesh.position.set(-4.2, 0.16, 0);
      this.wiperMesh.visible = false;
      this.scene.add(this.wiperMesh);
    }

    _setupResidueDecal() {
      this.residueTex = new THREE.CanvasTexture(this.residueCanvas);
      this.residueTex.repeat.set(0.48, 0.08);
      this.residueTex.offset.set(0.26, 0.14);
      this.residueTex.needsUpdate = true;
      const decalMat = new THREE.MeshBasicMaterial({
        map: this.residueTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.92
      });
      // 모루 윗면(y = 0.008)에 2D 잔해 캔버스를 투영
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(5.32, 2.6), decalMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(0, 0.008, 0.15);
      this.scene.add(decal);
    }

    _setupFXPools() {
      this.fxGroup = new THREE.Group();
      this.scene.add(this.fxGroup);

      this.shardGeo = new THREE.DodecahedronGeometry(1, 0);
      this.dropGeo = new THREE.SphereGeometry(1, 10, 8);
      this.confettiGeo = new THREE.PlaneGeometry(1.6, 0.9);
      this.ringGeo = new THREE.RingGeometry(0.84, 1.0, 36);

      this.particleMeshes = [];
      this.shardMeshes = [];
    }

    setSpecimen(specId) {
      if (this.currentSpecId === specId && this.specModel) return;
      this.currentSpecId = specId;
      while (this.specContainer.children.length > 0) {
        this.specContainer.remove(this.specContainer.children[0]);
      }

      let built;
      if (specId === 'duck') built = buildDuckMesh();
      else if (specId === 'can') built = buildCanMesh();
      else if (specId === 'crayon') built = buildCrayonMesh();
      else if (specId === 'slime') built = buildSlimeMesh();
      else if (specId === 'bowling') built = buildBowlingMesh();
      else if (specId === 'cake') built = buildCakeMesh();
      else if (specId === 'crystal') built = buildCrystalMesh();
      else built = buildSpringMesh();

      this.specModel = built;
      this.specContainer.add(built.group);
    }

    _syncSpecimen(st) {
      if (!st || !st.spec) return;
      this.setSpecimen(st.spec.id);
      const m = this.specModel;
      const spec = st.spec;
      const g = m.group;

      // 낙하 등장 + 찌르기 반응
      const dropY = st.dropAnim * st.dropAnim * 2.2;
      const pokeScaleY = 1 - st.pokePhase * 0.1;
      const pokeScaleXZ = 1 + st.pokePhase * 0.08;
      const sy = Math.max(0.06, (st.curHeight / spec.restHeight) * pokeScaleY);

      g.visible = !st.shattered;
      g.position.set(0, dropY, 0);

      // 고압 진동
      if (st.squish > 0.15 && !st.shattered && !st.snapped) {
        g.position.x = Math.sin(this.time * 48) * 0.015 * st.squish;
      }

      if (m.type === 'duck') {
        const spread = Math.min(1.85, (1 / Math.sqrt(sy)) * pokeScaleXZ);
        g.scale.set(spread, sy, spread * 0.94);
        g.rotation.z = st.wobble * 0.032;
      } else if (m.type === 'can') {
        g.scale.set(pokeScaleXZ, 1, pokeScaleXZ);
        // 실시간 정점 좌굴 변형
        const pos = m.bodyGeo.attributes.position;
        const base = m.basePositions;
        const squish = st.squish;
        const buckle = st.buckleLevel;
        for (let i = 0; i < pos.count; i++) {
          const bx = base[i * 3];
          const by = base[i * 3 + 1];
          const bz = base[i * 3 + 2];
          const ny = (by + 1.03) / 2.06; // 0..1
          const ang = Math.atan2(bz, bx);
          const fold = Math.sin(ny * Math.PI * (3 + buckle) + ang * 2) * squish * 0.24;
          const bulge = 1 + squish * 0.34 + fold;
          pos.setXYZ(i, bx * bulge, (by + 1.03) * sy - 1.03 * sy, bz * bulge);
        }
        pos.needsUpdate = true;
        m.bodyGeo.computeVertexNormals();
        const topY = 0.08 + 2.1 * sy;
        m.topRim.position.y = topY;
        m.topCap.position.y = topY - 0.01;
        m.tab.position.y = topY + 0.03;
      } else if (m.type === 'crayon') {
        const spread = 1 + st.squish * 0.55;
        m.sticksGroup.scale.set(spread, sy, spread * 0.92);
        m.tie.visible = !st.paperTorn;
        m.tie.scale.set(spread, sy, spread);

        // 3D 압출 왁스 국수 갱신
        while (m.noodleGroup.children.length > 0) {
          const ch = m.noodleGroup.children[0];
          m.noodleGroup.remove(ch);
          ch.geometry.dispose();
        }
        st.extrusions.forEach((ex, idx) => {
          if (!ex.pts || ex.pts.length < 2) return;
          const zLane = ((idx % 7) - 3) * 0.26;
          const vecs = ex.pts.map((pt, pi) => new THREE.Vector3(
            pxToX(pt.x),
            Math.max(0.06, pxToY(pt.y)),
            zLane + Math.sin(pi * 0.45 + idx) * 0.14
          ));
          const curve = new THREE.CatmullRomCurve3(vecs);
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, Math.min(28, vecs.length * 2), 0.068, 6, false),
            new THREE.MeshStandardMaterial({ color: ex.color, roughness: 0.42 })
          );
          tube.castShadow = true;
          m.noodleGroup.add(tube);
        });
      } else if (m.type === 'slime') {
        const spread = Math.min(2.1, (1 / Math.pow(sy, 0.52)) * pokeScaleXZ);
        g.scale.set(spread, sy, spread);
        g.rotation.z = st.wobble * 0.025;
        m.bubbleMeshes.forEach((bm, idx) => {
          const b = st.bubbles[idx];
          bm.visible = b ? !b.popped : true;
        });
      } else if (m.type === 'bowling') {
        const spread = 1 + st.squish * 0.18;
        g.scale.set(spread, sy, spread);
        // 고압 균열선 3D 추가
        if (st.cracks.length !== m.lastCrackCount) {
          m.lastCrackCount = st.cracks.length;
          while (m.crackGroup.children.length > 0) {
            const ch = m.crackGroup.children[0];
            m.crackGroup.remove(ch);
            ch.geometry.dispose();
          }
          const crackMat = new THREE.LineBasicMaterial({ color: 0xfde047 });
          st.cracks.forEach((ck, idx) => {
            const a1 = (typeof ck.a0 === 'number' ? ck.a0 : (idx * 2.39996)) + idx * 0.3;
            const phi1 = 0.55 + (idx % 5) * 0.35;
            const rOut = m.radius + 0.02;
            const pts = [];
            for (let s = 0; s <= 4; s++) {
              const aa = a1 + s * 0.24;
              const pp = phi1 + Math.sin(s * 1.4 + idx) * 0.22;
              pts.push(new THREE.Vector3(
                rOut * Math.sin(pp) * Math.cos(aa),
                rOut * Math.cos(pp),
                rOut * Math.sin(pp) * Math.sin(aa)
              ));
            }
            const geo = new THREE.BufferGeometry().setFromPoints(pts);
            m.crackGroup.add(new THREE.Line(geo, crackMat));
          });
        }
      } else if (m.type === 'cake') {
        const spread = 1 + st.squish * 0.85;
        g.scale.set(spread, sy, spread);
      } else if (m.type === 'crystal') {
        const spread = 1 + st.squish * 0.16;
        g.scale.set(spread, sy, spread);
        if (st.cracks.length !== m.lastCrackCount) {
          m.lastCrackCount = st.cracks.length;
          while (m.crackGroup.children.length > 0) {
            const ch = m.crackGroup.children[0];
            m.crackGroup.remove(ch);
            ch.geometry.dispose();
          }
          const cMat = new THREE.LineBasicMaterial({ color: 0xf3e8ff });
          st.cracks.forEach((ck, idx) => {
            const a = (typeof ck.a0 === 'number' ? ck.a0 : (idx * 2.39996));
            const pts = [
              new THREE.Vector3(Math.cos(a) * 0.15, -0.4, Math.sin(a) * 0.15),
              new THREE.Vector3(Math.cos(a + 0.4) * 0.55, 0.2 + (idx % 3) * 0.22, Math.sin(a + 0.4) * 0.55)
            ];
            m.crackGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cMat));
          });
        }
      } else if (m.type === 'spring') {
        if (st.snapped) {
          m.coilMesh.visible = false;
          m.topCap.visible = false;
          m.botCap.visible = false;
          m.brokenGroup.visible = true;
          g.scale.set(1, 1, 1);
        } else {
          m.coilMesh.visible = true;
          m.topCap.visible = true;
          m.botCap.visible = true;
          m.brokenGroup.visible = false;
          m.coilMesh.scale.set(1 + st.squish * 0.08, sy, 1 + st.squish * 0.08);
          m.topCap.position.y = Math.max(0.2, 2.34 * sy);
          g.rotation.z = st.wobble * 0.03 + (st.squish > 0.72 ? Math.sin(this.time * 42) * 0.06 : 0);
        }
      }
    }

    _syncFX(particles, shards) {
      // 파티클 풀 동기화
      while (this.particleMeshes.length < particles.length) {
        const mesh = new THREE.Mesh(
          this.dropGeo,
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
        );
        this.fxGroup.add(mesh);
        this.particleMeshes.push(mesh);
      }
      for (let i = 0; i < this.particleMeshes.length; i++) {
        const mesh = this.particleMeshes[i];
        if (i >= particles.length) {
          mesh.visible = false;
          continue;
        }
        const p = particles[i];
        mesh.visible = true;
        if (p.type === 'ring') {
          if (mesh.geometry !== this.ringGeo) mesh.geometry = this.ringGeo;
          const r3 = p.r * WORLD_SCALE;
          mesh.scale.set(r3, r3, 1);
          mesh.position.set(pxToX(p.x), Math.max(0.08, pxToY(p.y)), 0.45);
          mesh.rotation.set(0, 0, 0);
        } else if (p.type === 'confetti') {
          if (mesh.geometry !== this.confettiGeo) mesh.geometry = this.confettiGeo;
          const sz = (p.r || 6) * WORLD_SCALE * 1.4;
          mesh.scale.set(sz, sz, sz);
          mesh.position.set(pxToX(p.x), Math.max(0.04, pxToY(p.y)), Math.sin(i * 1.7) * 1.4);
          mesh.rotation.set(p.rot * 0.7, p.rot, p.rot * 0.5);
        } else {
          if (mesh.geometry !== this.dropGeo) mesh.geometry = this.dropGeo;
          const r3 = Math.max(0.035, (p.r || 3) * WORLD_SCALE * 1.35);
          mesh.scale.set(r3, r3, r3);
          mesh.position.set(pxToX(p.x), Math.max(0.04, pxToY(p.y)), Math.sin(i * 2.3) * 0.9);
          mesh.rotation.set(0, 0, 0);
        }
        mesh.material.color.set(p.color || '#ffffff');
        mesh.material.opacity = Math.max(0, Math.min(1, p.life / (p.maxLife || 0.6)));
        mesh.material.transparent = true;
      }

      // 3D 파편(Shards) 풀 동기화
      while (this.shardMeshes.length < shards.length) {
        const mesh = new THREE.Mesh(
          this.shardGeo,
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, flatShading: true })
        );
        mesh.castShadow = true;
        this.fxGroup.add(mesh);
        this.shardMeshes.push(mesh);
      }
      for (let i = 0; i < this.shardMeshes.length; i++) {
        const mesh = this.shardMeshes[i];
        if (i >= shards.length) {
          mesh.visible = false;
          continue;
        }
        const sh = shards[i];
        mesh.visible = true;
        const sz = Math.max(0.06, (sh.size || 8) * WORLD_SCALE * 1.25);
        mesh.scale.set(sz, sz * 0.78, sz * 0.9);
        const zOff = Math.sin((i + 1) * 3.17) * 1.05;
        mesh.position.set(pxToX(sh.x), Math.max(sz * 0.5, pxToY(sh.y)), zOff);
        mesh.rotation.set(sh.rot * 0.8, sh.rot * 1.1, sh.rot);
        mesh.material.color.set(sh.color || '#cbd5e1');
      }
    }

    render(frame) {
      this.time += 0.016;

      // 잔해 텍스처 갱신
      if (frame.residueDirty) {
        this.residueTex.needsUpdate = true;
      }

      // 유압 램 위치 + 고압 응력 붉은 발광
      const ramY3d = pxToY(frame.ramY);
      this.ramGroup.position.set(frame.vibX * 0.008, ramY3d + frame.vibY * 0.006, 0);
      const stress = Math.max(0, Math.min(1, (frame.currentTons - 110) / 140));
      this.ramPlatenMat.emissive.setRGB(stress * 0.28, stress * 0.05, 0);

      // 시편 및 파편 동기화
      this._syncSpecimen(frame.objState);
      this._syncFX(frame.particles, frame.shards);

      // 8/8 완파 명판 & 피날레 조명
      this.masterPlaque.visible = !!frame.mastered;
      if (frame.finaleTimer > 0) {
        this.finaleLight.intensity = 2.2 + Math.sin(this.time * 12) * 0.5;
        this.finaleLight.position.x = Math.sin(this.time * 3.2) * 2.8;
      } else {
        this.finaleLight.intensity = 0;
      }

      // 와이퍼 애니메이션
      if (frame.wiperAnim > 0) {
        this.wiperMesh.visible = true;
        this.wiperMesh.position.x = -3.4 + (1 - frame.wiperAnim) * 6.8;
      } else {
        this.wiperMesh.visible = false;
      }

      // 미세 3D 카메라 흔들림 + 숨쉬기 입체감
      const swayX = Math.sin(this.time * 0.55) * 0.12;
      const swayY = Math.cos(this.time * 0.42) * 0.05;
      this.camera.position.set(
        this.baseCamPos.x + swayX + frame.vibX * 0.018,
        this.baseCamPos.y + swayY + frame.vibY * 0.018,
        this.baseCamPos.z
      );
      this.camera.lookAt(this.baseCamLook);

      this.renderer.render(this.scene, this.camera);
    }
  }

  window.Press3DRenderer = Press3DRenderer;
})();
