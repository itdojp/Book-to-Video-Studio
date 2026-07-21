# Book-to-Video Studio

技術書の Markdown / HTML ソースを、編集可能なシーン定義へ変換し、Motion Canvas でプレビュー・動画書き出しするためのローカル制作支援ツールです。

## 現在の実装範囲

- Markdown の見出し、段落、箇条書き、コードブロック、画像、インライン SVG を解析
- 決定論的なルールで `workspace/project.json` を生成
- ブラウザ上でシーン順、見出し、ナレーション、表示本文、尺を編集
- Motion Canvas でタイトル、本文、箇条書き、コード、図解、まとめをプレビュー
- VOICEVOX ENGINE 互換 API を使ったシーン単位の音声合成
- SRT / VTT、YouTube 概要欄、チャプター、サムネイル SVG の書き出し

GitHub 更新検知と YouTube API 投稿は対象外です。動画制作とレビューを支援し、最終投稿は人間が行う前提です。

## 必要環境

- Node.js 22.6 以上
- npm
- 動画書き出し時は FFmpeg
- 音声合成時は VOICEVOX ENGINE または互換 API

## セットアップ

```bash
npm install
npm run import:sample
npm run studio
```

ブラウザで `http://127.0.0.1:8787` を開きます。

別ターミナルで Motion Canvas を起動します。

```bash
npm run video
```

Motion Canvas は `http://127.0.0.1:9000` で開きます。

## 実際の書籍を取り込む

既定では `workspace/sources` 以下だけを読み込みます。書籍リポジトリの対象ファイルを配置するか、環境変数でソースルートを変更します。

```bash
BTVS_SOURCE_ROOT=/path/to/book/repository npm run studio
```

CLI からの取り込み例です。

```bash
BTVS_SOURCE_ROOT=/path/to/book/repository \
  npm run import -- \
  --source docs/chapter0.md \
  --output workspace/project.json \
  --target-minutes 8
```

## 音声合成

VOICEVOX ENGINE を起動し、利用するスタイル ID を明示します。

```bash
npm run voice -- --speaker 3
```

発音置換は `workspace/pronunciations.json` で管理します。音声はシーン単位でキャッシュされ、ナレーションが変わったシーンだけ再合成します。

## Motion Canvas で動画を書き出す

1. `npm run video` を実行
2. Motion Canvas の Video Settings を開く
3. FFmpeg exporter を選択
4. Render を実行

現行 Motion Canvas の公式レンダリングはエディター操作を前提としています。Studio からのヘッドレス書き出しは次の開発項目です。

## YouTube 投稿パッケージ

Motion Canvas で生成した MP4 を指定して、投稿用ファイル一式を作成します。

```bash
npm run export -- --video /path/to/rendered-video.mp4
```

出力例:

```text
output/sample-linux-basics/
  video.mp4
  captions.srt
  captions.vtt
  chapter-markers.txt
  youtube-title.txt
  youtube-description.md
  thumbnail.svg
  project.json
```

## データ設計

書籍ソースと Motion Canvas 実装の間に `VideoProject` JSON を置きます。動画テンプレート、TTS、LLM、レンダラーを交換しても、制作済みシーンを保持できる構成です。

詳細は [`docs/architecture.md`](docs/architecture.md) と [`docs/roadmap.md`](docs/roadmap.md) を参照してください。

## 開発用コマンド

```bash
npm run test
npm run check
npm run video:build
```
