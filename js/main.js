// 画面遷移・入力・HUD・通信の結線（アプリ本体）
import { Sim, genField, REWARDS, MID_TIME, FINAL_TIME, FIELD_R } from './sim.js';
import { Renderer3D, createPreview } from './render.js';
import { HostNet, GuestNet } from './net.js';
import { GameAudio } from './audio.js';
import { loadSave, storeSave, recordMedal, BOSSES_FOR_MEDAL } from './save.js';

const $ = id => document.getElementById(id);
const save = loadSave();
const audio = new GameAudio(save.settings);
const renderer = new Renderer3D($('game3d'));

let screen = 'title';       // title | lobby | mother | run | result
let role = null;            // solo | host | guest
let sim = null;
let hostNet = null, guestNet = null;
let myId = 'me';
let myName = save.settings.name;
let seed = 1;
let field = null;
let preview = null;
let running = false;
let soloPaused = false;
let rewardOpenFor = null;   // 表示中の3択 {options}
let runEnded = false;
let lastSnap = null;        // 自分が描画に使う最新状態
let snapBuf = [];           // ゲスト用スナップショットバッファ
let predPos = null;         // ゲスト用自機予測位置
let lastCorrection = 0;
let snapCount = 0, snapRate = 0, sendCount = 0, sendRate = 0;
let pingMs = null;
let netDebugOn = false;
let isTouch = false;

// ---------- 入力 ----------
const keys = {};
const touchHeld = {};
let joyVec = { x: 0, y: 0 };

// キーバインド（PCのみ。保存先は設定内 bindings）
const DEFAULT_BINDS = {
  up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD',
  light: 'KeyJ', heavy: 'KeyK', dodge: 'Space', heal: 'KeyL',
  lock: 'KeyQ', map: 'KeyM', pause: 'Escape',
};
const BIND_LABELS = [
  ['up', '移動・上'], ['down', '移動・下'], ['left', '移動・左'], ['right', '移動・右'],
  ['light', '軽攻撃'], ['heavy', '強攻撃'], ['dodge', '回避'], ['heal', '回復'],
  ['lock', 'ロックオン'], ['map', 'マップ'], ['pause', 'ポーズ'],
];
let binds = Object.assign({}, DEFAULT_BINDS, save.settings.bindings || {});
save.settings.bindings = binds;
let bindCapture = null; // 待ち受け中のアクション名

function keyLabel(code) {
  if (!code) return '未設定';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Arrow')) return { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[code];
  return code;
}
function renderBindRows() {
  const wrap = $('bindRows');
  wrap.innerHTML = '';
  for (const [action, label] of BIND_LABELS) {
    const row = document.createElement('div');
    row.className = 'bindRow';
    const btn = document.createElement('button');
    btn.className = 'bindKey' + (bindCapture === action ? ' listening' : '');
    btn.dataset.action = action;
    btn.textContent = bindCapture === action ? 'キーを押してください…' : keyLabel(binds[action]);
    btn.addEventListener('click', () => {
      bindCapture = bindCapture === action ? null : action;
      renderBindRows();
    });
    const lab = document.createElement('span');
    lab.className = 'bindLabel';
    lab.textContent = label;
    row.appendChild(lab);
    row.appendChild(btn);
    wrap.appendChild(row);
  }
}
function assignBind(action, code) {
  // 同じキーが他の項目にあれば外す（重複割当て防止）
  for (const k of Object.keys(binds)) if (k !== action && binds[k] === code) binds[k] = '';
  binds[action] = code;
  save.settings.bindings = binds;
  storeSave(save);
  bindCapture = null;
  renderBindRows();
}

