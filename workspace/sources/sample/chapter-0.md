---
title: 図解でわかる Linux 基礎 第0章
description: コンピュータ、OS、サーバーの関係を学ぶサンプル章です。
---

# 図解でわかる Linux 基礎 第0章

この章では、Linux を学ぶ前提としてコンピュータの構成と OS の役割を確認します。

## PC の中身

PC は主に CPU、メモリ、ストレージで構成されます。CPU は計算を担当し、メモリは処理中のデータを保持します。ストレージはデータを長期間保存します。

- CPU は命令を実行する
- メモリは作業中のデータを保持する
- ストレージはデータを保存する

<svg xmlns="http://www.w3.org/2000/svg" width="960" height="480" viewBox="0 0 960 480">
  <rect x="40" y="80" width="240" height="160" rx="24" fill="#0ea5e9"/>
  <rect x="360" y="80" width="240" height="160" rx="24" fill="#22c55e"/>
  <rect x="680" y="80" width="240" height="160" rx="24" fill="#f59e0b"/>
  <text x="160" y="175" text-anchor="middle" font-size="46" fill="white">CPU</text>
  <text x="480" y="175" text-anchor="middle" font-size="46" fill="white">メモリ</text>
  <text x="800" y="175" text-anchor="middle" font-size="46" fill="white">ストレージ</text>
  <path d="M280 160 L350 160" stroke="#cbd5e1" stroke-width="12"/>
  <path d="M600 160 L670 160" stroke="#cbd5e1" stroke-width="12"/>
</svg>

## OS の役割

OS はアプリケーションとハードウェアの間に入り、CPU、メモリ、ストレージなどの資源を管理します。

```bash
uname -a
cat /etc/os-release
```

## サーバーとは

サーバーは、ネットワークを通じて他のコンピュータへ機能や情報を提供するコンピュータです。
