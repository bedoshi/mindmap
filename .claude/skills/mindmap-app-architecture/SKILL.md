---
name: mindmap-app-architecture
description: このリポジトリ（マインドマップ Web アプリ / Electron アプリ）のディレクトリ構成・技術的な決定事項（状態管理、レイアウト計算、保存層の抽象化と XML 形式、Electron のプロセス構成と IPC、lintツール、TypeScript設定の分割など）を把握・変更する際に使う。
---

# 構成

- `src/main.tsx` がエントリーポイント。`src/App.tsx` をルートコンポーネントとしてDOMにマウントする、標準的なVite+Reactの構成。
- 同じ `index.html` / `src/` を **Web 版**（`vite.config.ts`）と **Electron 版**（`electron.vite.config.ts`）の両方で使う。Electron 固有のコードは `electron/` に置き、レンダラー側は `window.mindmapApi` の有無で保存先を切り替えるだけにしている。
- Lintは ESLint ではなく **oxlint** を使用（`.oxlintrc.json` で設定）。ESLint系のプラグインは使えないため、lintルールを追加する場合はoxlintの設定方法に従うこと。
- TypeScript設定は `tsconfig.json` から `tsconfig.app.json`（レンダラー / アプリコード用）、`tsconfig.node.json`（Vite 設定など node 側コード用）、`tsconfig.electron.json`（`electron/` 用。Node 型のみで DOM 型なし）を参照する分割構成。`tsc -b` で 3 つまとめて検査する。
- 実行時の依存パッケージは React と `electron-updater`（Electron のメインプロセスのみ）。Electron 関連（`electron` / `electron-vite` / `electron-builder`）とテスト関連（`vitest` / `jsdom` / `@testing-library/*`）は devDependencies。状態管理ライブラリや描画ライブラリは使っていない。
- 単体テストは **Vitest**（`vitest.config.ts`）。テストファイルは対象と同じディレクトリに `対象名.test.ts(x)` で置く（詳細は「テスト」の節）。

## ディレクトリ構成

```
index.html                 Web 版・Electron 版共通のエントリ HTML
vite.config.ts             Web 版の Vite 設定
electron.vite.config.ts    Electron 版の electron-vite 設定（main / preload / renderer）
electron-builder.yml       インストーラ作成（electron-builder）の設定
vitest.config.ts           単体テストの設定（jsdom 環境、setup ファイル、カバレッジ対象）
electron/
  main.ts                  メインプロセス: ウィンドウ生成、メニュー、IPC ハンドラ登録
  preload.ts               contextBridge で window.mindmapApi を公開
  mapFiles.ts              保存ディレクトリの解決と maps/<id>.xml の読み書き（IPC ハンドラ本体）
  mapFiles.test.ts         ↑のテスト（Node 環境）
  imageFiles.ts            PNG 画像の保存（保存ダイアログを開く IPC ハンドラ、ファイル名の整形、書き込み）
  imageFiles.test.ts       ↑のテスト（Node 環境。ダイアログ部分は対象外）
  updater.ts               自動アップデート（electron-updater。パッケージ化された起動時だけ有効）
  menu.ts                  アプリケーションメニュー（ズーム系ショートカットを除いた最小構成）
src/
  test/
    setup.ts               テスト共通の準備（jest-dom、jsdom に無い API の補完、後片付け）
  （各ディレクトリ）        対象と同じ場所に *.test.ts / *.test.tsx を置く
  main.tsx                 エントリーポイント
  App.tsx                  保存先の生成、useMapLibrary の呼び出し、MindMapEditor の描画
  App.css                  エディタ・ノード・ツールバー・マップ一覧パネルのスタイル
  index.css                CSS変数（ライト/ダーク）とリセット
  model/
    types.ts               MindMap / MindMapNode などのデータ型
    mindmap.ts             ツリー操作の純粋関数（追加・削除・移動・並び替え・折りたたみ・コピー用の部分木の取り出しと貼り付け・複製など）
    clipboard.ts           ノードをクリップボードに載せる・読む形式（アウトラインのテキスト、構造のデータを埋め込んだ HTML、読み込み時の検証）
    layout.ts              自動レイアウト計算（座標・接続線のパス・枝の色）
    search.ts              マップ内検索（一致するノードの列挙、ハイライト用のテキスト分割）
  storage/
    types.ts               MapStorage / MapSummary（保存先の抽象インターフェース）
    xml.ts                 MindMap ⇔ XML の相互変換、タイトル取得
    localStorageStorage.ts Web 版の保存先（localStorage）
    electronStorage.ts     Electron 版の保存先（window.mindmapApi 経由でファイル）
    electronApi.ts         preload が公開する API の型と IPC チャンネル名（electron/ と共有）
    window.d.ts            window.mindmapApi の型宣言
    index.ts               createStorage(): 実行環境に応じた MapStorage を返す
  export/
    mapImage.ts            マップ全体を PNG にする（画像サイズの計算、Canvas への描画、Blob 化、ファイル名の生成）
    saveImage.ts           画像の保存先の切り替え（Electron: 保存ダイアログ / Web: ダウンロード）
  hooks/
    useMindMap.ts          開いている 1 マップの履歴付き状態管理（Undo/Redo）
    useMapLibrary.ts       複数マップの一覧・切り替え・作成・削除と自動保存
  components/
    MindMapEditor.tsx      エディタ本体（選択（複数選択を含む）・編集・キーボード・パン/ズーム・ドラッグ・保存操作・右クリックメニューの項目）
    NodeView.tsx           ノード1つの描画（テキスト / 編集用 textarea / テーブル / 折りたたみボタン）
    TableContent.tsx       テーブルノードの中身（セルの格子と、編集中のセルの textarea）
    ContextMenu.tsx        右クリックメニュー（表示専用。項目と処理は MindMapEditor が渡す）
    Toolbar.tsx            ツールバー（表示専用。状態は MindMapEditor が持つ）
    MapListPanel.tsx       マップ一覧パネル（表示専用）
    SearchBar.tsx          マップ内検索のポップアップ（表示専用。検索の状態は MindMapEditor が持つ）
    HighlightedText.tsx    テキストの検索語に一致する部分を mark で囲んで表示する
```

