/* Three.js 3D + Dead Cells-style low-res pixel shader renderer (320x200 -> 960x600 Nearest). */
(function () {
  const PIX_W = 320;
  const PIX_H = 200;

  // +0 ~ +10 material specs (color, rim/emissive, thickness, metallic glint)
  const TIER_VISUALS = [
    { name: '솜털',       color: 0xe6e0d8, emissive: 0x1a1816, radius: 0.082, stiff: 0.18, val: 1 },
    { name: '흑모',       color: 0x3b333a, emissive: 0x0a080c, radius: 0.094, stiff: 0.30, val: 3 },
    { name: '흑연심',     color: 0x626c7d, emissive: 0x10141a, radius: 0.104, stiff: 0.44, val: 9 },
    { name: '구리선',     color: 0xd47342, emissive: 0x1a0802, radius: 0.092, stiff: 0.56, val: 26 },
    { name: '강철선',     color: 0x8fa3b8, emissive: 0x0c131a, radius: 0.100, stiff: 0.68, val: 75 },
    { name: '황동선',     color: 0xd6a43e, emissive: 0x1c1202, radius: 0.108, stiff: 0.76, val: 210 },
    { name: '텅스텐선',   color: 0x5c6270, emissive: 0x6b220a, radius: 0.114, stiff: 0.84, val: 580 },
    { name: '티타늄선',   color: 0xc6dcf0, emissive: 0x182838, radius: 0.120, stiff: 0.89, val: 1600 },
    { name: '순금사',     color: 0xffd447, emissive: 0x3b2600, radius: 0.126, stiff: 0.92, val: 4400 },
    { name: '백금코일',   color: 0xeef6ff, emissive: 0x26384a, radius: 0.132, stiff: 0.95, val: 12000 },
    { name: '광섬유',     color: 0x44f0ff, emissive: 0x1b6678, radius: 0.140, stiff: 0.98, val: 34000 },
  ];

  function createToonGradient() {
    // 4-step crisp toon ramp for Dead Cells cel-shaded pixel look
    const data = new Uint8Array([52, 118, 192, 255]);
    const tex = new THREE.DataTexture(data, 4, 1, THREE.LuminanceFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }

  class Mill3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
      this.renderer.setSize(960, 600, false);
      this.renderer.setPixelRatio(1);
      this.renderer.outputEncoding = THREE.sRGBEncoding;

      // Orthographic camera: X in [-8, 8], Y in [-5, 5]
      this.camera = new THREE.OrthographicCamera(-8, 8, 5, -5, 0.1, 40);
      this.camera.position.set(0, 0, 14);
      this.camera.lookAt(0, 0, 0);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x141922);

      this.toonGrad = createToonGradient();

      // Low-res render targets for Dead Cells pixel + depth/normal outline post-pass
      this.rtColor = new THREE.WebGLRenderTarget(PIX_W, PIX_H, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        depthTexture: new THREE.DepthTexture(PIX_W, PIX_H),
      });
      this.rtNormal = new THREE.WebGLRenderTarget(PIX_W, PIX_H, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
      });
      this.normalMat = new THREE.MeshNormalMaterial();

      this._setupPostPass();
      this._setupLights();
      this._setupWorkshop();

      this.hairMeshes = new Map();
      this.particles = [];
      this.particleGroup = new THREE.Group();
      this.scene.add(this.particleGroup);

      this.scalpSquish = 0;
      this.wigLiftOffset = 0;
      this.time = 0;
    }

    _setupPostPass() {
      this.postScene = new THREE.Scene();
      this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      const postMat = new THREE.ShaderMaterial({
        uniforms: {
          tColor: { value: this.rtColor.texture },
          tNormal: { value: this.rtNormal.texture },
          tDepth: { value: this.rtColor.depthTexture },
          uTexel: { value: new THREE.Vector2(1 / PIX_W, 1 / PIX_H) },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D tColor;
          uniform sampler2D tNormal;
          uniform sampler2D tDepth;
          uniform vec2 uTexel;
          varying vec2 vUv;

          void main() {
            vec4 col = texture2D(tColor, vUv);
            float dC = texture2D(tDepth, vUv).r;
            vec3 nC = texture2D(tNormal, vUv).rgb;

            float dL = texture2D(tDepth, vUv - vec2(uTexel.x, 0.0)).r;
            float dR = texture2D(tDepth, vUv + vec2(uTexel.x, 0.0)).r;
            float dU = texture2D(tDepth, vUv + vec2(0.0, uTexel.y)).r;
            float dD = texture2D(tDepth, vUv - vec2(0.0, uTexel.y)).r;

            vec3 nL = texture2D(tNormal, vUv - vec2(uTexel.x, 0.0)).rgb;
            vec3 nR = texture2D(tNormal, vUv + vec2(uTexel.x, 0.0)).rgb;
            vec3 nU = texture2D(tNormal, vUv + vec2(0.0, uTexel.y)).rgb;
            vec3 nD = texture2D(tNormal, vUv - vec2(0.0, uTexel.y)).rgb;

            float depthEdge = max(max(abs(dC - dL), abs(dC - dR)), max(abs(dC - dU), abs(dC - dD)));
            float normEdge = max(max(length(nC - nL), length(nC - nR)), max(length(nC - nU), length(nC - nD)));

            float outline = step(0.012, depthEdge) + step(0.42, normEdge);
            // sRGB gamma lift + crisp Dead Cells dark ink 1px outline
            vec3 lit = pow(max(col.rgb, vec3(0.0)), vec3(1.0 / 2.05));
            vec3 finalCol = mix(lit, vec3(0.055, 0.068, 0.095), clamp(outline, 0.0, 0.88));
            gl_FragColor = vec4(finalCol, 1.0);
          }
        `,
      });

      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
      this.postScene.add(quad);
    }

    _setupLights() {
      const amb = new THREE.AmbientLight(0x8899bb, 0.72);
      this.scene.add(amb);

      const key = new THREE.DirectionalLight(0xfff1dc, 1.15);
      key.position.set(4.5, 7.5, 8.0);
      this.scene.add(key);

      const rim = new THREE.DirectionalLight(0x52c4e8, 0.55);
      rim.position.set(-6.0, 3.0, -4.0);
      this.scene.add(rim);
    }

    _makeToonMat(color, emissive = 0x000000) {
      return new THREE.MeshToonMaterial({
        color,
        emissive,
        gradientMap: this.toonGrad,
      });
    }

    _setupWorkshop() {
      // Dark industrial backdrop panels (subtle depth)
      const wallMat = this._makeToonMat(0x1b222e);
      const beamMat = this._makeToonMat(0x273040);
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), wallMat);
      wall.position.set(0, 0, -4.5);
      this.scene.add(wall);

      for (let x = -6; x <= 6; x += 4) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 11, 0.4), beamMat);
        pillar.position.set(x, 0, -4.0);
        this.scene.add(pillar);
      }

      // 3D Scalp Dome at bottom center
      this.scalpGroup = new THREE.Group();
      this.scalpGroup.position.set(0, -6.2, 0);
      const scalpGeo = new THREE.SphereGeometry(4.5, 28, 18);
      const scalpMat = this._makeToonMat(0xe2a684);
      this.scalpMesh = new THREE.Mesh(scalpGeo, scalpMat);
      this.scalpGroup.add(this.scalpMesh);

      // Subtle rim band at scalp base
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(4.52, 0.12, 8, 28),
        this._makeToonMat(0x3a4659)
      );
      collar.rotation.x = Math.PI * 0.44;
      collar.position.y = 1.65;
      this.scalpGroup.add(collar);
      this.scene.add(this.scalpGroup);

      // Left & Right 3D Wire-Drawing Die Chucks (연필깎이/선재 인발기)
      this.dies = [
        this._createDieUnit(-4.95, 2.35, 1),
        this._createDieUnit(4.95, 2.35, -1),
      ];
      this.dies[1].group.visible = false; // Unlocked via permanent perk

      // 3D Electric Clipper (follows cursor when active)
      this.clipperGroup = this._createClipperMesh();
      this.clipperGroup.visible = false;
      this.scene.add(this.clipperGroup);

      // Grip radius ring indicator
      const ringGeo = new THREE.RingGeometry(0.45, 0.54, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xf6ce6c, side: THREE.DoubleSide, transparent: true, opacity: 0.7 });
      this.gripRing = new THREE.Mesh(ringGeo, ringMat);
      this.gripRing.position.z = 2.0;
      this.gripRing.visible = false;
      this.scene.add(this.gripRing);
    }

    _createDieUnit(x, y, sideDir) {
      const group = new THREE.Group();
      group.position.set(x, y, 0.3);
      group.rotation.z = sideDir * -0.42;

      // Heavy cast-iron housing
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.15, 1.4, 12),
        this._makeToonMat(0x3a4659)
      );
      body.rotation.z = Math.PI * 0.5;
      group.add(body);

      // Spinning brass/steel chuck cone (mouth facing scalp)
      const chuck = new THREE.Group();
      chuck.position.x = sideDir * 0.72;
      const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.76, 0.55, 10),
        this._makeToonMat(0xd6a43e)
      );
      cone.rotation.z = Math.PI * 0.5;
      chuck.add(cone);

      // Dark orifice hole
      const hole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10),
        new THREE.MeshBasicMaterial({ color: 0x0b0e14 })
      );
      hole.rotation.z = Math.PI * 0.5;
      hole.position.x = sideDir * 0.04;
      chuck.add(hole);

      // Glowing status ring
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.07, 6, 12),
        this._makeToonMat(0xf6ce6c, 0x3a2400)
      );
      ring.rotation.y = Math.PI * 0.5;
      ring.position.x = sideDir * 0.24;
      chuck.add(ring);

      group.add(chuck);
      this.scene.add(group);
      return {
        group,
        chuck,
        cone,
        ring,
        mouthWorld: new THREE.Vector3(x + sideDir * 0.82, y - 0.36, 0.3),
        spinSpeed: 1.4,
      };
    }

    _createClipperMesh() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.15, 0.42), this._makeToonMat(0x4a586e));
      g.add(body);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.45), this._makeToonMat(0xd6a43e));
      band.position.y = 0.28;
      g.add(band);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.26, 0.14), this._makeToonMat(0xcbd5e1));
      blade.position.y = -0.66;
      g.add(blade);
      g.position.z = 2.2;
      return g;
    }

    setDieMaterial(level) {
      const colors = [0xd6a43e, 0x70849c, 0x52e0f5, 0xffd447];
      const col = colors[Math.min(level - 1, colors.length - 1)];
      this.dies.forEach((d) => {
        d.cone.material.color.setHex(col);
      });
    }

    setSecondDieUnlocked(unlocked) {
      this.dies[1].group.visible = !!unlocked;
    }

    triggerScalpSquish(amount = 0.09) {
      this.scalpSquish = Math.min(0.18, this.scalpSquish + amount);
    }

    spawnParticles(x, y, colorHex, count = 8, speed = 3.5) {
      const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: colorHex });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, 0.8 + (Math.random() - 0.5) * 0.4);
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.4 + Math.random() * 0.9);
        this.particleGroup.add(mesh);
        this.particles.push({
          mesh,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd + 1.4,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
        });
      }
    }

    syncHairs(hairs) {
      const activeIds = new Set();
      for (const h of hairs) {
        activeIds.add(h.id);
        let rec = this.hairMeshes.get(h.id);
        const vis = TIER_VISUALS[Math.min(h.tier, TIER_VISUALS.length - 1)];
        if (!rec) {
          const mat = this._makeToonMat(vis.color, vis.emissive);
          const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
          this.scene.add(mesh);
          rec = { mesh, tier: h.tier };
          this.hairMeshes.set(h.id, rec);
        }
        if (rec.tier !== h.tier) {
          rec.mesh.material.color.setHex(vis.color);
          rec.mesh.material.emissive.setHex(vis.emissive);
          rec.tier = h.tier;
        }
        // Build smooth 3D tube along hair nodes
        const pts = h.nodes.map((n) => new THREE.Vector3(n.x, n.y + this.wigLiftOffset, n.z));
        const curve = new THREE.CatmullRomCurve3(pts);
        const newGeo = new THREE.TubeGeometry(curve, 9, vis.radius, 5, false);
        rec.mesh.geometry.dispose();
        rec.mesh.geometry = newGeo;
      }

      // Remove meshes for deleted/merged hairs
      for (const [id, rec] of this.hairMeshes.entries()) {
        if (!activeIds.has(id)) {
          this.scene.remove(rec.mesh);
          rec.mesh.geometry.dispose();
          rec.mesh.material.dispose();
          this.hairMeshes.delete(id);
        }
      }
    }

    updateAndRender(dt, hairs, state) {
      this.time += dt;

      // Scalp squish spring recovery
      this.scalpSquish *= Math.pow(0.015, dt);
      this.scalpGroup.scale.set(1 + this.scalpSquish * 0.55, 1 - this.scalpSquish, 1);

      // Spin dies
      for (let i = 0; i < this.dies.length; i++) {
        const d = this.dies[i];
        if (!d.group.visible) continue;
        const activeBoost = state.dieActive[i] ? 10.0 : 1.5;
        d.chuck.rotation.x += dt * activeBoost;
        d.ring.material.emissive.setHex(state.dieActive[i] ? 0x8a4400 : 0x221600);
      }

      // Clipper cursor follow
      this.clipperGroup.visible = state.clipperMode;
      if (state.clipperMode) {
        this.clipperGroup.position.set(state.mouseWorld.x + (Math.sin(this.time * 55) * 0.03), state.mouseWorld.y + 0.35, 2.2);
      }

      // Grip ring indicator when dragging multi-strand
      if (state.dragging && state.gripRadius > 0.65 && !state.clipperMode) {
        this.gripRing.visible = true;
        this.gripRing.position.set(state.mouseWorld.x, state.mouseWorld.y, 2.0);
        const s = state.gripRadius / 0.5;
        this.gripRing.scale.set(s, s, 1);
      } else {
        this.gripRing.visible = false;
      }

      // Particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        p.vy -= 9.5 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.rotation.z += 8 * dt;
        const sc = Math.max(0.01, p.life / p.maxLife);
        p.mesh.scale.setScalar(sc);
        if (p.life <= 0) {
          this.particleGroup.remove(p.mesh);
          p.mesh.material.dispose();
          this.particles.splice(i, 1);
        }
      }

      this.syncHairs(hairs);

      // Pass 1: Low-res color + depth
      this.renderer.setRenderTarget(this.rtColor);
      this.renderer.render(this.scene, this.camera);

      // Pass 2: Low-res normals
      this.scene.overrideMaterial = this.normalMat;
      this.renderer.setRenderTarget(this.rtNormal);
      this.renderer.render(this.scene, this.camera);
      this.scene.overrideMaterial = null;

      // Pass 3: Dead Cells 1px outline + Nearest upscale to 960x600
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.postScene, this.postCam);
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
      return { x: nx * 8, y: ny * 5 };
    }
  }

  window.TIER_VISUALS = TIER_VISUALS;
  window.Mill3D = Mill3D;
})();
