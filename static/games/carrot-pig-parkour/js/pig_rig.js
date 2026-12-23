import * as THREE from '../vendor/three.module.min.js';

/**
 * 1인칭 돼지 시점 신체 리그:
 * - 상단에서 눈앞으로 휘어져 매달린 당근 낚싯대 (2차 스프링-진자 물리)
 * - 하단 중앙의 꿈틀거리는 돼지 주둥이(콧구멍 킁킁) + 양쪽 앞족발 2개
 */
export class PigRig {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.camera.add(this.root);

    // 스프링-진자 상태 (카메라 로컬 공간에서 당근 흔들림)
    this.swingX = 0;
    this.swingZ = 0;
    this.velX = 0;
    this.velZ = 0;
    this.carrotSpin = 0;

    // 걷기/질주 사이클 & 코 킁킁 상태
    this.stridePhase = 0;
    this.lastStepHalf = 0;
    this.sniffTimer = 1.2;
    this.sniffBurst = 0;
    this.dashPulse = 0;
    this.vaultAnim = 0;
    this.chompAnim = 0;

    this._buildRodAndCarrot();
    this._buildSnoutAndHooves();
  }

  _buildRodAndCarrot() {
    this.rodGroup = new THREE.Group();
    this.root.add(this.rodGroup);

    // 낚싯대 장대 (이마 위 오른쪽에서 눈앞 상단 중앙으로 휘어짐)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.22, 0.54, -0.02),
      new THREE.Vector3(0.14, 0.50, -0.34),
      new THREE.Vector3(0.06, 0.43, -0.66),
      new THREE.Vector3(0.01, 0.37, -0.94),
    ]);
    const rodGeo = new THREE.TubeGeometry(curve, 20, 0.011, 8, false);
    const rodMat = new THREE.MeshStandardMaterial({
      color: 0x2a2f3a,
      roughness: 0.35,
      metalness: 0.45,
    });
    const rodMesh = new THREE.Mesh(rodGeo, rodMat);
    this.rodGroup.add(rodMesh);

    // 러너 오렌지 포인트 테이프 감김 (낚싯대 중간 & 끝단 고리)
    const tipRingGeo = new THREE.TorusGeometry(0.017, 0.005, 8, 16);
    const orangeMat = new THREE.MeshStandardMaterial({
      color: 0xff451a,
      roughness: 0.3,
      emissive: 0xff2a00,
      emissiveIntensity: 0.25,
    });
    const tipRing = new THREE.Mesh(tipRingGeo, orangeMat);
    tipRing.position.set(0.01, 0.37, -0.94);
    tipRing.rotation.y = Math.PI / 2;
    this.rodGroup.add(tipRing);

    // 당근 진자 피벗 (낚싯대 끝에서 매달림)
    this.carrotPivot = new THREE.Group();
    this.carrotPivot.position.set(0.01, 0.37, -0.94);
    this.rodGroup.add(this.carrotPivot);

    // 붉은 낚싯줄
    const lineLen = 0.145;
    const lineGeo = new THREE.CylinderGeometry(0.0028, 0.0028, lineLen, 6);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xff5a28 });
    const lineMesh = new THREE.Mesh(lineGeo, lineMat);
    lineMesh.position.y = -lineLen * 0.5;
    this.carrotPivot.add(lineMesh);

    // 매달린 당근 본체 그룹
    this.carrotGroup = new THREE.Group();
    this.carrotGroup.position.set(0, -lineLen - 0.02, 0);
    this.carrotPivot.add(this.carrotGroup);

    // 당근 몸통 (먹음직스러운 주황 원뿔)
    const bodyGeo = new THREE.ConeGeometry(0.044, 0.155, 12);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xff7b14,
      roughness: 0.34,
      metalness: 0.05,
      emissive: 0xff5500,
      emissiveIntensity: 0.18,
    });
    this.carrotMat = bodyMat;
    const carrotBody = new THREE.Mesh(bodyGeo, bodyMat);
    carrotBody.rotation.x = Math.PI; // 뾰족한 끝이 아래로
    carrotBody.position.y = -0.055;
    this.carrotGroup.add(carrotBody);

    // 당근 윗면 둥근 어깨
    const capGeo = new THREE.SphereGeometry(0.044, 12, 8);
    const cap = new THREE.Mesh(capGeo, bodyMat);
    cap.scale.set(1, 0.45, 1);
    cap.position.y = 0.022;
    this.carrotGroup.add(cap);

    // 당근 홈(가로 링 3개)
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xd94e06, roughness: 0.6 });
    [-0.01, -0.045, -0.08].forEach((ry, idx) => {
      const r = 0.038 - idx * 0.009;
      const g = new THREE.TorusGeometry(r, 0.003, 6, 12);
      const m = new THREE.Mesh(g, ringMat);
      m.rotation.x = Math.PI / 2;
      m.position.y = ry;
      this.carrotGroup.add(m);
    });

    // 싱싱한 초록 잎사귀 4갈래
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x2fc24e,
      roughness: 0.45,
      emissive: 0x16802c,
      emissiveIntensity: 0.15,
    });
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.068, 6), leafMat);
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      leaf.position.set(Math.cos(ang) * 0.014, 0.048, Math.sin(ang) * 0.014);
      leaf.rotation.z = -Math.cos(ang) * 0.45;
      leaf.rotation.x = Math.sin(ang) * 0.45;
      this.carrotGroup.add(leaf);
    }
  }

  _buildSnoutAndHooves() {
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    const pinkMat = new THREE.MeshStandardMaterial({
      color: 0xffa6b2,
      roughness: 0.55,
      metalness: 0.02,
    });
    const snoutMat = new THREE.MeshStandardMaterial({
      color: 0xff8598,
      roughness: 0.48,
      metalness: 0.02,
    });
    const nostrilMat = new THREE.MeshStandardMaterial({
      color: 0x73293a,
      roughness: 0.7,
    });
    const hoofMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c2a,
      roughness: 0.5,
      metalness: 0.08,
    });

    // 돼지 주둥이 (화면 하단 중앙에 살짝 올라와 보임)
    this.snoutGroup = new THREE.Group();
    this.snoutGroup.position.set(0, -0.34, -0.45);
    this.bodyGroup.add(this.snoutGroup);

    // 콧등 브릿지 + 양 볼살(하단 화면 밖으로 자연스럽게 이어지게 길고 둥글게)
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.125, 0.28, 16), pinkMat);
    bridge.rotation.x = -Math.PI * 0.42;
    bridge.position.set(0, -0.065, 0.105);
    this.snoutGroup.add(bridge);

    const muzzleHead = new THREE.Mesh(new THREE.SphereGeometry(0.118, 14, 12), pinkMat);
    muzzleHead.scale.set(1.15, 0.92, 1.15);
    muzzleHead.position.set(0, -0.08, 0.11);
    this.snoutGroup.add(muzzleHead);

    // 납작한 돼지 코 판
    this.snoutTip = new THREE.Group();
    this.snoutTip.position.set(0, 0.0, -0.02);
    this.snoutGroup.add(this.snoutTip);

    const noseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.042, 16), snoutMat);
    noseDisc.rotation.x = -Math.PI * 0.44;
    noseDisc.scale.set(1.24, 1, 0.88);
    this.snoutTip.add(noseDisc);

    // 콧구멍 2개 (1인칭에서도 콧망울 윗면 윤곽이 살짝 보이게 배치)
    [-0.028, 0.028].forEach((nx) => {
      const hole = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), nostrilMat);
      hole.scale.set(0.85, 1.25, 0.65);
      hole.position.set(nx, 0.014, -0.02);
      this.snoutTip.add(hole);
    });

    // 왼쪽 / 오른쪽 앞발 (족발 + 발굽)
    this.hoofL = this._makeHoof(pinkMat, hoofMat);
    this.hoofR = this._makeHoof(pinkMat, hoofMat);
    this.hoofL.position.set(-0.23, -0.36, -0.52);
    this.hoofR.position.set(0.23, -0.36, -0.52);
    this.bodyGroup.add(this.hoofL, this.hoofR);
  }

  _makeHoof(pinkMat, hoofMat) {
    const g = new THREE.Group();
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.068, 0.80, 12), pinkMat);
    leg.rotation.x = -Math.PI * 0.38;
    leg.position.set(0, -0.155, 0.35);
    g.add(leg);

    // 손목 관절 둥근 연결부
    const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.039, 10, 8), pinkMat);
    wrist.position.set(0, 0.0, 0.01);
    g.add(wrist);

    // 러너스 비전 오렌지 손목 밴드
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.044, 0.042, 12),
      new THREE.MeshStandardMaterial({ color: 0xff3b1a, roughness: 0.38 })
    );
    band.rotation.x = -Math.PI * 0.38;
    band.position.set(0, -0.005, 0.025);
    g.add(band);

    // 갈라진 돼지 발굽 2조각
    [-0.017, 0.017].forEach((tx) => {
      const toe = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.068, 6), hoofMat);
      toe.rotation.x = -Math.PI * 0.44;
      toe.scale.set(0.95, 1, 1.15);
      toe.position.set(tx, 0.005, -0.045);
      g.add(toe);
    });
    return g;
  }

  triggerDash() {
    this.dashPulse = 1.0;
    this.sniffBurst = 1.0;
  }

  triggerVault() {
    this.vaultAnim = 1.0;
  }

  triggerChomp() {
    this.chompAnim = 1.0;
    this.sniffBurst = 0.8;
  }

  /**
   * @param {number} dt
   * @param {object} state { horizSpeed, vy, grounded, sliding, wallSide, onZipline, yawRate, accelForward, flowNorm, onHoofStep }
   */
  update(dt, state) {
    const safeDt = Math.min(dt, 0.05);

    // 1. 당근 낚싯대 2차 스프링-진자 물리
    const targetX = THREE.MathUtils.clamp(
      -state.yawRate * 0.16 + state.wallSide * 0.36,
      -0.65,
      0.65
    );
    const targetZ = THREE.MathUtils.clamp(
      state.accelForward * 0.014 + (state.horizSpeed - 10) * 0.016 - (state.vy * 0.012),
      -0.45,
      0.65
    );
    const k = 38.0;
    const damp = 5.4;
    this.velX += ((targetX - this.swingX) * k - this.velX * damp) * safeDt;
    this.velZ += ((targetZ - this.swingZ) * k - this.velZ * damp) * safeDt;
    this.swingX += this.velX * safeDt;
    this.swingZ += this.velZ * safeDt;

    // 보폭과 반박자로 낚싯대 끝이 찰랑거림
    const bobAmp = state.grounded && !state.sliding ? Math.min(1, state.horizSpeed / 14) * 0.018 : 0.004;
    const bobY = Math.sin(this.stridePhase * 2) * bobAmp;
    this.rodGroup.position.y = bobY + (state.sliding ? -0.05 : 0);
    this.rodGroup.rotation.z = -this.swingX * 0.12;
    this.rodGroup.rotation.x = -this.swingZ * 0.08;

    this.carrotPivot.rotation.z = this.swingX;
    this.carrotPivot.rotation.x = this.swingZ;
    this.carrotSpin += safeDt * (1.8 + state.flowNorm * 4.2);
    this.carrotGroup.rotation.y = this.carrotSpin;

    // 플로우가 높을수록 당근이 주황 황금빛으로 반짝이며 코 쪽으로 살짝 내려옴
    const glow = 0.18 + state.flowNorm * 0.48 + this.chompAnim * 0.4;
    this.carrotMat.emissiveIntensity = glow;
    const carrotDrop = this.dashPulse * 0.035 + this.chompAnim * 0.04;
    this.carrotGroup.position.y = -0.165 - carrotDrop;

    // 2. 보폭 사이클 & 앞발(족발) 애니메이션
    this.dashPulse = Math.max(0, this.dashPulse - safeDt * 3.2);
    this.vaultAnim = Math.max(0, this.vaultAnim - safeDt * 3.4);
    this.chompAnim = Math.max(0, this.chompAnim - safeDt * 2.8);

    const speedRatio = Math.min(1.4, state.horizSpeed / 14.5);
    if ((state.grounded && !state.sliding) || state.wallSide !== 0) {
      if (state.horizSpeed > 1.2) {
        this.stridePhase += safeDt * (6.2 + state.horizSpeed * 0.48);
        const halfIndex = Math.floor(this.stridePhase / Math.PI);
        if (halfIndex !== this.lastStepHalf) {
          this.lastStepHalf = halfIndex;
          if (state.onHoofStep) state.onHoofStep();
        }
      }
    }

    // 콧구멍 킁킁 타이머
    this.sniffTimer -= safeDt;
    if (this.sniffTimer <= 0) {
      this.sniffBurst = 1.0;
      this.sniffTimer = 1.8 + Math.random() * 1.9;
    }
    this.sniffBurst = Math.max(0, this.sniffBurst - safeDt * 2.6);
    const sniffWave = this.sniffBurst > 0 ? Math.abs(Math.sin(this.sniffBurst * Math.PI * 3)) : 0;

    // 주둥이 자세
    const slideNoseY = state.sliding ? 0.035 : 0;
    const dashNoseZ = -this.dashPulse * 0.055;
    this.snoutGroup.position.set(
      Math.sin(this.stridePhase) * 0.008 * speedRatio,
      -0.34 + slideNoseY + Math.abs(Math.sin(this.stridePhase)) * 0.014 * speedRatio + sniffWave * 0.015,
      -0.45 + dashNoseZ
    );
    this.snoutTip.scale.set(
      1 + sniffWave * 0.09,
      1 + sniffWave * 0.11,
      1 + sniffWave * 0.08
    );

    // 앞족발 자세 (상태별: 슬라이드 / 집라인 / 볼트 / 월런 / 질주)
    if (state.sliding) {
      this.hoofL.position.set(-0.24, -0.25, -0.60);
      this.hoofR.position.set(0.24, -0.25, -0.60);
      this.hoofL.rotation.set(0.55, 0, 0.25);
      this.hoofR.rotation.set(0.55, 0, -0.25);
    } else if (state.onZipline) {
      const kick = Math.sin(performance.now() * 0.012) * 0.04;
      this.hoofL.position.set(-0.21, -0.22 + kick, -0.56);
      this.hoofR.position.set(0.21, -0.22 - kick, -0.56);
      this.hoofL.rotation.set(0.42, 0, 0.14);
      this.hoofR.rotation.set(0.42, 0, -0.14);
    } else if (this.vaultAnim > 0) {
      const slam = Math.sin(this.vaultAnim * Math.PI);
      this.hoofL.position.set(-0.18, -0.24 + slam * 0.08, -0.64 - slam * 0.06);
      this.hoofR.position.set(0.18, -0.24 + slam * 0.08, -0.64 - slam * 0.06);
      this.hoofL.rotation.set(-slam * 0.45, 0, 0);
      this.hoofR.rotation.set(-slam * 0.45, 0, 0);
    } else if (state.wallSide !== 0) {
      const sL = Math.sin(this.stridePhase);
      const sR = Math.sin(this.stridePhase + Math.PI);
      const tilt = state.wallSide * 0.35;
      this.hoofL.position.set(-0.22 + (state.wallSide < 0 ? -0.04 : 0.02), -0.30 + Math.max(0, sL) * 0.1, -0.52 - sL * 0.1);
      this.hoofR.position.set(0.22 + (state.wallSide > 0 ? 0.04 : -0.02), -0.30 + Math.max(0, sR) * 0.1, -0.52 - sR * 0.1);
      this.hoofL.rotation.set(sL * 0.35, 0, tilt);
      this.hoofR.rotation.set(sR * 0.35, 0, tilt);
    } else {
      // 돼지 네 발 구보/속보 앞발 엇박자 (0.9 rad 위상차)
      const pL = this.stridePhase;
      const pR = this.stridePhase + 0.95;
      const liftL = Math.max(0, Math.sin(pL)) * 0.095 * speedRatio;
      const liftR = Math.max(0, Math.sin(pR)) * 0.095 * speedRatio;
      const reachL = Math.cos(pL) * 0.09 * speedRatio;
      const reachR = Math.cos(pR) * 0.09 * speedRatio;
      const airTuck = state.grounded ? 0 : 0.06;

      this.hoofL.position.set(-0.23, -0.36 + liftL + airTuck, -0.52 - reachL);
      this.hoofR.position.set(0.23, -0.36 + liftR + airTuck, -0.52 - reachR);
      this.hoofL.rotation.set(-Math.sin(pL) * 0.32 * speedRatio, 0, 0.08);
      this.hoofR.rotation.set(-Math.sin(pR) * 0.32 * speedRatio, 0, -0.08);
    }
  }
}