## データモデル（`src/model/types.ts`）

- `MindMap = { rootId, floatingRootIds, nodes: Record<NodeId, MindMapNode> }` のフラットな構造。親子関係は各ノードの `parentId` と `children`（表示順）で双方向に持つ。
- ツリーの根は `parentId === null` のノードで、`rootId`（メインのルート）と `floatingRootIds`（フローティングノード、作成順）の 2 種類。`allRootIds(map)` で両方をまとめて取れる。メインのルートだけが削除不可で、マップのタイトルになる。
- `MindMapNode.x / y` は根のノードにのみ意味を持つ中心のマップ座標（省略時 0）。子孫の位置は自動レイアウトの結果で、データには持たない。
- `MindMapNode.side`（`left` | `right`）は根（メイン・フローティング）の直下のノードにのみ付与し、ルートのどちら側に出すかを表す。それ以外のノードは親と同じ側に配置されるため持たない。
- ノードID・マップIDは `crypto.randomUUID()` で生成する。
- `MindMapNode.table`（`string[][]`、`rows[行][列]`）があるノードはテーブルノード。`text` は空文字で使わない。全行が同じ列数で 1 行 1 列以上という不変条件は `mindmap.ts` のテーブル操作関数（`addTableChild` / `addFloatingTable` / `updateTableCell` / `insertTableRow` / `removeTableRow` / `insertTableColumn` / `removeTableColumn`）と XML の読み込みで守る。メインのルートはテーブルノードにしない（フローティングノードはなれる。`computeLayout` も XML の読み込みもメインのルートの `table` だけを無視する）。

## 状態管理

### 開いているマップ（`src/hooks/useMindMap.ts`）

