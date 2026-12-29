# COFFEE MONITOR — 作業ログ

次回作業時はこのファイルを確認し、過去の変更履歴と現状を把握すること。

---

## [2026-11-29] COFFEEMAP NAGANO とのデザイン統一・高速化・セキュリティ強化

### 実施内容
1. **リモート最新データの取り込みと保護**
   - `origin/main`（GitHub Actions の毎日自動更新分）を Fast-forward 同期し、旧UIを Git タグ `v1-legacy` として保存。
   - `.github/workflows/check-updates.yml` の `git push` 直前に `git pull --rebase origin main` を追加し、日次更新と手動コミットの競合（JSON破損）を防止。
2. **デザイン統一・UI改善**
   - 姉妹サイト `COFFEEMAP NAGANO` と共通のカラートークン・明朝体（Shippori Mincho / Cormorant Garamond / Noto Sans JP）・和紙ドット背景・ダークモード（`coffeemap_theme` キー共通）に統一。
   - 機能していなかった無効ボタン（Map / Instagram のグレーアウト枠）を撤去し、カードを整理。
   - 地方別（7ブロック）に分類した47都道府県セレクト、EC種別（自社サイト / BASE / STORES / カラーミー / Square / Shopify）絞り込み、「長野県のショップ」ワンクリック絞り込み、お気に入り保存機能（`coffeemonitor_favorites`）を追加。
3. **外部CDN全廃・高速化・セキュリティ対策**
   - 実行時に読み込んでいた Tailwind CDN・React UMD・ReactDOM UMD・`@babel/standalone`（約3MB）をすべて廃止し、標準DOMのみで即座に描画する構成へ刷新。
   - 厳格な Content Security Policy（`default-src 'self'; script-src 'self'` 等）、URLスキーム検証（`safeUrl`）、`rel="noopener noreferrer"`、データ描画での `innerHTML` 不使用を徹底。
   - OGP画像（`assets/og.png`）、`favicon.svg`、`apple-touch-icon.png`、`sitemap.xml`、`robots.txt`、`.nojekyll` を整備。

### 検証結果
- Edge ヘッドレス自動検証にて、更新店舗38件・全528店舗表示、都道府県/EC/お気に入り絞り込み、ダークモード、モバイル表示、**JS例外 0件・CSP違反 0件**を確認。

---

## [2026-12-06] スマートフォン・小型端末向けUI/UX最適化

### 実施内容
- スマホ下部固定タブバー（`本日の更新` / `全店舗` / `長野県` / `お気に入り` / `長野マップ`、iPhone セーフエリア対応）を新設
- ヘッダーロゴの複数行折り返しを解消、統計欄を2×2グリッド化、モード切替タブを全幅セグメント化
- 都道府県・EC種別セレクトを2列横並び化し、クイック絞り込みチップを横スワイプ1行化
- 全 `<input>` / `<select>` をスマホ時に `16px` 以上とし、iOS Safari の自動ズームを防止
- `word-break: auto-phrase` / `text-wrap: balance` による見出し1文字落ち解消、お気に入りボタンのタップ領域拡大（40×40px）

---

## [2026-12-29] 無彩色（モノクローム）ミニマルデザインへの全面刷新

### 実施内容
- 姉妹サイト `COFFEEMAP NAGANO` と共通の「色がないことが個性となる」純白（`#FFFFFF`）×墨色（`#121212`）×極細罫線のミニマルデザインへ刷新。
- 書籍見開き風ヒーロー（縦組テキスト・`Coffee Monitor` 見出し・グレーセージ `#98A89D` の矩形バー・モノクロ竹林調バンド `assets/monochrome-band.svg`・右下の店舗数フォリオ番号）を導入。
- **同日微調整**：縦組テキストと竹林調バンド・グレーセージバーを削除し、サイト本来のシンプルな明朝見出し（「全国の珈琲豆、更新案内。」）と細線統計グリッド構成へ整理（`og.png` も再生成）。
- 有彩色バッジ・角丸・影をすべて廃し、OGP画像（`assets/og.png`）・`favicon.svg`・`apple-touch-icon.png` も同デザインで再生成。