window.addEventListener('keydown', e => {
  // キーバインド待ち受け中は最優先で取り込む
  if (bindCapture) {
    e.preventDefault();
    assignBind(bindCapture, e.code);
    return;
  }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (binds.map && e.code === binds.map && screen === 'run') toggleBigMap();
  if (binds.pause && e.code === binds.pause && screen === 'run') togglePause();
  if (e.code === 'KeyT' && screen === 'run' && !e.repeat) {
    if (role === 'guest') guestNet && guestNet.sendDebugT();
    else if (sim) sim.debugAdvance();
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

function readInput() {
  let mx = 0, mz = 0;
  if (binds.left && keys[binds.left]) mx -= 1;
  if (binds.right && keys[binds.right]) mx += 1;
  if (binds.up && keys[binds.up]) mz -= 1;
  if (binds.down && keys[binds.down]) mz += 1;
  if (joyVec.x || joyVec.y) { mx = joyVec.x; mz = joyVec.y; }
  const held = c => !!(c && keys[c]);
  return {
    mx, mz,
    light: !!(held(binds.light) || touchHeld.light),
    heavy: !!(held(binds.heavy) || touchHeld.heavy),
    dodge: !!(held(binds.dodge) || touchHeld.dodge),
    heal: !!(held(binds.heal) || touchHeld.heal),
    lock: !!(held(binds.lock) || touchHeld.lock),
  };
}

// タッチスティック
(function setupTouch() {
  const joy = $('joy'), knob = $('joyKnob');
  let joyId = null;
  const setKnob = (dx, dy) => { knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; };
  joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(joyId); moveJoy(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) moveJoy(e); });
  const endJoy = e => { if (e.pointerId === joyId) { joyId = null; joyVec = { x: 0, y: 0 }; setKnob(0, 0); } };
  joy.addEventListener('pointerup', endJoy);
  joy.addEventListener('pointercancel', endJoy);
  function moveJoy(e) {
    const r = joy.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy), max = r.width / 2 - 6;
    if (len > max) { dx *= max / len; dy *= max / len; }
    setKnob(dx, dy);
    joyVec = { x: dx / max, y: dy / max };
  }
  document.querySelectorAll('.tbtn').forEach(btn => {
    const act = btn.dataset.act;
    btn.addEventListener('pointerdown', e => { e.preventDefault(); touchHeld[act] = true; });
    const off = () => { touchHeld[act] = false; };
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('pointercancel', off);
  });
  window.addEventListener('touchstart', () => {
    if (!isTouch) { isTouch = true; if (screen === 'run') $('touch').classList.remove('hidden'); }
  }, { passive: true });
})();

// ---------- 画面遷移 ----------
const SCREENS = ['scr-title', 'scr-lobby', 'scr-mother', 'scr-result'];
function showScreen(name) {
  screen = name;
  for (const id of SCREENS) $(id).classList.toggle('hidden', id !== 'scr-' + name);
  $('hud').classList.toggle('hidden', name !== 'run');
  if (name !== 'run') { $('touch').classList.add('hidden'); $('bigmap').classList.add('hidden'); $('pause').classList.add('hidden'); $('reward').classList.add('hidden'); }
  if (preview && name !== 'lobby') { preview.stop(); preview = null; }
}
function showBanner(text, dur = 2600) {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('hidden');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => b.classList.add('hidden'), dur);
}

// ---------- タイトル ----------
$('btnSortie').addEventListener('click', () => { audio.ensure(); audio.click(); showScreen('lobby'); resetLobbyTop(); });
$('btnMother').addEventListener('click', () => { audio.ensure(); audio.click(); renderMedals(); showScreen('mother'); });
$('btnMotherBack').addEventListener('click', () => showScreen('title'));
$('btnSettings').addEventListener('click', () => {
  $('setName').value = save.settings.name;
  $('setBgm').value = save.settings.bgm * 100;
  $('setSe').value = save.settings.se * 100;
  bindCapture = null;
  renderBindRows();
  $('modal-settings').classList.remove('hidden');
});
$('btnBindReset').addEventListener('click', () => {
  binds = Object.assign({}, DEFAULT_BINDS);
  save.settings.bindings = binds;
  storeSave(save);
  bindCapture = null;
  renderBindRows();
});
$('btnSettingsClose').addEventListener('click', () => {
  bindCapture = null;
  save.settings.name = $('setName').value.trim() || 'クルー';
  save.settings.bgm = $('setBgm').value / 100;
  save.settings.se = $('setSe').value / 100;
  myName = save.settings.name;
  storeSave(save);
  audio.applyVolumes();
  $('modal-settings').classList.add('hidden');
});

