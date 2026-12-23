// 権威シミュレーション（ホスト／ソロ共通）。描画と通信には依存しない純粋ロジック。
// ホストがシードを配り、全クライアントが同じ手順で同じフィールドを生成する。

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const FIELD_R = 92;          // フィールド半径
export const MID_TIME = 240;         // 中ボス出現 4:00
export const FINAL_TIME = 540;       // 最終ボス出現 9:00
export const SHRINK_TIME = 25;       // 縮小にかかる秒数
export const RADIUS_0 = 90, RADIUS_1 = 46, RADIUS_2 = 24;

const PALETTES = [
  { name: '錆びた赤土の惑星', ground: 0x8a4a34, ground2: 0x74402e, rock: 0x6b5a52, accent: 0xd9825f, hazard: 0xff5a2a, sky: 0x1a0f14, fog: 0x2a1a16 },
  { name: '氷結した青の惑星', ground: 0x5f7d95, ground2: 0x4d687f, rock: 0x8fa8ba, accent: 0x9fd4e8, hazard: 0x39c2d7, sky: 0x0a121e, fog: 0x16222e },
  { name: '硫黄の黄の惑星', ground: 0x8f8348, ground2: 0x776e3c, rock: 0x6e6242, accent: 0xe3cf6b, hazard: 0xffb52e, sky: 0x17150a, fog: 0x2a2716 },
  { name: '紫電の惑星', ground: 0x5d5470, ground2: 0x4b435c, rock: 0x776f8f, accent: 0xb49ae0, hazard: 0xd76bff, sky: 0x100e1c, fog: 0x1f1a30 },
];

// ボスペア（MVP 2組）。ペアはシードから決まり、惑星パレットもペアに連動する
export const BOSS_PAIRS = [
  { mid: { id: 'mid1', name: '採掘機甲ドリルホーン' }, final: { id: 'final1', name: '防衛核センチネル・コア' }, palettes: [0, 2] },
  { mid: { id: 'mid2', name: '凍結重機フロストドーザー' }, final: { id: 'final2', name: '磁嵐核ストーム・コア' }, palettes: [1, 3] },
];
export function pairIndexForSeed(seed) {
  const rnd = mulberry32((seed ^ 0x85ebca6b) >>> 0);
  return (rnd() * BOSS_PAIRS.length) | 0;
}

export function genField(seed) {
  const rnd = mulberry32(seed);
  const pairIdx = pairIndexForSeed(seed);
  const pair = BOSS_PAIRS[pairIdx];
  const palette = PALETTES[pair.palettes[(rnd() * pair.palettes.length) | 0]];
  const obstacles = [];
  let guard = 0;
  while (obstacles.length < 42 && guard++ < 400) {
    const a = rnd() * Math.PI * 2, d = 12 + rnd() * 76;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (obstacles.some(o => Math.hypot(o.x - x, o.z - z) < 7)) continue;
    const kr = rnd(); obstacles.push({ x, z, r: 1 + rnd() * 1.8, h: 1.5 + rnd() * 4, kind: kr < 0.28 ? 'crystal' : kr < 0.64 ? 'rock' : 'pillar', rot: rnd() * Math.PI });
  }
  const hazards = [];
  guard = 0;
  while (hazards.length < 6 && guard++ < 200) {
    const a = rnd() * Math.PI * 2, d = 18 + rnd() * 62;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 5)) continue;
    hazards.push({ x, z, r: 3.5 + rnd() * 2.5 });
  }
  // 拠点5つ（標準形。報酬は拠点5＋中ボス1＝6回）
  const bases = [];
  const startAngle = rnd() * Math.PI * 2;
  for (let i = 0; i < 5; i++) {
    const a = startAngle + (i / 5) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const d = 32 + rnd() * 24;
    bases.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, captured: false });
  }
  return { seed, palette, obstacles, hazards, bases, pairIdx };
}

