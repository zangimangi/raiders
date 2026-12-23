// Three.js描画層。状態（スナップショット形式）を受け取って描くだけで、ロジックは持たない。
import * as THREE from 'three';

const SUIT_COLORS = [0xf2f2f2, 0xff8c3a, 0x3a9bff];

function hpSprite() {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 10;
  const tex = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sp.scale.set(2.4, 0.38, 1);
  sp.userData.cv = cv; sp.userData.tex = tex; sp.userData.last = -1;
  return sp;
}
function drawHp(sp, ratio) {
  const r = Math.round(ratio * 20);
  if (r === sp.userData.last) return;
  sp.userData.last = r;
  const g = sp.userData.cv.getContext('2d');
  g.clearRect(0, 0, 64, 10);
  g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(0, 0, 64, 10);
  g.fillStyle = ratio > 0.35 ? '#7ee787' : '#ff6b5e';
  g.fillRect(1, 1, 62 * Math.max(0, ratio), 8);
  sp.userData.tex.needsUpdate = true;
}
// 描画専用の決定的乱数（シードが同じなら全クライアントで同じ小物配置になる）
function rngFrom(seed) {
  let s = (seed ^ 0x27d4eb2f) >>> 0;
  return () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
}
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.35, ...o });

function makePlayerMesh(colorIdx) {
  const grp = new THREE.Group();
  const suit = std(SUIT_COLORS[colorIdx % 3], { roughness: 0.6, metalness: 0.1 });
  const dark = std(0x333a42, { roughness: 0.5, metalness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 8), suit);
  body.position.y = 0.85; body.castShadow = true;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.14), dark);
  chest.position.set(0, 0.95, 0.42);
  const chestLight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x6ee7ff, emissive: 0x2288aa }));
  chestLight.position.set(0, 0.98, 0.5);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.14, 8), dark);
  belt.position.y = 0.42;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8),
    std(0xffc46b, { roughness: 0.15, metalness: 0.6, emissive: 0x442d00 }));
  helmet.position.y = 1.55; helmet.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.13, 0.1),
    std(0x1a2a3a, { roughness: 0.1, metalness: 0.7, emissive: 0x0a2a3a }));
  visor.position.set(0, 1.56, 0.3);
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.4), suit);
  crest.position.set(0, 1.9, 0);
  // 背面タンク2本＋アンテナ
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.25), dark);
  pack.position.set(0, 0.95, -0.38);
  const tankL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.62, 6), std(0xb9c2cc, { metalness: 0.7, roughness: 0.3 }));
  tankL.position.set(-0.16, 1.0, -0.55);
  const tankR = tankL.clone(); tankR.position.x = 0.16;
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 4), dark);
  antenna.position.set(0.3, 1.95, -0.3);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0xff5544, emissive: 0xaa2211 }));
  antTip.position.set(0.3, 2.32, -0.3);
  // 肩パッド
  const padL = new THREE.Mesh(new THREE.SphereGeometry(0.19, 7, 6), suit);
  padL.position.set(-0.52, 1.22, 0);
  const padR = padL.clone(); padR.position.x = 0.52;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 0.15), suit);
  armL.position.set(-0.55, 0.9, 0);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.45, 0.2), dark);
  legL.position.set(-0.2, 0.22, 0);
  const legR = legL.clone(); legR.position.x = 0.2;
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), std(0x22262c, { metalness: 0.3 }));
  bootL.position.set(-0.2, 0.06, 0.05);
  const bootR = bootL.clone(); bootR.position.x = 0.2;
  // レンチを持つ腕（スイング用ピボット）
  const arm = new THREE.Group();
  arm.position.set(0.5, 1.15, 0.1);
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.55), suit);
  armMesh.position.z = 0.25;
  const wrench = new THREE.Group();
  wrench.position.z = 0.55;
  const wHandle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.6), std(0xb9c2cc, { roughness: 0.3, metalness: 0.8 }));
  wHandle.position.z = 0.25;
  const wHead = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 6, 10, 4.2), std(0xd7dee6, { roughness: 0.25, metalness: 0.85 }));
  wHead.position.z = 0.58; wHead.rotation.x = Math.PI / 2;
  wrench.add(wHandle, wHead);
  arm.add(armMesh, wrench);
  // 斬撃エフェクト（攻撃アニメ中だけ表示する半透明の弧）
  const slash = new THREE.Mesh(new THREE.RingGeometry(1.0, 2.4, 14, 1, -0.5, 1.5),
    new THREE.MeshBasicMaterial({ color: 0xd8f2ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  slash.rotation.x = -Math.PI / 2;
  slash.position.y = 1.0;
  grp.add(body, chest, chestLight, belt, helmet, visor, crest, pack, tankL, tankR, antenna, antTip, padL, padR, armL, legL, legR, bootL, bootR, arm, slash);
  grp.userData.arm = arm;
  grp.userData.slash = slash;
  grp.scale.setScalar(1.15);
  return grp;
}

function makeEnemyMesh(e) {
  const grp = new THREE.Group();
  const mat = c => std(c);
  if (e.type === 'A') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 1.3), mat(0x707a68));
    b.position.y = 0.5; b.castShadow = true;
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.5), mat(0x59614f));
    h.position.set(0, 0.65, 0.8);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xff4444, emissive: 0xaa0000 }));
    eye.position.set(0, 0.7, 1.06);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 5), mat(0x8a9478));
    spike.position.set(0, 0.95, -0.2); spike.rotation.x = -0.5;
    grp.add(b, h, eye, spike);
    for (const [sx, sz] of [[-0.5, 0.45], [0.5, 0.45], [-0.5, -0.45], [0.5, -0.45]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.14), mat(0x49513f));
      leg.position.set(sx, 0.2, sz);
      grp.add(leg);
    }
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.01, 0.7, 4), mat(0x49513f));
    tail.position.set(0, 0.75, -0.85); tail.rotation.x = 1.1;
    grp.add(tail);
  } else if (e.type === 'C') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 1.1, 7), mat(0x5d6d8a));
    b.position.y = 0.75; b.castShadow = true;
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.1), mat(0x2e3644));
    gun.position.set(0, 1.05, 0.6);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5), mat(0x2e3644));
    ant.position.set(0.25, 1.7, -0.2);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 4, 0, Math.PI * 2, 0, 1.1), mat(0x9fb4cc));
    dish.position.set(0.25, 2.15, -0.2); dish.rotation.x = -0.7;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0x66ccff, emissive: 0x2266aa }));
    eye.position.set(0, 1.15, 0.42);
    grp.add(b, gun, ant, dish, eye);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.85, 4), mat(0x3c4a61));
      leg.position.set(Math.sin(a) * 0.42, 0.3, Math.cos(a) * 0.42);
      leg.rotation.z = Math.sin(a) * 0.5; leg.rotation.x = -Math.cos(a) * 0.5;
      grp.add(leg);
    }
    grp.userData.spin = dish;
  } else if (e.bossId === 'mid2') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 3.2), mat(0x7fa8c9));
    b.position.y = 1.2; b.castShadow = true;
    const plow = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.1, 0.5), mat(0xd7e6f2));
    plow.position.set(0, 0.8, 1.85); plow.rotation.x = -0.35;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 1.1), mat(0x3d5a75));
    cab.position.set(0, 2.35, -0.6);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x66eaff, emissive: 0x2299bb }));
    eye.position.set(0, 1.6, 1.63);
    grp.add(b, plow, cab, eye);
    for (const sx of [-1.5, 1.5]) {
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.8, 3.4), mat(0x2c3844));
      track.position.set(sx, 0.4, 0);
      grp.add(track);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.1, 6), mat(0x54687c));
      pipe.position.set(sx * 0.55, 2.6, -1.2);
      grp.add(pipe);
    }
    for (let i = 0; i < 4; i++) {
      const ic = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.6 + (i % 2) * 0.3, 5), std(0xcfeaff, { roughness: 0.2, metalness: 0.1 }));
      ic.position.set(-1.05 + i * 0.7, 0.15, 1.2);
      ic.rotation.x = Math.PI;
      grp.add(ic);
    }
  } else if (e.bossId === 'final2') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0),
      std(0x3a6bd8, { roughness: 0.25, metalness: 0.5, emissive: 0x0a2a66 }));
    core.position.y = 2.3; core.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.2, 8, 24), mat(0xe3cf6b));
    ring.rotation.x = Math.PI / 3; ring.position.y = 2.3;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.14, 8, 24), mat(0xb49ae0));
    ring2.rotation.x = -Math.PI / 3; ring2.position.y = 2.3;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.1, 0.8, 6), mat(0x2c3550));
    base.position.y = 0.4;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x66eaff, emissive: 0x2288aa }));
    eye.position.set(0, 2.3, 1.6);
    grp.add(core, ring, ring2, base, eye);
    const orbit = new THREE.Group();
    orbit.position.y = 2.3;
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mat(0xb49ae0));
      const a = (i / 4) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 3.1, 0, Math.sin(a) * 3.1);
      orbit.add(shard);
    }
    grp.add(orbit);
    grp.userData.spin = ring;
    grp.userData.spin2 = orbit;
  } else if (e.bossKind === 'mid') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 3.4), mat(0x8a6d3b));
    b.position.y = 1.3; b.castShadow = true;
    const drill = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.2, 8), mat(0xc0c8d0));
    drill.rotation.x = Math.PI / 2; drill.position.set(0, 1.1, 2.6);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.2), mat(0x54451f));
    cab.position.set(0, 2.6, -0.6);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0xbb0000 }));
    eye.position.set(0, 1.7, 1.73);
    grp.add(b, drill, cab, eye);
    for (const sx of [-1.45, 1.45]) {
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, 3.5), mat(0x3a3125));
      track.position.set(sx, 0.38, 0);
      grp.add(track);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 6), mat(0x6e5c33));
      pipe.position.set(sx * 0.5, 2.9, -1.3);
      grp.add(pipe);
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xffcc55, emissive: 0xaa7700 }));
      light.position.set(sx * 0.62, 1.95, 1.72);
      grp.add(light);
    }
    grp.userData.spin = drill;
  } else if (e.bossKind === 'final') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 0),
      std(0x7040a0, { roughness: 0.3, metalness: 0.5, emissive: 0x2a0a44 }));
    core.position.y = 2.2; core.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.22, 8, 24), mat(0xb9c2cc));
    ring.rotation.x = Math.PI / 2.4; ring.position.y = 2.2;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 0.8, 8), mat(0x3a3049));
    base.position.y = 0.4;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xff2266, emissive: 0xaa0044 }));
    eye.position.set(0, 2.2, 1.55);
    grp.add(core, ring, base, eye);
    const orbit = new THREE.Group();
    orbit.position.y = 2.2;
    for (let i = 0; i < 3; i++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8),
        std(0xc77dff, { emissive: 0x551188 }));
      const a = (i / 3) * Math.PI * 2;
      orb.position.set(Math.cos(a) * 3.0, 0, Math.sin(a) * 3.0);
      orbit.add(orb);
    }
    grp.add(orbit);
    grp.userData.spin = ring;
    grp.userData.spin2 = orbit;
  } else { // B 大型
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 1.9), mat(0x74705f));
    b.position.y = 1.0; b.castShadow = true;
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.8), mat(0x5c584a));
    h.position.set(0, 1.35, 1.1);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.3, 0.4), mat(0x5c584a));
    armL.position.set(-1.1, 0.9, 0.3);
    const armR = armL.clone(); armR.position.x = 1.1;
    const fistL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), mat(0x3f3c33));
    fistL.position.set(-1.1, 0.2, 0.3);
    const fistR = fistL.clone(); fistR.position.x = 1.1;
    const padL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.3, 1.0), mat(0x8a8474));
    padL.position.set(-1.05, 1.85, 0);
    const padR = padL.clone(); padR.position.x = 1.05;
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xffaa33, emissive: 0xaa6600 }));
    eye.position.set(0, 1.45, 1.51);
    grp.add(b, h, armL, armR, fistL, fistR, padL, padR, eye);
    for (let i = 0; i < 3; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 5), mat(0x8a8474));
      spike.position.set(0, 1.95, -0.5 + i * 0.5);
      spike.rotation.x = -0.4;
      grp.add(spike);
    }
  }
  // 被弾フラッシュ用に素の発光色を覚える
  grp.traverse(o => {
    if (o.isMesh && o.material && o.material.emissive) o.material.userData.baseEmissive = o.material.emissive.getHex();
  });
  return grp;
}

