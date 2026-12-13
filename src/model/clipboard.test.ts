import { describe, expect, it } from 'vitest'
import { CLIPBOARD_ATTRIBUTE, parseClipboardHtml, toClipboardPayload, toOutlineText } from './clipboard'
import type { NodeTemplate } from './mindmap'

const leaf = (text: string, extra: Partial<NodeTemplate> = {}): NodeTemplate => ({
  text,
  collapsed: false,
  children: [],
  ...extra,
})

describe('toOutlineText', () => {
  it('子が無く、テーブルでもない 1 ノードだけのときは、テキストだけにする', () => {
    expect(toOutlineText([leaf('単独のノード')])).toBe('単独のノード')
    expect(toOutlineText([leaf('1 行目\n2 行目')])).toBe('1 行目\n2 行目')
  })

  it('階層を Markdown の箇条書き（階層ごとに半角スペース 2 個）にする', () => {
    const tree: NodeTemplate = leaf('開発計画', {
      children: [
        leaf('設計', { children: [leaf('データ構造'), leaf('画面')] }),
        leaf('実装'),
      ],
    })

    expect(toOutlineText([tree])).toBe(
      ['- 開発計画', '  - 設計', '    - データ構造', '    - 画面', '  - 実装'].join('\n'),
    )
  })

  it('複数のノードは、最上位の項目として並べる', () => {
    expect(toOutlineText([leaf('A'), leaf('B')])).toBe('- A\n- B')
  })

  it('複数行のテキストは、2 行目以降を本文の位置に揃えて続ける', () => {
    const tree = leaf('親', { children: [leaf('1 行目\n2 行目')] })

    expect(toOutlineText([tree])).toBe('- 親\n  - 1 行目\n    2 行目')
  })

  it('空のテキストのノードは、記号だけにする', () => {
    expect(toOutlineText([leaf('親', { children: [leaf('')] })])).toBe('- 親\n  -')
  })

  it('テーブルは行ごとに | で区切る。セル内の改行は空白にする', () => {
    const table = leaf('', {
      table: [
        ['見出し', '値'],
        ['a\nb', ''],
      ],
    })

    expect(toOutlineText([table])).toBe('- | 見出し | 値 |\n  | a b |  |')
  })

  it('テーブル 1 つだけのときも箇条書きにする', () => {
    expect(toOutlineText([leaf('', { table: [['x']] })])).toBe('- | x |')
  })
})

describe('toClipboardPayload / parseClipboardHtml', () => {
  const templates: NodeTemplate[] = [
    leaf('親 "引用" & <タグ>', {
      collapsed: true,
      children: [
        leaf('子\n2 行目'),
        leaf('', {
          table: [
            ['a', ''],
            ['b', 'c'],
          ],
        }),
      ],
    }),
    leaf('別の最上位'),
  ]

  it('書き込んだ内容を読み戻すと、元のデータに戻る', () => {
    const payload = toClipboardPayload(templates)

    expect(parseClipboardHtml(payload.html)).toEqual(templates)
  })

  it('text/plain はアウトライン、text/html は構造のデータを属性に持つ', () => {
    const payload = toClipboardPayload(templates)

    expect(payload.text).toBe(toOutlineText(templates))
    expect(payload.html).toContain(CLIPBOARD_ATTRIBUTE)
    expect(payload.html).toContain('<li>')
  })

  it('ブラウザが付けるフラグメントのコメントなどが前後にあっても読める', () => {
    const payload = toClipboardPayload(templates)
    const html = `<html><body><!--StartFragment-->${payload.html}<!--EndFragment--></body></html>`

    expect(parseClipboardHtml(html)).toEqual(templates)
  })

  it('このアプリのデータが無い HTML・空文字は null', () => {
    expect(parseClipboardHtml('')).toBeNull()
    expect(parseClipboardHtml('<p>ふつうの HTML</p>')).toBeNull()
  })

  const wrap = (json: string) =>
    `<div ${CLIPBOARD_ATTRIBUTE}="${json.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></div>`

  it('JSON が壊れている・バージョンが違う・ノードが空のときは null', () => {
    expect(parseClipboardHtml(wrap('{not json'))).toBeNull()
    expect(parseClipboardHtml(wrap(JSON.stringify({ version: 2, nodes: [leaf('x')] })))).toBeNull()
    expect(parseClipboardHtml(wrap(JSON.stringify({ version: 1, nodes: [] })))).toBeNull()
    expect(parseClipboardHtml(wrap(JSON.stringify([leaf('x')])))).toBeNull()
  })

  it('ノードの形が不正なときは null', () => {
    const bad = (node: unknown) => wrap(JSON.stringify({ version: 1, nodes: [node] }))

    expect(parseClipboardHtml(bad({ text: 1, collapsed: false, children: [] }))).toBeNull()
    expect(parseClipboardHtml(bad({ text: 'x', collapsed: 'no', children: [] }))).toBeNull()
    expect(parseClipboardHtml(bad({ text: 'x', collapsed: false }))).toBeNull()
    expect(parseClipboardHtml(bad({ text: 'x', collapsed: false, children: [null] }))).toBeNull()
    expect(parseClipboardHtml(bad(null))).toBeNull()
  })

  it('テーブルが空・行ごとの列数が違う・セルが文字列でないときは null', () => {
    const table = (value: unknown) =>
      wrap(
        JSON.stringify({ version: 1, nodes: [{ text: '', collapsed: false, children: [], table: value }] }),
      )

    expect(parseClipboardHtml(table([]))).toBeNull()
    expect(parseClipboardHtml(table([[]]))).toBeNull()
    expect(parseClipboardHtml(table([['a'], ['b', 'c']]))).toBeNull()
    expect(parseClipboardHtml(table([[1]]))).toBeNull()
    expect(parseClipboardHtml(table('x'))).toBeNull()
  })

  it('テーブルノードのテキストは空にそろえる', () => {
    const html = wrap(
      JSON.stringify({
        version: 1,
        nodes: [{ text: '無視される', collapsed: false, children: [], table: [['a']] }],
      }),
    )

    expect(parseClipboardHtml(html)?.[0].text).toBe('')
  })

  it('深すぎる木・ノードが多すぎるデータは null', () => {
    let deep: unknown = { text: 'x', collapsed: false, children: [] }
    for (let i = 0; i < 300; i++) deep = { text: 'x', collapsed: false, children: [deep] }
    const many = {
      text: 'r',
      collapsed: false,
      children: Array.from({ length: 10001 }, () => ({ text: 'x', collapsed: false, children: [] })),
    }

    expect(parseClipboardHtml(wrap(JSON.stringify({ version: 1, nodes: [deep] })))).toBeNull()
    expect(parseClipboardHtml(wrap(JSON.stringify({ version: 1, nodes: [many] })))).toBeNull()
  })
})
