# RAIDERS ― プロトタイプ

仕様正本は `~/workspace/coop-soulslike/SPEC.md`。段階8プロトタイプの実装です。

## 起動方法

```bash
cd ~/MyProjects/coop-soulslike
python3 -m http.server 8000
# ブラウザで http://localhost:8000/ を開く
```

Three.js / PeerJS はCDNから読み込むため、オンライン環境が必要です（ビルド工程なし）。

## 遊び方

- タイトル → 出撃 → 「ソロで出撃」ですぐに1ラン開始できます
- 協力プレイ：1人が「ルームを作る」で表示される6文字コードを共有し、相手が「コードで参加」→ ホストが「出撃開始」
- 操作（PC）：WASD移動／J軽攻撃／K強攻撃／Space回避／L回復／Qロックオン／Mマップ／Escポーズ
- 操作（スマホ横画面）：左下スティック＋右下ボタン
- 隠しデバッグ：Tキーで現在フェーズを進める（4:00／9:00へジャンプ）
- NETボタン（左下）で通信デバッグ表示（ping／スナップショット頻度／自機補正量）のON/OFF

## プロトタイプ範囲

- 惑星テーマ1種（シード生成）、拠点3つ、ボスペア1組（中ボス＋最終ボス）
- 報酬3択は強化プール12種、1ランで拠点3＋中ボス＝4回
- 勲章は最終ボス1種分のみ取得可能（母艦の2枠目は未実装ボスの枠）
- 保存は localStorage キー `coop-soulslike-v1`（勲章と設定のみ）

## 構成

- `index.html` / `style.css`
- `js/sim.js` … 権威シミュレーション（フィールド生成・戦闘・ボス・蘇生・縮小）
- `js/render.js` … Three.js描画（状態を受けて描くだけ）
- `js/net.js` … PeerJS（ホスト権威：入力20Hz送信／状態20Hz配信）
- `js/main.js` … 画面遷移・入力・HUD・結線
- `js/audio.js` … WebAudio簡易音
- `js/save.js` … 保存