const PARTICLE_MAX = 360;
export class Renderer3D {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 500);
    this.hemi = new THREE.HemisphereLight(0xcfe4ff, 0x33261e, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d9, 1.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -34; this.sun.shadow.camera.right = 34;
    this.sun.shadow.camera.top = 34; this.sun.shadow.camera.bottom = -34;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.playerMeshes = new Map();
    this.enemyMeshes = new Map();
    this.projMeshes = new Map();
    this.teleMeshes = [];
    this.baseMeshes = [];
    this.shake = 0;
    this.time = 0;
    this.camTarget = new THREE.Vector3();
    // パーティクル（火花・破片・回復の光）: 1つのPointsにプールする
    this.pGeo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(PARTICLE_MAX * 3);
    this.pCol = new Float32Array(PARTICLE_MAX * 3);
    this.parts = [];
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.points = new THREE.Points(this.pGeo, new THREE.PointsMaterial({ size: 0.34, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    this.points.frustumCulled = false;
    this.prevEnemyHp = new Map();
    this.prevPlayerHp = new Map();
    this.resize();
  }
  resize() {
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  spawnBurst(x, y, z, hex, n, speed = 5, up = 3.5, life = 0.55) {
    const col = new THREE.Color(hex);
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= PARTICLE_MAX) this.parts.shift();
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.75);
      this.parts.push({
        x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * (0.4 + Math.random() * 0.9),
        life: life * (0.6 + Math.random() * 0.7), maxLife: life,
        r: col.r, g: col.g, b: col.b,
      });
    }
  }
  stepParticles(dt) {
    for (const p of this.parts) {
      p.life -= dt;
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.06) { p.y = 0.06; p.vy = 0; }
    }
    this.parts = this.parts.filter(p => p.life > 0);
    for (let i = 0; i < PARTICLE_MAX; i++) {
      const p = this.parts[i];
      if (p) {
        this.pPos[i * 3] = p.x; this.pPos[i * 3 + 1] = p.y; this.pPos[i * 3 + 2] = p.z;
        const fade = Math.max(0, p.life / p.maxLife);
        this.pCol[i * 3] = p.r * fade; this.pCol[i * 3 + 1] = p.g * fade; this.pCol[i * 3 + 2] = p.b * fade;
      } else {
        this.pPos[i * 3 + 1] = -10;
      }
    }
    this.pGeo.attributes.position.needsUpdate = true;
    this.pGeo.attributes.color.needsUpdate = true;
  }
  buildField(field) {
    while (this.scene.children.length > 3) this.scene.remove(this.scene.children[3]);
    this.scene.add(this.points);
    this.playerMeshes.clear(); this.enemyMeshes.clear(); this.projMeshes.clear();
    this.prevEnemyHp.clear(); this.prevPlayerHp.clear(); this.parts = [];
    this.baseMeshes = []; this.teleMeshes = [];
    const pal = field.palette;
    this.scene.background = new THREE.Color(pal.sky);
    this.scene.fog = new THREE.Fog(pal.fog, 70, 170);
    this.hemi.color.setHex(0xcfe4ff).lerp(new THREE.Color(pal.accent), 0.25);
    this.hemi.groundColor.setHex(pal.ground2);
    this.sun.color.setHex(0xfff2d9).lerp(new THREE.Color(pal.accent), 0.18);
    const rnd = rngFrom(field.seed);
    // 星空
    {
      const n = 420, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, el = 0.25 + rnd() * 1.2, r = 320;
        pos[i * 3] = Math.cos(a) * Math.cos(el) * r;
        pos[i * 3 + 1] = Math.sin(el) * r;
        pos[i * 3 + 2] = Math.sin(a) * Math.cos(el) * r;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfeaff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
      this.scene.add(stars);
      this.starField = stars;
    }
    // 地面（模様はキャンバステクスチャ）
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const g = cv.getContext('2d');
    const c1 = '#' + pal.ground.toString(16).padStart(6, '0');
    const c2 = '#' + pal.ground2.toString(16).padStart(6, '0');
    g.fillStyle = c1; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26; i++) { // 大きな色ムラ
      g.globalAlpha = 0.10 + rnd() * 0.12;
      g.fillStyle = rnd() < 0.5 ? c2 : c1;
      g.beginPath(); g.ellipse(rnd() * 512, rnd() * 512, 30 + rnd() * 80, 20 + rnd() * 55, rnd() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 4200; i++) {
      g.fillStyle = rnd() < 0.5 ? c2 : c1;
      g.globalAlpha = 0.2 + rnd() * 0.45;
      g.fillRect(rnd() * 512, rnd() * 512, 1.5 + rnd() * 4.5, 1.5 + rnd() * 4.5);
    }
    g.globalAlpha = 0.45; g.strokeStyle = c2; g.lineWidth = 1.2;
    for (let i = 0; i < 34; i++) {
      g.beginPath();
      let x = rnd() * 512, y = rnd() * 512;
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 70; y += (rnd() - 0.5) * 70; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(96, 48),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    // クレーター（窪みの円＋縁）
    const craterMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false });
    const rimMat = new THREE.MeshStandardMaterial({ color: pal.rock, roughness: 1 });
    for (let i = 0; i < 11; i++) {
      const a = rnd() * Math.PI * 2, d = 14 + rnd() * 72;
      const x = Math.cos(a) * d, z = Math.sin(a) * d, r = 2.4 + rnd() * 3.6;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 20), craterMat);
      disc.rotation.x = -Math.PI / 2; disc.position.set(x, 0.02, z);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.22, 5, 20), rimMat);
      rim.rotation.x = Math.PI / 2; rim.position.set(x, 0.05, z); rim.scale.z = 0.4;
      this.scene.add(disc, rim);
    }
    // 障害物
    const rockMat = std(pal.rock, { roughness: 0.9, metalness: 0.05 });
    const accentMat = std(pal.accent, { roughness: 0.25, metalness: 0.2, emissive: pal.accent, emissiveIntensity: 0.18 });
    for (const o of field.obstacles) {
      let m;
      if (o.kind === 'crystal') {
        m = new THREE.Mesh(new THREE.OctahedronGeometry(o.r * 1.15, 0), accentMat);
        m.position.set(o.x, o.r * 0.85, o.z);
        m.scale.y = 1.7;
      } else if (o.kind === 'rock') {
        m = new THREE.Mesh(new THREE.DodecahedronGeometry(o.r, 0), rockMat);
        m.position.set(o.x, o.r * 0.5, o.z);
      } else {
        m = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.7, o.r, o.h, 6), rockMat);
        m.position.set(o.x, o.h / 2, o.z);
      }
      m.rotation.y = o.rot;
      m.castShadow = true; m.receiveShadow = true;
      this.scene.add(m);
      if (o.kind === 'crystal') { // 足元に小結晶
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(o.r * 0.45, 0), accentMat);
        s.position.set(o.x + o.r * 0.9, o.r * 0.3, o.z + o.r * 0.4);
        s.scale.y = 1.5;
        this.scene.add(s);
      }
    }
    // 散らばる小物（結晶片・残骸・小岩）
    const debrisMat = std(0x3c4148, { roughness: 0.7, metalness: 0.5 });
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2, d = 8 + rnd() * 82;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const kind = rnd();
      let m;
      if (kind < 0.36) {
        m = new THREE.Mesh(new THREE.OctahedronGeometry(0.28 + rnd() * 0.4, 0), accentMat);
        m.position.set(x, 0.3, z); m.scale.y = 1.6;
      } else if (kind < 0.68) {
        m = new THREE.Mesh(new THREE.BoxGeometry(0.5 + rnd() * 0.8, 0.3 + rnd() * 0.4, 0.5 + rnd() * 0.7), debrisMat);
        m.position.set(x, 0.22, z);
      } else {
        m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + rnd() * 0.45, 0), rockMat);
        m.position.set(x, 0.22, z);
      }
      m.rotation.y = rnd() * Math.PI;
      m.castShadow = true;
      this.scene.add(m);
    }
    // ハザード
    const hzMat = new THREE.MeshBasicMaterial({ color: pal.hazard, transparent: true, opacity: 0.45 });
    for (const h of field.hazards) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(h.r, 24), hzMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(h.x, 0.03, h.z);
      this.scene.add(m);
    }
    // 拠点（リング＋ポール＋小物で前哨基地らしく）
    for (const b of field.bases) {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(4.4, 5, 32),
        new THREE.MeshBasicMaterial({ color: 0xffcf5e, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5, 6), std(0xcccccc));
      pole.position.y = 2.5;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8),
        std(0xffcf5e, { emissive: 0xcc9900 }));
      lamp.position.y = 5.1;
      grp.add(ring, pole, lamp);
      const crateMat = std(0x5a6068, { roughness: 0.7, metalness: 0.4 });
      for (const [cx, cz, s] of [[-3.1, 1.8, 0.9], [-2.5, 2.6, 0.62], [3.2, -1.6, 0.8]]) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
        crate.position.set(cx, s / 2, cz);
        crate.castShadow = true;
        grp.add(crate);
      }
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        std(0x8fa3b5, { roughness: 0.35, metalness: 0.5 }));
      dome.position.set(2.6, 0, 2.2);
      dome.castShadow = true;
      grp.add(dome);
      grp.position.set(b.x, 0, b.z);
      this.scene.add(grp);
      this.baseMeshes.push({ grp, ring, lamp });
    }
    // 安全圏リング
    this.safeRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.0, 64),
      new THREE.MeshBasicMaterial({ color: 0x6ee7ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    this.safeRing.rotation.x = -Math.PI / 2;
    this.safeRing.position.y = 0.06;
    this.scene.add(this.safeRing);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 14, 48, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x6ee7ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    wall.position.y = 7;
    this.safeWall = wall;
    this.scene.add(wall);
  }
  addShake() { this.shake = 0.35; }
  sync(state, dt) {
    this.time += dt;
    // プレイヤー
    const seenP = new Set();
    for (const p of state.players) {
      seenP.add(p.id);
      let m = this.playerMeshes.get(p.id);
      if (!m) { m = makePlayerMesh(p.colorIdx); this.scene.add(m); this.playerMeshes.set(p.id, m); }
      const prevHp = this.prevPlayerHp.get(p.id);
      if (prevHp !== undefined && p.state === 'alive') {
        if (p.hp > prevHp + 5) this.spawnBurst(p.x, 1.2, p.z, 0x69f0ae, 12, 2.5, 4, 0.6);
        else if (p.hp < prevHp - 0.5) this.spawnBurst(p.x, 1.1, p.z, 0xff6b5e, 7, 3.5, 2.5, 0.4);
      }
      this.prevPlayerHp.set(p.id, p.hp);
      m.position.set(p.x, 0, p.z);
      m.rotation.set(0, 0, 0);
      if (p.state === 'down') { m.rotation.x = -Math.PI / 2; m.position.y = 0.35; }
      else if (p.state === 'out') { m.visible = false; continue; }
      else m.position.y = 0;
      m.visible = true;
      m.rotation.y = p.facing;
      if (p.state === 'down') m.rotation.set(-Math.PI / 2, 0, 0);
      const arm = m.userData.arm;
      if (p.atkAnim > 0) {
        const k = 1 - p.atkAnim / 0.32;
        arm.rotation.x = -Math.sin(k * Math.PI) * (p.atkKind === 'heavy' ? 1.9 : 1.3);
      } else arm.rotation.x = 0;
      const slash = m.userData.slash;
      if (slash) {
        if (p.atkAnim > 0) {
          const k = 1 - p.atkAnim / 0.32;
          slash.material.opacity = 0.5 * Math.sin(k * Math.PI);
          slash.rotation.z = -k * 1.6 + 0.6;
          slash.scale.setScalar(p.atkKind === 'heavy' ? 1.25 : 1);
        } else slash.material.opacity = 0;
      }
    }
    for (const [id, m] of this.playerMeshes) if (!seenP.has(id)) { this.scene.remove(m); this.playerMeshes.delete(id); this.prevPlayerHp.delete(id); }
    // 敵
    const seenE = new Set();
    for (const e of state.enemies) {
      seenE.add(e.id);
      let rec = this.enemyMeshes.get(e.id);
      if (!rec) {
        const mesh = makeEnemyMesh(e);
        const bar = hpSprite();
        bar.position.y = e.bossKind ? 5.4 : 2.4;
        mesh.add(bar);
        this.scene.add(mesh);
        rec = { mesh, bar };
        this.enemyMeshes.set(e.id, rec);
      }
      const prevHp = this.prevEnemyHp.get(e.id);
      if (prevHp !== undefined && e.hp < prevHp) {
        this.spawnBurst(e.x, 1.2, e.z, 0xffb35e, e.bossKind ? 14 : 8, 4.5, 3, 0.45);
      }
      this.prevEnemyHp.set(e.id, e.hp);
      rec.mesh.position.set(e.x, 0, e.z);
      rec.mesh.rotation.y = e.facing;
      if (rec.mesh.userData.spin) rec.mesh.userData.spin.rotation.z += dt * 2;
      if (rec.mesh.userData.spin2) rec.mesh.userData.spin2.rotation.y += dt * 1.1;
      drawHp(rec.bar, e.hp / e.maxHp);
      // 被弾フラッシュ
      const flashOn = !!e.flash;
      if (rec.flashOn !== flashOn) {
        rec.flashOn = flashOn;
        rec.mesh.traverse(o => {
          if (o.isMesh && o.material && o.material.emissive) {
            o.material.emissive.setHex(flashOn ? 0xb03024 : (o.material.userData.baseEmissive ?? 0x000000));
          }
        });
      }
      rec.mesh.scale.setScalar(e.state === 'windup' ? 1.06 : 1);
    }
    for (const [id, rec] of this.enemyMeshes) if (!seenE.has(id)) {
      const e = { x: rec.mesh.position.x, z: rec.mesh.position.z };
      this.spawnBurst(e.x, 1.3, e.z, 0xffcf5e, 20, 6, 4.5, 0.7);
      this.scene.remove(rec.mesh); this.enemyMeshes.delete(id); this.prevEnemyHp.delete(id);
    }
    // 弾
    const seenPr = new Set();
    for (const pr of state.projectiles) {
      seenPr.add(pr.id);
      let m = this.projMeshes.get(pr.id);
      if (!m) {
        m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0xff7744 }));
        this.scene.add(m);
        this.projMeshes.set(pr.id, m);
      }
      m.position.set(pr.x, 1.1, pr.z);
    }
    for (const [id, m] of this.projMeshes) if (!seenPr.has(id)) { this.scene.remove(m); this.projMeshes.delete(id); }
    // テレグラフ（点滅させる）
    for (const m of this.teleMeshes) this.scene.remove(m);
    this.teleMeshes = [];
    const teleOpacity = 0.26 + 0.14 * (0.5 + 0.5 * Math.sin(this.time * 9));
    for (const t of state.telegraphs || []) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(t.r, 28),
        new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: teleOpacity, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(t.x, 0.08, t.z);
      this.scene.add(m);
      this.teleMeshes.push(m);
    }
    // 拠点
    state.bases.forEach((b, i) => {
      const rec = this.baseMeshes[i];
      if (!rec) return;
      const col = b.captured ? 0x69f0ae : 0xffcf5e;
      rec.ring.material.color.setHex(col);
      rec.lamp.material.color.setHex(col);
      rec.lamp.material.emissive.setHex(b.captured ? 0x1d7a4c : 0xcc9900);
    });
    // 安全圏
    if (this.safeRing) {
      this.safeRing.scale.setScalar(state.radius);
      this.safeWall.scale.set(state.radius, 1, state.radius);
    }
    this.stepParticles(dt);
    if (this.starField) this.starField.rotation.y += dt * 0.004;
  }
  render(focusX, focusZ, dt) {
    this.shake = Math.max(0, this.shake - dt);
    const shX = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const shZ = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    this.camTarget.x += (focusX - this.camTarget.x) * Math.min(1, dt * 6);
    this.camTarget.z += (focusZ - this.camTarget.z) * Math.min(1, dt * 6);
    const cx = this.camTarget.x + shX, cz = this.camTarget.z + shZ;
    this.camera.position.set(cx, 35, cz + 23.5);
    this.camera.lookAt(cx, 0, cz + 2);
    this.sun.position.set(cx + 18, 30, cz + 10);
    this.sun.target.position.set(cx, 0, cz);
    this.renderer.render(this.scene, this.camera);
  }
}

