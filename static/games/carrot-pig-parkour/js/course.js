import * as THREE from '../vendor/three.module.min.js';
import {
  createConcreteTexture,
  createChevronTexture,
  createWallRunTexture,
  createSkyscraperTexture,
  createVaultRailTexture,
} from './textures.js';

/**
 * 미러스 엣지 철학(순백색 건축물 + 강렬한 러너스 비전 포인트 컬러)에 맞춘
 * 5개 구간 옥상 파쿠르 코스 + 주변 고층 도시 스카이라인을 생성한다.
 */
export function buildCourse(scene) {
  const texConcrete = createConcreteTexture();
  const texChevron = createChevronTexture('#ff381a', '#fff6ef', true);
  const texChevronGold = createChevronTexture('#ff7c14', '#ffffff', true);
  const texWallRun = createWallRunTexture();
  const texSkyscraper = createSkyscraperTexture();
  const texVault = createVaultRailTexture();

  const matWhite = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texConcrete,
    roughness: 0.72,
    metalness: 0.04,
  });
  const matTrimWhite = new THREE.MeshStandardMaterial({
    color: 0xeaf1f8,
    roughness: 0.65,
    metalness: 0.08,
  });
  const matTower = new THREE.MeshStandardMaterial({
    color: 0xf6fafe,
    map: texSkyscraper,
    roughness: 0.6,
    metalness: 0.1,
  });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0x9de6f8,
    transparent: true,
    opacity: 0.45,
    roughness: 0.15,
    metalness: 0.1,
  });
  const matRed = new THREE.MeshStandardMaterial({
    color: 0xff3618,
    roughness: 0.35,
    emissive: 0xff2200,
    emissiveIntensity: 0.22,
  });
  const matOrange = new THREE.MeshStandardMaterial({
    color: 0xff701a,
    roughness: 0.3,
    emissive: 0xff4800,
    emissiveIntensity: 0.28,
  });
  const matVaultRail = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texVault,
    roughness: 0.32,
    emissive: 0xff2200,
    emissiveIntensity: 0.18,
  });
  const matWallRun = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texWallRun,
    roughness: 0.38,
    emissive: 0xd91c0a,
    emissiveIntensity: 0.2,
  });
  const matRampPad = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texChevron,
    roughness: 0.32,
    emissive: 0xff3010,
    emissiveIntensity: 0.3,
  });
  const matMegaPad = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texChevronGold,
    roughness: 0.25,
    emissive: 0xff6200,
    emissiveIntensity: 0.42,
  });

  const platforms = [];
  const vaults = [];
  const slideGates = [];
  const springPads = [];
  const wallRuns = [];
  const ziplines = [];
  const carrots = [];
  const checkpoints = [];
  const animated = [];

  const root = new THREE.Group();
  scene.add(root);

  function addBox(w, h, d, x, y, z, mat, cast = true, receive = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    root.add(m);
    return m;
  }

  /** 옥상 건물 추가 (깊은 빌딩 몸통 포함) */
  function addRooftop({ x = 0, w = 12, topY = 0, zStart, zEnd, glassTop = false, isMat = false }) {
    const len = Math.abs(zStart - zEnd);
    const cz = (zStart + zEnd) * 0.5;
    const bodyDepth = 90;
    const minX = x - w * 0.5;
    const maxX = x + w * 0.5;
    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);

    // 순백색 건물 몸체
    const bodyTex = texConcrete.clone();
    bodyTex.needsUpdate = true;
    bodyTex.repeat.set(Math.max(1, w / 6), Math.max(1, len / 6));
    const roofMat = glassTop
      ? matGlass
      : new THREE.MeshStandardMaterial({ color: 0xffffff, map: bodyTex, roughness: 0.72, metalness: 0.04 });

    const slab = addBox(w, 1.4, len, x, topY - 0.7, cz, roofMat, true, true);
    if (!glassTop) {
      addBox(w - 0.35, bodyDepth, len - 0.35, x, topY - 1.4 - bodyDepth * 0.5, cz, matTower, false, true);
      // 측면 흰색 파라펫 테두리 (러너스 점프 지점은 뚫어둠)
      addBox(0.28, 0.32, len - 1.2, minX + 0.14, topY + 0.16, cz, matTrimWhite, true, true);
      addBox(0.28, 0.32, len - 1.2, maxX - 0.14, topY + 0.16, cz, matTrimWhite, true, true);
    }

    platforms.push({ minX, maxX, minZ, maxZ, topY, bottomY: topY - 90, isMat, mesh: slab });
  }

  /** 걷기 가능한 경사 통로 */
  function addWalkSlope({ x = 0, w = 9, zStart, zEnd, startY, endY }) {
    const len = Math.abs(zStart - zEnd);
    const dy = endY - startY;
    const hyp = Math.hypot(len, dy);
    const angle = Math.atan2(dy, len);
    const cz = (zStart + zEnd) * 0.5;
    const cy = (startY + endY) * 0.5;

    const tex = texChevron.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, 3);
    const slopeMat = new THREE.MeshStandardMaterial({
      color: 0xf7fbff,
      map: texConcrete,
      roughness: 0.68,
    });
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, hyp), slopeMat);
    ramp.position.set(x, cy - 0.4, cz);
    ramp.rotation.x = angle;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    root.add(ramp);

    // 중앙 붉은 러너 가이드 스트립
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.84, hyp), matRampPad);
    strip.position.set(x, cy - 0.39, cz);
    strip.rotation.x = angle;
    root.add(strip);

    platforms.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: Math.min(zStart, zEnd),
      maxZ: Math.max(zStart, zEnd),
      topY: Math.max(startY, endY),
      bottomY: Math.min(startY, endY) - 4,
      ramp: { startZ: zStart, endZ: zEnd, startY, endY },
    });
  }

  /** 볼트(뛰어넘기) 장애물 */
  function addVault({ x = 0, w = 8, y = 0, z, h = 0.88 }) {
    const d = 0.95;
    // 하단 흰색 덕트 박스
    addBox(w, h - 0.24, d, x, y + (h - 0.24) * 0.5, z, matTrimWhite, true, true);
    // 상단 강렬한 러너 레드 볼트 바
    addBox(w + 0.1, 0.24, d + 0.12, x, y + h - 0.12, z, matVaultRail, true, true);
    vaults.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      baseY: y,
      topY: y + h,
      centerZ: z,
    });
  }

  /** 슬라이드 통과 게이트 */
  function addSlideGate({ x = 0, w = 10, floorY = 0, zStart, zEnd }) {
    const d = Math.abs(zStart - zEnd);
    const cz = (zStart + zEnd) * 0.5;
    const clearanceY = floorY + 0.86;
    const beamH = 2.6;

    // 양쪽 기둥
    addBox(0.75, beamH + 0.9, d, x - w * 0.5 + 0.38, floorY + (beamH + 0.9) * 0.5, cz, matTrimWhite, true, true);
    addBox(0.75, beamH + 0.9, d, x + w * 0.5 - 0.38, floorY + (beamH + 0.9) * 0.5, cz, matTrimWhite, true, true);

    // 상단 흰색/유리 구조물
    addBox(w, beamH - 0.28, d, x, clearanceY + 0.28 + (beamH - 0.28) * 0.5, cz, matWhite, true, true);
    // 눈높이 붉은 하단 빔 (슬라이드 신호!)
    addBox(w - 0.2, 0.28, d + 0.08, x, clearanceY + 0.14, cz, matRed, true, true);

    // 바닥 유도 붉은 슬라이드 트랙 (고속 질주 시 충분한 예고 창 확보: 전방 14.5 m 이상 돌출)
    const trackTex = texChevron.clone();
    trackTex.needsUpdate = true;
    trackTex.repeat.set(1, 5);
    const track = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, d + 16.0),
      new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.45, emissive: 0xff2200, emissiveIntensity: 0.15 })
    );
    track.rotation.x = -Math.PI / 2;
    track.position.set(x, floorY + 0.025, cz + 6.5);
    track.receiveShadow = true;
    root.add(track);

    slideGates.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: Math.min(zStart, zEnd),
      maxZ: Math.max(zStart, zEnd),
      floorY,
      clearanceY,
      topY: clearanceY + beamH,
    });
  }

  /** 도약판 (러너스 비전 부스트 경사) */
  function addSpringPad({ x = 0, w = 5.4, y = 0, zStart, zEnd, boostVy = 14.5, minSpeed = 19.5, mega = false }) {
    const d = Math.abs(zStart - zEnd);
    const cz = (zStart + zEnd) * 0.5;
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.34, d),
      mega ? matMegaPad : matRampPad
    );
    ramp.position.set(x, y + 0.22, cz);
    ramp.rotation.x = 0.18; // 진행(-Z) 방향으로 들려 올라감
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    root.add(ramp);

    // 테두리 빛나는 화살표 아치 포인트
    [-w * 0.48, w * 0.48].forEach((ox) => {
      addBox(0.16, 0.52, d, x + ox, y + 0.28, cz, mega ? matOrange : matRed, false, false);
    });

    springPads.push({
      minX: x - w * 0.5 - 0.3,
      maxX: x + w * 0.5 + 0.3,
      minZ: Math.min(zStart, zEnd) - 0.4,
      maxZ: Math.max(zStart, zEnd) + 0.4,
      y,
      boostVy,
      minSpeed,
      mega,
    });
  }

  /** 착지 충격 흡수 매트 */
  function addLandingMat({ x = 0, w = 8.5, y = 0, zStart, zEnd }) {
    const d = Math.abs(zStart - zEnd);
    const cz = (zStart + zEnd) * 0.5;
    const matTex = texChevronGold.clone();
    matTex.needsUpdate = true;
    matTex.repeat.set(1, 2);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.14, d),
      new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.4, emissive: 0xff4500, emissiveIntensity: 0.18 })
    );
    pad.position.set(x, y + 0.07, cz);
    pad.receiveShadow = true;
    root.add(pad);
  }

  /** 월런 벽면 패널 */
  function addWallRun({ side, xFace, zStart, zEnd, minY, maxY }) {
    const len = Math.abs(zStart - zEnd);
    const h = maxY - minY;
    const cz = (zStart + zEnd) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const thickness = 0.8;
    const cx = side === -1 ? xFace - thickness * 0.5 : xFace + thickness * 0.5;

    // 뒤쪽 흰색 지지 구조
    addBox(thickness, h + 0.4, len, cx, cy, cz, matWhite, true, true);
    // 안쪽 붉은 월런 주행면
    const faceTex = texWallRun.clone();
    faceTex.needsUpdate = true;
    faceTex.repeat.set(Math.max(1, Math.round(len / 8)), 1);
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: faceTex,
      roughness: 0.35,
      emissive: 0xd91c0a,
      emissiveIntensity: 0.22,
    });
    const facePlane = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, len), faceMat);
    facePlane.position.set(xFace, cy, cz);
    facePlane.receiveShadow = true;
    root.add(facePlane);

    wallRuns.push({
      side,
      xFace,
      minZ: Math.min(zStart, zEnd),
      maxZ: Math.max(zStart, zEnd),
      minY,
      maxY,
    });
  }

  /** 바닥 유도선 (말 없이 눈으로 경로 읽기) */
  function addFloorGuide(points, y) {
    for (let i = 0; i < points.length - 1; i++) {
      const [x1, z1] = points[i];
      const [x2, z2] = points[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      const tex = texChevron.clone();
      tex.needsUpdate = true;
      tex.repeat.set(1, Math.max(1, Math.round(len / 3)));
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, len),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0xff2600, emissiveIntensity: 0.16 })
      );
      strip.rotation.x = -Math.PI / 2;
      strip.rotation.z = ang;
      strip.position.set((x1 + x2) * 0.5, y + 0.02, (z1 + z2) * 0.5);
      root.add(strip);
    }
  }

  /** 고공 집라인 */
  function addZipline({ start, end, speed = 24.5 }) {
    const s = new THREE.Vector3(...start);
    const e = new THREE.Vector3(...end);
    const dir = new THREE.Vector3().subVectors(e, s);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(s, e).multiplyScalar(0.5);

    // 양 끝단 흰/붉은 파일론 게이트
    addBox(0.35, 3.4, 0.35, s.x - 1.6, s.y - 0.6, s.z, matWhite);
    addBox(0.35, 3.4, 0.35, s.x + 1.6, s.y - 0.6, s.z, matWhite);
    addBox(3.55, 0.32, 0.35, s.x, s.y + 1.1, s.z, matRed);

    addBox(0.35, 3.4, 0.35, e.x - 1.6, e.y - 0.6, e.z, matWhite);
    addBox(0.35, 3.4, 0.35, e.x + 1.6, e.y - 0.6, e.z, matWhite);
    addBox(3.55, 0.32, 0.35, e.x, e.y + 1.1, e.z, matRed);

    // 빛나는 주황 집라인 케이블
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, len, 8), matOrange);
    cable.position.copy(mid);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    root.add(cable);

    // 진입 위치 고리
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.09, 10, 24), matOrange);
    ring.position.copy(s).add(new THREE.Vector3(0, -0.5, -0.4));
    root.add(ring);
    animated.push((t) => {
      const sc = 1 + Math.sin(t * 5) * 0.08;
      ring.scale.set(sc, sc, sc);
    });

    ziplines.push({ start: s, end: e, speed });
  }

  /** 수집용 보너스 미니 당근 */
  function addCarrot(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.78, 10),
      new THREE.MeshStandardMaterial({
        color: 0xff7b10,
        roughness: 0.28,
        emissive: 0xff5a00,
        emissiveIntensity: 0.35,
      })
    );
    body.rotation.x = Math.PI;
    g.add(body);

    const leaf = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.36, 7),
      new THREE.MeshStandardMaterial({ color: 0x30cc4f, emissive: 0x158025, emissiveIntensity: 0.2 })
    );
    leaf.position.y = 0.48;
    g.add(leaf);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.03, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0xffc65c, transparent: true, opacity: 0.7 })
    );
    halo.rotation.x = Math.PI / 2;
    g.add(halo);

    root.add(g);
    const item = { id: carrots.length, pos: new THREE.Vector3(x, y, z), mesh: g, collected: false };
    carrots.push(item);
    animated.push((t) => {
      if (item.collected) return;
      g.rotation.y = t * 2.4 + item.id;
      g.position.y = y + Math.sin(t * 3.4 + item.id) * 0.16;
    });
  }

  /** 체크포인트 게이트 */
  function addCheckpoint(index, x, y, z, w = 10) {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const matPost = new THREE.MeshStandardMaterial({
      color: 0xff451a,
      emissive: 0xff2800,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    [-w * 0.44, w * 0.44].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.6, 0.26), matPost);
      post.position.set(px, 1.8, 0);
      g.add(post);
    });
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, 0.18, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.72 })
    );
    banner.position.set(0, 3.5, 0);
    g.add(banner);

    root.add(g);
    checkpoints.push({
      index,
      zTrigger: z,
      spawnPos: new THREE.Vector3(x, y + 0.05, z + 2.5),
      matPost,
      banner,
      activated: index === 0,
    });
  }

  /** 옥상 장식 (미러스 엣지풍 순백 환풍기 & 스카이라이트) */
  function addDecorAc(x, y, z, sx = 1.6, sy = 1.1, sz = 2.0) {
    addBox(sx, sy, sz, x, y + sy * 0.5, z, matTrimWhite, true, true);
    addBox(sx * 0.75, 0.08, sz * 0.75, x, y + sy + 0.04, z, matWhite, false, true);
  }

  // ==================== 코스 배치 (5개 구간) ====================

  // [구간 1] 여명의 옥상 질주
  addRooftop({ x: 0, w: 12, topY: 0, zStart: 10, zEnd: -28 });
  addDecorAc(-4.4, 0, -2);
  addDecorAc(4.4, 0, -20);
  addFloorGuide([[0, 2], [0, -26]], 0);
  addVault({ x: 0, w: 9, y: 0, z: -13.5, h: 0.86 });
  addCarrot(0, 1.55, -13.5);
  addSpringPad({ x: 0, w: 5.5, y: 0, zStart: -24.5, zEnd: -28, boostVy: 12.6, minSpeed: 17.0 });
  addCarrot(0, 2.2, -31.5);

  addRooftop({ x: 0, w: 11, topY: 0.5, zStart: -35.5, zEnd: -68 });
  addFloorGuide([[0, -37], [0, -66]], 0.5);
  addSlideGate({ x: 0, w: 10, floorY: 0.5, zStart: -50, zEnd: -54 });
  addCarrot(0, 1.0, -52);
  addDecorAc(-4.2, 0.5, -60);

  addRooftop({ x: 0, w: 10.5, topY: 1.0, zStart: -76.5, zEnd: -108 });
  addFloorGuide([[0, -78], [0, -106]], 1.0);
  addVault({ x: 0, w: 8.5, y: 1.0, z: -88, h: 0.9 });
  addCarrot(0, 2.5, -88);
  addSpringPad({ x: 0, w: 6, y: 1.0, zStart: -103.5, zEnd: -108, boostVy: 14.5, minSpeed: 19.5 });
  addCarrot(0, 3.8, -114);
  addCarrot(0, 3.6, -118);

  // 체크포인트 1
  addRooftop({ x: 0, w: 12, topY: 1.0, zStart: -122, zEnd: -148 });
  addCheckpoint(1, 0, 1.0, -126, 11);
  addFloorGuide([[0, -126], [-3.3, -147.2]], 1.0);

  // [구간 2] 크림슨 캐니언 월런
  addWallRun({ side: -1, xFace: -4.4, zStart: -147, zEnd: -166, minY: 0.5, maxY: 9.5 });
  addCarrot(-3.1, 2.8, -153);
  addCarrot(-3.1, 2.8, -159);

  addRooftop({ x: -0.5, w: 10.5, topY: 1.5, zStart: -163, zEnd: -190 });
  addFloorGuide([[-2.6, -165], [0, -174], [3.3, -189.2]], 1.5);

  addWallRun({ side: 1, xFace: 4.4, zStart: -189, zEnd: -208, minY: 1.0, maxY: 10.0 });
  addCarrot(3.1, 3.3, -195);
  addCarrot(3.1, 3.3, -201);

  addRooftop({ x: -0.8, w: 11.5, topY: 2.0, zStart: -205, zEnd: -238 });
  addFloorGuide([[2.5, -207], [-0.8, -214], [-0.8, -236]], 2.0);
  addSlideGate({ x: -0.8, w: 10.2, floorY: 2.0, zStart: -220, zEnd: -224 });
  addCarrot(-0.8, 2.5, -222);

  // 체크포인트 2
  addRooftop({ x: -0.8, w: 12, topY: 2.0, zStart: -246, zEnd: -272 });
  addCheckpoint(2, -0.8, 2.0, -250, 11);
  addFloorGuide([[-0.8, -250], [-0.8, -271]], 2.0);
  addCarrot(-0.8, 3.2, -276);

  // [구간 3] 스카이 덕트 연속 볼트 & 착지 롤
  addRooftop({ x: -0.8, w: 13, topY: -3.5, zStart: -280, zEnd: -336, isMat: true });
  addLandingMat({ x: -0.8, w: 9.0, y: -3.5, zStart: -281, zEnd: -293 });
  addFloorGuide([[-0.8, -293], [-0.8, -334]], -3.5);
  addVault({ x: -0.8, w: 9.5, y: -3.5, z: -302, h: 0.9 });
  addCarrot(-0.8, -1.9, -302);
  addVault({ x: -0.8, w: 9.5, y: -3.5, z: -313, h: 0.9 });
  addCarrot(-0.8, -1.9, -313);
  addSlideGate({ x: -0.8, w: 11, floorY: -3.5, zStart: -323, zEnd: -327 });
  addCarrot(-0.8, -3.0, -325);
  addSpringPad({ x: -0.8, w: 6.5, y: -3.5, zStart: -331.5, zEnd: -336, boostVy: 15.6, minSpeed: 20.5 });
  addCarrot(-0.8, 0.8, -344);

  // 체크포인트 3 + 집라인 타워 경사로
  addRooftop({ x: -0.8, w: 12, topY: 0.0, zStart: -350, zEnd: -366 });
  addCheckpoint(3, -0.8, 0.0, -354, 11);
  addWalkSlope({ x: -0.8, w: 8.5, zStart: -366, zEnd: -386, startY: 0.0, endY: 3.5 });
  addSpringPad({ x: -0.8, w: 5.0, y: 3.5, zStart: -383.5, zEnd: -386, boostVy: 9.5, minSpeed: 18.0 });

  // [구간 4] 고공 집라인 & 더블 월런 콤보
  addZipline({ start: [-0.8, 5.7, -385.5], end: [-0.8, 1.3, -426], speed: 24.5 });
  addCarrot(-0.8, 4.6, -396);
  addCarrot(-0.8, 3.6, -406);
  addCarrot(-0.8, 2.6, -416);

  addRooftop({ x: -0.8, w: 11.5, topY: -1.5, zStart: -424, zEnd: -446 });
  addFloorGuide([[-0.8, -427], [-3.1, -445]], -1.5);

  addWallRun({ side: -1, xFace: -4.8, zStart: -445, zEnd: -465, minY: -2.0, maxY: 7.5 });
  addCarrot(-3.5, 0.5, -455);

  // 중간 스카이라이트 안전/콤보 아일랜드
  addRooftop({ x: 0, w: 5.6, topY: -1.2, zStart: -459, zEnd: -471, glassTop: true });

  addWallRun({ side: 1, xFace: 4.8, zStart: -461, zEnd: -482, minY: -2.0, maxY: 7.5 });
  addCarrot(3.5, 0.5, -472);

  // 체크포인트 4
  addRooftop({ x: 0, w: 12.5, topY: -1.0, zStart: -480, zEnd: -506 });
  addCheckpoint(4, 0, -1.0, -484, 11.5);
  addFloorGuide([[0, -484], [0, -504]], -1.0);

  // [구간 5] 최종 황금 당근 스프린트
  addRooftop({ x: 0, w: 9.6, topY: -0.5, zStart: -514, zEnd: -566 });
  addFloorGuide([[0, -515], [0, -564]], -0.5);
  addVault({ x: 0, w: 8.4, y: -0.5, z: -524, h: 0.9 });
  addSlideGate({ x: 0, w: 9.2, floorY: -0.5, zStart: -535, zEnd: -539 });
  addCarrot(0, 0.0, -537);
  addVault({ x: 0, w: 8.4, y: -0.5, z: -550, h: 0.9 });
  addSpringPad({ x: 0, w: 6.4, y: -0.5, zStart: -560.5, zEnd: -566, boostVy: 16.5, minSpeed: 23.0, mega: true });

  // 마지막 대도약 당근 아크
  addCarrot(0, 4.2, -573);
  addCarrot(0, 5.2, -579);
  addCarrot(0, 4.0, -585);

  // 결승점 펜트하우스 광장 & 거대 황금 당근 아치
  addRooftop({ x: 0, w: 16, topY: 1.0, zStart: -586, zEnd: -626 });
  addLandingMat({ x: 0, w: 10, y: 1.0, zStart: -587, zEnd: -596 });

  const goalGroup = new THREE.Group();
  goalGroup.position.set(0, 1.0, -600);
  root.add(goalGroup);

  // 거대 아치
  const archMat = new THREE.MeshStandardMaterial({
    color: 0xff5a14,
    emissive: 0xff3b00,
    emissiveIntensity: 0.4,
    roughness: 0.28,
  });
  addBox(0.7, 6.2, 0.7, -4.6, 1.0 + 3.1, -600, archMat);
  addBox(0.7, 6.2, 0.7, 4.6, 1.0 + 3.1, -600, archMat);
  addBox(9.9, 0.8, 0.9, 0, 1.0 + 6.2, -600, archMat);

  // 거대 회전 황금 당근 트로피
  const bigCarrot = new THREE.Group();
  bigCarrot.position.set(0, 3.2, 0);
  goalGroup.add(bigCarrot);
  const bigBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.9, 2.8, 14),
    new THREE.MeshStandardMaterial({
      color: 0xff9d1c,
      emissive: 0xff6a00,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.15,
    })
  );
  bigBody.rotation.x = Math.PI;
  bigCarrot.add(bigBody);
  const bigLeaf = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 1.3, 8),
    new THREE.MeshStandardMaterial({ color: 0x30d957, emissive: 0x16902c, emissiveIntensity: 0.3 })
  );
  bigLeaf.position.y = 1.65;
  bigCarrot.add(bigLeaf);

  animated.push((t) => {
    bigCarrot.rotation.y = t * 1.4;
    bigCarrot.position.y = 3.2 + Math.sin(t * 2.5) * 0.25;
  });

  // ==================== 주변 미러스 엣지 백색 도시 스카이라인 ====================
  buildSkyline(scene, matTower, matRed);

  return {
    platforms,
    vaults,
    slideGates,
    springPads,
    wallRuns,
    ziplines,
    carrots,
    checkpoints,
    goal: { zTrigger: -600, pos: new THREE.Vector3(0, 1.0, -600), group: goalGroup },
    updateAnimated(t) {
      for (const fn of animated) fn(t);
    },
  };
}