function renderMedals() {
  const grid = $('medalGrid');
  grid.innerHTML = '';
  for (const b of BOSSES_FOR_MEDAL) {
    const got = save.medals[b.id] && save.medals[b.id].cleared;
    const div = document.createElement('div');
    div.className = 'medal ' + (got ? 'got' : 'none');
    div.innerHTML = `<div class="medalIcon">${got ? '✦' : '⬤'}</div>
      <div class="medalName">${got ? b.name : '？？？'}</div>
      ${got ? `<div class="medalDate">${save.medals[b.id].date} 撃破</div>` : '<div class="medalDate">未撃破</div>'}`;
    grid.appendChild(div);
  }
}

// ---------- ロビー ----------
function resetLobbyTop() {
  $('lobbyTop').classList.remove('hidden');
  $('lobbyRoom').classList.add('hidden');
  $('lobbyMsg').textContent = '';
}
function lobbyMsg(t) { $('lobbyMsg').textContent = t; }

$('btnLobbyBack').addEventListener('click', () => { leaveLobby(); showScreen('title'); });
$('btnLeaveLobby').addEventListener('click', () => { leaveLobby(); resetLobbyTop(); });

function leaveLobby() {
  if (hostNet) { hostNet.destroy(); hostNet = null; }
  if (guestNet) { guestNet.destroy(); guestNet = null; }
  if (preview) { preview.stop(); preview = null; }
  role = null;
}

function showRoom(code, members, isHost) {
  $('lobbyTop').classList.add('hidden');
  $('lobbyRoom').classList.remove('hidden');
  $('roomCode').textContent = code;
  $('btnStart').classList.toggle('hidden', !isHost);
  $('guestWait').classList.toggle('hidden', isHost);
  const ul = $('memberList');
  ul.innerHTML = '';
  for (const m of members) {
    const li = document.createElement('li');
    li.textContent = m.name + (m.pid === 'host' ? '（ホスト）' : '');
    ul.appendChild(li);
  }
  field = genField(seed);
  $('planetName').textContent = field.palette.name;
  if (preview) preview.stop();
  preview = createPreview($('planetPreview'), field);
}

$('btnSolo').addEventListener('click', () => {
  audio.ensure(); audio.click();
  role = 'solo'; myId = 'me';
  seed = (Math.random() * 1e9) | 0;
  startRun([{ id: 'me', name: myName }]);
});

$('btnCreate').addEventListener('click', () => {
  audio.ensure(); audio.click();
  if (typeof Peer === 'undefined') { lobbyMsg('PeerJSの読み込みに失敗しました。通信環境を確認してください'); return; }
  lobbyMsg('ルームを作成しています…');
  seed = (Math.random() * 1e9) | 0;
  role = 'host'; myId = 'host';
  hostNet = new HostNet({
    onReady: code => { showRoom(code, hostNet.memberList(myName), true); },
    onError: err => lobbyMsg('接続エラー: ' + (err.type || err)),
    onJoin: () => hostLobbyChanged(),
    onLeave: pid => {
      hostLobbyChanged();
      if (sim) {
        const p = sim.players.get(pid);
        if (p) { p.left = true; p.state = 'out'; }
      }
    },
    onInput: (pid, input) => { if (sim) sim.setInput(pid, input); },
    onPick: (pid, id) => { if (sim) sim.pickReward(pid, id); },
    onDebugT: () => { if (sim) sim.debugAdvance(); },
    onLobbyChanged: () => hostLobbyChanged(),
  });
});

function hostLobbyChanged() {
  if (!hostNet) return;
  const members = hostNet.memberList(myName);
  showRoom(hostNet.code, members, true);
  for (const m of members) {
    if (m.pid !== 'host') hostNet.sendTo(m.pid, { t: 'lobby', members, seed, yourId: m.pid });
  }
}