export const REWARDS = [
  { id: 'light', name: '軽攻撃強化', desc: '軽攻撃ダメージ +15%' },
  { id: 'heavy', name: '強攻撃強化', desc: '強攻撃ダメージ +25%' },
  { id: 'speed', name: '攻撃速度強化', desc: '攻撃速度 +12%' },
  { id: 'hp', name: '装甲増設', desc: '最大HP +25' },
  { id: 'stam', name: 'タンク増設', desc: '最大スタミナ +20' },
  { id: 'regen', name: '冷却効率化', desc: 'スタミナ回復 +25%' },
  { id: 'dodge', name: '回避ブースター', desc: '回避のスタミナ消費 -20%' },
  { id: 'healAmt', name: '修理キット改良', desc: '回復量 +15' },
  { id: 'healCnt', name: '修理キット追加', desc: '回復回数 +1' },
  { id: 'discharge', name: '放電コイル', desc: '強攻撃の命中時に周囲へ10ダメージ' },
  { id: 'revive', name: '蘇生アシスト', desc: '復活ゲージの回復量 +50%' },
  { id: 'move', name: '脚部モーター強化', desc: '移動速度 +10%' },
];

export function computeStats(up) {
  const c = id => up.filter(u => u === id).length;
  return {
    lightDmg: 12 * Math.pow(1.15, c('light')),
    heavyDmg: 28 * Math.pow(1.25, c('heavy')),
    atkMul: Math.pow(0.88, c('speed')), // 間隔の倍率（小さいほど速い）
    maxHp: 100 + 25 * c('hp'),
    maxStam: 100 + 20 * c('stam'),
    regenMul: Math.pow(1.25, c('regen')),
    dodgeCost: 25 * Math.pow(0.8, c('dodge')),
    healAmount: 40 + 15 * c('healAmt'),
    healMax: 3 + c('healCnt'),
    discharge: c('discharge') > 0,
    reviveMul: Math.pow(1.5, c('revive')),
    speedMul: Math.pow(1.1, c('move')),
  };
}

const MID_HP = { 1: 1400, 2: 2400, 3: 3100 };
const FINAL_HP = { 1: 2400, 2: 4200, 3: 5300 };
export const MID_BOSS = BOSS_PAIRS[0].mid;
export const FINAL_BOSS = BOSS_PAIRS[0].final;

const ENEMY_DEFS = {
  A: { hp: 36, speed: 3.6, dmg: 10, range: 1.9, windup: 0.5, cool: 1.1, radius: 0.7 },
  B: { hp: 96, speed: 2.4, dmg: 20, range: 2.3, windup: 0.8, cool: 1.6, radius: 1.2 },
  C: { hp: 30, speed: 3.2, dmg: 8, range: 16, windup: 0.4, cool: 2.4, radius: 0.7 },
};

let nextId = 1;

export class Sim {
  // players: [{id, name, colorIdx}]
  constructor(seed, playerInfos, onEvent) {
    this.field = genField(seed);
    this.pair = BOSS_PAIRS[this.field.pairIdx];
    this.midBoss = this.pair.mid;
    this.finalBoss = this.pair.final;
    this.onEvent = onEvent || (() => {});
    this.clock = 0;
    this.phaseId = 0; // 0:探索1 / 1:中ボス以降 / 2:最終ボス以降
    this.over = false;
    this.result = null; // {clear, time}
    this.radius = RADIUS_0;
    this.shrinkFrom = RADIUS_0; this.shrinkTo = RADIUS_0; this.shrinkT = SHRINK_TIME;
    this.midSpawned = false; this.finalSpawned = false;
    this.midDead = false; this.finalDead = false;
    this.bossRevealDone = false;
    this.players = new Map();
    playerInfos.forEach((info, i) => {
      const a = (i / Math.max(1, playerInfos.length)) * Math.PI * 2;
      this.players.set(info.id, {
        id: info.id, name: info.name, colorIdx: i,
        x: Math.cos(a) * 3, z: Math.sin(a) * 3, facing: 0,
        hp: 100, stam: 100, stamDelay: 0,
        state: 'alive', // alive | down | out
        downCount: 0, gauge: 0, gaugeMax: 0, downTimer: 0, outPhase: -1,
        upgrades: [], stats: computeStats([]),
        atkCd: 0, atkAnim: 0, atkKind: '', dodgeT: 0, dodgeDx: 0, dodgeDz: 0,
        healCd: 0, healCharges: 3, lockId: 0,
        input: { mx: 0, mz: 0, light: false, heavy: false, dodge: false, heal: false, lock: false },
        prevInput: {},
        dotAcc: 0,
      });
    });
    this.enemies = new Map();
    this.projectiles = [];
    this.telegraphs = [];
    // 拠点の敵グループ（A×2, B×1, C×1 = 4体 × 5拠点 = 20体。同時に交戦する敵はアグロ範囲で制限される）
    this.field.bases.forEach((b, bi) => {
      const comp = ['A', 'A', 'B', 'C'];
      comp.forEach((type, k) => {
        const a = (k / comp.length) * Math.PI * 2 + bi;
        this.spawnEnemy(type, b.x + Math.cos(a) * 4, b.z + Math.sin(a) * 4, bi);
      });
    });
  }