function buildSkyline(scene, matTower, matBeacon) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const count = 88;
  const inst = new THREE.InstancedMesh(geo, matTower, count);
  const dummy = new THREE.Object3D();

  // 결정적 시드로 정갈한 고층빌딩 군락 배치
  let idx = 0;
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const lane = (i * 37) % 100;
    const x = side * (22 + (lane % 75));
    const z = 35 - i * 8.2 - ((i * 19) % 14);
    const w = 12 + ((i * 13) % 18);
    const d = 12 + ((i * 23) % 20);
    const h = 75 + ((i * 41) % 115);
    const topY = -28 + ((i * 29) % 62);

    dummy.position.set(x, topY - h * 0.5, z);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    inst.setMatrixAt(idx++, dummy.matrix);

    // 일부 높은 빌딩 꼭대기에 작은 붉은 항공 장애등
    if (i % 5 === 0 && topY > 8) {
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), matBeacon);
      beacon.position.set(x, topY + 0.5, z);
      scene.add(beacon);
    }
  }
  inst.receiveShadow = true;
  scene.add(inst);

  // 저 아래 아득한 도시 바닥면 (추락 시 깊이감)
  const abyss = new THREE.Mesh(
    new THREE.PlaneGeometry(1400, 1400),
    new THREE.MeshBasicMaterial({ color: 0xcbe2f5 })
  );
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.set(0, -110, -300);
  scene.add(abyss);
}