$('btnJoin').addEventListener('click', () => {
  audio.ensure(); audio.click();
  const code = $('joinCode').value.trim().toUpperCase();
  if (code.length !== 6) { lobbyMsg('6文字のルームコードを入力してください'); return; }
  if (typeof Peer === 'undefined') { lobbyMsg('PeerJSの読み込みに失敗しました'); return; }
  lobbyMsg('接続しています…');
  role = 'guest';
  guestNet = new GuestNet(code, myName, {
    onConnected: () => lobbyMsg('ホストに接続しました'),
    onLobby: msg => {
      myId = msg.yourId;
      seed = msg.seed;
      showRoom(code, msg.members, false);
    },
    onStart: msg => { seed = msg.seed; startGuestRun(); },
    onSnap: snap => pushSnap(snap),
    onOffer: options => showReward(options),
    onEvent: evt => presentEvent(evt),
    onPong: ts => { pingMs = performance.now() - ts; },
    onHostGone: () => {
      if (screen === 'run') { showBanner('ホストが切断しました', 3000); endRunToTitle(); }
      else { lobbyMsg('ホストが切断しました'); leaveLobby(); resetLobbyTop(); }
    },
    onError: err => lobbyMsg('接続エラー: ' + (err.type || err)),
  });
});

$('btnCopyCode').addEventListener('click', () => {
  const code = $('roomCode').textContent;
  if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
});

$('btnStart').addEventListener('click', () => {
  if (!hostNet) return;
  audio.click();
  const members = hostNet.memberList(myName);
  hostNet.broadcast({ t: 'start', seed });
  startRun(members);
});

// ---------- ラン開始 ----------
function startRun(playerInfos) {
  field = genField(seed);
  runEnded = false;
  snapBuf = []; predPos = null; lastSnap = null;
  sim = new Sim(seed, playerInfos, routeSimEvent);
  renderer.buildField(field);
  showScreen('run');
  running = true;
  audio.startBgm();
  if (isTouch) $('touch').classList.remove('hidden');
  showBanner(field.palette.name, 2200);
}

function startGuestRun() {
  field = genField(seed);
  runEnded = false;
  snapBuf = []; predPos = null; lastSnap = null;
  sim = null;
  renderer.buildField(field);
  showScreen('run');
  running = true;
  audio.startBgm();
  if (isTouch) $('touch').classList.remove('hidden');
  showBanner(field.palette.name, 2200);
}

function routeSimEvent(pid, evt) {
  // ホスト／ソロ側のイベント振り分け
  if (evt.kind === 'offer') {
    if (pid === myId) showReward(evt.options);
    else if (hostNet) hostNet.sendTo(pid, { t: 'offer', options: evt.options });
    return;
  }
  if (evt.kind === 'se') {
    if (pid === myId) playSe(evt.name);
    else if (hostNet) hostNet.sendTo(pid, { t: 'event', evt });
    return;
  }
  // 全員向け
  presentEvent(evt);
  if (hostNet) hostNet.broadcast({ t: 'event', evt });
}

function playSe(name) {
  if (name === 'swing') audio.swing();
  else if (name === 'swingHeavy') audio.swingHeavy();
  else if (name === 'hit') audio.hit();
  else if (name === 'hurt') audio.hurt();
  else if (name === 'heal') audio.heal();
}

function presentEvent(evt) {
  switch (evt.kind) {
    case 'bossSpawn':
      showBanner(evt.boss === 'mid' ? `中ボス出現 ― ${evt.name}` : `最終ボス出現 ― ${evt.name}`, 3200);
      audio.bossWarn();
      break;
    case 'reveal':
      setTimeout(() => showBanner(`最終ボス判明 ― ${evt.name}`, 3000), 3400);
      break;
    case 'baseCaptured': showBanner('拠点制圧', 1500); audio.reward(); break;
    case 'playerDown': showBanner('仲間がダウン', 1800); break;
    case 'allyRevived': showBanner('仲間が復帰', 1500); break;
    case 'playerOut': showBanner('仲間が復帰不可（次フェーズで復帰）', 2200); break;
    case 'shake': renderer.addShake(); break;
    case 'se': playSe(evt.name); break;
  }
}

// ---------- 報酬3択 ----------
function showReward(options) {
  rewardOpenFor = { options };
  if (role === 'solo') soloPaused = true;
  const wrap = $('rewardCards');
  wrap.innerHTML = '';
  for (const id of options) {
    const def = REWARDS.find(r => r.id === id);
    const card = document.createElement('div');
    card.className = 'rewardCard';
    card.innerHTML = `<div class="rcName">${def.name}</div><div class="rcDesc">${def.desc}</div>`;
    card.addEventListener('click', () => pickReward(id));
    wrap.appendChild(card);
  }
  $('reward').classList.remove('hidden');
}
function pickReward(id) {
  $('reward').classList.add('hidden');
  rewardOpenFor = null;
  soloPaused = false;
  audio.reward();
  if (role === 'guest') guestNet && guestNet.sendPick(id);
  else if (sim) sim.pickReward(myId, id);
}

