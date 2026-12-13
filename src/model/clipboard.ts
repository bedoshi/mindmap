import { splitLines } from './layout'
import type { NodeTemplate } from './mindmap'

/**
 * ノードをクリップボードに載せる・クリップボードから読むための形式。
 * 1 回のコピーで次の 2 種類を書き込む。
 * - text/plain: 他のアプリに貼り付けたときに読めるアウトライン（Markdown の箇条書き）
 * - text/html: アウトラインの HTML 表現。要素の属性（data-mindmap-nodes）に、このアプリが貼り付けに使う
 *   構造のデータ（JSON）を埋め込む。カスタム MIME 形式ではなく text/html に載せるのは、
 *   非同期のクリップボード API（右クリックメニューからの貼り付け）でも読めるようにするため
 */

/** JSON に埋め込む形式のバージョン。互換性の無い変更をしたら上げる */
export const CLIPBOARD_VERSION = 1

/** HTML の要素に持たせる属性名 */
export const CLIPBOARD_ATTRIBUTE = 'data-mindmap-nodes'

/** 貼り付けるノード数の上限（壊れた・悪意のあるデータでの暴走を防ぐ） */
const MAX_NODES = 10000
/** 木の深さの上限（再帰の深さを抑える） */
const MAX_DEPTH = 200

export interface ClipboardPayload {
  text: string
  html: string
}

// ---- 書き込み ----

/** 複数行の文字列を、先頭の行と続きの行に分ける（空文字は 1 行の空文字） */
function linesOf(text: string): string[] {
  return splitLines(text)
}

/** テーブルの行を `| a | b |` の形にする。セル内の改行は空白に置き換える */
function tableRows(table: string[][]): string[] {
  return table.map((cells) => `| ${cells.map((cell) => linesOf(cell).join(' ')).join(' | ')} |`)
}

/**
 * ノードの部分木を、Markdown の箇条書き（階層ごとに半角スペース 2 個のインデント）にする。
 * 子が無く、テーブルでもない 1 ノードだけのときは、箇条書きにせずテキストだけにする
 */
export function toOutlineText(templates: readonly NodeTemplate[]): string {
  if (templates.length === 1 && templates[0].children.length === 0 && !templates[0].table) {
    return templates[0].text
  }
  const lines: string[] = []
  const write = (template: NodeTemplate, depth: number) => {
    const indent = '  '.repeat(depth)
    const body = template.table ? tableRows(template.table) : linesOf(template.text)
    const [first, ...rest] = body
    lines.push(first === '' ? `${indent}-` : `${indent}- ${first}`)
    for (const line of rest) lines.push(`${indent}  ${line}`)
    for (const child of template.children) write(child, depth + 1)
  }
  for (const template of templates) write(template, 0)
  return lines.join('\n')
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function nodeHtml(template: NodeTemplate): string {
  const content = template.table
    ? `<table>${template.table
        .map((cells) => `<tr>${cells.map((cell) => `<td>${escapeHtml(cell).replace(/\n/g, '<br>')}</td>`).join('')}</tr>`)
        .join('')}</table>`
    : escapeHtml(template.text).replace(/\r?\n/g, '<br>')
  const children = template.children.length > 0 ? listHtml(template.children) : ''
  return `<li>${content}${children}</li>`
}

function listHtml(templates: readonly NodeTemplate[]): string {
  return `<ul>${templates.map(nodeHtml).join('')}</ul>`
}

/** クリップボードに書き込む内容（text/plain と text/html）を作る */
export function toClipboardPayload(templates: readonly NodeTemplate[]): ClipboardPayload {
  const json = JSON.stringify({ version: CLIPBOARD_VERSION, nodes: templates })
  return {
    text: toOutlineText(templates),
    html: `<meta charset="utf-8"><div ${CLIPBOARD_ATTRIBUTE}="${escapeHtml(json)}">${listHtml(templates)}</div>`,
  }
}

// ---- 読み込み ----

/** 不正なデータや大きすぎるデータは null。countRef で総ノード数を数える */
function validateTemplate(value: unknown, depth: number, countRef: { count: number }): NodeTemplate | null {
  if (typeof value !== 'object' || value === null || depth > MAX_DEPTH) return null
  const { text, collapsed, table, children } = value as Record<string, unknown>
  if (typeof text !== 'string' || typeof collapsed !== 'boolean' || !Array.isArray(children)) return null
  if (++countRef.count > MAX_NODES) return null

  const template: NodeTemplate = { text, collapsed, children: [] }
  if (table !== undefined) {
    if (!Array.isArray(table) || table.length === 0) return null
    const columns = Array.isArray(table[0]) ? table[0].length : 0
    if (columns === 0) return null
    for (const row of table) {
      if (!Array.isArray(row) || row.length !== columns) return null
      if (!row.every((cell) => typeof cell === 'string')) return null
    }
    template.table = (table as string[][]).map((row) => [...row])
    template.text = ''
  }
  for (const child of children) {
    const parsed = validateTemplate(child, depth + 1, countRef)
    if (!parsed) return null
    template.children.push(parsed)
  }
  return template
}

/**
 * クリップボードの text/html から、このアプリがコピーしたノードのデータを取り出す。
 * このアプリのデータが含まれていない・形式やバージョンが違う・中身が不正なときは null
 */
export function parseClipboardHtml(html: string): NodeTemplate[] | null {
  if (!html.includes(CLIPBOARD_ATTRIBUTE)) return null
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const json = doc.querySelector(`[${CLIPBOARD_ATTRIBUTE}]`)?.getAttribute(CLIPBOARD_ATTRIBUTE)
  if (!json) return null
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const { version, nodes } = data as Record<string, unknown>
  if (version !== CLIPBOARD_VERSION || !Array.isArray(nodes) || nodes.length === 0) return null
  const countRef = { count: 0 }
  const templates: NodeTemplate[] = []
  for (const node of nodes) {
    const template = validateTemplate(node, 0, countRef)
    if (!template) return null
    templates.push(template)
  }
  return templates
}
