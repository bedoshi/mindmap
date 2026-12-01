# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## プロジェクト概要

MindMeister 風のマインドマップアプリケーション。フロントエンドは React + Vite + TypeScript で実装し、ブラウザで動く Web 版と、同じコードを Electron で包んだデスクトップ版の両方を提供する。バックエンドはなく、Web 版は localStorage、Electron 版は OS のユーザーデータディレクトリ内の XML ファイル（マップごとに 1 ファイル）にマップを保存する。

## ドキュメントの所在

| 内容 | 場所 |
| --- | --- |
| 機能仕様（何を作るか・どう動くべきか） | `docs/spec.md` |
| 方針・設計の決定記録（なぜそうしたか、経緯） | `docs/decisions.md` |
| 実装構成・技術的な決定事項 | `.claude/skills/mindmap-app-architecture/SKILL.md` |
| ビルド・起動・検証のコマンド | `.claude/skills/mindmap-app-commands/SKILL.md` |
| 概要と各ドキュメントへのリンク | `readme.md` |

## これまでの主な決定事項（詳細は `docs/decisions.md`）

- Web 版を残しつつ Electron 版も提供する。Electron 固有コードは `electron/` に隔離し、保存先の違いは `MapStorage` インターフェースで吸収する。
- 保存先は OS の慣習に従う（Windows `%LOCALAPPDATA%\mindmap`、macOS `~/Library/Application Support/mindmap`、Linux `$XDG_DATA_HOME` または `~/.local/share/mindmap`）。当初案の `LocalLow` / `~/.cache` は採用しなかった。
- マップごとに 1 ファイル（`maps/<UUID>.xml`）で複数マップを扱う。
- 自動保存（約 0.6 秒のデバウンス）に加えて `Ctrl+S` で即時保存できる。
- 保存形式は XML のみ。初期試作の JSON 形式は廃止済みで移行処理は無い。
- 実行時依存は React と、Electron の自動アップデート用の `electron-updater`（メインプロセスのみ）。Lint は oxlint。単体テストは Vitest + Testing Library（MSW・ESLint・Prettier は未導入）。
- コードを変更したら lint・型チェック・テスト（`pnpm test:run`）を通してから完了とする。テストの書き方は `mindmap-app-architecture` スキルの「テスト」の節を参照。
- 後から追加された汎用スキル（`react-ts-*`）と既存のディレクトリ構成・命名には差分がある。各スキルの方針どおり既存規約を優先しており、移行するかどうかは未決定。構成を変える場合は機能変更と分けた独立のタスクで行うこと。

## 作業状況の注意

- `pnpm package`（electron-builder によるインストーラ作成）は Windows で動作確認済み（`release/` にインストーラができる）。GitHub Releases への公開は `.github/workflows/release.yml` が行う。`main` への PR と push では `.github/workflows/ci.yml` が lint・型チェック・テスト・ビルドを確認する（詳細は `mindmap-app-commands` スキル）。自動アップデートの実際の更新（旧版 → 新版）は、自動アップデート入りの版を 2 つリリースするまで未確認。
- Electron 版の動作確認は `npx electron . --remote-debugging-port=9333` で起動し、Chrome DevTools Protocol 経由でレンダラーを操作する方法で行った（手順は `mindmap-app-commands` スキル参照）。

## 詳細情報（Skill）

よく使うコマンドや構成の詳細は、必要な作業内容に応じて以下のSkillが自動的に読み込まれる。

- `mindmap-app-commands` — ビルド・開発サーバー・lintなどのコマンド
- `mindmap-app-architecture` — ディレクトリ構成・技術的な決定事項
- `react-ts-structure-naming-rules` — React + TypeScript のディレクトリ構成（feature 単位）・依存方向・import・命名規則
- `react-ts-component-design-rules` — React + TypeScript のコンポーネント設計（関数コンポーネント・Props の型・責務の分け方・state と副作用・JSX の書き方）
- `react-ts-test-lint-rules` — テストコード（Vitest / Testing Library / MSW）の書き方と ESLint / Prettier の設定ルール

## ドキュメント更新ルール

ソースコードや仕様に変更があった場合は、必ず関連するドキュメントも同じコミット内で更新すること。

- 機能・仕様（何を作るか、どう動くべきか）に関わる変更 → `docs/spec.md` を更新する。`readme.md` は概要とリンクのみなので、提供形態や前提が変わったときだけ更新する。
- 方針や設計を決めた・変えたとき（ユーザーとのやり取りで決まった事項を含む） → `docs/decisions.md` に日付付きで追記する。既存の決定を覆す場合は元の項目に「→ 変更」と書き、新しい項目を追加する。
- アーキテクチャ・構成・使用コマンド（どう実装されているか、どう開発するか）に関わる変更 → `CLAUDE.md` または該当する `.claude/skills/**/SKILL.md` を更新する。
- どちらに書くべきか迷う場合は両方を確認し、必要な方（または両方）を更新する。
- ドキュメントを更新せずにコードや仕様だけを変更した状態でタスクを完了としないこと。
- ドキュメント（`readme.md` / `docs/**` / `CLAUDE.md` / `.claude/skills/**/SKILL.md` を含む）は日本語で記載すること。

## コミットルール

コミットは差分全体を1つにまとめず、関連のある単位ごとに分けること。

