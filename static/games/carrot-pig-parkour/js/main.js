import * as THREE from '../vendor/three.module.min.js';
import { PigParkourAudio } from './audio.js';
import { PigRig } from './pig_rig.js';
import { buildCourse } from './course.js';

// ==================== 상수 & 물리 튜닝 ====================
const GRAVITY = 24.0;
const WALL_GRAVITY = 3.6;
const JUMP_VY = 10.6;
const BASE_SPRINT = 14.8;
const MAX_FLOW_SPEED = 20.8;
const SLIDE_MIN_SPEED = 16.5;
const SLIDE_DURATION = 0.95;
const EYE_HEIGHT_STAND = 0.68;
const EYE_HEIGHT_SLIDE = 0.34;
const PLAYER_RADIUS = 0.42;
const STAND_HEIGHT = 0.95;
const SLIDE_HEIGHT = 0.42;

// ==================== DOM 참조 ====================
const gameRoot = document.getElementById('game-root');
const glCanvas = document.getElementById('gl-canvas');
const fxCanvas = document.getElementById('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');
const startOverlay = document.getElementById('start-overlay');
const finishOverlay = document.getElementById('finish-overlay');
const btnStart = document.getElementById('btn-start');
const btnReplay = document.getElementById('btn-replay');
const btnSound = document.getElementById('btn-sound');
const btnReset = document.getElementById('btn-reset');
const soundIcoImg = document.getElementById('sound-ico-img');
const speedValEl = document.getElementById('speed-val');
const flowFillEl = document.getElementById('flow-fill');
const dashFillEl = document.getElementById('dash-fill');
const timerValEl = document.getElementById('timer-val');
const carrotCountEl = document.getElementById('carrot-count');
const cpDotsEl = document.getElementById('cp-dots');
const reticleEl = document.getElementById('reticle');
const lockHintEl = document.getElementById('lock-hint');
const flashVeilEl = document.getElementById('flash-veil');

// ==================== Three.js 씬 & 조명 ====================
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcde8fb);
scene.fog = new THREE.Fog(0xdaf0fe, 110, 390);

const camera = new THREE.PerspectiveCamera(78, 16 / 9, 0.08, 650);
scene.add(camera);

