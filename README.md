# ねこタワー

左右にゆれる「ねこの載った台」をタップで落とし、下の段と重なった部分だけを残して積み上げる、ワンタップのタイミングゲーム。はみ出した分は切り落とされ、幅が 0 になったら終わり。ぴったり重なると「ぴたっ」で幅が少し戻る（連続でさらに戻る）。面は無限。

公開: https://masato-masa.github.io/neko-tower/

- **決定性**: 120Hz の固定刻みでシミュレーション。台の動きは seed と段の番号だけで決まり、入力は「何ティック目に押したか」だけ。同じ seed・同じ入力列なら同じ結果（リプレイ可能）。フレーム落ちでも結果は変わらない。
- 日替わり = 端末の日付から seed（`D-YYYY-MM-DD`）。通常プレイは `#/play/<seed>`（開発者メニュー「テスト用」でシード指定）。
- 絵は全部コード製（Canvas 2D）。効果音は WebAudio 合成、`navigator.vibrate`。

## コマンド

| | |
|---|---|
| `npm run dev` | 開発サーバー（5373） |
| `npm test` | audit（決定性・フレーム落ち耐性・ぴたっ境界・幅の保存則・難度曲線） |
| `node scripts/perf.mjs <URL> --throttle 4` | フレーム間隔の計測（Playwright/Edge、`--trace out.json` で trace）。`vite preview`（5380）に対して使う |
| `node scripts/edge.mjs --w 320 --h 568` | 動く台・ねこが画面端からどれだけ内側にあるか（px） |
| `npm run icons` | アイコンを作り直す |
| `npm run deploy` | ビルドして `gh-pages` ブランチへ公開 |

URL に `?mute` で無音、`?debug` で `window.__nt`（状態・フレーム時間）、`?debug&auto=30` で人間風（σ30ms、0 で理想）の自動プレイ。

## 構成

`src/core/stack.ts`（規則・判定・Clock）、`src/core/scale.ts`（ぴたっの音階の周波数）、`src/ui/render.ts`（描画）、`scripts/audit.ts` と `scripts/players.ts`（プレイヤーモデル）。調整値は `P`。変えたら `npm test` で難度曲線を測り直す。
共通 UI（`src/styles/shared/`）は `shared-ui/sync.mjs` が配る生成物。
