import * as THREE from 'three';
import { PALETTE, DISTRICTS, BUSINESSES, WORLD_WIDTH, WORLD_HEIGHT } from './config.js';
import { ROAD_X, ROAD_Y, ROAD_WIDTH } from './world.js';
import { MISSION_CATALOG } from './missions.js';
import { createPBRTextureSet, createSignTexture } from './textures.js';

const QUALITY_PRESETS = {
  low: { pixelRatioCap: 0.85, shadowSize: 512, rainCount: 110, streetLights: 4 },
  medium: { pixelRatioCap: 1.15, shadowSize: 1024, rainCount: 240, streetLights: 7 },
  high: { pixelRatioCap: 1.75, shadowSize: 2048, rainCount: 420, streetLights: 10 },
};

export class Camera {
  constructor() {
    this.x = 1120;
    this.y = 2680;
    this.zoom = 1.0;
    this.targetZoom = 1.0;
    this.angle = 0;
    this.mode = 'tactical'; // 'tactical' | 'chase'
    this.dramaticTimer = 0;
    this.dramaticDuration = 0.95;
    this.dramaticBoost = 0;

    this.threeCam = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 2, 2600);
    this.posVec = new THREE.Vector3(1120, 320, 2860);
    this.lookVec = new THREE.Vector3(1120, 8, 2680);
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -8);
  }

  toggleMode() {
    this.mode = this.mode === 'tactical' ? 'chase' : 'tactical';
    return this.mode;
  }

  triggerDramaticZoom(boost = 0.34, duration = 0.95) {
    this.dramaticBoost = boost;
    this.dramaticDuration = duration;
    this.dramaticTimer = duration;
  }

  adjustZoom(deltaY) {
    const factor = deltaY > 0 ? 0.9 : 1.11;
    this.targetZoom = Math.max(0.55, Math.min(1.85, this.targetZoom * factor));
  }

  update(dt, player) {
    const vx = player.vehicle ? player.vehicle.vx : player.vx;
    const vy = player.vehicle ? player.vehicle.vy : player.vy;
    const speed = Math.hypot(vx, vy);

    const leadX = player.x + vx * 0.16;
    const leadY = player.y + vy * 0.16;
    const follow = Math.min(1, dt * 8.0);
    this.x += (leadX - this.x) * follow;
    this.y += (leadY - this.y) * follow;

    let dramaticOffset = 0;
    if (this.dramaticTimer > 0) {
      this.dramaticTimer = Math.max(0, this.dramaticTimer - dt);
      const t = this.dramaticTimer / this.dramaticDuration;
      dramaticOffset = Math.sin(t * Math.PI) * this.dramaticBoost;
    }

    const speedZoomOut = player.vehicle ? Math.min(0.16, (speed / 700) * 0.16) : 0;
    const desiredZoom = Math.max(0.5, Math.min(1.95, this.targetZoom - speedZoomOut + dramaticOffset));
    this.zoom += (desiredZoom - this.zoom) * Math.min(1, dt * (this.dramaticTimer > 0 ? 9 : 6));

    // Subtle banking angle for tactical feel
    let targetAngle = 0;
    if (player.vehicle) {
      targetAngle = -player.vehicle.steerInput * Math.min(0.055, (speed / 550) * 0.055);
    } else {
      targetAngle = Math.max(-0.025, Math.min(0.025, -vx * 0.00009));
    }
    this.angle += (targetAngle - this.angle) * Math.min(1, dt * 5);

    // Position 3D camera
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (this.mode === 'chase') {
      // Over-the-shoulder / chase tactical shooter camera
      const heading = player.vehicle ? player.vehicle.angle : player.aimAngle;
      const dist = (player.vehicle ? 145 : 78) / this.zoom;
      const height = player.vehicle ? 54 : 36;
      const shoulderOffset = player.vehicle ? 0 : 12;

      const fx = Math.cos(heading);
      const fz = Math.sin(heading);
      const rx = -fz;
      const rz = fx;

      desiredPos.set(
        player.x - fx * dist + rx * shoulderOffset,
        height + (player.z || 0) * 0.35,
        player.y - fz * dist + rz * shoulderOffset
      );
      desiredLook.set(
        player.x + fx * 110 + rx * (shoulderOffset * 0.3),
        12 + (player.z || 0) * 0.25,
        player.y + fz * 110 + rz * (shoulderOffset * 0.3)
      );
      this.posVec.lerp(desiredPos, Math.min(1, dt * 10));
      this.lookVec.lerp(desiredLook, Math.min(1, dt * 12));
    } else {
      // Elevated 3D tactical camera with subtle rotation & zoom
      const height = 340 / this.zoom;
      const backZ = 215 / this.zoom;
      const bankX = Math.sin(this.angle) * 65;
      desiredPos.set(this.x + bankX, height, this.y + backZ);
      desiredLook.set(this.x, 8, this.y);
      this.posVec.lerp(desiredPos, Math.min(1, dt * 9));
      this.lookVec.lerp(desiredLook, Math.min(1, dt * 11));
    }

    this.threeCam.position.copy(this.posVec);
    this.threeCam.lookAt(this.lookVec);
  }

  screenToWorld(sx, sy, canvasW, canvasH) {
    const ndc = new THREE.Vector2((sx / canvasW) * 2 - 1, -(sy / canvasH) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.threeCam);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      return { x: hit.x, y: hit.z };
    }
    return { x: this.x, y: this.y };
  }
}

export class Renderer {
  constructor(canvas, minimapCanvas, fullMapCanvas) {
    this.canvas = canvas;
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas.getContext('2d');
    this.fullMapCanvas = fullMapCanvas;
    this.fullMapCtx = fullMapCanvas.getContext('2d');

    this.quality = 'medium';

    this.webgl = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 1.42;
    this.webgl.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#28365e');
    this.scene.fog = new THREE.FogExp2('#28365e', 0.00018);

    this.tex = createPBRTextureSet();
    this.vehicleMeshes = new Map();
    this.pedMeshes = new Map();
    this.skidMeshes = new Map();
    this.beaconMeshes = [];
    this.bizMeshes = [];
    this.particlePool = [];
    this.signLights = [];
    this.streetPointLights = [];

    this._initLights();
    this._buildWorldGeometry();
    this._buildPlayerMeshes();
    this._buildRainAndParticles();
    this.setQuality(this.quality);
  }