// ---------- ポーズ ----------
function togglePause() {
  const p = $('pause');
  const opening = p.classList.contains('hidden');
  if (opening) {
    if (role === 'solo') soloPaused = true;
    const me = getMyPlayer(lastSnap);
    const ul = $('myUpgrades');
    ul.innerHTML = '';
    if (me && me.upgrades.length) {
      for (const id of me.upgrades) {
        const d = document.createElement('div');
        d.textContent = REWARDS.find(r => r.id === id).name;
        ul.appendChild(d);
      }
    } else ul.innerHTML = '<div>まだありません</div>';
    p.classList.remove('hidden');
  } else {
    p.classList.add('hidden');
    if (role === 'solo' && !rewardOpenFor) soloPaused = false;
  }
}
$('resumeBtn').addEventListener('click', togglePause);
$('pauseBtn').addEventListener('click', togglePause);
$('quitRunBtn').addEventListener('click', () => { $('pause').classList.add('hidden'); endRunToTitle(); });

function endRunToTitle() {
  running = false;
  audio.stopBgm();
  if (role === 'guest' && guestNet) { guestNet.destroy(); guestNet = null; }
  if (role === 'host' && hostNet) { hostNet.destroy(); hostNet = null; }
  sim = null;
  showScreen('title');
}

// ---------- リザルト ----------
function finishRun(result) {
  if (runEnded) return;
  runEnded = true;
  running = false;
  audio.stopBgm();
  const me = getMyPlayer(lastSnap);
  let medalNew = false;
  if (result.clear) medalNew = recordMedal(save, result.finalBossId || (lastSnap && lastSnap.finalBossId) || 'final1');
  $('resultTitle').textContent = result.clear ? 'ラン・クリア' : 'ラン失敗';
  $('resultTime').textContent = fmtTime(result.time);
  $('resultMedal').classList.toggle('hidden', !medalNew);
  const ul = $('resultUpgrades');
  ul.innerHTML = '';
  if (me && me.upgrades.length) {
    for (const id of me.upgrades) {
      const d = document.createElement('div');
      d.textContent = REWARDS.find(r => r.id === id).name;
      ul.appendChild(d);
    }
  } else ul.innerHTML = '<div>なし</div>';
  $('btnAgain').classList.toggle('hidden', role === 'guest');
  showScreen('result');
  if (result.clear) audio.reward(); else audio.die();
}
$('btnResultTitle').addEventListener('click', () => endRunToTitle());
$('btnResultMother').addEventListener('click', () => { renderMedals(); showScreen('mother'); });
$('btnAgain').addEventListener('click', () => {
  if (role === 'solo') {
    seed = (Math.random() * 1e9) | 0;
    startRun([{ id: 'me', name: myName }]);
  } else if (role === 'host' && hostNet) {
    seed = (Math.random() * 1e9) | 0;
    hostNet.broadcast({ t: 'start', seed });
    startRun(hostNet.memberList(myName));
  }
});

// ---------- ゲスト用スナップショット処理 ----------
function pushSnap(snap) {
  snapCount++;
  snapBuf.push({ at: performance.now(), snap });
  if (snapBuf.length > 6) snapBuf.shift();
  const me = snap.players.find(p => p.id === myId);
  if (me) {
    if (!predPos) predPos = { x: me.x, z: me.z };
    lastCorrection = Math.hypot(predPos.x - me.x, predPos.z - me.z);
    if (lastCorrection > 4) { predPos.x = me.x; predPos.z = me.z; }
    else { predPos.x += (me.x - predPos.x) * 0.3; predPos.z += (me.z - predPos.z) * 0.3; }
  }
  lastSnap = snap;
  if (snap.over && snap.result) finishRun(snap.result);
}

