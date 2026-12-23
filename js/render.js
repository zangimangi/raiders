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

function makePlayerMesh(colorIdx) {
  const grp = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: SUIT_COLORS[colorIdx % 3], roughness: 0.6, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x333a42, roughness: 0.5, metalness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 8), suit);
  body.position.y = 0.85; body.castShadow = true;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xffc46b, roughness: 0.15, metalness: 0.6, emissive: 0x442d00 }));
  helmet.position.y = 1.55; helmet.castShadow = true;
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.25), dark);
  pack.position.set(0, 0.95, -0.38);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.45, 0.2), dark);
  legL.position.set(-0.2, 0.22, 0);
  const legR = legL.clone(); legR.position.x = 0.2;
  // レンチを持つ腕（スイング用ピボット）
  const arm = new THREE.Group();
  arm.position.set(0.5, 1.15, 0.1);
  const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.55), suit);
  armMesh.position.z = 0.25;
  const wrench = new THREE.Group();
  wrench.position.z = 0.55;
  const wHandle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xb9c2cc, roughness: 0.3, metalness: 0.8 }));
  wHandle.position.z = 0.25;
  const wHead = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 6, 10, 4.2),
    new THREE.MeshStandardMaterial({ color: 0xd7dee6, roughness: 0.25, metalness: 0.85 }));
  wHead.position.z = 0.58; wHead.rotation.x = Math.PI / 2;
  wrench.add(wHandle, wHead);
  arm.add(armMesh, wrench);
  grp.add(body, helmet, pack, legL, legR, arm);
  grp.userData.arm = arm;
  grp.scale.setScalar(1.15);
  return grp;
}

function makeEnemyMesh(e) {
  const grp = new THREE.Group();
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.35 });
  if (e.type === 'A') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 1.3), mat(0x707a68));
    b.position.y = 0.5; b.castShadow = true;
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.5), mat(0x59614f));
    h.position.set(0, 0.65, 0.8);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xff4444, emissive: 0xaa0000 }));
    eye.position.set(0, 0.7, 1.06);
    grp.add(b, h, eye);
  } else if (e.type === 'C') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 1.1, 7), mat(0x5d6d8a));
    b.position.y = 0.75; b.castShadow = true;
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.1), mat(0x2e3644));
    gun.position.set(0, 1.05, 0.6);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5), mat(0x2e3644));
    ant.position.set(0.25, 1.7, -0.2);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0x66ccff, emissive: 0x2266aa }));
    eye.position.set(0, 1.15, 0.42);
    grp.add(b, gun, ant, eye);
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
  } else if (e.bossId === 'final2') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0),
      new THREE.MeshStandardMaterial({ color: 0x3a6bd8, roughness: 0.25, metalness: 0.5, emissive: 0x0a2a66 }));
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
    grp.userData.spin = ring;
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
    grp.userData.spin = drill;
  } else if (e.bossKind === 'final') {
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 0),
      new THREE.MeshStandardMaterial({ color: 0x7040a0, roughness: 0.3, metalness: 0.5, emissive: 0x2a0a44 }));
    core.position.y = 2.2; core.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.22, 8, 24), mat(0xb9c2cc));
    ring.rotation.x = Math.PI / 2.4; ring.position.y = 2.2;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 0.8, 8), mat(0x3a3049));
    base.position.y = 0.4;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xff2266, emissive: 0xaa0044 }));
    eye.position.set(0, 2.2, 1.55);
    grp.add(core, ring, base, eye);
    grp.userData.spin = ring;
  } else { // B 大型
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 1.9), mat(0x74705f));
    b.position.y = 1.0; b.castShadow = true;
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.8), mat(0x5c584a));
    h.position.set(0, 1.35, 1.1);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.3, 0.4), mat(0x5c584a));
    armL.position.set(-1.1, 0.9, 0.3);
    const armR = armL.clone(); armR.position.x = 1.1;
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xffaa33, emissive: 0xaa6600 }));
    eye.position.set(0, 1.45, 1.51);
    grp.add(b, h, armL, armR, eye);
  }
  return grp;
}