- 例: 「プロジェクトのスキャフォルディング（依存パッケージ・設定ファイルなど）」と「ドキュメント・ルールの追加」は別の目的の変更なので、別コミットに分ける。
- 1つのコミットには、1つの目的・1つの意図のみを含めるようにする。無関係な変更を同じコミットに混在させない。
- 上記の「ドキュメント更新ルール」で求めている“同じコミット内でのドキュメント更新”は、そのコード変更自体を説明するドキュメントの更新を指す（例: アーキテクチャを変更したら、同じコミットで `.claude/skills/mindmap-app-architecture/SKILL.md` も更新する）。それ以外の目的の異なるドキュメント変更は別コミットにしてよい。
- コミットする前に `git status` / `git diff` で差分を確認し、意図した単位だけをステージングしてコミットすること（`git add -A` で無差別にまとめない）。
- `package.json` / `package-lock.json` / `.gitignore` など依存パッケージ・リポジトリ設定系のファイルは、他の変更（機能実装やドキュメント更新）と混在させず、それだけで独立したコミットにすること。ただし初回のプロジェクトスキャフォルディングのように、これらのファイルが他の生成ファイル一式と不可分に同時生成される場合は、そのスキャフォルディング一式でのコミットに含めてよい。
- コミットメッセージは日本語で記載すること。

## ブランチ・PR ルール

機能追加をはじめ、このリポジトリで作業を依頼されたときは、ブランチについて特に指示が無ければ次の流れで進めること。

1. 依頼された作業に対応する issue があるかを確認する（`gh issue list --state all` などで、クローズ済みも含めて探す）。
   - 対応する issue があれば、それを使う。
   - 無ければ、issue を作成することをユーザーに報告してから作成する（確認を待つ必要はない）。issue には作業の概要とやることを日本語で書く。
2. issue に紐づいた作業用のブランチを作成する。ブランチ名には issue 番号を入れる（例: `feature/13-issue-rule`）。
   - 基本は `origin/main` をベースにする（`git fetch origin` → `git checkout -b feature/<issue 番号>-<内容> origin/main`）。
   - 直前に別のブランチで行った作業（未マージ）に依存する・関係する場合は、そのブランチから作成する。この場合、PR のベースブランチもそのブランチにするか、元の PR がマージされてから `main` へ向け直すかを、PR の説明に書いておく。
3. 作業ブランチで依頼された作業を行い、上記の「コミットルール」に従ってコミットする。
4. コミット後は、確認を待たずにリモートへ push する。
5. push 後は、確認を待たずに PR を作成する（ベースは原則 `main`）。PR の説明には概要・変更内容・確認したこと（未確認の点を含む）を日本語で書き、関連する issue へのリンクを置く（issue を完了させる PR なら `Closes #<番号>` と書き、マージ時に issue が自動でクローズされるようにする）。

- `main` へ直接コミット・push しない。
- ユーザーからブランチ名・ベースブランチ・issue や push・PR の要否について指示があれば、そちらを優先する。
- PR のマージはユーザーが行う。Claude からはマージしない。
- リリースの作業（下記「リリース手順ルール」）では issue を確認・作成しない（手順 1 を省き、ブランチ名も `release/v<バージョン>` のまま）。

## リリース手順ルール

リリースの作業を依頼されたときは、次の順で進めること（コマンドの詳細は `mindmap-app-commands` スキルの「リリース」の節）。

バージョンは 3 つの数字をドットで区切ったもの（例: `0.3.0`）で、このリポジトリでは左から順に **メインバージョン**・**サブバージョン**・**マイナーバージョン** と呼ぶ（一般的なセマンティックバージョニングの「メジャー・マイナー・パッチ」とは呼び方が異なるので注意）。

1. **リリース対象の確認**: リリースに含めたい内容がすべて `main` にマージ済みかを、ユーザーに確認する。確認の際は、前回のタグ以降に `main` へ入った PR の一覧（`git log <前回のタグ>..origin/main --first-parent` など）と、未マージの PR があればその一覧を添える。
2. **バージョンの確認**: リリースするバージョンをユーザーに確認する。提示する既定値は、現在のバージョンのマイナーバージョン（3 つ目の数字）を 1 つ上げたもの（例: `0.3.0` → `0.3.1`）。
3. **メタデータの確認**: `main` の `package.json` の `version` などのメタデータが、確認したバージョンになっているかをリポジトリ上のコードで確認する（インストーラ名や自動アップデートの `latest.yml` は `package.json` の `version` から決まる）。
4. **変更が必要な場合**: 最新の `main` から `release/v<バージョン>` ブランチを作り、バージョンの更新をコミットして push し、PR を作成する（上記「ブランチ・PR ルール」に従う。ただし issue は作らない。マージはユーザーが行う）。変更が不要ならこの手順は省く。
5. **タグの作成とリリース**: PR が `main` にマージされた（または変更が不要だった）ことを `git pull` 後の `main` と `package.json` で確認し、`main` の CI が成功していることも確かめてから、そのコミットに `v<バージョン>` タグを作成して push する。タグの push で `.github/workflows/release.yml` が GitHub Release を作成するので、ワークフローの成功と添付ファイル（`*.exe`・`*.exe.blockmap`・`latest.yml`）を確認し、Release の説明を変更点の要約に差し替える。

- タグの push はインストーラの一般公開と既存ユーザーへの自動アップデートの配信を兼ね、取り消しにくい。上記 1〜2 でユーザーの確認が取れていない状態ではタグを push しない。
- ユーザーからバージョンや手順について指示があれば、そちらを優先する。

## コミュニケーションルール

ターミナル上でのやり取り（ユーザーへの応答・説明・進捗報告など）は日本語で出力すること。