// ロビーの惑星プレビュー（小さな回転球）
export function createPreview(canvas, field) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setSize(canvas.clientWidth || 260, canvas.clientHeight || 190, false);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, (canvas.clientWidth || 260) / (canvas.clientHeight || 190), 0.1, 100);
  cam.position.set(0, 1.2, 6.4);
  cam.lookAt(0, 0, 0);
  const pal = field.palette;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#' + pal.ground.toString(16).padStart(6, '0');
  g.fillRect(0, 0, 256, 128);
  let s = field.seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  g.fillStyle = '#' + pal.ground2.toString(16).padStart(6, '0');
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    g.ellipse(rnd() * 256, rnd() * 128, 8 + rnd() * 26, 4 + rnd() * 10, rnd() * 3, 0, 7);
    g.fill();
  }
  g.fillStyle = '#' + pal.accent.toString(16).padStart(6, '0');
  for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(rnd() * 256, rnd() * 128, 2 + rnd() * 4, 0, 7); g.fill(); }
  const tex = new THREE.CanvasTexture(cv);
  const planet = new THREE.Mesh(new THREE.SphereGeometry(2, 24, 18),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  scene.add(planet);
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x33261e, 1.1));
  const sun = new THREE.DirectionalLight(0xfff2d9, 1.8);
  sun.position.set(4, 3, 5);
  scene.add(sun);
  let raf = 0;
  const loop = () => { planet.rotation.y += 0.005; r.render(scene, cam); raf = requestAnimationFrame(loop); };
  loop();
  return { stop() { cancelAnimationFrame(raf); r.dispose(); } };
}