- `useReducer` で `{ past, present, future }` の履歴付き状態を持ち、編集アクションごとに `present` を `past` へ積む（上限 100 件）。Undo/Redo はこのスタックの入れ替え。
- 実際のツリー変更は `src/model/mindmap.ts` の純粋関数に委譲する。変更がない場合は同じ参照を返す約束なので、reducer は参照比較で「変更なし」を判定して履歴に積まない。
- 保存は行わない。`MindMapEditor` が `present` の変化を `useMapLibrary` の `reportChange` に通知する。
- 選択中ノード・編集中テキスト・ズーム/パンなどの UI 状態は履歴に含めず、`MindMapEditor` のローカル state で持つ。
- 貼り付け・複製は、新しいノードの ID を reducer の中で生成せず、呼び出し側（`MindMapEditor`）が `countTemplateNodes` / `countDuplicateNodes` で数えた分を `newId()` で作って `paste` / `duplicate` のアクションに渡す（reducer は StrictMode で二重に実行されるため純粋に保つ）。モデル側は `insertTemplates` / `duplicateNodes` が渡された ID を先頭から（親 → 子の深さ優先で）使い、ID が足りない・重複するときは何もしない。
- 複数ノードの削除・付け替え・ルートの座標移動は、`removeMany` / `moveMany` / `moveRoots` の 1 アクションにまとめて Undo を 1 回分にする（モデル側は `removeNodes` / `moveNodesTo` / `moveRoots`）。

### マップの一覧と保存（`src/hooks/useMapLibrary.ts`）

- `MapStorage` を受け取り、一覧（`maps`）・現在のマップ（`current`）・保存状態（`saveState`）を管理する。
- 初期化時に一覧を取得して更新日時が最新のマップを開く。1 つもなければ新規作成する。初期化処理は `useRef` に Promise を保持して、StrictMode の二重実行でもマップが二重に作られないようにしている。
- 自動保存は `reportChange` でデバウンス（600ms）し、`saveNow`（Ctrl+S / 保存ボタン）と `pagehide` で即時に書き出す。保存に失敗した変更は保持して次回再試行する。
- マップの切り替え・作成・削除の前には必ず保留中の変更を書き出す（`flush`）。
- `App` はマップ ID を `key` にして `MindMapEditor` を作り直すことで、履歴・選択・表示位置をマップごとにリセットしている。そのため一覧パネルの開閉状態もマップ切り替え時に閉じる。

## 保存層（`src/storage/`）

- `MapStorage` インターフェース（`list / load / save / remove / describeLocation`）で保存先を抽象化し、`createStorage()` が `window.mindmapApi` の有無で実装を選ぶ。
- **XML が正規の保存形式**。Web 版（localStorage）でも値には XML 文字列を入れ、一覧表示用にタイトルと更新日時を JSON で添えている。書き出し/読み込みのファイルも同じ XML。
- XML では `mindmap` 直下の最初の `node` がメインのルート、2 つ目以降がフローティングノード。シリアライズ時に `computeLayout` を呼び、表示されている全ノードの中心座標を `x / y` として書き出す（根以外は参考情報で、読み込み時は根の `x / y` だけを使う）。0 は省略時と同じなので読み込み時は持たない。
- テーブルノードは `node` の最初の子要素に `<table><row><cell>…</cell></row></table>` を書く（セルは要素の内容としてエスケープ）。`childNodeElements` が `node` 以外の子要素を無視するため、古いアプリでもテキストが空のノードとして読める。
- XML のシリアライズは `xml.ts` で自前の文字列組み立て（インデント付き）、パースはブラウザ標準の `DOMParser`。どちらもレンダラー側で行い、Electron のメインプロセスはファイルの読み書きだけを担当する（Node には DOMParser が無いため）。
- Electron 版の一覧取得は、ファイル一覧を取ったあと各ファイルを読み込んでタイトルを取り出す。マップ数が多くなって遅くなる場合は、メタ情報の別ファイル化を検討する。

## 画像書き出し（`src/export/`）

- `mapImage.ts` は `computeLayout` の結果（`nodes` / `edges` / `bounds`）を Canvas 2D に直接描く。接続線は `layout.ts` が返す SVG パス文字列をそのまま `Path2D` に渡している。画面の DOM は使わないので、パン/ズームや画面外のノードの影響を受けない。
- 画像サイズは `computeImageSize`（`bounds` + 余白 40px、倍率 2 を既定）。Canvas の 1 辺（16,384px）と総画素数（1 億）の上限を超えるときは倍率を下げる。
- テーブルノードは `drawTableNode` が枠線・区切り線・セルの文字（左寄せ、セルの範囲でクリップ）を描く。
- 描画は `drawMapImage`。`NodeView` / `App.css` の見た目（根は 24px の丸み・ダーク色、深さ 1 は枝の色で塗りつぶし、深さ 2 以降は白地に 2px の枠線）と対応しているため、ノードのスタイルを変えるときはここも合わせる。配色は画面のテーマに依存せずライトテーマ固定。
- 書き出しは確定済みの `map` から `computeLayout` を計算し直す（編集中のドラフトや根の移動中の仮座標は含めない）。
- `saveImage.ts` が保存先を切り替える。`window.mindmapApi` があれば `saveImage` IPC（メインプロセスが `dialog.showSaveDialog` を開き、初期位置は OS のダウンロードフォルダ）、なければ `<a download>` によるブラウザのダウンロード。