  spawnEnemy(type, x, z, baseIdx = -1, bossKind = '') {
    const def = ENEMY_DEFS[type];
    const e = {
      id: nextId++, type, x, z, facing: 0,
      hp: def ? def.hp : 100, maxHp: def ? def.hp : 100,
      baseIdx, bossKind, bossId: '', bossName: '', state: 'idle', atkT: 0, cool: 0, patT: 0, patIdx: 0,
      chargeDx: 0, chargeDz: 0, chargeT: 0, flash: 0,
    };
    if (bossKind === 'mid') { e.hp = e.maxHp = MID_HP[Math.min(3, this.players.size)] || 1400; e.radius = 2.2; e.bossId = this.midBoss.id; e.bossName = this.midBoss.name; }
    if (bossKind === 'final') { e.hp = e.maxHp = FINAL_HP[Math.min(3, this.players.size)] || 2400; e.radius = 2.6; e.bossId = this.finalBoss.id; e.bossName = this.finalBoss.name; }
    if (def) e.radius = def.radius;
    this.enemies.set(e.id, e);
    return e;
  }

  setInput(pid, input) {
    const p = this.players.get(pid);
    if (p) p.input = input;
  }

  debugAdvance() {
    if (this.over) return;
    if (this.clock < MID_TIME) this.clock = MID_TIME;
    else if (this.clock < FINAL_TIME) this.clock = FINAL_TIME;
  }

  pickReward(pid, rewardId) {
    const p = this.players.get(pid);
    if (!p || !p.pendingOffer || !p.pendingOffer.includes(rewardId)) return;
    p.pendingOffer = null;
    p.upgrades.push(rewardId);
    const oldMaxHp = p.stats.maxHp;
    p.stats = computeStats(p.upgrades);
    if (p.stats.maxHp > oldMaxHp) p.hp += p.stats.maxHp - oldMaxHp;
    if (rewardId === 'healCnt') p.healCharges = Math.min(p.stats.healMax, p.healCharges + 1);
    this.onEvent(pid, { kind: 'picked', rewardId });
  }

  offerReward(pid) {
    const p = this.players.get(pid);
    if (!p || p.state !== 'alive') return;
    const rnd = mulberry32((Math.random() * 1e9) | 0);
    const pool = REWARDS.map(r => r.id);
    const opts = [];
    while (opts.length < 3) {
      const id = pool[(rnd() * pool.length) | 0];
      if (!opts.includes(id)) opts.push(id);
    }
    p.pendingOffer = opts;
    this.onEvent(pid, { kind: 'offer', options: opts });
  }

  alivePlayers() { return [...this.players.values()].filter(p => p.state === 'alive'); }