function interpolatedState() {
  if (!snapBuf.length) return lastSnap;
  const target = performance.now() - 120;
  let a = snapBuf[0], b = snapBuf[snapBuf.length - 1];
  for (let i = 0; i < snapBuf.length - 1; i++) {
    if (snapBuf[i].at <= target && snapBuf[i + 1].at >= target) { a = snapBuf[i]; b = snapBuf[i + 1]; break; }
    a = snapBuf[i + 1]; b = a;
  }
  if (a === b || b.at === a.at) return b.snap;
  const k = Math.max(0, Math.min(1, (target - a.at) / (b.at - a.at)));
  const lerpList = (la, lb) => {
    const mapB = new Map(lb.map(e => [e.id, e]));
    return la.filter(e => mapB.has(e.id)).map(e => {
      const o = mapB.get(e.id);
      return { ...o, x: e.x + (o.x - e.x) * k, z: e.z + (o.z - e.z) * k };
    });
  };
  const view = { ...b.snap };
  view.players = lerpList(a.snap.players, b.snap.players);
  view.enemies = lerpList(a.snap.enemies, b.snap.enemies);
  view.projectiles = b.snap.projectiles;
  // 自機は予測位置で上書き
  const me = view.players.find(p => p.id === myId);
  if (me && predPos) { me.x = predPos.x; me.z = predPos.z; }
  return view;
}

// ---------- HUD ----------
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  return `${(sec / 60) | 0}:${String(sec % 60).padStart(2, '0')}`;
}
function getMyPlayer(state) {
  if (!state) return null;
  return state.players.find(p => p.id === myId) || null;
}

function updateHud(state) {
  const me = getMyPlayer(state);
  if (!me) return;
  $('hpFill').style.width = `${Math.max(0, me.hp / me.maxHp * 100)}%`;
  $('stFill').style.width = `${Math.max(0, me.stam / me.maxStam * 100)}%`;
  $('healCount').textContent = me.healCharges;
  // 仲間
  const list = $('partyList');
  list.innerHTML = '';
  for (const p of state.players) {
    if (p.id === myId) continue;
    const row = document.createElement('div');
    row.className = 'partyRow' + (p.state === 'down' ? ' down' : '');
    let barHtml;
    if (p.state === 'down') {
      barHtml = `<div class="bar"><div class="pFill gauge" style="width:${p.gaugeMax ? p.gauge / p.gaugeMax * 100 : 0}%"></div></div><span>${Math.ceil(p.downTimer)}s</span>`;
    } else if (p.state === 'out') {
      barHtml = `<span>復帰待ち</span>`;
    } else {
      barHtml = `<div class="bar"><div class="pFill" style="width:${Math.max(0, p.hp / p.maxHp * 100)}%"></div></div>`;
    }
    row.innerHTML = `<span class="pName">${p.name}</span>${barHtml}`;
    list.appendChild(row);
  }
  // フェーズ
  let phaseName = '探索';
  if (state.boss) phaseName = state.boss.kind === 'mid' ? '中ボス' : '最終ボス';
  $('phaseName').textContent = phaseName;
  const next = state.clock < MID_TIME ? MID_TIME - state.clock : state.clock < FINAL_TIME ? FINAL_TIME - state.clock : 0;
  $('phaseTimer').textContent = next > 0 ? fmtTime(next) : '--:--';
  // ボスバー
  if (state.boss) {
    $('bossBar').classList.remove('hidden');
    $('bossName').textContent = state.boss.name;
    $('bossFill').style.width = `${Math.max(0, state.boss.hp / state.boss.maxHp * 100)}%`;
  } else $('bossBar').classList.add('hidden');
  drawMinimap(state, me);
  drawMarkers(state, me);
}