## Electron 構成（`electron/`）

- メインプロセス（`main.ts`）・preload（`preload.ts`）・レンダラー（`src/`）の 3 層。`contextIsolation: true` / `nodeIntegration: false`。preload は ESM（`.mjs`）で出力されるため `sandbox: false` にしている。
- レンダラーとメインの通信は `ipcRenderer.invoke` / `ipcMain.handle`。チャンネル名と API の型は `src/storage/electronApi.ts` に一元化し、`electron/` 側からも import する。
- 保存ディレクトリ（`mapFiles.ts` の `resolveDataDir`）は OS ごとに次の通り。環境変数 `MINDMAP_DATA_DIR` があれば優先する。
  - Windows: `%LOCALAPPDATA%\mindmap`
  - macOS: `~/Library/Application Support/mindmap`
  - Linux: `$XDG_DATA_HOME/mindmap`（未設定なら `~/.local/share/mindmap`）
- マップファイルは `<データディレクトリ>/maps/<id>.xml`。ID は `[A-Za-z0-9_-]+` に限定してパストラバーサルを防ぎ、書き込みは一時ファイルに書いてから `rename` で置き換える。
- 自動アップデートは `electron/updater.ts` の `checkForUpdates()` を `main.ts` の起動時に呼ぶ。`app.isPackaged` が false のとき（開発・preview）は何もしない。`electron-updater` は CommonJS なので、ESM のメインプロセスからは default import 経由で `autoUpdater` を取り出している。更新元は `electron-builder.yml` の `publish`（GitHub の `bedoshi/mindmap`）で、パッケージ時に `resources/app-update.yml` として埋め込まれる。`latest.yml` のファイル名と Release のアセット名を一致させるため、`win.artifactName` でスペースを含まない名前に固定している。
- アプリケーションメニューは自前で定義している。Electron 既定メニューの `Ctrl+=` / `Ctrl+-` / `Ctrl+0`（ページズーム）がアプリのズームショートカットと衝突するため、ズーム項目を含めていない。
- electron-vite の出力は `out/main/index.js`（ESM）、`out/preload/index.mjs`、`out/renderer/`。`package.json` の `main` は `out/main/index.js`。レンダラーの `root` を `.` にして Web 版と同じ `index.html` を使う。本番ビルドの HTML には `electron.vite.config.ts` 内のプラグインで CSP の meta を埋め込む（開発時は HMR のため付けない）。

## レイアウト（`src/model/layout.ts`）