// 하늘 그라데이션 돔 (미러스 엣지 맑은 청천 하늘)
const skyGeo = new THREE.SphereGeometry(520, 24, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x2d8ee8) },
    midColor: { value: new THREE.Color(0x9bd7ff) },
    bottomColor: { value: new THREE.Color(0xeef8ff) },
  },
  vertexShader: `
    varying vec3 vWorld;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 midColor;
    uniform vec3 bottomColor;
    varying vec3 vWorld;
    void main() {
      float h = normalize(vWorld).y;
      vec3 col = mix(bottomColor, midColor, smoothstep(-0.05, 0.25, h));
      col = mix(col, topColor, smoothstep(0.25, 0.85, h));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const skyDome = new THREE.Mesh(skyGeo, skyMat);
scene.add(skyDome);

// 주광(태양) + 푸른 하늘 반사광
const hemiLight = new THREE.HemisphereLight(0xc2e6ff, 0x8ea9c4, 1.05);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfffaf0, 2.05);
sunLight.position.set(45, 90, 40);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 260;
const d = 55;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
scene.add(sunLight.target);

// ==================== 코스, 리그, 오디오 ====================
const audio = new PigParkourAudio();
const pigRig = new PigRig(camera);
const course = buildCourse(scene);

// 3D 공기 먼지/바람 입자 (속도감 증폭)
const moteCount = 90;
const moteGeo = new THREE.BufferGeometry();
const motePos = new Float32Array(moteCount * 3);
for (let i = 0; i < moteCount; i++) {
  motePos[i * 3] = (Math.random() - 0.5) * 28;
  motePos[i * 3 + 1] = Math.random() * 14 - 3;
  motePos[i * 3 + 2] = -Math.random() * 60;
}
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const moteMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.65 });
const motes = new THREE.Points(moteGeo, moteMat);
scene.add(motes);

// ==================== 게임 상태 ====================
const keys = new Set();
let mode = 'start'; // 'start' | 'play' | 'finish'
function setMode(next) {
  mode = next;
  if (gameRoot) gameRoot.dataset.mode = next;
}
setMode('start');
let pointerLocked = false;
let dragging = false;

const player = {
  pos: new THREE.Vector3(0, 0.05, 5),
  vel: new THREE.Vector3(0, 0, 0),
  yaw: 0,
  pitch: -0.04,
  prevYaw: 0,
  grounded: true,
  coyoteTimer: 0,
  jumpBuffer: 0,
  sliding: false,
  slideTimer: 0,
  slideBuffer: 0,
  wallSide: 0, // -1 왼쪽 벽, 1 오른쪽 벽, 0 없음
  wallTimer: 0,
  wallCooldown: 0,
  lastWallRef: null,
  activeZipline: null,
  ziplineT: 0,
  ziplineCooldown: 0,
  dashCooldown: 0,
  flow: 0, // 0..1
  eyeY: EYE_HEIGHT_STAND,
  rollAngle: 0,
  landingDip: 0,
  checkpointIdx: 0,
  carrotsCollected: 0,
  falls: 0,
  maxSpeed: 0,
  elapsed: 0,
  prevHorizSpeed: 0,
};

carrotCountEl.textContent = `0 / ${course.carrots.length}`;

// 스피드라인 2D 파티클
const speedLines = Array.from({ length: 34 }, () => ({
  angle: Math.random() * Math.PI * 2,
  dist: 0.35 + Math.random() * 0.55,
  len: 0.12 + Math.random() * 0.2,
  speed: 0.9 + Math.random() * 1.4,
}));

// ==================== 창 크기 대응 ====================
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  fxCanvas.width = w;
  fxCanvas.height = h;
}
window.addEventListener('resize', handleResize);
handleResize();

// ==================== 입력 & 포인터 락 ====================
function tryLockPointer() {
  if (mode !== 'play') return;
  try {
    if (glCanvas.requestPointerLock) {
      const p = glCanvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    }
  } catch (_) {}
}

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === glCanvas;
  updateLockHint();
});

function updateLockHint() {
  if (mode === 'play' && !pointerLocked) {
    lockHintEl.classList.remove('hidden');
  } else {
    lockHintEl.classList.add('hidden');
  }
}

glCanvas.addEventListener('mousedown', (e) => {
  if (mode !== 'play') return;
  audio.init();
  if (e.button === 0) {
    if (!pointerLocked) {
      tryLockPointer();
      dragging = true;
    } else {
      triggerSnortDash();
    }
  } else if (e.button === 2) {
    tryStartSlide();
  }
});
glCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mouseup', () => { dragging = false; });

window.addEventListener('mousemove', (e) => {
  if (mode !== 'play') return;
  if (pointerLocked || dragging) {
    const sens = 0.0022;
    player.yaw -= e.movementX * sens;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * sens, -1.18, 1.18);
  }
});

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const code = e.code;
  keys.add(code);

  if (code === 'KeyM') {
    toggleSound();
    return;
  }
  if (code === 'KeyR') {
    resetRun(mode === 'play' || mode === 'finish');
    return;
  }
  if (mode === 'start' && (code === 'Space' || code === 'Enter')) {
    e.preventDefault();
    startGame();
    return;
  }
  if (mode !== 'play') return;

  if (code === 'Space') {
    e.preventDefault();
    player.jumpBuffer = 0.16;
  } else if (code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyC') {
    tryStartSlide();
  } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
    triggerSnortDash();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// ==================== UI 버튼 ====================
function toggleSound() {
  audio.init();
  audio.setEnabled(!audio.enabled);
  btnSound.classList.toggle('muted', !audio.enabled);
  soundIcoImg.src = audio.enabled ? 'assets/ui/icon_sound_on.png' : 'assets/ui/icon_sound_off.png';
}

btnSound.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleSound();
});

btnReset.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.init();
  resetRun(true);
});

btnStart.addEventListener('click', () => startGame());
btnReplay.addEventListener('click', () => resetRun(true));

function startGame() {
  audio.init();
  audio.playOinkHappy();
  startOverlay.classList.add('hidden');
  finishOverlay.classList.add('hidden');
  setMode('play');
  tryLockPointer();
  updateLockHint();
}

function resetRun(autoPlay = true) {
  player.pos.set(0, 0.05, 5);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.pitch = -0.04;
  player.prevYaw = 0;
  player.grounded = true;
  player.coyoteTimer = 0;
  player.jumpBuffer = 0;
  player.sliding = false;
  player.slideTimer = 0;
  player.wallSide = 0;
  player.wallTimer = 0;
  player.wallCooldown = 0;
  player.lastWallRef = null;
  player.activeZipline = null;
  player.ziplineCooldown = 0;
  player.dashCooldown = 0;
  player.flow = 0;
  player.eyeY = EYE_HEIGHT_STAND;
  player.rollAngle = 0;
  player.landingDip = 0;
  player.checkpointIdx = 0;
  player.carrotsCollected = 0;
  player.falls = 0;
  player.maxSpeed = 0;
  player.elapsed = 0;
  player.prevHorizSpeed = 0;

  for (const c of course.carrots) {
    c.collected = false;
    c.mesh.visible = true;
  }
  for (const cp of course.checkpoints) {
    cp.activated = false;
    cp.matPost.color.setHex(0xff451a);
    cp.matPost.emissive.setHex(0xff2800);
  }
  carrotCountEl.textContent = `0 / ${course.carrots.length}`;
  updateCheckpointDots();
  timerValEl.textContent = '00:00.00';

  if (autoPlay) {
    startOverlay.classList.add('hidden');
    finishOverlay.classList.add('hidden');
    setMode('play');
    tryLockPointer();
    updateLockHint();
  } else {
    finishOverlay.classList.add('hidden');
    startOverlay.classList.remove('hidden');
    setMode('start');
  }
}

function respawnAtCheckpoint() {
  player.falls += 1;
  audio.playOinkBonk();
  flashVeilEl.style.opacity = '0.88';
  setTimeout(() => { flashVeilEl.style.opacity = '0'; }, 120);

  let spawn = new THREE.Vector3(0, 0.05, 5);
  if (player.checkpointIdx > 0) {
    const cp = course.checkpoints.find((c) => c.index === player.checkpointIdx);
    if (cp) spawn = cp.spawnPos.clone();
  }
  player.pos.copy(spawn);
  player.vel.set(0, 0, 0);
  player.yaw = 0;
  player.pitch = -0.04;
  player.grounded = true;
  player.sliding = false;
  player.wallSide = 0;
  player.activeZipline = null;
  player.flow *= 0.25;
}

function updateCheckpointDots() {
  const dots = cpDotsEl.querySelectorAll('.cp-dot');
  dots.forEach((el, idx) => {
    el.classList.toggle('done', idx < player.checkpointIdx);
    el.classList.toggle('active', idx === player.checkpointIdx);
  });
}

// ==================== 파쿠르 액션 함수 ====================
function tryStartSlide() {
  if (player.activeZipline || player.wallSide !== 0) return;
  if (!player.grounded) {
    player.slideBuffer = 0.38;
  }
  if (!player.sliding) {
    player.sliding = true;
    player.slideTimer = SLIDE_DURATION;
    if (player.grounded) {
      const horiz = Math.hypot(player.vel.x, player.vel.z);
      if (horiz < SLIDE_MIN_SPEED && horiz > 1.5) {
        const s = SLIDE_MIN_SPEED / horiz;
        player.vel.x *= s;
        player.vel.z *= s;
      } else if (horiz <= 1.5) {
        player.vel.x = -Math.sin(player.yaw) * SLIDE_MIN_SPEED;
        player.vel.z = -Math.cos(player.yaw) * SLIDE_MIN_SPEED;
      }
      audio.playSlide();
      player.flow = Math.min(1, player.flow + 0.14);
    }
  }
}

function triggerSnortDash() {
  if (player.dashCooldown > 0 || player.activeZipline) return;
  player.dashCooldown = 1.6;
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  player.vel.x += fwdX * 5.8;
  player.vel.z += fwdZ * 5.8;
  const h = Math.hypot(player.vel.x, player.vel.z);
  if (h > 22.5) {
    player.vel.x *= 22.5 / h;
    player.vel.z *= 22.5 / h;
  }
  player.flow = Math.min(1, player.flow + 0.16);
  pigRig.triggerDash();
  audio.playOinkHappy();
}

function executeJump(vy = JUMP_VY) {
  player.vel.y = vy;
  player.grounded = false;
  player.coyoteTimer = 0;
  player.jumpBuffer = 0;
  player.sliding = false;
  audio.playJump();
}

function surfaceYAt(p, z) {
  if (!p.ramp) return p.topY;
  const t = THREE.MathUtils.clamp((z - p.ramp.startZ) / (p.ramp.endZ - p.ramp.startZ), 0, 1);
  return THREE.MathUtils.lerp(p.ramp.startY, p.ramp.endY, t);
}

function isUnderSlideCeiling(x, z, footY) {
  for (const g of course.slideGates) {
    if (x >= g.minX - PLAYER_RADIUS && x <= g.maxX + PLAYER_RADIUS &&
        z >= g.minZ - PLAYER_RADIUS && z <= g.maxZ + PLAYER_RADIUS) {
      if (footY >= g.floorY - 0.3 && footY + STAND_HEIGHT > g.clearanceY) {
        return true;
      }
    }
  }
  return false;
}

// ==================== 메인 물리 & 게임 루프 ====================
let lastTime = performance.now();

function stepPhysics(dt) {
  player.elapsed += dt;
  player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  player.wallCooldown = Math.max(0, player.wallCooldown - dt);
  player.ziplineCooldown = Math.max(0, player.ziplineCooldown - dt);
  player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
  player.slideBuffer = Math.max(0, player.slideBuffer - dt);
  player.landingDip = THREE.MathUtils.lerp(player.landingDip, 0, Math.min(1, dt * 11));

  // 키보드 보조 회전 (Q/E 또는 좌우 화살표)
  const turnKey = (keys.has('KeyQ') || keys.has('ArrowLeft') ? 1 : 0) -
                  (keys.has('KeyE') || keys.has('ArrowRight') ? 1 : 0);
  if (turnKey !== 0) {
    player.yaw += turnKey * 2.2 * dt;
  }

  // 집라인 주행 중
  if (player.activeZipline) {
    const zl = player.activeZipline;
    const totalLen = zl.start.distanceTo(zl.end);
    player.ziplineT += (zl.speed * dt) / totalLen;
    if (player.ziplineT >= 1 || player.jumpBuffer > 0) {
      const dir = new THREE.Vector3().subVectors(zl.end, zl.start).normalize();
      player.vel.copy(dir.multiplyScalar(zl.speed * 0.88));
      player.vel.y = Math.max(player.vel.y, 7.2);
      player.activeZipline = null;
      player.ziplineCooldown = 0.55;
      player.jumpBuffer = 0;
      audio.playJump();
    } else {
      const cur = new THREE.Vector3().lerpVectors(zl.start, zl.end, player.ziplineT);
      player.pos.set(cur.x, cur.y - 1.15, cur.z);
      player.vel.copy(new THREE.Vector3().subVectors(zl.end, zl.start).normalize().multiplyScalar(zl.speed));
      player.flow = Math.min(1, player.flow + dt * 0.35);
      player.rollAngle = THREE.MathUtils.lerp(player.rollAngle, Math.sin(performance.now() * 0.008) * 0.06, dt * 8);
      checkCollectiblesAndGoals();
      return;
    }
  }

  // 입력 벡터 (전후좌우)
  const fwdInput = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
                   (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const strInput = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);

  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);

  let wishX = fwdX * fwdInput + rightX * strInput;
  let wishZ = fwdZ * fwdInput + rightZ * strInput;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 0.01) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // 목표 최고 속도 (플로우가 쌓일수록 빨라짐)
  const topSpeed = THREE.MathUtils.lerp(BASE_SPRINT, MAX_FLOW_SPEED, player.flow);

  // 슬라이드 상태 유지/종료 (키를 누르고 있거나 천장 아래면 슬라이드 유지)
  const slideHeld = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC');
  if (player.sliding) {
    player.slideTimer -= dt;
    const under = isUnderSlideCeiling(player.pos.x, player.pos.z, player.pos.y);
    if (player.slideTimer <= 0 && !under && !slideHeld) {
      player.sliding = false;
    } else if (player.grounded) {
      // 슬라이드 중 약한 감속 (최소 속도 유지해 게이트 밑에서 멈추지 않음)
      player.vel.x *= Math.max(0, 1 - dt * 0.45);
      player.vel.z *= Math.max(0, 1 - dt * 0.45);
      const h = Math.hypot(player.vel.x, player.vel.z);
      if (under && h < 11.5) {
        player.vel.z = -13.5;
      }
    }
  }

  // 월런 중
  if (player.wallSide !== 0) {
    player.wallTimer -= dt;
    player.vel.y -= WALL_GRAVITY * dt;
    const wr = player.lastWallRef;
    const stillOnWall = wr &&
      player.pos.z >= wr.minZ - 0.6 && player.pos.z <= wr.maxZ + 0.6 &&
      player.pos.y >= wr.minY - 0.6 && player.pos.y <= wr.maxY + 0.4 &&
      player.wallTimer > 0 && wishLen > 0.1;

    if (!stillOnWall) {
      player.wallSide = 0;
      player.wallCooldown = 0.25;
    } else {
      // 벽에 밀착 & 고속 유지
      player.pos.x = wr.xFace + (wr.side === -1 ? 0.62 : -0.62);
      player.vel.x = 0;
      player.vel.z = Math.min(-15.5, player.vel.z);
      player.flow = Math.min(1, player.flow + dt * 0.35);

      if (player.jumpBuffer > 0) {
        // 월 점프! 벽 반대편 + 앞쪽 대각선으로 강하게 도약
        player.vel.x = -wr.side * 7.4;
        player.vel.z = Math.min(-16.8, player.vel.z - 1.2);
        player.vel.y = 9.2;
        player.wallSide = 0;
        player.wallCooldown = 0.32;
        player.jumpBuffer = 0;
        player.flow = Math.min(1, player.flow + 0.18);
        audio.playJump();
      }
    }
  } else {
    // 지상 / 공중 가속
    if (!player.sliding) {
      if (wishLen > 0.01) {
        const accel = player.grounded ? 34.0 : 12.0;
        player.vel.x += wishX * accel * dt;
        player.vel.z += wishZ * accel * dt;
        const hSpd = Math.hypot(player.vel.x, player.vel.z);
        if (hSpd > topSpeed) {
          // 부스트 여운은 서서히 감쇠
          const damp = player.grounded ? 3.0 : 0.8;
          const next = THREE.MathUtils.lerp(hSpd, topSpeed, Math.min(1, dt * damp));
          player.vel.x *= next / hSpd;
          player.vel.z *= next / hSpd;
        }
        if (player.grounded && hSpd > 11.5) {
          player.flow = Math.min(1, player.flow + dt * 0.14);
        }
      } else if (player.grounded) {
        const decel = Math.max(0, 1 - dt * 10.5);
        player.vel.x *= decel;
        player.vel.z *= decel;
        player.flow = Math.max(0, player.flow - dt * 0.35);
      }
    }

    // 중력
    if (!player.grounded) {
      player.vel.y -= GRAVITY * dt;
    }
  }

  // 이동 적용 및 충돌 처리
  const prevY = player.pos.y;
  player.pos.x += player.vel.x * dt;
  player.pos.z += player.vel.z * dt;
  player.pos.y += player.vel.y * dt;

  // 볼트 장애물 상호작용 (빠른 속도로 접근 or 점프 버퍼 시 시원하게 볼트!)
  let nearActionable = false;
  for (const v of course.vaults) {
    if (player.pos.x >= v.minX - PLAYER_RADIUS && player.pos.x <= v.maxX + PLAYER_RADIUS) {
      const distToFront = player.pos.z - v.maxZ;
      if (distToFront > -0.3 && distToFront < 2.6 && player.pos.y >= v.baseY - 0.4 && player.pos.y <= v.topY + 0.5) {
        nearActionable = true;
      }
      const inBox = player.pos.z >= v.minZ - PLAYER_RADIUS && player.pos.z <= v.maxZ + PLAYER_RADIUS;
      if (inBox && player.pos.y < v.topY && player.pos.y >= v.baseY - 0.5) {
        const horiz = Math.hypot(player.vel.x, player.vel.z);
        if (player.jumpBuffer > 0 || horiz > 8.5) {
          // 스무스 볼트!
          player.pos.y = v.topY + 0.08;
          player.vel.y = 7.4;
          player.grounded = false;
          player.jumpBuffer = 0;
          player.vel.z = Math.min(player.vel.z - 2.0, -16.5);
          player.flow = Math.min(1, player.flow + 0.22);
          pigRig.triggerVault();
          audio.playVault();
        } else {
          // 저속 정면 충돌
          player.pos.z = v.maxZ + PLAYER_RADIUS + 0.02;
          player.vel.z = 0;
        }
      }
    }
  }

  // 슬라이드 게이트 상단 충돌 (서서 달릴 때만 머리 콩)
  const curBodyH = player.sliding ? SLIDE_HEIGHT : STAND_HEIGHT;
  for (const g of course.slideGates) {
    if (player.pos.x >= g.minX && player.pos.x <= g.maxX &&
        player.pos.z >= g.minZ - PLAYER_RADIUS && player.pos.z <= g.maxZ + PLAYER_RADIUS) {
      if (player.pos.y >= g.floorY - 0.2 && player.pos.y + curBodyH > g.clearanceY && player.pos.y < g.topY) {
        if (!player.sliding) {
          player.pos.z = g.maxZ + PLAYER_RADIUS + 0.05;
          player.vel.z = 2.6; // 가벼운 튕김
          player.flow = Math.max(0, player.flow - 0.3);
          audio.playOinkBonk();
        }
      }
    }
  }

  // 월런 패널 충돌 및 부착 체크
  for (const wr of course.wallRuns) {
    if (player.pos.z >= wr.minZ - 0.4 && player.pos.z <= wr.maxZ + 0.4 &&
        player.pos.y >= wr.minY - 0.5 && player.pos.y <= wr.maxY) {
      const dist = wr.side === -1 ? (player.pos.x - wr.xFace) : (wr.xFace - player.pos.x);
      if (dist < 1.3 && dist > -0.6) {
        nearActionable = true;
      }
      // 물리 벽 밀어내기
      if (dist < 0.55 && dist > -1.2) {
        player.pos.x = wr.xFace + (wr.side === -1 ? 0.55 : -0.55);
        if (wr.side === -1 && player.vel.x < 0) player.vel.x = 0;
        if (wr.side === 1 && player.vel.x > 0) player.vel.x = 0;
      }
      // 공중에서 전진 중이고 벽 근처면 자동 월런 부착!
      if (!player.grounded && player.wallSide === 0 && player.wallCooldown <= 0 &&
          dist < 1.85 && dist > -0.45 && player.vel.z < -6.5 && player.vel.y > -9.5) {
        player.wallSide = wr.side;
        player.lastWallRef = wr;
        player.wallTimer = 1.65;
        player.vel.y = THREE.MathUtils.clamp(player.vel.y, 1.8, 4.8);
        player.sliding = false;
        audio.playWallStep();
      }
    }
  }

  // 지면 플랫폼 착지 및 턱걸이(Ledge Mantle) 판정
  let landedPlatform = null;
  let bestFloorY = -9999;

  for (const p of course.platforms) {
    if (player.pos.x >= p.minX - PLAYER_RADIUS && player.pos.x <= p.maxX + PLAYER_RADIUS &&
        player.pos.z >= p.minZ - PLAYER_RADIUS && player.pos.z <= p.maxZ + PLAYER_RADIUS) {
      const sy = surfaceYAt(p, player.pos.z);
      const wasAbove = prevY >= sy - 0.42;
      const nowAtOrBelow = player.pos.y <= sy + 0.14;
      if (wasAbove && nowAtOrBelow && player.vel.y <= 1.2 && sy > bestFloorY) {
        bestFloorY = sy;
        landedPlatform = p;
      } else if (!player.grounded && player.vel.y <= 2.5 &&
                 player.pos.y < sy && player.pos.y >= sy - 1.25 &&
                 player.pos.z > p.maxZ - 1.8 && player.vel.z < -4.0) {
        // 턱끝 1.25m 이내 모서리면 앞발로 턱걸이(Mantle) 성공!
        bestFloorY = sy;
        landedPlatform = p;
        pigRig.triggerVault();
        audio.playVault();
      }
    }
  }

  if (landedPlatform) {
    if (!player.grounded && player.vel.y < -3.5) {
      const impact = -player.vel.y;
      player.landingDip = Math.min(0.28, impact * 0.014);
      audio.playLand(impact);
      if (player.slideBuffer > 0 || keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC')) {
        player.sliding = true;
        player.slideTimer = SLIDE_DURATION;
        player.slideBuffer = 0;
        audio.playSlide();
      }
      if (landedPlatform.isMat || player.sliding) {
        // 착지 매트 / 착지 롤 시 속도 보존 + 보너스
        player.flow = Math.min(1, player.flow + 0.16);
      }
    }
    player.pos.y = bestFloorY;
    player.vel.y = 0;
    player.grounded = true;
    player.coyoteTimer = 0.14;
    player.wallSide = 0;
  } else {
    player.grounded = false;
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  // 도약판 (SpringPad) 발동
  for (const sp of course.springPads) {
    if (player.pos.x >= sp.minX && player.pos.x <= sp.maxX &&
        player.pos.z >= sp.minZ && player.pos.z <= sp.maxZ &&
        Math.abs(player.pos.y - sp.y) < 1.2) {
      nearActionable = true;
      if (player.vel.y <= sp.boostVy * 0.5) {
        player.vel.y = sp.boostVy + (player.jumpBuffer > 0 ? 1.2 : 0);
        player.grounded = false;
        player.sliding = false;
        player.jumpBuffer = 0;
        const curZ = -player.vel.z;
        if (curZ < sp.minSpeed) {
          player.vel.z = -sp.minSpeed;
        }
        player.flow = Math.min(1, player.flow + (sp.mega ? 0.35 : 0.22));
        audio.playSpringPad();
      }
    }
  }

  // 집라인 자동 탑승 체크
  if (player.ziplineCooldown <= 0) {
    for (const zl of course.ziplines) {
      if (player.pos.z <= zl.start.z + 2.5 && player.pos.z >= zl.start.z - 9.0) {
        const t = THREE.MathUtils.clamp((zl.start.z - player.pos.z) / (zl.start.z - zl.end.z), 0, 0.35);
        const target = new THREE.Vector3().lerpVectors(zl.start, zl.end, t);
        const dist = Math.hypot(player.pos.x - target.x, (player.pos.y + 0.8) - target.y);
        if (dist < 3.2) {
          nearActionable = true;
          player.activeZipline = zl;
          player.ziplineT = t;
          player.sliding = false;
          player.wallSide = 0;
          audio.playVault();
          break;
        }
      }
    }
  }

  // 일반 점프 (코요테 타임 + 점프 버퍼 지원)
  if (player.jumpBuffer > 0 && (player.grounded || player.coyoteTimer > 0)) {
    executeJump(JUMP_VY);
  }

  // 조준점 액션 하이라이트
  reticleEl.classList.toggle('action-ready', nearActionable);

  // 수집물 · 체크포인트 · 결승점 · 추락 검사
  checkCollectiblesAndGoals();

  if (player.pos.y < -18) {
    respawnAtCheckpoint();
  }
}

function checkCollectiblesAndGoals() {
  // 보너스 당근 수집
  for (const c of course.carrots) {
    if (c.collected) continue;
    const dx = player.pos.x - c.pos.x;
    const dy = (player.pos.y + 0.65) - c.pos.y;
    const dz = player.pos.z - c.pos.z;
    if (dx * dx + dy * dy + dz * dz < 2.35 * 2.35) {
      c.collected = true;
      c.mesh.visible = false;
      player.carrotsCollected += 1;
      player.flow = Math.min(1, player.flow + 0.14);
      carrotCountEl.textContent = `${player.carrotsCollected} / ${course.carrots.length}`;
      pigRig.triggerChomp();
      audio.playCarrotChime();
    }
  }

  // 체크포인트 갱신
  for (const cp of course.checkpoints) {
    if (!cp.activated && player.pos.z <= cp.zTrigger + 1.5 && player.pos.y > -10) {
      cp.activated = true;
      player.checkpointIdx = cp.index;
      cp.matPost.color.setHex(0x2be06b);
      cp.matPost.emissive.setHex(0x14b049);
      updateCheckpointDots();
      audio.playCheckpoint();
    }
  }

  // 결승점 통과
  if (player.pos.z <= course.goal.zTrigger && player.pos.y >= -1.0) {
    completeCourse();
  }
}

function completeCourse() {
  setMode('finish');
  if (document.pointerLockElement === glCanvas) {
    try { document.exitPointerLock(); } catch (_) {}
  }
  updateLockHint();
  audio.playGoalFanfare();
  audio.playOinkHappy();

  const t = player.elapsed;
  const maxKm = Math.round(player.maxSpeed * 3.6);
  const cRatio = player.carrotsCollected / Math.max(1, course.carrots.length);
  let rank = 'C';
  if (t <= 44 && player.falls === 0 && cRatio >= 0.55) rank = 'S';
  else if (t <= 58 && player.falls <= 1) rank = 'A';
  else if (t <= 76) rank = 'B';

  document.getElementById('finish-rank').textContent = rank;
  document.getElementById('res-time').textContent = formatTime(t);
  document.getElementById('res-maxspeed').textContent = `${maxKm} KM/H`;
  document.getElementById('res-carrots').textContent = `${player.carrotsCollected} / ${course.carrots.length}`;
  document.getElementById('res-falls').textContent = `${player.falls}회`;
  finishOverlay.classList.remove('hidden');
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec * 100) % 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function drawSpeedLines(speed) {
  const w = fxCanvas.width;
  const h = fxCanvas.height;
  fxCtx.clearRect(0, 0, w, h);
  const intensity = THREE.MathUtils.clamp((speed - 13.5) / 10, 0, 1);
  if (intensity <= 0.02) return;

  const cx = w * 0.5;
  const cy = h * 0.5;
  const radius = Math.hypot(cx, cy);
  fxCtx.lineWidth = 1.6;
  for (const sl of speedLines) {
    sl.dist += sl.speed * 0.022 * (0.6 + intensity);
    if (sl.dist > 1.05) sl.dist = 0.42 + Math.random() * 0.25;
    const r0 = sl.dist * radius;
    const r1 = (sl.dist + sl.len * (0.5 + intensity)) * radius;
    const cos = Math.cos(sl.angle);
    const sin = Math.sin(sl.angle);
    fxCtx.strokeStyle = `rgba(255, 255, 255, ${0.28 * intensity})`;
    fxCtx.beginPath();
    fxCtx.moveTo(cx + cos * r0, cy + sin * r0);
    fxCtx.lineTo(cx + cos * r1, cy + sin * r1);
    fxCtx.stroke();
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.045, (now - lastTime) * 0.001);
  lastTime = now;

  const tSec = now * 0.001;
  course.updateAnimated(tSec);

  if (mode === 'play') {
    stepPhysics(dt);
  } else if (mode === 'start') {
    // 시작 화면에서는 출발 옥상에서 당근 낚싯대를 살짝 흔들며 대기
    player.pos.set(Math.sin(tSec * 0.45) * 0.35, 0.05, 5);
    player.yaw = Math.sin(tSec * 0.35) * 0.08;
    player.pitch = -0.02;
  }

  // 카메라 위치 / 시야 높이 / 롤 / FOV 부드럽게 반영
  const targetEye = player.sliding ? EYE_HEIGHT_SLIDE : EYE_HEIGHT_STAND;
  player.eyeY = THREE.MathUtils.lerp(player.eyeY, targetEye, Math.min(1, dt * 14));

  const targetRoll = player.wallSide !== 0
    ? -player.wallSide * 0.28
    : (player.sliding ? 0.06 : 0);
  if (!player.activeZipline) {
    player.rollAngle = THREE.MathUtils.lerp(player.rollAngle, targetRoll, Math.min(1, dt * 10));
  }

  const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
  const totalSpeed = player.vel.length();
  if (totalSpeed > player.maxSpeed) player.maxSpeed = totalSpeed;

  const targetFov = 78 + THREE.MathUtils.clamp((horizSpeed - 10) * 1.4, 0, 18);
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
  camera.updateProjectionMatrix();

  const bobY = (player.grounded && !player.sliding && horizSpeed > 1.5)
    ? Math.sin(pigRig.stridePhase * 2) * 0.026 * Math.min(1, horizSpeed / 14)
    : 0;

  camera.position.set(
    player.pos.x,
    player.pos.y + player.eyeY - player.landingDip + bobY,
    player.pos.z
  );
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
  camera.rotation.z = player.rollAngle;

  // 태양 그림자 카메라가 플레이어를 따라 이동
  sunLight.position.set(player.pos.x + 45, player.pos.y + 90, player.pos.z + 40);
  sunLight.target.position.copy(player.pos);
  skyDome.position.copy(player.pos);

  // 공기 먼지 입자 순환
  const posAttr = moteGeo.getAttribute('position');
  for (let i = 0; i < moteCount; i++) {
    let mz = posAttr.getZ(i);
    if (mz > player.pos.z + 15 || mz < player.pos.z - 80) {
      posAttr.setXYZ(
        i,
        player.pos.x + (Math.random() - 0.5) * 28,
        player.pos.y + Math.random() * 12 - 2,
        player.pos.z - 15 - Math.random() * 60
      );
    }
  }
  posAttr.needsUpdate = true;

  // 돼지 앞발 + 당근 낚싯대 물리 업데이트
  const yawRate = (player.yaw - player.prevYaw) / Math.max(dt, 0.001);
  player.prevYaw = player.yaw;
  const accelForward = (horizSpeed - player.prevHorizSpeed) / Math.max(dt, 0.001);
  player.prevHorizSpeed = horizSpeed;

  pigRig.update(dt, {
    horizSpeed: mode === 'start' ? 2.5 : horizSpeed,
    vy: player.vel.y,
    grounded: player.grounded,
    sliding: player.sliding,
    wallSide: player.wallSide,
    onZipline: !!player.activeZipline,
    yawRate,
    accelForward,
    flowNorm: player.flow,
    onHoofStep: () => {
      if (mode !== 'play') return;
      if (player.wallSide !== 0) audio.playWallStep();
      else if (player.grounded && !player.sliding) audio.playHoof(horizSpeed);
    },
  });

  // HUD 갱신
  if (mode === 'play') {
    timerValEl.textContent = formatTime(player.elapsed);
    speedValEl.textContent = String(Math.round(totalSpeed * 3.6));
    flowFillEl.style.width = `${Math.round(player.flow * 100)}%`;
    dashFillEl.style.width = `${Math.round((1 - Math.min(1, player.dashCooldown / 1.6)) * 100)}%`;
    audio.updateContinuous(totalSpeed, !!player.activeZipline);
    drawSpeedLines(totalSpeed);
  } else {
    speedValEl.textContent = '0';
    flowFillEl.style.width = '0%';
    dashFillEl.style.width = '100%';
    audio.updateContinuous(0, false);
    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  }

  renderer.render(scene, camera);
}

window.__pigDebug = {
  getState: () => ({
    mode,
    x: +player.pos.x.toFixed(2),
    y: +player.pos.y.toFixed(2),
    z: +player.pos.z.toFixed(2),
    vx: +player.vel.x.toFixed(2),
    vy: +player.vel.y.toFixed(2),
    vz: +player.vel.z.toFixed(2),
    grounded: player.grounded,
    sliding: player.sliding,
    wallSide: player.wallSide,
    onZipline: !!player.activeZipline,
    cp: player.checkpointIdx,
    carrots: player.carrotsCollected,
    falls: player.falls,
  }),
};

requestAnimationFrame(animate);