  step(rawDt) {
    if (this.over) return;
    const dt = Math.min(rawDt, 0.05);
    this.clock += dt;

    // フェーズ遷移
    if (!this.midSpawned && this.clock >= MID_TIME) {
      this.midSpawned = true; this.phaseId = 1;
      this.startShrink(RADIUS_1);
      const b = this.spawnEnemy('B', 0, -6, -1, 'mid');
      b.type = 'MID';
      this.onEvent('*', { kind: 'bossSpawn', boss: 'mid', name: this.midBoss.name });
      this.onEvent('*', { kind: 'reveal', name: this.finalBoss.name });
      this.reviveOutPlayers();
    }
    if (!this.finalSpawned && this.clock >= FINAL_TIME) {
      this.finalSpawned = true; this.phaseId = 2;
      this.startShrink(RADIUS_2);
      const b = this.spawnEnemy('B', 0, -6, -1, 'final');
      b.type = 'FINAL';
      this.onEvent('*', { kind: 'bossSpawn', boss: 'final', name: this.finalBoss.name });
      this.reviveOutPlayers();
    }
    // 縮小
    if (this.shrinkT < SHRINK_TIME) {
      this.shrinkT += dt;
      const k = Math.min(1, this.shrinkT / SHRINK_TIME);
      this.radius = this.shrinkFrom + (this.shrinkTo - this.shrinkFrom) * k;
    }

    for (const p of this.players.values()) this.stepPlayer(p, dt);
    for (const e of [...this.enemies.values()]) this.stepEnemy(e, dt);
    this.stepProjectiles(dt);
    this.telegraphs = this.telegraphs.filter(t => (t.t -= dt) > -0.001 ? true : (this.fireTelegraph(t), false));

    // 拠点制圧判定
    this.field.bases.forEach((b, bi) => {
      if (b.captured) return;
      const left = [...this.enemies.values()].some(e => e.baseIdx === bi);
      if (!left) {
        b.captured = true;
        this.onEvent('*', { kind: 'baseCaptured', baseIdx: bi });
        for (const p of this.alivePlayers()) this.offerReward(p.id);
      }
    });

    // 勝敗
    if (this.finalDead) {
      this.over = true;
      this.result = { clear: true, time: this.clock, finalBossId: this.finalBoss.id };
      this.onEvent('*', { kind: 'end', clear: true });
    } else if (this.alivePlayers().length === 0) {
      // 生存者が0＝誰も蘇生できないので即失敗（ダウン中の残り時間は待たない）
      this.over = true;
      this.result = { clear: false, time: this.clock };
      this.onEvent('*', { kind: 'end', clear: false });
    }
  }

  startShrink(to) {
    this.shrinkFrom = this.radius; this.shrinkTo = to; this.shrinkT = 0;
  }

  reviveOutPlayers() {
    for (const p of this.players.values()) {
      if (p.state === 'out' && !p.left) {
        p.state = 'alive';
        p.hp = p.stats.maxHp * 0.5;
        p.x = 0; p.z = 2;
        this.onEvent(p.id, { kind: 'revived' });
      }
    }
  }