- 毎レンダリングで `computeLayout(map)` を `useMemo` で計算する純粋関数。各部分木の高さを先に集計してから再帰的に座標を決める。根（メイン・フローティング）ごとに、根の `x / y`（省略時 (0,0)）を中心に置いて配置し、`nodes` / `edges` / `bounds` は全ツリーをまとめて返す。
- 根の直下は `side` で左右に分け、それぞれ縦に積む。根に子を追加するときの側は `mindmap.ts` の `pickSide(map, rootId)` が部分木のノード数の少ない側を選ぶ。
- ノード幅は Canvas の `measureText` でテキスト幅を測って決める。フォント指定（`NODE_FONT` / `ROOT_FONT`）を `NodeView` の inline style にも適用して、計測と描画のフォントを一致させている。CSS 側で padding や border を変えるときは `layout.ts` の定数と整合させること（枠線ありのノードは padding を枠線分だけ減らしている）。
- 複数行のテキストは `splitLines` で行に分け、幅は一番長い行、高さは 1 行のときの高さ + (行数 - 1) × 行の高さ（`NODE_LINE_HEIGHT` / `ROOT_LINE_HEIGHT`）で決める。行の高さは `NodeLayout.lineHeight` として返し、`NodeView` が表示用の span と編集用の textarea に inline style の `line-height` で指定する（`font` の shorthand は line-height を normal に戻すため、ノード要素ではなく子要素に指定する）。表示は `white-space: pre`。
- 編集欄は textarea。`Enter` は既定の改行を止めて確定し、`Shift+Enter` だけ既定の動作（改行）に任せる（メインのルートを含むすべてのノードとセルで同じ）。マップのタイトル（`xml.ts` の `titleOf`）は、ルートのテキストの各行を空白でつないで 1 行にしたもの。
- 接続線は 3 次ベジェ曲線の SVG パス文字列として返す。枝の色は `BRANCH_COLORS` をルート直下ノードの順序で割り当てる。
- 編集中はドラフトテキストでレイアウトを計算し、入力に合わせてノード幅が追従するようにしている。セル編集中も同様に、ドラフトを反映した MindMap でレイアウトする。
- テーブルノードは `measureTable` で大きさを決め、`NodeLayout.table`（`columnWidths` / `rowHeights` / `lineHeight`）にセル配置を返す。列幅はその列の最長セル（複数行なら最長の行）のテキスト幅 + 左右余白（`TABLE_CELL_PAD`）+ 区切り線 1px、行の高さは `TABLE_ROW_HEIGHT` + (その行で最大の行数 - 1) × `NODE_LINE_HEIGHT`、外枠は `TABLE_BORDER`。画面側は CSS grid の `grid-template-columns` / `grid-template-rows` にこの列幅・行の高さをそのまま渡すので、`App.css` の `.table-cell` の padding・区切り線・`.node.table-node` の枠線を変えるときはこれらの定数と合わせること。

## 描画と操作（`src/components/MindMapEditor.tsx`）

