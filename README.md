# Spool Knitting（正N角形チューブ & リリアン編み器 STLジェネレーター）

指定した外接円筒の直径（cm）に内接する正N角形チューブ、およびリリアン編み（てあみくん風）用の突起付きリングの3Dモデルをブラウザ上でリアルタイムプレビューし、3Dプリント用STL（mm単位）として書き出せる静的Webアプリです。

- **公開URL（GitHub Pages）**: https://handicraft-recordbook.github.io/spool-knitting/

## 主な機能
- **正N角形チューブ生成**: 外接円筒直径（cm）・角数（3〜128角形）・垂直壁厚み（mm）・長さ（cm）を指定可能
- **リリアン編み用の突起（オプション）**:
  - 配置位置を「頂点」または「辺の中央」から選択可能
  - 突起の幅・高さ・先端の返し（約43°のサポート不要傾斜）・エッジ面取り量を調整可能
- **リアルタイムプレビュー**: インタラクティブな3D WebGLビュー（Canvas 2Dフォールバック対応）＋ 上面2D断面SVG図
- **STLエクスポート**: 水密多様体（Watertight Manifold）メッシュを Binary STL / ASCII STL（単位: mm）で即座にダウンロード

## ローカルでの使い方・テスト
外部依存やビルド工程はありません。`index.html` を直接ブラウザで開くか、ローカルサーバーを起動してアクセスしてください。

```bash
python3 -m http.server 18432 --bind 127.0.0.1
```

ユニット・水密多様体テスト（Node.js）:

```bash
node --test tests/geometry.test.js
```
