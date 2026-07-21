# Architecture

## 目的

書籍ソースを直接 Motion Canvas コードへ変換すると、原文更新、台本修正、TTS 差し替え、テンプレート変更が密結合になります。本プロジェクトでは、編集可能な中間表現 `VideoProject` を境界にします。

```text
Markdown / HTML
      ↓ parser
ParsedBookDocument
      ↓ scene planner
VideoProject JSON
      ├─ Studio editor
      ├─ TTS adapter
      ├─ caption/package exporter
      └─ Motion Canvas renderer
```

## 設計原則

1. 原文追跡: 各シーンにファイル、行番号、見出し階層を保存する。
2. 決定論的生成: 初期生成は同じ入力から同じシーンを作る。
3. 人間による上書き: 生成後の編集結果を `project.json` に保持する。
4. 部分再生成: 音声はナレーションハッシュ単位でキャッシュする。
5. 外部サービス分離: LLM、TTS、レンダラーはアダプターとして追加する。
6. ローカル優先: 書籍本文を外部 API へ送信しない構成を既定にする。

## コンポーネント

### `packages/core`

フレームワーク非依存の型、Markdown パーサー、シーン生成、検証、字幕生成を提供します。Node.js 標準機能だけでテストできます。

### `apps/studio`

ローカル HTTP サーバーと依存ライブラリを使わないブラウザ UI です。ソースルート外へのパストラバーサルを拒否します。

### `apps/renderer`

`workspace/project.json` を読み込み、汎用 Motion Canvas シーンとして描画します。シーン JSON と描画テンプレートを分離しています。

### `scripts`

インポート、VOICEVOX 音声合成、YouTube 投稿パッケージ生成を CLI として提供します。

## レンダリング方針

Motion Canvas 3.x はエディターからの Render 操作を標準フローとします。ヘッドレス書き出しは次のいずれかを比較して実装します。

- Playwright で固定バージョンの Motion Canvas エディターを操作する
- Motion Canvas 内部 API を薄いアダプターで呼び出す
- Motion Canvas 互換フォークをレンダリング専用に採用する

制作データは `VideoProject` に隔離しているため、レンダリング方式を変更しても台本やシーン編集結果は維持されます。

## セキュリティ境界

- Studio が読み込むファイルは `BTVS_SOURCE_ROOT` 以下に限定する。
- 任意の URL フェッチは行わない。
- Markdown 内のスクリプトは実行しない。
- インライン SVG は静的ファイルとして保存し、`script`、イベント属性、外部参照を除去する。
- ターミナルデモのコマンド実行機能は未実装。追加時はコンテナ隔離を必須とする。