  setQuality(level) {
    if (!QUALITY_PRESETS[level]) return;
    this.quality = level;
    const preset = QUALITY_PRESETS[level];

    this.webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.webgl.setSize(window.innerWidth, window.innerHeight, false);

    if (this.sunLight.shadow.mapSize.width !== preset.shadowSize) {
      this.sunLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.activeRainCount = preset.rainCount;
    this.activeStreetLights = preset.streetLights;
  }

  resize(w, h, cam) {
    this.webgl.setSize(w, h, false);
    if (cam && cam.threeCam) {
      cam.threeCam.aspect = w / h;
      cam.threeCam.updateProjectionMatrix();
    }
  }

  _initLights() {
    this.ambientLight = new THREE.AmbientLight('#c2d8ff', 0.62);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight('#b5d8ff', '#4b5563', 1.25);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2db', 2.0);
    this.sunLight.position.set(1120 + 220, 360, 2680 + 160);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 900;
    const d = 320;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Dynamic pool of streetlamp point lights that follow camera proximity
    for (let i = 0; i < 10; i++) {
      const pl = new THREE.PointLight('#ffd8a8', 0, 210, 1.8);
      pl.position.set(0, -100, 0);
      this.scene.add(pl);
      this.streetPointLights.push(pl);
    }
  }

  _cloneMatWithRepeat(texSet, rx, ry, baseProps = {}) {
    const map = texSet.map.clone();
    map.repeat.set(rx, ry);
    map.needsUpdate = true;
    const opts = { map, ...baseProps };
    if (texSet.bumpMap) {
      const bmp = texSet.bumpMap.clone();
      bmp.repeat.set(rx, ry);
      bmp.needsUpdate = true;
      opts.bumpMap = bmp;
      opts.bumpScale = baseProps.bumpScale ?? 0.65;
    }
    if (texSet.roughnessMap) {
      const rgh = texSet.roughnessMap.clone();
      rgh.repeat.set(rx, ry);
      rgh.needsUpdate = true;
      opts.roughnessMap = rgh;
    }
    if (texSet.emissiveMap) {
      const em = texSet.emissiveMap.clone();
      em.repeat.set(rx, ry);
      em.needsUpdate = true;
      opts.emissiveMap = em;
    }
    return new THREE.MeshStandardMaterial(opts);
  }

  _buildWorldGeometry() {
    const worldGroup = new THREE.Group();
    this.scene.add(worldGroup);

    // 1. District ground slabs
    const addGround = (x, z, w, h, mat, y = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.rotation.x = -Math.PI * 0.5;
      m.position.set(x + w * 0.5, y, z + h * 0.5);
      m.receiveShadow = true;
      worldGroup.add(m);
    };

    const crownMat = this._cloneMatWithRepeat(this.tex.concrete, 14, 10, {
      color: '#2e8562',
      roughness: 0.85,
      bumpScale: 0.4,
    });
    const dustMat = this._cloneMatWithRepeat(this.tex.desert, 22, 11, {
      color: '#e0a980',
      roughness: 0.9,
      bumpScale: 0.85,
    });
    const downtownMat = this._cloneMatWithRepeat(this.tex.concrete, 18, 9, {
      color: '#5b6d8a',
      roughness: 0.8,
    });
    const neonBayMat = this._cloneMatWithRepeat(this.tex.concrete, 22, 11, {
      color: '#5c528a',
      roughness: 0.78,
    });
    const harbourMat = this._cloneMatWithRepeat(this.tex.concrete, 16, 12, {
      color: '#546073',
      roughness: 0.82,
    });

    addGround(0, 0, 2050, 1500, crownMat, -0.15);
    addGround(2050, 0, 3150, 1500, dustMat, -0.12);
    addGround(1450, 1500, 2200, 1050, downtownMat, -0.1);
    addGround(0, 1500, 3100, 1550, neonBayMat, -0.14);
    addGround(3100, 1500, 2100, 1580, harbourMat, -0.12);

    // Sandy Neon Bay beach strip
    const beachMat = new THREE.MeshStandardMaterial({
      color: '#e0b57c',
      roughness: 0.9,
      metalness: 0.02,
    });
    addGround(0, 2860, 3300, 210, beachMat, -0.08);

    // 2. Reflective Turquoise Coastal Water (Neon Bay & Iron Harbour)
    this.waterMat = new THREE.MeshStandardMaterial({
      color: '#0f739e',
      emissive: '#083a54',
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.35,
      bumpMap: this.tex.waterBump,
      bumpScale: 0.55,
    });
    const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(5200, 900), this.waterMat);
    oceanMesh.rotation.x = -Math.PI * 0.5;
    oceanMesh.position.set(2600, -0.35, 3450);
    oceanMesh.receiveShadow = true;
    worldGroup.add(oceanMesh);

    const canalMesh = new THREE.Mesh(new THREE.PlaneGeometry(620, 720), this.waterMat);
    canalMesh.rotation.x = -Math.PI * 0.5;
    canalMesh.position.set(4900, -0.35, 2760);
    canalMesh.receiveShadow = true;
    worldGroup.add(canalMesh);

    // 3. Road Network with Cracked Dark Asphalt & Lane Markings
    this.asphaltMat = this._cloneMatWithRepeat(this.tex.asphalt, 1, 18, {
      roughness: 0.78,
      metalness: 0.08,
      bumpScale: 0.55,
    });
    this.asphaltHorizMat = this._cloneMatWithRepeat(this.tex.asphalt, 24, 1, {
      roughness: 0.78,
      metalness: 0.08,
      bumpScale: 0.55,
    });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#d4a64a', roughness: 0.65 });
    const crosswalkMat = new THREE.MeshStandardMaterial({ color: '#c8cdd6', roughness: 0.7 });

    for (const rx of ROAD_X) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, 2875), this.asphaltMat);
      road.rotation.x = -Math.PI * 0.5;
      road.position.set(rx, 0.05, 2875 * 0.5);
      road.receiveShadow = true;
      worldGroup.add(road);

      for (let z = 60; z < 2840; z += 75) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(3, 28), stripeMat);
        dash.rotation.x = -Math.PI * 0.5;
        dash.position.set(rx, 0.1, z);
        worldGroup.add(dash);
      }
    }

    for (const ry of ROAD_Y) {
      const len = ry === 2820 ? 4560 : WORLD_WIDTH;
      const road = new THREE.Mesh(new THREE.PlaneGeometry(len, ROAD_WIDTH), this.asphaltHorizMat);
      road.rotation.x = -Math.PI * 0.5;
      road.position.set(len * 0.5, 0.06, ry);
      road.receiveShadow = true;
      worldGroup.add(road);

      for (let x = 60; x < len - 40; x += 75) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(28, 3), stripeMat);
        dash.rotation.x = -Math.PI * 0.5;
        dash.position.set(x, 0.11, ry);
        worldGroup.add(dash);
      }
    }

    // Crosswalks at intersections
    for (const rx of ROAD_X) {
      for (const ry of ROAD_Y) {
        if (ry === 2820 && rx > 4560) continue;
        for (let s = -34; s <= 34; s += 13) {
          const bar = new THREE.Mesh(new THREE.PlaneGeometry(6, 16), crosswalkMat);
          bar.rotation.x = -Math.PI * 0.5;
          bar.position.set(rx + s, 0.12, ry - ROAD_WIDTH * 0.5 - 10);
          worldGroup.add(bar);
        }
      }
    }

    // 4. Piers
    const pierMat = new THREE.MeshStandardMaterial({ color: '#4f3f34', roughness: 0.85 });
    for (const p of [
      { x: 640, y: 2940, w: 68, h: 310 },
      { x: 1460, y: 2950, w: 72, h: 330 },
      { x: 2340, y: 2940, w: 72, h: 300 },
      { x: 3560, y: 2960, w: 96, h: 280 },
    ]) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, 4, p.h), pierMat);
      mesh.position.set(p.x + p.w * 0.5, 1.5, p.y + p.h * 0.5);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      worldGroup.add(mesh);
    }

    // 5. District Buildings, Landmarks & Emissive Signage
    const skyscraperMat = this._cloneMatWithRepeat(this.tex.skyscraper, 2, 3, {
      color: '#cfe2f7',
      roughness: 0.25,
      metalness: 0.45,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.78,
    });
    const villaMat = this._cloneMatWithRepeat(this.tex.villa, 2, 1, {
      color: '#ede5d8',
      roughness: 0.65,
      emissive: new THREE.Color('#ffdcb0'),
      emissiveIntensity: 0.5,
    });
    const industrialMat = this._cloneMatWithRepeat(this.tex.industrial, 2, 1, {
      color: '#9ca8b8',
      roughness: 0.72,
      metalness: 0.35,
    });
    const desertMat = new THREE.MeshStandardMaterial({ color: '#b57b58', roughness: 0.88 });
    const roofCapMat = new THREE.MeshStandardMaterial({ color: '#333d4f', roughness: 0.75 });

    // Will populate buildings once world is passed or lazily on first render
    this._worldMats = { skyscraperMat, villaMat, industrialMat, desertMat, roofCapMat };
    this.worldBuilt = false;

    // 6. Ground Mission & Business Indicators (with tall translucent beacons for visibility)
    const markerGeo = new THREE.RingGeometry(18, 25, 32);
    const beamGeo = new THREE.CylinderGeometry(12, 18, 95, 16, 1, true);
    for (const m of MISSION_CATALOG) {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(
        markerGeo,
        new THREE.MeshBasicMaterial({ color: '#ff2e93', side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      ring.rotation.x = -Math.PI * 0.5;
      const beam = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({ color: '#ff2e93', side: THREE.DoubleSide, transparent: true, opacity: 0.22, depthWrite: false })
      );
      beam.position.y = 47.5;
      grp.add(ring, beam);
      grp.position.set(m.start.x, 0.5, m.start.y);
      this.scene.add(grp);
      this.beaconMeshes.push({ mission: m, mesh: grp });
    }

    const bizGeo = new THREE.RingGeometry(15, 21, 4);
    for (const biz of BUSINESSES) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(bizGeo, mat);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.position.set(biz.pos.x, 0.55, biz.pos.y);
      this.scene.add(mesh);
      this.bizMeshes.push({ biz, mesh });
    }

    // Active objective target ring + tall cyan beam
    this.activeTargetMesh = new THREE.Group();
    const tRing = new THREE.Mesh(
      new THREE.RingGeometry(24, 33, 32),
      new THREE.MeshBasicMaterial({ color: '#00f0ff', side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
    );
    tRing.rotation.x = -Math.PI * 0.5;
    const tBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: '#00f0ff', side: THREE.DoubleSide, transparent: true, opacity: 0.28, depthWrite: false })
    );
    tBeam.position.y = 47.5;
    this.activeTargetMesh.add(tRing, tBeam);
    this.activeTargetMesh.visible = false;
    this.scene.add(this.activeTargetMesh);

    this.waypointMesh = new THREE.Mesh(
      new THREE.RingGeometry(18, 25, 24),
      new THREE.MeshBasicMaterial({ color: '#ff7a18', side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    this.waypointMesh.rotation.x = -Math.PI * 0.5;
    this.waypointMesh.visible = false;
    this.scene.add(this.waypointMesh);

    // Bullet / loot pool groups
    this.dynamicEffectsGroup = new THREE.Group();
    this.scene.add(this.dynamicEffectsGroup);
    this.bulletGeo = new THREE.SphereGeometry(1.6, 8, 8);
    this.lootGeo = new THREE.CylinderGeometry(4.5, 4.5, 2.5, 14);
    this.lootMat = new THREE.MeshStandardMaterial({
      color: '#38f8a8',
      emissive: '#10b981',
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });
    this.bulletPool = [];
    this.lootPool = [];
  }

  _populateWorldObjects(world) {
    this.worldBuilt = true;
    const g = new THREE.Group();
    this.scene.add(g);

    const { skyscraperMat, villaMat, industrialMat, desertMat, roofCapMat } = this._worldMats;

    for (const b of world.buildings) {
      const h = Math.max(16, b.height * 1.18);
      let mat = skyscraperMat;
      if (b.isContainer) {
        mat = new THREE.MeshStandardMaterial({
          color: b.roof,
          map: this.tex.industrial.map,
          bumpMap: this.tex.industrial.bumpMap,
          bumpScale: 0.6,
          roughness: 0.65,
          metalness: 0.45,
        });
      } else if (b.district === 'crown_heights' || b.x < 2050 && b.y < 1500) {
        mat = villaMat;
      } else if (b.district === 'iron_harbour' || (b.x > 3650 && b.y >= 1500)) {
        mat = industrialMat;
      } else if (b.district === 'dust_valley' || (b.x > 2050 && b.y < 1500)) {
        mat = desertMat;
      }

      const box = new THREE.Mesh(new THREE.BoxGeometry(b.w, h, b.h), mat);
      box.position.set(b.x + b.w * 0.5, h * 0.5, b.y + b.h * 0.5);
      box.castShadow = true;
      box.receiveShadow = true;
      g.add(box);

      if (!b.isContainer) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.92, 3, b.h * 0.92), roofCapMat);
        cap.position.set(b.x + b.w * 0.5, h + 1.5, b.y + b.h * 0.5);
        cap.receiveShadow = true;
        g.add(cap);

        if (b.neon) {
          const trim = new THREE.Mesh(
            new THREE.BoxGeometry(b.w + 2, 2.5, b.h + 2),
            new THREE.MeshBasicMaterial({ color: b.neon })
          );
          trim.position.set(b.x + b.w * 0.5, h - 1.5, b.y + b.h * 0.5);
          g.add(trim);
        }
      }

      // Realistic emissive facade signage on landmark buildings
      if (b.label) {
        const signTex = createSignTexture(b.label, b.neon || '#00f0ff');
        const signMat = new THREE.MeshStandardMaterial({
          map: signTex,
          emissiveMap: signTex,
          emissive: new THREE.Color('#ffffff'),
          emissiveIntensity: 1.35,
          roughness: 0.35,
        });
        const signW = Math.min(b.w * 0.82, 130);
        const signH = signW * 0.25;
        const signMesh = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 4), signMat);
        signMesh.position.set(b.x + b.w * 0.5, Math.min(h - 10, 38), b.y + b.h + 2.2);
        g.add(signMesh);

        // Subtle localized reflection light onto wet asphalt in Neon Bay & Downtown
        if (b.district === 'neon_bay' || b.district === 'downtown_solara') {
          const sl = new THREE.PointLight(b.neon || '#00f0ff', 28, 175, 1.8);
          sl.position.set(b.x + b.w * 0.5, 28, b.y + b.h + 26);
          this.scene.add(sl);
          this.signLights.push(sl);
        }
      }
    }

    // Trees, pools, mesas & cacti
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#264d2b', roughness: 0.85 });
    const palmLeafMat = new THREE.MeshStandardMaterial({ color: '#2f5e32', roughness: 0.8 });
    for (const t of world.trees) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.5, 22, 6), trunkMat);
      trunk.position.set(t.x, 11, t.y);
      trunk.castShadow = true;
      g.add(trunk);

      const crown = new THREE.Mesh(
        t.kind === 'palm' ? new THREE.ConeGeometry(t.r * 0.95, 14, 7) : new THREE.DodecahedronGeometry(t.r * 0.85),
        t.kind === 'palm' ? palmLeafMat : leafMat
      );
      crown.position.set(t.x, 24, t.y);
      crown.castShadow = true;
      g.add(crown);
    }

    const poolMat = new THREE.MeshStandardMaterial({ color: '#147a96', roughness: 0.12, metalness: 0.2 });
    const mesaMat = new THREE.MeshStandardMaterial({ color: '#75442f', roughness: 0.95 });
    const cactusMat = new THREE.MeshStandardMaterial({ color: '#2f6841', roughness: 0.88 });
    for (const p of world.props) {
      if (p.kind === 'pool') {
        const pool = new THREE.Mesh(new THREE.BoxGeometry(p.w, 1.2, p.h), poolMat);
        pool.position.set(p.x + p.w * 0.5, 0.2, p.y + p.h * 0.5);
        g.add(pool);
      } else if (p.kind === 'mesa') {
        const mesa = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.65, p.r, 26, 8), mesaMat);
        mesa.position.set(p.x, 13, p.y);
        mesa.castShadow = true;
        mesa.receiveShadow = true;
        g.add(mesa);
      } else if (p.kind === 'cactus') {
        const cac = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.5, 16, 6), cactusMat);
        cac.position.set(p.x, 8, p.y);
        cac.castShadow = true;
        g.add(cac);
      }
    }

    // Physical streetlamp poles
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2a313d', metalness: 0.6, roughness: 0.45 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffdfaa' });
    this.streetlamps = world.streetlamps;
    for (const l of world.streetlamps) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 34, 6), poleMat);
      pole.position.set(l.x, 17, l.y);
      g.add(pole);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 3), bulbMat);
      bulb.position.set(l.x, 34, l.y + 3);
      g.add(bulb);
    }
  }

  _buildHumanRig({ jacketColor, pantsColor, hairColor, skinColor = '#dca886', isMaya = false, armed = true, haloColor = null }) {
    const group = new THREE.Group();

    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.75 });
    const jacketMat = new THREE.MeshStandardMaterial({
      color: jacketColor,
      roughness: 0.6,
      metalness: 0.1,
    });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.75 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.72 });
    const gunMat = new THREE.MeshStandardMaterial({ color: '#27303d', metalness: 0.8, roughness: 0.25 });

    const makeLeg = (zOff) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 10.6, zOff);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.45, 5.2, 8), pantsMat);
      thigh.position.y = -2.6;
      thigh.castShadow = true;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.08, 5.2, 8), pantsMat);
      shin.position.y = -7.4;
      shin.castShadow = true;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(3.7, 1.6, 2.2), shoeMat);
      shoe.position.set(0.65, -9.9, 0);
      shoe.castShadow = true;
      pivot.add(thigh, shin, shoe);
      return pivot;
    };

    const leftLeg = makeLeg(-1.95);
    const rightLeg = makeLeg(1.95);

    const torsoGroup = new THREE.Group();
    // Pelvis / belt
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.4, 3.2, 10), pantsMat);
    pelvis.scale.set(0.72, 1, 1.15);
    pelvis.position.y = 11.4;
    pelvis.castShadow = true;

    // Upper torso / tailored jacket (wider shoulders for Ryan, sleeker silhouette for Maya)
    const chest = new THREE.Mesh(
      new THREE.CylinderGeometry(isMaya ? 3.85 : 4.35, 3.15, 8.2, 10),
      jacketMat
    );
    chest.scale.set(0.66, 1, isMaya ? 1.05 : 1.16);
    chest.position.y = 16.6;
    chest.castShadow = true;

    const innerShirt = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.4, 6.2, 8), shirtMat);
    innerShirt.position.set(1.3, 17.0, 0);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 2.2, 8), skinMat);
    neck.position.y = 21.4;

    // Sculpted human head (cranial proportions + subtle nose + ears)
    const head = new THREE.Mesh(new THREE.SphereGeometry(2.65, 14, 12), skinMat);
    head.scale.set(0.95, 1.12, 0.88);
    head.position.set(0.1, 24.4, 0);
    head.castShadow = true;

    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.65), skinMat);
    nose.position.set(2.45, 24.1, 0);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(2.78, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.scale.set(0.97, 1.1, 0.9);
    hair.position.set(-0.15, 24.8, 0);

    torsoGroup.add(pelvis, chest, innerShirt, neck, head, nose, hair);

    if (isMaya) {
      const ponytail = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.45, 4.8, 8), hairMat);
      ponytail.rotation.z = 0.65;
      ponytail.position.set(-2.9, 23.4, 0);
      torsoGroup.add(ponytail);
    }

    // Articulated arms
    const makeArm = (zOff, isAiming) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 19.8, zOff);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.08, 4.6, 8), jacketMat);
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.88, 4.4, 8), skinMat);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.92, 8, 8), skinMat);

      if (isAiming) {
        upper.rotation.z = Math.PI * 0.48;
        upper.position.set(2.3, -0.3, 0);
        forearm.rotation.z = Math.PI * 0.5;
        forearm.position.set(6.4, -0.3, -0.8);
        hand.position.set(8.8, -0.3, -1.2);
        const gun = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 1.0), gunMat);
        gun.position.set(10.6, 0.1, -1.2);
        pivot.add(upper, forearm, hand, gun);
      } else {
        upper.position.y = -2.3;
        forearm.position.y = -6.4;
        hand.position.y = -8.7;
        pivot.add(upper, forearm, hand);
      }
      upper.castShadow = true;
      forearm.castShadow = true;
      return pivot;
    };

    const leftArm = makeArm(isMaya ? -4.1 : -4.6, false);
    const rightArm = makeArm(isMaya ? 4.1 : 4.6, armed);

    group.add(leftLeg, rightLeg, torsoGroup, leftArm, rightArm);

    if (haloColor) {
      const groundHalo = new THREE.Mesh(
        new THREE.RingGeometry(10.5, 13.5, 28),
        new THREE.MeshBasicMaterial({
          color: haloColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
        })
      );
      groundHalo.rotation.x = -Math.PI * 0.5;
      groundHalo.position.y = 0.55;
      group.add(groundHalo);
    }

    group.userData = { leftLeg, rightLeg, leftArm, rightArm, torsoGroup };
    return group;
  }

  _buildCharacterRig(charId) {
    const isMaya = charId === 'maya';
    return this._buildHumanRig({
      jacketColor: isMaya ? '#be185d' : '#0284c7',
      pantsColor: '#1e293b',
      hairColor: isMaya ? '#1f1419' : '#26201c',
      skinColor: isMaya ? '#dfb08f' : '#d8a484',
      isMaya,
      armed: true,
      haloColor: isMaya ? '#ff2e93' : '#00f0ff',
    });
  }

  _buildPlayerMeshes() {
    this.ryanMesh = this._buildCharacterRig('ryan');
    this.mayaMesh = this._buildCharacterRig('maya');
    this.scene.add(this.ryanMesh);
    this.scene.add(this.mayaMesh);
  }

  _createVehicleMesh(v) {
    const group = new THREE.Group();
    const L = v.spec.length;
    const W = v.spec.width;
    const isBeater = v.type === 'beater';

    const bodyMat = new THREE.MeshStandardMaterial({
      color: v.isPolice ? '#141923' : v.color,
      metalness: isBeater ? 0.25 : 0.7,
      roughness: isBeater ? 0.72 : 0.25,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#080c12',
      metalness: 0.35,
      roughness: 0.08,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111418', roughness: 0.88 });
    const tailMat = new THREE.MeshStandardMaterial({
      color: '#ff1f2d',
      emissive: '#ff1a28',
      emissiveIntensity: 1.5,
    });

    if (v.category === 'boat') {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(L * 0.85, 8, W), bodyMat);
      hull.position.set(-L * 0.06, 4.5, 0);
      hull.castShadow = true;
      hull.receiveShadow = true;
      const bow = new THREE.Mesh(new THREE.ConeGeometry(W * 0.52, L * 0.35, 4), bodyMat);
      bow.rotation.z = -Math.PI * 0.5;
      bow.rotation.x = Math.PI * 0.25;
      bow.position.set(L * 0.42, 4.5, 0);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(L * 0.35, 6, W * 0.62), glassMat);
      cabin.position.set(-2, 10, 0);
      group.add(hull, bow, cabin);
    } else if (v.category === 'moto') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(L * 0.78, 8, W * 0.6), bodyMat);
      body.position.set(0, 7.5, 0);
      body.castShadow = true;
      const shield = new THREE.Mesh(new THREE.BoxGeometry(8, 6, W * 0.55), glassMat);
      shield.position.set(L * 0.24, 12, 0);
      const wGeo = new THREE.CylinderGeometry(5.5, 5.5, 4, 12);
      wGeo.rotateX(Math.PI * 0.5);
      const fw = new THREE.Mesh(wGeo, tireMat);
      fw.position.set(L * 0.34, 5.5, 0);
      const rw = new THREE.Mesh(wGeo, tireMat);
      rw.position.set(-L * 0.34, 5.5, 0);
      group.add(body, shield, fw, rw);
    } else {
      // Detailed 3D Car / Police / Truck
      const chassisH = v.type === 'truck' ? 14 : 9.5;
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(L, chassisH, W), bodyMat);
      chassis.position.set(0, 4 + chassisH * 0.5, 0);
      chassis.castShadow = true;
      chassis.receiveShadow = true;
      group.add(chassis);

      if (v.type === 'truck') {
        const cargo = new THREE.Mesh(
          new THREE.BoxGeometry(L * 0.62, 18, W * 0.96),
          new THREE.MeshStandardMaterial({ color: '#424954', roughness: 0.75 })
        );
        cargo.position.set(-L * 0.16, 16, 0);
        cargo.castShadow = true;
        group.add(cargo);
      } else {
        const cabin = new THREE.Mesh(
          new THREE.BoxGeometry(L * 0.48, 8, W * 0.84),
          v.isPolice ? new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.4 }) : bodyMat
        );
        cabin.position.set(-L * 0.04, 4 + chassisH + 3.5, 0);
        cabin.castShadow = true;
        const windshield = new THREE.Mesh(new THREE.BoxGeometry(L * 0.5, 6.2, W * 0.86), glassMat);
        windshield.position.set(-L * 0.04, 4 + chassisH + 3.2, 0);
        group.add(cabin, windshield);
      }

      // 4 Wheels
      const wGeo = new THREE.CylinderGeometry(5.2, 5.2, 4.2, 12);
      wGeo.rotateX(Math.PI * 0.5);
      for (const wx of [-L * 0.32, L * 0.32]) {
        for (const wz of [-W * 0.48, W * 0.48]) {
          const wheel = new THREE.Mesh(wGeo, tireMat);
          wheel.position.set(wx, 5.2, wz);
          group.add(wheel);
        }
      }

      // Taillights
      for (const tz of [-W * 0.32, W * 0.32]) {
        const tl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.8, 6.2), tailMat);
        tl.position.set(-L * 0.505, 8, tz);
        group.add(tl);
      }

      // Police Flashing Light Bar + Dynamic PointLight
      if (v.isPolice) {
        const barRed = new THREE.Mesh(
          new THREE.BoxGeometry(3.5, 2.6, W * 0.36),
          new THREE.MeshBasicMaterial({ color: '#ff2038' })
        );
        barRed.position.set(-2, 4 + chassisH + 8.6, -W * 0.18);
        const barBlue = new THREE.Mesh(
          new THREE.BoxGeometry(3.5, 2.6, W * 0.36),
          new THREE.MeshBasicMaterial({ color: '#2494ff' })
        );
        barBlue.position.set(-2, 4 + chassisH + 8.6, W * 0.18);
        const sirenLight = new THREE.PointLight('#ff2038', 0, 175, 1.7);
        sirenLight.position.set(0, 26, 0);
        group.add(barRed, barBlue, sirenLight);
        group.userData.police = { barRed, barBlue, sirenLight };
      }
    }

    // Working SpotLight headlights + subtle light cone mesh on player/hero/police vehicles
    if (!v.isTraffic || v.isPolice) {
      const headLight = new THREE.SpotLight('#e6f2ff', 0, 290, Math.PI * 0.24, 0.55, 1.4);
      headLight.position.set(L * 0.45, 9, 0);
      const target = new THREE.Object3D();
      target.position.set(L * 0.45 + 150, 1, 0);
      group.add(headLight, target);
      headLight.target = target;

      const coneGeo = new THREE.ConeGeometry(34, 140, 14, 1, true);
      coneGeo.rotateZ(Math.PI * 0.5);
      const coneMat = new THREE.MeshBasicMaterial({
        color: '#d8ecff',
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(L * 0.48 + 70, 5, 0);
      group.add(cone);
      group.userData.headlights = { headLight, cone, coneMat };
    }

    this.scene.add(group);
    return group;
  }

  _buildRainAndParticles() {
    // 3D slanted rain streaks (updated dynamically around camera)
    const maxRain = 450;
    this.rainPositions = new Float32Array(maxRain * 6);
    this.rainDrops = Array.from({ length: maxRain }, () => ({
      ox: (Math.random() - 0.5) * 480,
      oy: Math.random() * 240,
      oz: (Math.random() - 0.5) * 480,
      speed: 280 + Math.random() * 140,
    }));
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: '#9cc5e8', transparent: true, opacity: 0.4 });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    this.particleGeo = new THREE.SphereGeometry(1, 7, 7);
    this.skidGeo = new THREE.PlaneGeometry(1, 1);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: '#090a0d',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
  }

  renderWorld(state) {
    const { world, weather, player, pop, missions, cam, now } = state;
    if (!this.worldBuilt) this._populateWorldObjects(world);

    const { darkness, nightGlow, skyColor, sunColor, sunArc } = weather.getLighting();
    const isWet = weather.wetness > 0.45;

    // 1. Update Sun/Moon Arc Light, Hemisphere & Fog (smooth 12-min Day -> Evening -> Night)
    const sunOffX = Math.cos(((weather.timeOfDay - 6) / 24) * Math.PI * 2) * 260;
    const sunHeight = 190 + Math.abs(sunArc) * 180;
    this.sunLight.position.set(player.x + sunOffX, sunHeight, player.y + 150);
    this.sunLight.target.position.set(player.x, 0, player.y);
    this.sunLight.target.updateMatrixWorld();

    const sunIntensity = Math.max(1.15, 2.35 - darkness * 1.15) + weather.lightningAlpha * 1.8;
    this.sunLight.intensity = sunIntensity;
    this.sunLight.color.set(sunColor);

    this.ambientLight.intensity = Math.max(0.5, 0.9 - darkness * 0.4);
    this.hemiLight.intensity = Math.max(0.85, 1.45 - darkness * 0.55);
    const skyCol = weather.lightningAlpha > 0.1 ? '#c7d8f0' : skyColor;
    this.scene.background.set(skyCol);
    this.scene.fog.color.set(skyCol);
    this.scene.fog.density = 0.00016 + weather.rainIntensity * 0.00022;

    // Wet asphalt reflectivity
    const targetRough = Math.max(0.24, 0.84 - weather.wetness * 0.56);
    this.asphaltMat.roughness = targetRough;
    this.asphaltHorizMat.roughness = targetRough;
    this.tex.waterBump.offset.x = (now * 0.04) % 1;
    this.tex.waterBump.offset.y = (now * 0.025) % 1;

    // 2. Streetlamp PointLights around camera
    if (this.streetlamps) {
      const activeCount = nightGlow > 0.25 ? this.activeStreetLights : 0;
      if (activeCount > 0) {
        const nearest = this.streetlamps
          .map((l) => ({ l, d: (l.x - player.x) ** 2 + (l.y - player.y) ** 2 }))
          .sort((a, b) => a.d - b.d)
          .slice(0, activeCount);
        for (let i = 0; i < this.streetPointLights.length; i++) {
          const pl = this.streetPointLights[i];
          if (i < nearest.length) {
            pl.position.set(nearest[i].l.x, 34, nearest[i].l.y);
            pl.color.set(nearest[i].l.color);
            pl.intensity = 32 * nightGlow;
          } else {
            pl.intensity = 0;
          }
        }
      } else {
        for (const pl of this.streetPointLights) pl.intensity = 0;
      }
    }
    for (const sl of this.signLights) {
      sl.intensity = (isWet || nightGlow > 0.4 ? 32 : 8) * Math.max(0.3, nightGlow);
    }

    // 3. Sync Vehicles
    const seenVeh = new Set();
    for (const v of pop.vehicles) {
      seenVeh.add(v.id);
      let mesh = this.vehicleMeshes.get(v.id);
      if (!mesh) {
        mesh = this._createVehicleMesh(v);
        this.vehicleMeshes.set(v.id, mesh);
      }
      mesh.position.set(v.x, v.category === 'boat' ? Math.sin(now * 3 + v.id) * 0.8 : 0, v.y);
      mesh.rotation.y = -v.angle;
      if (v.category === 'moto') {
        mesh.rotation.x = v.steerInput * 0.22;
      }

      if (mesh.userData.headlights) {
        const on = v.driver === 'player' || (nightGlow > 0.35 && v.driver);
        mesh.userData.headlights.headLight.intensity = on ? 65 : 0;
        mesh.userData.headlights.cone.visible = on;
      }
      if (mesh.userData.police) {
        const { barRed, barBlue, sirenLight } = mesh.userData.police;
        const active = v.driver === 'police';
        const redPhase = Math.sin(v.sirenPhase) > 0;
        barRed.visible = !active || redPhase;
        barBlue.visible = !active || !redPhase;
        sirenLight.intensity = active ? 55 : 0;
        sirenLight.color.set(redPhase ? '#ff2038' : '#2494ff');
      }
    }
    for (const [id, mesh] of this.vehicleMeshes) {
      if (!seenVeh.has(id)) {
        this.scene.remove(mesh);
        this.vehicleMeshes.delete(id);
      }
    }

    // 4. Sync Player (Ryan / Maya)
    const showFoot = !player.vehicle;
    this.ryanMesh.visible = showFoot && player.activeCharId === 'ryan';
    this.mayaMesh.visible = showFoot && player.activeCharId === 'maya';
    const activeRig = player.activeCharId === 'ryan' ? this.ryanMesh : this.mayaMesh;
    if (showFoot) {
      activeRig.position.set(player.x, player.z * 0.35, player.y);
      activeRig.rotation.y = -player.aimAngle;
      const moving = Math.hypot(player.vx, player.vy) > 12;
      const stride = moving ? Math.sin(player.walkCycle) * 0.58 : 0;
      activeRig.userData.leftLeg.rotation.z = stride;
      activeRig.userData.rightLeg.rotation.z = -stride;
      activeRig.userData.leftArm.rotation.z = -stride * 0.7;
      activeRig.userData.torsoGroup.position.y = moving ? Math.abs(Math.sin(player.walkCycle)) * 0.65 : Math.sin(now * 2.2) * 0.2;
    }

    // 5. Sync Articulated Human Pedestrians
    const seenPed = new Set();
    for (const p of pop.pedestrians) {
      if (!p.alive) continue;
      if (Math.abs(p.x - player.x) > 520 || Math.abs(p.y - player.y) > 520) continue;
      seenPed.add(p.id);
      let pm = this.pedMeshes.get(p.id);
      if (!pm) {
        pm = this._buildHumanRig({
          jacketColor: p.color,
          pantsColor: '#27303d',
          hairColor: p.id % 2 === 0 ? '#1f1815' : '#4a3525',
          skinColor: p.id % 3 === 0 ? '#b88260' : '#dba886',
          isMaya: p.id % 2 === 1,
          armed: false,
          haloColor: null,
        });
        this.scene.add(pm);
        this.pedMeshes.set(p.id, pm);
      }
      pm.position.set(p.x, 0, p.y);
      pm.rotation.y = -p.angle;
      const pStride = Math.sin(now * (p.panicTimer > 0 ? 14 : 7) + p.id) * 0.5;
      pm.userData.leftLeg.rotation.z = pStride;
      pm.userData.rightLeg.rotation.z = -pStride;
      pm.userData.leftArm.rotation.z = -pStride * 0.65;
      pm.userData.rightArm.rotation.z = pStride * 0.65;
    }
    for (const [id, pm] of this.pedMeshes) {
      if (!seenPed.has(id)) {
        this.scene.remove(pm);
        this.pedMeshes.delete(id);
      }
    }

    // 6. Sync Mission & Business Beacons
    for (const b of this.beaconMeshes) {
      const visible = !missions.active && missions.isUnlocked(b.mission, player.reputation);
      b.mesh.visible = visible;
      if (visible) {
        const s = 1 + Math.sin(now * 4) * 0.14;
        b.mesh.scale.set(s, s, 1);
      }
    }
    for (const bm of this.bizMeshes) {
      const owned = player.ownedBusinesses.has(bm.biz.id);
      bm.mesh.material.color.set(owned ? '#38f8a8' : '#fbbf24');
      bm.mesh.rotation.z = now * 0.8;
    }
    if (missions.active && missions.currentStep) {
      this.activeTargetMesh.visible = true;
      this.activeTargetMesh.position.set(missions.currentStep.target.x, 0.7, missions.currentStep.target.y);
      const s = 1 + Math.sin(now * 6) * 0.16;
      this.activeTargetMesh.scale.set(s, s, 1);
    } else {
      this.activeTargetMesh.visible = false;
    }
    if (missions.waypoint) {
      this.waypointMesh.visible = true;
      this.waypointMesh.position.set(missions.waypoint.x, 0.65, missions.waypoint.y);
    } else {
      this.waypointMesh.visible = false;
    }

    // 7. Sync Skidmarks, Bullets, Loot & 3D Particles
    while (this.skidMeshes.size > pop.skidmarks.length) {
      const firstKey = this.skidMeshes.keys().next().value;
      this.scene.remove(this.skidMeshes.get(firstKey));
      this.skidMeshes.delete(firstKey);
    }
    for (let i = 0; i < pop.skidmarks.length; i++) {
      const s = pop.skidmarks[i];
      let sm = this.skidMeshes.get(i);
      if (!sm) {
        sm = new THREE.Mesh(this.skidGeo, this.skidMat);
        sm.rotation.x = -Math.PI * 0.5;
        this.scene.add(sm);
        this.skidMeshes.set(i, sm);
      }
      sm.position.set((s.x1 + s.x2) * 0.5, 0.16, (s.y1 + s.y2) * 0.5);
      sm.rotation.z = -(s.angle || 0);
      sm.scale.set(12, Math.max(8, Math.hypot(s.x2 - s.x1, s.y2 - s.y1)), 1);
    }

    // Bullets
    while (this.bulletPool.length < pop.projectiles.length) {
      const bm = new THREE.Mesh(
        this.bulletGeo,
        new THREE.MeshBasicMaterial({ color: '#ffd166' })
      );
      this.dynamicEffectsGroup.add(bm);
      this.bulletPool.push(bm);
    }
    for (let i = 0; i < this.bulletPool.length; i++) {
      const bm = this.bulletPool[i];
      if (i < pop.projectiles.length) {
        bm.visible = true;
        bm.position.set(pop.projectiles[i].x, 14, pop.projectiles[i].y);
      } else {
        bm.visible = false;
      }
    }

    // Loot
    while (this.lootPool.length < pop.lootDrops.length) {
      const lm = new THREE.Mesh(this.lootGeo, this.lootMat);
      this.dynamicEffectsGroup.add(lm);
      this.lootPool.push(lm);
    }
    for (let i = 0; i < this.lootPool.length; i++) {
      const lm = this.lootPool[i];
      if (i < pop.lootDrops.length) {
        lm.visible = true;
        lm.position.set(pop.lootDrops[i].x, 3 + Math.sin(now * 5 + i) * 1.5, pop.lootDrops[i].y);
        lm.rotation.y = now * 2;
      } else {
        lm.visible = false;
      }
    }

    // 3D Particles (drift smoke, hood smoke, sparks, nitro)
    while (this.particlePool.length < pop.particles.length) {
      const pm = new THREE.Mesh(
        this.particleGeo,
        new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.7 })
      );
      this.dynamicEffectsGroup.add(pm);
      this.particlePool.push(pm);
    }
    for (let i = 0; i < this.particlePool.length; i++) {
      const pm = this.particlePool[i];
      if (i < pop.particles.length) {
        const pt = pop.particles[i];
        const ratio = Math.max(0, pt.life / pt.maxLife);
        pm.visible = true;
        pm.position.set(pt.x, pt.z || 4, pt.y);
        const expand = pt.kind === 'smoke' || pt.kind === 'hood_smoke' ? 1 + (1 - ratio) * 1.4 : 1;
        const rad = pt.r * expand;
        pm.scale.set(rad, rad, rad);
        pm.material.color.set(pt.color.startsWith('rgba') ? '#94a3b8' : pt.color);
        pm.material.opacity = ratio * (pt.kind === 'spark' ? 0.95 : 0.58);
      } else {
        pm.visible = false;
      }
    }

    // 8. Slanted 3D Rain Streaks
    if (weather.rainIntensity > 0.04) {
      this.rainLines.visible = true;
      this.rainMat.opacity = 0.2 + weather.rainIntensity * 0.35;
      const count = Math.min(this.activeRainCount, this.rainDrops.length);
      const slantX = 8 + (weather.windStrength / 220) * 22;
      const dtApprox = 0.016;
      for (let i = 0; i < count; i++) {
        const d = this.rainDrops[i];
        d.oy -= d.speed * dtApprox;
        d.ox += slantX * dtApprox * 4;
        if (d.oy < 0) {
          d.oy = 220 + Math.random() * 40;
          d.ox = (Math.random() - 0.5) * 480;
          d.oz = (Math.random() - 0.5) * 480;
        }
        const wx = player.x + d.ox;
        const wz = player.y + d.oz;
        const idx = i * 6;
        this.rainPositions[idx] = wx;
        this.rainPositions[idx + 1] = d.oy;
        this.rainPositions[idx + 2] = wz;
        this.rainPositions[idx + 3] = wx + slantX * 0.45;
        this.rainPositions[idx + 4] = d.oy - 14;
        this.rainPositions[idx + 5] = wz + 4;
      }
      this.rainGeo.setDrawRange(0, count * 2);
      this.rainGeo.attributes.position.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    // 9. Render 3D Scene
    this.webgl.render(this.scene, cam.threeCam);
  }

  renderMinimap(world, player, pop, missions) {
    const ctx = this.minimapCtx;
    const size = this.minimapCanvas.width;
    const r = size * 0.5;
    const scale = 0.085;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#0c1118';
    ctx.fillRect(0, 0, size, size);

    ctx.translate(r, r);
    ctx.scale(scale, scale);
    ctx.translate(-player.x, -player.y);

    // Water & Roads
    ctx.fillStyle = '#0e2436';
    ctx.fillRect(0, 3040, WORLD_WIDTH, 800);
    ctx.fillRect(4600, 2400, 600, 1400);

    ctx.fillStyle = '#2b3340';
    for (const rx of ROAD_X) ctx.fillRect(rx - ROAD_WIDTH * 0.5, 0, ROAD_WIDTH, 2875);
    for (const ry of ROAD_Y) ctx.fillRect(0, ry - ROAD_WIDTH * 0.5, ry === 2820 ? 4560 : WORLD_WIDTH, ROAD_WIDTH);

    ctx.fillStyle = '#475261';
    for (const b of world.buildings) {
      if (Math.abs(b.x - player.x) > 1200 || Math.abs(b.y - player.y) > 1200) continue;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    for (const v of pop.vehicles) {
      if (v.category === 'boat') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 44, 0, Math.PI * 2);
        ctx.fill();
      } else if (v.isPolice) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 50, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const biz of BUSINESSES) {
      ctx.fillStyle = player.ownedBusinesses.has(biz.id) ? '#38f8a8' : '#fbbf24';
      ctx.fillRect(biz.pos.x - 42, biz.pos.y - 42, 84, 84);
    }

    if (!missions.active) {
      ctx.fillStyle = '#ff2e93';
      for (const m of MISSION_CATALOG) {
        if (!missions.isUnlocked(m, player.reputation)) continue;
        ctx.beginPath();
        ctx.arc(m.start.x, m.start.y, 65, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (missions.currentStep) {
      ctx.fillStyle = '#00f0ff';
      ctx.beginPath();
      ctx.arc(missions.currentStep.target.x, missions.currentStep.target.y, 80, 0, Math.PI * 2);
      ctx.fill();
    }

    if (missions.waypoint) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(missions.waypoint.x, missions.waypoint.y, 70, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Radar sweep ring & tactical player chevron
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(r, r, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(r, r);
    const heading = player.vehicle ? player.vehicle.angle : player.aimAngle;
    ctx.rotate(heading);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  renderFullMap(world, player, pop, missions) {
    const ctx = this.fullMapCtx;
    const cw = this.fullMapCanvas.width;
    const ch = this.fullMapCanvas.height;
    const sx = cw / WORLD_WIDTH;
    const sy = ch / WORLD_HEIGHT;

    ctx.fillStyle = '#0c1118';
    ctx.fillRect(0, 0, cw, ch);

    ctx.save();
    ctx.scale(sx, sy);

    ctx.fillStyle = 'rgba(100, 116, 139, 0.14)';
    ctx.fillRect(0, 0, 2050, 1500);
    ctx.fillStyle = 'rgba(180, 115, 70, 0.14)';
    ctx.fillRect(2050, 0, 3150, 1500);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.fillRect(1450, 1500, 2200, 1050);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.12)';
    ctx.fillRect(0, 1500, 1450, 1600);
    ctx.fillRect(0, 2550, 3100, 550);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.12)';
    ctx.fillRect(3650, 1500, 1550, 1600);
    ctx.fillRect(3100, 2550, 2100, 550);

    ctx.fillStyle = '#0e2436';
    ctx.fillRect(0, 3040, WORLD_WIDTH, 760);
    ctx.fillRect(4600, 2400, 600, 1400);

    ctx.fillStyle = '#27303d';
    for (const rx of ROAD_X) ctx.fillRect(rx - ROAD_WIDTH * 0.5, 0, ROAD_WIDTH, 2875);
    for (const ry of ROAD_Y) ctx.fillRect(0, ry - ROAD_WIDTH * 0.5, ry === 2820 ? 4560 : WORLD_WIDTH, ROAD_WIDTH);

    ctx.fillStyle = '#3f4a59';
    for (const b of world.buildings) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    for (const v of pop.vehicles) {
      if (v.category === 'boat') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 44, 0, Math.PI * 2);
        ctx.fill();
      } else if (v.isPolice) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 50, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const biz of BUSINESSES) {
      ctx.fillStyle = player.ownedBusinesses.has(biz.id) ? '#38f8a8' : '#fbbf24';
      ctx.fillRect(biz.pos.x - 46, biz.pos.y - 46, 92, 92);
    }

    for (const m of MISSION_CATALOG) {
      if (!missions.isUnlocked(m, player.reputation)) continue;
      const active = missions.active && missions.active.id === m.id;
      ctx.fillStyle = active ? '#00f0ff' : '#ff2e93';
      ctx.beginPath();
      ctx.arc(m.start.x, m.start.y, active ? 75 : 55, 0, Math.PI * 2);
      ctx.fill();
    }
    if (missions.currentStep) {
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(missions.currentStep.target.x, missions.currentStep.target.y, 90, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (missions.waypoint) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(missions.waypoint.x, missions.waypoint.y, 70, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.font = '900 115px "Barlow Condensed", sans-serif';
    for (const d of DISTRICTS) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(d.name, d.labelPos.x, d.labelPos.y);
    }

    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