function drawMinimap(state, me) {
  drawMap($('minimap').getContext('2d'), 150, state, me, false);
}
function drawMap(g, size, state, me, big) {
  const sc = size / 2 / (FIELD_R + 4);
  const cx = size / 2, cy = size / 2;
  g.clearRect(0, 0, size, size);
  g.fillStyle = '#20262e';
  g.beginPath(); g.arc(cx, cy, FIELD_R * sc, 0, 7); g.fill();
  // ハザード
  g.fillStyle = 'rgba(255,90,40,0.6)';
  for (const h of field.hazards) { g.beginPath(); g.arc(cx + h.x * sc, cy + h.z * sc, h.r * sc, 0, 7); g.fill(); }
  // 安全圏
  g.strokeStyle = '#6ee7ff'; g.lineWidth = big ? 2.5 : 1.5;
  g.beginPath(); g.arc(cx, cy, state.radius * sc, 0, 7); g.stroke();
  // 拠点
  for (const b of state.bases) {
    g.fillStyle = b.captured ? '#69f0ae' : '#ffcf5e';
    g.beginPath(); g.arc(cx + b.x * sc, cy + b.z * sc, big ? 6 : 3.5, 0, 7); g.fill();
  }
  // 敵（ボスのみ大きく）
  for (const e of state.enemies) {
    g.fillStyle = e.bossKind ? '#c77dff' : 'rgba(255,90,80,0.8)';
    g.beginPath(); g.arc(cx + e.x * sc, cy + e.z * sc, e.bossKind ? (big ? 8 : 5) : (big ? 3.5 : 2), 0, 7); g.fill();
  }
  // プレイヤー
  const colors = ['#ffffff', '#ff8c3a', '#3a9bff'];
  for (const p of state.players) {
    if (p.state === 'out') continue;
    g.fillStyle = colors[p.colorIdx % 3];
    g.beginPath(); g.arc(cx + p.x * sc, cy + p.z * sc, big ? 6 : 3.5, 0, 7); g.fill();
    if (p.id === myId) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
    if (big) { g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.fillText(p.name, cx + p.x * sc + 8, cy + p.z * sc + 3); }
  }
  if (big && me) { /* 自分は白枠で表示済み */ }
}

function drawMarkers(state, me) {
  const wrap = $('markers');
  wrap.innerHTML = '';
  const W = window.innerWidth, H = window.innerHeight;
  const targets = [];
  state.bases.forEach((b, i) => { if (!b.captured) targets.push({ x: b.x, z: b.z, label: '▼拠点', color: '#ffcf5e' }); });
  for (const e of state.enemies) if (e.bossKind) targets.push({ x: e.x, z: e.z, label: '▼ボス', color: '#ff8a75' });
  for (const t of targets) {
    const dx = t.x - me.x, dz = t.z - me.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 26) continue; // 画面内に見えている範囲は省略
    const sx = dx, sy = dz; // 画面右=+x / 画面下=+z（カメラ固定角）
    const k = Math.min((W / 2 - 40) / Math.abs(sx || 0.001), (H / 2 - 40) / Math.abs(sy || 0.001));
    const px = W / 2 + sx * k, py = H / 2 + sy * k;
    const el = document.createElement('div');
    el.className = 'edgeMarker';
    el.style.left = px + 'px'; el.style.top = py + 'px'; el.style.color = t.color;
    el.textContent = t.label;
    wrap.appendChild(el);
  }
}

function toggleBigMap() {
  const bm = $('bigmap');
  bm.classList.toggle('hidden');
}
$('minimap').addEventListener('click', () => { if (screen === 'run') toggleBigMap(); });
$('bigmap').addEventListener('click', toggleBigMap);

// ---------- NETデバッグ ----------
$('netToggle').addEventListener('click', () => {
  netDebugOn = !netDebugOn;
  $('netdebug').classList.toggle('hidden', !netDebugOn);
});
setInterval(() => {
  snapRate = snapCount; snapCount = 0;
  sendRate = sendCount; sendCount = 0;
  if (role === 'guest' && guestNet) guestNet.sendPing(performance.now());
}, 1000);
function updateNetDebug() {
  if (!netDebugOn) return;
  const lines = [
    `role: ${role}  players: ${lastSnap ? lastSnap.players.length : '-'}`,
    role === 'guest' ? `ping: ${pingMs !== null ? pingMs.toFixed(0) + ' ms' : '-'}` : 'ping: -（ホスト）',
    role === 'guest' ? `snap受信: ${snapRate}/s` : `snap送信: ${sendRate}/s`,
    role === 'guest' ? `自機補正: ${lastCorrection.toFixed(2)}` : '自機補正: -',
  ];
  $('netdebug').textContent = lines.join('\n');
}