- キャンバスは `overflow: hidden` の `.canvas` の中に、`transform: translate(...) scale(...)` を当てた `.viewport` を置き、その中に接続線用の SVG（`overflow: visible`）と絶対配置したノード（HTML）を並べる構成。SVG と HTML を同じ transform 配下に置くことでパン/ズームを 1 箇所で扱う。
- ポインタ操作は `.canvas` の Pointer Events でまとめて処理する（背景ドラッグ＝パン、ノードドラッグ＝付け替え・並び替え・左右の入れ替え、根のドラッグ＝座標移動）。
- ノードのドロップ先は `DropTarget`（ドロップ先 ID・`DropPosition`（`before` / `after` / `child`）・ルートのときの `side`）で表す。`pointermove` でヒットしたノード要素の矩形に対するポインタ位置から決め（上下 30% は兄弟、ルートは左右の半分で側）、`mindmap.ts` の `moveNodeTo` が同じ参照を返す（変化なし・子孫への移動）なら無効にする。ドロップ時は `moveNodeTo` を 1 回だけ履歴に積む。
- `moveNode` の `index` は、移動するノードを取り除いたあとの兄弟の並びでの位置。`side` を省略したとき、同じルートの中の移動なら今の側を保ち、別の親からの移動なら `pickSide` で決める。並びも側も変わらない移動は同じ参照を返す。
- ドロップ位置の表示は `NodeView` の `dropIndicator`（`before` / `after` / `child` / `left` / `right`）で、CSS の `.drop-target`（枠）と `.drop-before` などの `::before`（線）で描く。
- 根のドラッグ中は `rootMove`（仮の座標）をローカル state に持ち、`moveRoot` した MindMap でレイアウトを計算して表示する。履歴に積むのはドロップ時の 1 回だけ（座標は整数に丸める）。
- 余白のダブルクリックも自前判定（pointerdown の間隔と位置）で、フローティングノードを作って編集状態にする。作成直後の mousedown の既定動作（フォーカス移動）を `keepFocusRef` で 1 回止めないと、入力欄が即座に blur されて空のまま消えてしまう。ノード・セルのダブルクリックで編集を始めるときも同じく `keepFocusRef` で直後の mousedown を止める（止めないと、入力欄の `select()` による全選択が mousedown の既定動作で解除される）。`setPointerCapture` を使うため `dblclick` がノード要素に届かないことがあり、ダブルクリックは pointerdown の間隔で自前判定している（`dblclick` もフォールバックで処理）。
- ドロップ先の判定は `document.elementFromPoint` で `[data-node-id]` を探す。ゴースト要素は `pointer-events: none`。
- ホイールイベントは `preventDefault` が必要なため React の `onWheel` ではなく `addEventListener('wheel', ..., { passive: false })` で登録している。
- キーボードショートカットは `window` の `keydown` で処理し、編集中（input にフォーカスがある間）・セル編集中・右クリックメニュー表示中は無効化する。IME 変換中（`isComposing`）の Enter は確定扱いにしない。
- 右クリックは `.canvas` の `onContextMenu` で受け、`[data-node-id]` と `[data-row]`（セル）から対象を決めて `ContextMenu` を `position: fixed` で開く。ノードが無ければ余白のメニュー（`ContextMenuState` の `kind: 'canvas'`）として、右クリック位置をマップ座標に変換して持つ。メニューは window の pointerdown（キャプチャ）・Esc・resize で閉じる。
- マップ内検索は `MindMapEditor` のローカル state（`SearchState`: 検索語・現在の位置・フォーカス用のキー）で持ち、履歴には含めない。一致するノードは `search.ts` の `findMatches` で毎回（`useMemo`）求め、`NodeView` / `TableContent` に検索語を渡して `HighlightedText` で一致部分を `mark.search-hit` にする。`mark` には padding を付けない（レイアウト計算上の幅とずれるため）。
- 選択は `Selection`（`ids`: 選択中のノード全部、`anchor`: 基準のノード）のローカル state で持ち、履歴には含めない。`selectedIds` / `selected`（基準）は、消えたノードや折りたたみで隠れたノードを除いて毎回導出する（単一選択のときは従来どおり、ノードが消えたらルートを選択扱いにする）。`setSelectedId` は選択を 1 つ（または解除）に絞る関数で、`Ctrl`+クリック（macOS は `Cmd`+クリック）だけが `toggleSelection` で集合を増減する。折りたたみで隠れるノードは `toggleCollapse` のときに集合から外す（導出だけだと、展開したときに選択が復活するため）。
- 複数ノードのドラッグは、押したノードが選択済みならその集合、そうでなければそのノード 1 つを `DragState.ids` に持つ。複数選択中の選択済みノードを押したときは選択を保ち、ドラッグせずに離したときだけ `collapseTo` のノード 1 つに絞る。ルートの座標移動の仮表示（`RootMoveVisual`）は絶対座標ではなく移動量（`dx` / `dy`）を持ち、`moveRoots` でレイアウトに反映する。削除・移動の対象は `removableNodeIds` / `movableNodeIds`（子孫を祖先にまとめ、メインのルートまたはルートを除く）で決める。
- コピー・切り取り・貼り付けは、`window` の `copy` / `cut` / `paste` イベントで OS のクリップボードを使う（`event.clipboardData` に書く・読む）。編集中・セル編集中・入力欄の中・右クリックメニューの表示中は何もせず、ブラウザ標準の動作に任せる。Electron の「編集」メニューのロール（`cut` / `copy` / `paste`）も同じイベントを発火する。書き込むのは `text/plain`（アウトライン）と `text/html`（構造のデータの JSON を属性 `data-mindmap-nodes` に埋め込む）で、貼り付けは `parseClipboardHtml` で検証（バージョン・形・ノード数・深さ）してから使う。カスタム MIME 形式にしないのは、右クリックメニューからの貼り付け（`navigator.clipboard.read()`）でも読むため。メニューからのコピー・切り取りは `navigator.clipboard.write()`（`ClipboardItem`）で書く。
- コピーするデータ（`NodeTemplate`）は ID・座標・側を持たない部分木で、`extractTemplates` が `topLevelNodeIds`（子孫は祖先にまとめる）で表示順に取り出す。貼り付けは `insertTemplates`（親は展開、ルート直下の側は `pickSide`）、複製は `duplicateNodes`（元のすぐ後ろの兄弟。フローティングノードは 40px ずらした別のフローティングノード）。貼り付け・複製の後は、新しく作った最上位のノードを複数選択にする。
- 選択が無いときの案内は、既存のメッセージ表示（`showMessage`）を使う。
- 検索結果へのジャンプ（`revealMatch`）は、選択・祖先の展開（`expandAncestors`、履歴に積む）・スクロールを同時に行う。スクロール先は、展開後のマップの `computeLayout` をその場で計算して求める（展開後のレイアウトを effect で待つと、effect 内の setState になり lint の `set-state-in-effect` に当たるため）。
- `Ctrl+F` はキーボード処理の先頭で扱い、編集中や入力欄の中でも検索を開く。`Esc` は検索中なら検索を終え、そうでなければ選択を解除する。余白の pointerdown でも検索を終える。
- テーブルのセル編集は `EditState` とは別の `CellEditState`（ノード ID・行・列・ドラフト）で持つ。セルのダブルクリックは既存のダブルクリック判定の中で `[data-row]` を見てセル編集に振り分ける。`Tab` で次のセルへ移ったあとに古い input の blur が届いても誤って確定しないよう、確定（`commitCellEdit`）はセル位置を照合してから行う。