export class Renderer3D {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
    this.hemi = new THREE.HemisphereLight(0xcfe4ff, 0x33261e, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d9, 1.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -30; this.sun.shadow.camera.right = 30;
    this.sun.shadow.camera.top = 30; this.sun.shadow.camera.bottom = -30;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.playerMeshes = new Map();
    this.enemyMeshes = new Map();
    this.projMeshes = new Map();
    this.teleMeshes = [];
    this.baseMeshes = [];
    this.shake = 0;
    this.camTarget = new THREE.Vector3();
    this.resize();
  }
  resize() {
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  buildField(field) {
    // 既存を破棄
    while (this.scene.children.length > 3) this.scene.remove(this.scene.children[3]);
    this.playerMeshes.clear(); this.enemyMeshes.clear(); this.projMeshes.clear();
    this.baseMeshes = []; this.teleMeshes = [];
    const pal = field.palette;
    this.scene.background = new THREE.Color(pal.sky);
    this.scene.fog = new THREE.Fog(pal.fog, 70, 160);
    // 地面（模様はキャンバステクスチャ）
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const g = cv.getContext('2d');
    const c1 = '#' + pal.ground.toString(16).padStart(6, '0');
    const c2 = '#' + pal.ground2.toString(16).padStart(6, '0');
    g.fillStyle = c1; g.fillRect(0, 0, 512, 512);
    const rndSeed = field.seed;
    let s = rndSeed;
    const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rnd() < 0.5 ? c2 : c1;
      g.globalAlpha = 0.25 + rnd() * 0.4;
      g.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 5, 2 + rnd() * 5);
    }
    g.globalAlpha = 0.5; g.strokeStyle = c2;
    for (let i = 0; i < 26; i++) {
      g.beginPath();
      let x = rnd() * 512, y = rnd() * 512;
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 60; g.lineTo(x, y); }
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(96, 48),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    // 障害物
    const rockMat = new THREE.MeshStandardMaterial({ color: pal.rock, roughness: 0.9 });
    for (const o of field.obstacles) {
      let m;
      if (o.kind === 'rock') m = new THREE.Mesh(new THREE.DodecahedronGeometry(o.r, 0), rockMat);
      else m = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.7, o.r, o.h, 6), rockMat);
      m.position.set(o.x, o.kind === 'rock' ? o.r * 0.5 : o.h / 2, o.z);
      m.rotation.y = o.rot;
      m.castShadow = true; m.receiveShadow = true;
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
    // 拠点
    for (const b of field.bases) {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(4.4, 5, 32),
        new THREE.MeshBasicMaterial({ color: 0xffcf5e, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5, 6),
        new THREE.MeshStandardMaterial({ color: 0xcccccc }));
      pole.position.y = 2.5;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xffcf5e, emissive: 0xcc9900 }));
      lamp.position.y = 5.1;
      grp.add(ring, pole, lamp);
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
    // プレイヤー
    const seenP = new Set();
    for (const p of state.players) {
      seenP.add(p.id);
      let m = this.playerMeshes.get(p.id);
      if (!m) { m = makePlayerMesh(p.colorIdx); this.scene.add(m); this.playerMeshes.set(p.id, m); }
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
    }
    for (const [id, m] of this.playerMeshes) if (!seenP.has(id)) { this.scene.remove(m); this.playerMeshes.delete(id); }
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
      rec.mesh.position.set(e.x, 0, e.z);
      rec.mesh.rotation.y = e.facing;
      if (rec.mesh.userData.spin) rec.mesh.userData.spin.rotation.z += dt * 2;
      drawHp(rec.bar, e.hp / e.maxHp);
      const flash = e.flash || e.state === 'windup';
      rec.mesh.traverse(o => {
        if (o.isMesh && o.material && o.material.emissive && o.geometry.type !== 'SphereGeometry') {
          // 被弾フラッシュは簡易的にスケールで表現（素材共有を避ける）
        }
      });
      rec.mesh.scale.setScalar(flash && e.state === 'windup' ? 1.06 : 1);
    }
    for (const [id, rec] of this.enemyMeshes) if (!seenE.has(id)) { this.scene.remove(rec.mesh); this.enemyMeshes.delete(id); }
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
    // テレグラフ
    for (const m of this.teleMeshes) this.scene.remove(m);
    this.teleMeshes = [];
    for (const t of state.telegraphs || []) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(t.r, 28),
        new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.35, depthWrite: false }));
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
