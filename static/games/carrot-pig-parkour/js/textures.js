import * as THREE from '../vendor/three.module.min.js';

function makeCanvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')];
}

function finalizeTexture(cv, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** 순백색 미러스 엣지 콘크리트 옥상 타일 */
export function createConcreteTexture() {
  const [cv, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#f6f9fd';
  ctx.fillRect(0, 0, 512, 512);

  // 은은한 표면 입자감
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(200, 218, 236, 0.22)' : 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(x, y, 2, 2);
  }

  // 깔끔한 건축 패널 줄눈
  ctx.strokeStyle = 'rgba(170, 192, 216, 0.42)';
  ctx.lineWidth = 3;
  for (let g = 0; g <= 512; g += 128) {
    ctx.beginPath();
    ctx.moveTo(g, 0); ctx.lineTo(g, 512);
    ctx.moveTo(0, g); ctx.lineTo(512, g);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1.5;
  for (let g = 3; g < 512; g += 128) {
    ctx.beginPath();
    ctx.moveTo(g, 0); ctx.lineTo(g, 512);
    ctx.moveTo(0, g); ctx.lineTo(512, g);
    ctx.stroke();
  }

  return finalizeTexture(cv, 1, 1);
}

/** 러너스 비전 붉은 화살표 스트립 (도약판·진입 유도선) */
export function createChevronTexture(bg = '#ff381a', fg = '#fff7f2', vertical = true) {
  const [cv, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = fg;
  if (vertical) {
    for (let y = -64; y < 320; y += 85) {
      ctx.beginPath();
      ctx.moveTo(28, y + 60);
      ctx.lineTo(128, y + 8);
      ctx.lineTo(228, y + 60);
      ctx.lineTo(228, y + 36);
      ctx.lineTo(128, y - 16);
      ctx.lineTo(28, y + 36);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    for (let x = -64; x < 320; x += 85) {
      ctx.beginPath();
      ctx.moveTo(x, 42);
      ctx.lineTo(x + 48, 128);
      ctx.lineTo(x, 214);
      ctx.lineTo(x + 24, 214);
      ctx.lineTo(x + 72, 128);
      ctx.lineTo(x + 24, 42);
      ctx.closePath();
      ctx.fill();
    }
  }
  return finalizeTexture(cv, 1, 1);
}

/** 월런 패널: 강렬한 크림슨 레드 + 수평 스피드 라인 */
export function createWallRunTexture() {
  const [cv, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ff4824');
  grad.addColorStop(0.5, '#e82916');
  grad.addColorStop(1, '#c91b10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // 상하 흰색 트림
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 242, 512, 14);

  // 가로 속도 줄무늬
  ctx.fillStyle = 'rgba(255, 232, 214, 0.24)';
  for (let y = 36; y < 220; y += 28) {
    ctx.fillRect(0, y, 512, 5);
  }

  // 화살표 힌트
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  for (let x = 40; x < 500; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 84);
    ctx.lineTo(x + 46, 128);
    ctx.lineTo(x, 172);
    ctx.lineTo(x + 22, 172);
    ctx.lineTo(x + 68, 128);
    ctx.lineTo(x + 22, 84);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(cv, 2, 1);
}

/** 배경 순백 고층빌딩 외벽 + 청록 유리 띠 */
export function createSkyscraperTexture() {
  const [cv, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#edf3fa';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 16; y < 512; y += 32) {
    ctx.fillStyle = '#c5e2f5';
    ctx.fillRect(14, y, 228, 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(14, y, 228, 3);
  }
  ctx.strokeStyle = 'rgba(180, 200, 222, 0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 252, 508);
  return finalizeTexture(cv, 1, 3);
}

/** 볼트 장애물 상단 러너 레드 스트라이프 */
export function createVaultRailTexture() {
  const [cv, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#ff3618';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#ffffff';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x + 48, 128);
    ctx.lineTo(x + 32, 128);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(cv, 3, 1);
}