  stepPlayer(p, dt) {
    const inp = p.input;
    const prev = p.prevInput;
    const edge = k => !!inp[k] && !prev[k];
    p.prevInput = { ...inp };

    if (p.state === 'down') {
      p.downTimer -= dt;
      if (p.downTimer <= 0) {
        p.state = 'out'; p.outPhase = this.phaseId;
        this.onEvent(p.id, { kind: 'out' });
        this.onEvent('*', { kind: 'playerOut', pid: p.id });
      }
      return;
    }
    if (p.state !== 'alive') return;

    // スタミナ回復
    p.stamDelay -= dt;
    if (p.stamDelay <= 0) p.stam = Math.min(p.stats.maxStam, p.stam + 30 * p.stats.regenMul * dt);
    p.atkCd -= dt; p.atkAnim -= dt; p.healCd -= dt;

    // ロックオン
    if (edge('lock')) {
      let best = null, bd = 18;
      for (const e of this.enemies.values()) {
        const d = Math.hypot(e.x - p.x, e.z - p.z);
        if (d < bd) { bd = d; best = e; }
      }
      p.lockId = best ? best.id : 0;
    }
    const lockTarget = this.enemies.get(p.lockId);
    if (lockTarget && Math.hypot(lockTarget.x - p.x, lockTarget.z - p.z) > 20) p.lockId = 0;

    // 移動
    let mx = inp.mx || 0, mz = inp.mz || 0;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const speed = 7 * p.stats.speedMul;
    if (p.dodgeT > 0) {
      p.dodgeT -= dt;
      p.x += p.dodgeDx * 20 * dt;
      p.z += p.dodgeDz * 20 * dt;
    } else if (p.atkAnim <= 0.18 && p.healCd <= 0.55) {
      p.x += mx * speed * dt;
      p.z += mz * speed * dt;
      if (ml > 0.1) p.facing = Math.atan2(mx, mz);
    }
    if (lockTarget) p.facing = Math.atan2(lockTarget.x - p.x, lockTarget.z - p.z);
    this.collide(p, 0.7);

    // 回避
    if (edge('dodge') && p.dodgeT <= 0 && p.stam >= p.stats.dodgeCost) {
      p.stam -= p.stats.dodgeCost; p.stamDelay = 0.8;
      p.dodgeT = 0.32;
      const dx = ml > 0.1 ? mx : Math.sin(p.facing), dz = ml > 0.1 ? mz : Math.cos(p.facing);
      p.dodgeDx = dx; p.dodgeDz = dz;
      this.onEvent(p.id, { kind: 'se', name: 'dodge' });
    }
    // 攻撃
    if (edge('light')) this.doAttack(p, 'light');
    if (edge('heavy')) this.doAttack(p, 'heavy');
    // 回復
    if (edge('heal') && p.healCd <= 0 && p.healCharges > 0 && p.hp < p.stats.maxHp) {
      p.healCharges--;
      p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.healAmount);
      p.healCd = 0.9;
      this.onEvent(p.id, { kind: 'se', name: 'heal' });
    }
    // 範囲外ダメージ
    const distC = Math.hypot(p.x, p.z);
    let dot = 0;
    if (distC > this.radius) dot += 5;
    for (const h of this.field.hazards) if (Math.hypot(h.x - p.x, h.z - p.z) < h.r) dot += 4;
    if (dot > 0) {
      p.dotAcc += dot * dt;
      if (p.dotAcc >= 1) { const d = Math.floor(p.dotAcc); p.dotAcc -= d; this.damagePlayer(p, d, true); }
    }
  }

  doAttack(p, kind) {
    const isLight = kind === 'light';
    const cost = isLight ? 12 : 28;
    const interval = (isLight ? 0.5 : 1.0) * p.stats.atkMul;
    if (p.atkCd > 0 || p.stam < cost || p.dodgeT > 0) return;
    p.stam -= cost; p.stamDelay = 0.8;
    p.atkCd = interval;
    p.atkAnim = Math.min(0.32, interval);
    p.atkKind = kind;
    this.onEvent(p.id, { kind: 'se', name: isLight ? 'swing' : 'swingHeavy' });
    const range = isLight ? 2.4 : 2.6;
    const dmg = isLight ? p.stats.lightDmg : p.stats.heavyDmg;
    let hitAny = false;
    // 敵への命中
    for (const e of [...this.enemies.values()]) {
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d > range + (e.radius || 0.7)) continue;
      const ang = Math.abs(angDiff(Math.atan2(e.x - p.x, e.z - p.z), p.facing));
      if (ang > 1.25 && e.id !== p.lockId) continue;
      this.damageEnemy(e, dmg, p);
      hitAny = true;
      if (!isLight && p.stats.discharge) {
        for (const e2 of [...this.enemies.values()]) {
          if (e2.id !== e.id && Math.hypot(e2.x - e.x, e2.z - e.z) < 3) this.damageEnemy(e2, 10, p);
        }
      }
    }
    // ダウン中の味方への命中＝蘇生
    for (const ally of this.players.values()) {
      if (ally.state !== 'down' || ally.id === p.id) continue;
      const d = Math.hypot(ally.x - p.x, ally.z - p.z);
      if (d > range + 0.7) continue;
      ally.gauge += (isLight ? 10 : 25) * p.stats.reviveMul;
      hitAny = true;
      if (ally.gauge >= ally.gaugeMax) {
        ally.state = 'alive';
        ally.hp = ally.stats.maxHp * 0.5;
        ally.gauge = 0;
        this.onEvent('*', { kind: 'allyRevived', pid: ally.id });
        this.onEvent(ally.id, { kind: 'se', name: 'heal' });
      }
    }
    if (hitAny) this.onEvent(p.id, { kind: 'se', name: 'hit' });
  }

  damageEnemy(e, dmg, fromPlayer) {
    e.hp -= dmg;
    e.flash = 0.1;
    if (e.hp <= 0 && this.enemies.has(e.id)) {
      this.enemies.delete(e.id);
      this.onEvent('*', { kind: 'enemyDown', x: e.x, z: e.z, bossKind: e.bossKind });
      if (e.bossKind === 'mid') {
        this.midDead = true;
        for (const p of this.players.values()) if (p.state === 'alive') p.healCharges = p.stats.healMax;
        for (const p of this.alivePlayers()) this.offerReward(p.id);
      }
      if (e.bossKind === 'final') this.finalDead = true;
    }
  }

  damagePlayer(p, dmg, ignoreDodge = false) {
    if (p.state !== 'alive') return;
    if (!ignoreDodge && p.dodgeT > 0.02) return; // 回避の無敵
    p.hp -= dmg;
    this.onEvent(p.id, { kind: 'se', name: 'hurt' });
    if (p.hp <= 0) {
      p.hp = 0;
      if (this.players.size <= 1) {
        // ソロはダウン＝即失敗扱い（stateはdownのまま全員ダウン判定で終了）
        p.state = 'down'; p.downCount++; p.gaugeMax = 50; p.gauge = 0; p.downTimer = 0.001;
      } else {
        p.state = 'down';
        p.downCount++;
        p.gaugeMax = p.downCount <= 1 ? 50 : p.downCount === 2 ? 90 : 140;
        p.gauge = 0;
        p.downTimer = 45;
        this.onEvent('*', { kind: 'playerDown', pid: p.id });
      }
    }
  }

  stepEnemy(e, dt) {
    e.flash -= dt; e.cool -= dt;
    const def = ENEMY_DEFS[e.type] || ENEMY_DEFS.B;
    const isBoss = !!e.bossKind;
    const speed = isBoss ? (e.bossKind === 'mid' ? 3.0 : 2.7) : def.speed;
    // 最寄りの生存プレイヤー
    let target = null, td = Infinity;
    for (const p of this.players.values()) {
      if (p.state !== 'alive') continue;
      const d = Math.hypot(p.x - e.x, p.z - e.z);
      if (d < td) { td = d; target = p; }
    }
    if (!target) return;
    const aggro = isBoss ? 999 : 34;
    if (td > aggro) return;
    e.facing = Math.atan2(target.x - e.x, target.z - e.z);

    if (e.chargeT > 0) { // ボスの突進中
      e.chargeT -= dt;
      e.x += e.chargeDx * 26 * dt;
      e.z += e.chargeDz * 26 * dt;
      this.collide(e, e.radius || 1);
      if (td < (e.radius || 1) + 1 && !e.chargeHit) {
        e.chargeHit = true;
        this.damagePlayer(target, 20);
      }
      return;
    }
    if (e.state === 'windup') {
      e.atkT -= dt;
      if (e.atkT <= 0) {
        e.state = 'idle'; e.cool = isBoss ? 1.4 : def.cool;
        this.enemyAttackFire(e, target, def);
      }
      return;
    }
    if (e.cool > 0) return;

    if (isBoss) {
      e.patT -= dt;
      if (e.patT <= 0) {
        e.patT = 2.6 + Math.random() * 1.2;
        // ボスごとの攻撃パターン（ペア2は斉射を持つ）
        const pats = e.bossId === 'mid2' ? ['volley', 'slam']
          : e.bossId === 'final2' ? ['volley', 'burst', 'charge']
          : e.bossKind === 'final' ? ['slam', 'charge', 'burst'] : ['slam', 'charge'];
        e.patIdx = (e.patIdx + 1) % pats.length;
        const pat = pats[e.patIdx];
        if (pat === 'slam') { // 範囲叩き
          e.state = 'windup'; e.atkT = 0.8; e.pendingAtk = 'slam';
          this.telegraphs.push({ x: e.x, z: e.z, r: e.bossKind === 'final' ? 4.2 : 3.6, t: 0.8, kind: 'slam', src: e.id });
        } else if (pat === 'charge') { // 突進
          e.state = 'windup'; e.atkT = 0.6; e.pendingAtk = 'charge';
          this.telegraphs.push({ x: target.x, z: target.z, r: 1.6, t: 0.6, kind: 'mark', src: e.id });
        } else if (pat === 'volley') { // 狙撃斉射（ペア2）
          e.state = 'windup'; e.atkT = 0.6; e.pendingAtk = 'volley';
          this.telegraphs.push({ x: target.x, z: target.z, r: 1.6, t: 0.6, kind: 'mark', src: e.id });
        } else { // 放射バースト（最終ボスのみ）
          e.state = 'windup'; e.atkT = 0.7; e.pendingAtk = 'burst';
        }
        return;
      }
      if (td > 3) { e.x += Math.sin(e.facing) * speed * dt; e.z += Math.cos(e.facing) * speed * dt; this.collide(e, e.radius); }
      return;
    }

    if (e.type === 'C') {
      if (td < 8) { e.x -= Math.sin(e.facing) * speed * dt; e.z -= Math.cos(e.facing) * speed * dt; }
      else if (td > 13) { e.x += Math.sin(e.facing) * speed * dt; e.z += Math.cos(e.facing) * speed * dt; }
      this.collide(e, e.radius);
      if (td <= def.range) { e.state = 'windup'; e.atkT = def.windup; e.pendingAtk = 'shot'; }
      return;
    }
    // 近接
    if (td > def.range) {
      e.x += Math.sin(e.facing) * speed * dt;
      e.z += Math.cos(e.facing) * speed * dt;
      this.collide(e, e.radius);
    } else {
      e.state = 'windup'; e.atkT = def.windup; e.pendingAtk = 'melee';
    }
  }

  enemyAttackFire(e, target, def) {
    const kind = e.pendingAtk;
    if (kind === 'melee') {
      const d = Math.hypot(target.x - e.x, target.z - e.z);
      if (d < def.range + 0.7) this.damagePlayer(target, def.dmg);
    } else if (kind === 'shot') {
      const a = Math.atan2(target.x - e.x, target.z - e.z);
      this.projectiles.push({ id: nextId++, x: e.x, z: e.z, dx: Math.sin(a), dz: Math.cos(a), speed: 20, dmg: def.dmg, from: 'enemy', t: 2.2 });
    } else if (kind === 'slam') {
      const r = e.bossKind === 'final' ? 4.2 : 3.6;
      for (const p of this.players.values()) {
        if (p.state === 'alive' && Math.hypot(p.x - e.x, p.z - e.z) < r) this.damagePlayer(p, e.bossKind === 'final' ? 30 : 26);
      }
      this.onEvent('*', { kind: 'shake' });
    } else if (kind === 'charge') {
      const a = Math.atan2(target.x - e.x, target.z - e.z);
      e.chargeDx = Math.sin(a); e.chargeDz = Math.cos(a);
      e.chargeT = 0.55; e.chargeHit = false;
    } else if (kind === 'burst') {
      const n = e.bossId === 'final2' ? 16 : 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.projectiles.push({ id: nextId++, x: e.x, z: e.z, dx: Math.sin(a), dz: Math.cos(a), speed: e.bossId === 'final2' ? 15 : 13, dmg: 10, from: 'enemy', t: 2.6 });
      }
    } else if (kind === 'volley') {
      const n = e.bossId === 'final2' ? 5 : 3;
      const baseA = Math.atan2(target.x - e.x, target.z - e.z);
      for (let i = 0; i < n; i++) {
        const a = baseA + (i - (n - 1) / 2) * 0.22;
        this.projectiles.push({ id: nextId++, x: e.x, z: e.z, dx: Math.sin(a), dz: Math.cos(a), speed: 18, dmg: 12, from: 'enemy', t: 2.4 });
      }
    }
    e.pendingAtk = '';
  }

  fireTelegraph(t) { /* 表示専用。実ダメージは enemyAttackFire 側で処理 */ }

  stepProjectiles(dt) {
    for (const pr of this.projectiles) {
      pr.x += pr.dx * pr.speed * dt;
      pr.z += pr.dz * pr.speed * dt;
      pr.t -= dt;
      if (pr.from === 'enemy') {
        for (const p of this.players.values()) {
          if (p.state === 'alive' && Math.hypot(p.x - pr.x, p.z - pr.z) < 0.8) {
            this.damagePlayer(p, pr.dmg);
            pr.t = 0;
            break;
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter(pr => pr.t > 0 && Math.hypot(pr.x, pr.z) < FIELD_R + 6);
  }

  collide(ent, r) {
    for (const o of this.field.obstacles) {
      const d = Math.hypot(ent.x - o.x, ent.z - o.z);
      const min = o.r + r;
      if (d > 0.001 && d < min) {
        ent.x = o.x + (ent.x - o.x) / d * min;
        ent.z = o.z + (ent.z - o.z) / d * min;
      }
    }
    const d = Math.hypot(ent.x, ent.z);
    const max = FIELD_R - r;
    if (d > max) { ent.x *= max / d; ent.z *= max / d; }
  }

  bossForHud() {
    for (const e of this.enemies.values()) if (e.bossKind) return e;
    return null;
  }

  snapshot() {
    const boss = this.bossForHud();
    return {
      clock: this.clock, phaseId: this.phaseId, radius: this.radius,
      over: this.over, result: this.result,
      midSpawned: this.midSpawned, finalSpawned: this.finalSpawned,
      players: [...this.players.values()].map(p => ({
        id: p.id, name: p.name, colorIdx: p.colorIdx, x: p.x, z: p.z, facing: p.facing,
        hp: p.hp, maxHp: p.stats.maxHp, stam: p.stam, maxStam: p.stats.maxStam,
        state: p.state, gauge: p.gauge, gaugeMax: p.gaugeMax, downTimer: Math.max(0, p.downTimer),
        healCharges: p.healCharges, healMax: p.stats.healMax,
        atkAnim: Math.max(0, p.atkAnim), atkKind: p.atkKind, dodgeT: Math.max(0, p.dodgeT),
        speed: 7 * p.stats.speedMul, lockId: p.lockId,
        upgrades: p.upgrades.slice(),
      })),
      enemies: [...this.enemies.values()].map(e => ({
        id: e.id, type: e.type, x: e.x, z: e.z, facing: e.facing,
        hp: e.hp, maxHp: e.maxHp, radius: e.radius || 0.7, bossKind: e.bossKind, bossId: e.bossId || '',
        state: e.state, flash: e.flash > 0,
      })),
      projectiles: this.projectiles.map(pr => ({ id: pr.id, x: pr.x, z: pr.z })),
      telegraphs: this.telegraphs.map(t => ({ x: t.x, z: t.z, r: t.r, kind: t.kind })),
      bases: this.field.bases.map(b => ({ x: b.x, z: b.z, captured: b.captured })),
      boss: boss ? { id: boss.bossId, name: boss.bossName, hp: boss.hp, maxHp: boss.maxHp, kind: boss.bossKind } : null,
      pairIdx: this.field.pairIdx, finalBossId: this.finalBoss.id,
    };
  }
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