// ---------- メインループ ----------
let lastFrame = performance.now();
let snapSendAcc = 0, inputSendAcc = 0;
let simAcc = 0;
const SIM_STEP = 1 / 60;
function loop(now) {
  requestAnimationFrame(loop);
  const rawDt = (now - lastFrame) / 1000;
  const dt = Math.min(0.05, rawDt);
  lastFrame = now;
  if (!running || screen !== 'run') {
    // タイトル／母艦では背景にフィールドをゆっくり流す
    if (field && (screen === 'title' || screen === 'mother')) {
      const t = now / 1000;
      const idleState = {
        players: [], enemies: [], projectiles: [], telegraphs: [],
        bases: field.bases.map(b => ({ x: b.x, z: b.z, captured: false })),
        radius: 90,
      };
      renderer.sync(idleState, dt);
      renderer.render(Math.sin(t * 0.07) * 26, Math.cos(t * 0.05) * 26, dt);
    }
    return;
  }

  const input = readInput();
  if (role === 'guest') {
    // 入力送信 20Hz
    inputSendAcc += dt;
    if (inputSendAcc >= 0.05) { inputSendAcc = 0; guestNet && guestNet.sendInput(input); }
    // 自機予測（移動のみ）
    const me = getMyPlayer(lastSnap);
    if (me && predPos && me.state === 'alive') {
      let mx = input.mx, mz = input.mz;
      const ml = Math.hypot(mx, mz);
      if (ml > 1) { mx /= ml; mz /= ml; }
      predPos.x += mx * me.speed * dt;
      predPos.z += mz * me.speed * dt;
      // 障害物と外周の簡易当たり
      for (const o of field.obstacles) {
        const d = Math.hypot(predPos.x - o.x, predPos.z - o.z), min = o.r + 0.7;
        if (d > 0.001 && d < min) { predPos.x = o.x + (predPos.x - o.x) / d * min; predPos.z = o.z + (predPos.z - o.z) / d * min; }
      }
      const d = Math.hypot(predPos.x, predPos.z), max = FIELD_R - 0.7;
      if (d > max) { predPos.x *= max / d; predPos.z *= max / d; }
    }
    const view = interpolatedState();
    if (view) {
      lastSnap = view;
      renderer.sync(view, dt);
      const meV = getMyPlayer(view);
      if (meV) renderer.render(meV.x, meV.z, dt);
      updateHud(view);
    }
  } else if (sim) {
    if (!soloPaused) {
      sim.setInput(myId, input);
      // 固定ステップで進める（低fps環境でもゲーム内時計が実時間から遅れないように）
      simAcc += Math.min(rawDt, 0.6);
      let steps = 0;
      while (simAcc >= SIM_STEP && steps < 40) { sim.step(SIM_STEP); simAcc -= SIM_STEP; steps++; }
      if (steps >= 40) simAcc = 0;
      if (role === 'host') {
        snapSendAcc += dt;
        if (snapSendAcc >= 0.05) {
          snapSendAcc = 0;
          hostNet && hostNet.broadcast({ t: 'snap', snap: sim.snapshot() });
          sendCount++;
        }
      }
    }
    const snap = sim.snapshot();
    lastSnap = snap;
    renderer.sync(snap, dt);
    const me = getMyPlayer(snap);
    if (me) renderer.render(me.x, me.z, dt);
    updateHud(snap);
    if (sim.over && sim.result) finishRun(sim.result);
  }
  // 全体マップ表示中は随時描く
  if (!$('bigmap').classList.contains('hidden') && lastSnap) {
    const me = getMyPlayer(lastSnap);
    if (me) drawMap($('bigmapCanvas').getContext('2d'), 520, lastSnap, me, true);
  }
  updateNetDebug();
}
requestAnimationFrame(loop);

window.addEventListener('resize', () => renderer.resize());
seed = (Math.random() * 1e9) | 0;
field = genField(seed);
renderer.buildField(field);
showScreen('title');

// 検証用デバッグフック（画面には出ない）
window.__debug = {
  getSim: () => sim,
  getSnap: () => lastSnap,
  getRole: () => role,
  getScreen: () => screen,
  getPing: () => pingMs,
  getHostNet: () => hostNet,
  getGuestNet: () => guestNet,
  getSnapRate: () => snapRate,
  getCorrection: () => lastCorrection,
};