## テスト

- ランナーは Vitest 4 系、DOM 環境は jsdom、コンポーネントは `@testing-library/react` + `@testing-library/user-event` + `@testing-library/jest-dom`。`globals: false` なので `describe` / `it` / `expect` / `vi` は `vitest` から import する。
- `react-ts-test-lint-rules` スキルとの差分: HTTP 通信が無いため MSW は入れていない。Lint は oxlint のままで ESLint / Prettier は導入していない。カバレッジの閾値も設定していない（`npm run test:coverage` で確認はできる）。
- 共通準備は `src/test/setup.ts`。次の補完をしている。
  - Node 22 以降のグローバル `localStorage`（`--localstorage-file` 無しでは使えない）をメモリ上の Storage に差し替える。
  - jsdom に無い Pointer Capture（`setPointerCapture` など）をモックにする。`MindMapEditor` のポインタ処理がこれを呼ぶため。
  - `document.elementFromPoint` を null を返すモックにする（ダブルクリックの判定が呼ぶため）。
  - `HTMLCanvasElement.prototype.getContext` を null を返すモックにする。`layout.ts` のテキスト幅計測はフォールバック（文字数 × 固定幅）になる。
  - 各テスト後に `cleanup()` と `localStorage.clear()` を行う。
- `electron/` のテストは Node 環境で動かす（ファイル先頭の `// @vitest-environment node`）。setup ファイルは `document` の有無で DOM 向けの処理をスキップする。
- テストの書き方の方針:
  - 純粋関数（`model/`、`storage/xml.ts`）は入出力で検証する。「変更が無ければ同じ参照を返す」という約束も `toBe` で検証している。
  - hook は `renderHook` + `act`。`useMapLibrary` は `MapStorage` をメモリ実装のテストダブルに差し替えて検証する。デバウンス保存は実時間で待つ（`waitFor` の timeout を延長）。
  - クリップボード: `fireEvent.copy` / `cut` / `paste` に `clipboardData`（`setData` / `getData` を持つ簡単なオブジェクト）を渡して検証する。右クリックメニューの非同期 API は `navigator.clipboard`（`write` / `read`）と `ClipboardItem`（jsdom には無い）をスタブする。
  - `MindMapEditor` は `MapLibrary` 型のモックを渡し、キーボード操作（Tab / Enter / Delete / Ctrl+S）とツールバー・一覧パネル・右クリックメニュー（`user.pointer({ keys: '[MouseRight]' })`）・セル編集の操作をユーザー視点で検証する。ノードのドラッグは jsdom に `elementFromPoint` が無いためテストしていない（並び替え・左右の入れ替えの判定は `moveNodeTo` の単体テストで検証し、実際のドラッグは Chromium で確認する）。
  - 画像書き出し（`src/export/`）: 画像サイズの計算は入出力で、描画は呼び出しを記録する偽の Canvas コンテキスト（Proxy）で検証する。jsdom には Canvas の実装が無い（`getContext` は null を返すモック）ので、実際の見た目は Chromium で目視確認すること。保存先の切り替えは `window.mindmapApi` を差し替えて検証する。
  - Electron のメインプロセス（`main.ts` / `menu.ts` / `preload.ts`）は Electron 本体に依存するためテスト対象外。ファイル入出力（`mapFiles.ts`）は一時ディレクトリと `MINDMAP_DATA_DIR` で検証する。
