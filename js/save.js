// 保存: localStorage キー coop-soulslike-v1（勲章と設定のみ）
const KEY = 'coop-soulslike-v1';

export const BOSSES_FOR_MEDAL = [
  { id: 'final1', name: '防衛核センチネル・コア' },
  { id: 'final2', name: '磁嵐核ストーム・コア' },
];

function defaults() {
  return {
    medals: {}, // { bossId: { cleared: true, date: 'YYYY-MM-DD' } }
    settings: {
      name: 'クルー', bgm: 0.5, se: 0.7,
      bindings: {
        up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD',
        light: 'KeyJ', heavy: 'KeyK', dodge: 'Space', heal: 'KeyL',
        lock: 'KeyQ', map: 'KeyM', pause: 'Escape',
      },
    },
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const d = defaults();
    const parsed = JSON.parse(raw);
    const ps = parsed.settings || {};
    return {
      medals: parsed.medals || {},
      settings: { ...d.settings, ...ps, bindings: { ...d.settings.bindings, ...(ps.bindings || {}) } },
    };
  } catch (e) {
    return defaults();
  }
}

export function storeSave(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (e) { /* 保存できない環境では無視 */ }
}

export function recordMedal(data, bossId) {
  const already = !!(data.medals[bossId] && data.medals[bossId].cleared);
  if (!already) {
    data.medals[bossId] = { cleared: true, date: new Date().toISOString().slice(0, 10) };
    storeSave(data);
  }
  return !already; // true = 今回が新規取得
}
