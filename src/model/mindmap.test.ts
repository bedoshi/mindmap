import { describe, expect, it } from 'vitest'
import {
  addChild,
  addFloatingRoot,
  allRootIds,
  addSibling,
  addFloatingTable,
  addTableChild,
  collectSubtree,
  countSubtree,
  createMindMap,
  createTable,
  expandAncestors,
  insertTableColumn,
  insertTableRow,
  isDescendant,
  moveNode,
  movableNodeIds,
  moveNodeTo,
  moveNodesTo,
  moveRoot,
  moveRoots,
  nodeToSelectAfterRemove,
  nodeToSelectAfterRemoveNodes,
  removableNodeIds,
  removeNode,
  removeNodes,
  removeTableColumn,
  removeTableRow,
  toggleCollapse,
  topLevelNodeIds,
  updateTableCell,
  updateText,
  visibleChildren,
} from './mindmap'

/**
 * テスト用のマップ。ルート直下に a（右）と b（左）、a の下に a1, a2 を持つ。
 *
 *        a1
 *   b - root - a
 *        a2
 */
function buildMap() {
  let map = createMindMap('root')
  const rootId = map.rootId
  map = addChild(map, rootId, 'a', 'A')
  map = addChild(map, rootId, 'b', 'B')
  map = addChild(map, 'a', 'a1', 'A1')
  map = addChild(map, 'a', 'a2', 'A2')
  return { map, rootId }
}

describe('createMindMap', () => {
  it('ルートノードだけを持つマップを作る', () => {
    const map = createMindMap('中心')

    const root = map.nodes[map.rootId]
    expect(Object.keys(map.nodes)).toHaveLength(1)
    expect(root).toMatchObject({ text: '中心', parentId: null, children: [], collapsed: false })
  })
})

describe('addChild', () => {
  it('親の children の末尾に追加し、新しいノードの parentId に親を設定する', () => {
    const { map } = buildMap()

    const next = addChild(map, 'a', 'a3', 'A3')

    expect(next.nodes['a'].children).toEqual(['a1', 'a2', 'a3'])
    expect(next.nodes['a3']).toMatchObject({ text: 'A3', parentId: 'a', children: [] })
  })

  it('折りたたまれた親に追加すると、親が展開される', () => {
    const { map } = buildMap()
    const collapsed = toggleCollapse(map, 'a')

    const next = addChild(collapsed, 'a', 'a3')

    expect(next.nodes['a'].collapsed).toBe(false)
  })

  it('存在しない親を指定すると、同じマップをそのまま返す', () => {
    const { map } = buildMap()

    expect(addChild(map, 'nope', 'x')).toBe(map)
  })

  it('ルート直下に追加すると、ノード数が少ない側に side が付く', () => {
    const { map, rootId } = buildMap()

    // 右側は a, a1, a2 の 3 つ、左側は b の 1 つなので左に追加される
    const next = addChild(map, rootId, 'c', 'C')

    expect(next.nodes['a'].side).toBe('right')
    expect(next.nodes['b'].side).toBe('left')
    expect(next.nodes['c'].side).toBe('left')
  })

  it('ルート以外の子には side を付けない', () => {
    const { map } = buildMap()

    expect(map.nodes['a1']).not.toHaveProperty('side')
  })
})

describe('addSibling', () => {
  it('指定したノードの直後に兄弟を挿入する', () => {
    const { map } = buildMap()

    const next = addSibling(map, 'a1', 'a1b', 'A1b')

    expect(next.nodes['a'].children).toEqual(['a1', 'a1b', 'a2'])
    expect(next.nodes['a1b'].parentId).toBe('a')
  })

  it('ルートを指定すると、ルートの子として追加する', () => {
    const { map, rootId } = buildMap()

    const next = addSibling(map, rootId, 'c', 'C')

    expect(next.nodes['c'].parentId).toBe(rootId)
    expect(next.nodes[rootId].children).toContain('c')
  })

  it('ルート直下のノードの兄弟は、同じ side を引き継ぐ', () => {
    const { map } = buildMap()

    const next = addSibling(map, 'b', 'b2', 'B2')

    expect(next.nodes['b2'].side).toBe('left')
  })
})

describe('updateText', () => {
  it('テキストを更新する', () => {
    const { map } = buildMap()

    const next = updateText(map, 'a1', '変更後')

    expect(next.nodes['a1'].text).toBe('変更後')
  })

  it('同じテキストを指定すると、同じマップをそのまま返す', () => {
    const { map } = buildMap()

    expect(updateText(map, 'a1', 'A1')).toBe(map)
  })
})

describe('removeNode', () => {
  it('ノードを子孫ごと削除し、親の children からも取り除く', () => {
    const { map, rootId } = buildMap()

    const next = removeNode(map, 'a')

    expect(next.nodes).not.toHaveProperty('a')
    expect(next.nodes).not.toHaveProperty('a1')
    expect(next.nodes).not.toHaveProperty('a2')
    expect(next.nodes[rootId].children).toEqual(['b'])
  })

  it('ルートは削除できず、同じマップをそのまま返す', () => {
    const { map, rootId } = buildMap()

    expect(removeNode(map, rootId)).toBe(map)
  })
})

describe('nodeToSelectAfterRemove', () => {
  it('上の兄弟がいればそれを返す', () => {
    const { map } = buildMap()

    expect(nodeToSelectAfterRemove(map, 'a2')).toBe('a1')
    expect(nodeToSelectAfterRemove(map, 'b')).toBe('a')
  })

  it('上の兄弟がいなければ下の兄弟を返す', () => {
    const { map } = buildMap()

    expect(nodeToSelectAfterRemove(map, 'a1')).toBe('a2')
    expect(nodeToSelectAfterRemove(map, 'a')).toBe('b')
  })

  it('兄弟がいなければ親を返す', () => {
    const { map, rootId } = buildMap()
    const only = removeNode(map, 'a2')

    expect(nodeToSelectAfterRemove(only, 'a1')).toBe('a')
    expect(nodeToSelectAfterRemove(createMindMap('x'), rootId)).toBeNull()
  })

  it('ルートや存在しない id は null を返す', () => {
    const { map, rootId } = buildMap()

    expect(nodeToSelectAfterRemove(map, rootId)).toBeNull()
    expect(nodeToSelectAfterRemove(map, 'nothing')).toBeNull()
  })
})

describe('toggleCollapse', () => {
  it('子を持つノードの折りたたみ状態を切り替え、表示される子が無くなる', () => {
    const { map } = buildMap()

    const collapsed = toggleCollapse(map, 'a')

    expect(collapsed.nodes['a'].collapsed).toBe(true)
    expect(visibleChildren(collapsed, 'a')).toEqual([])
    expect(toggleCollapse(collapsed, 'a').nodes['a'].collapsed).toBe(false)
  })

  it('子を持たないノードは切り替えず、同じマップをそのまま返す', () => {
    const { map } = buildMap()

    expect(toggleCollapse(map, 'a1')).toBe(map)
  })
})

describe('moveNode', () => {
  it('別の親の末尾に付け替える', () => {
    const { map } = buildMap()

    const next = moveNode(map, 'a1', 'b')

    expect(next.nodes['a'].children).toEqual(['a2'])
    expect(next.nodes['b'].children).toEqual(['a1'])
    expect(next.nodes['a1'].parentId).toBe('b')
  })

  it('index を指定すると、その位置に挿入する', () => {
    const { map } = buildMap()
    const withB1 = addChild(map, 'b', 'b1', 'B1')

    const next = moveNode(withB1, 'a1', 'b', 0)

    expect(next.nodes['b'].children).toEqual(['a1', 'b1'])
  })

  it('自分の子孫へは移動できず、同じマップをそのまま返す', () => {
    const { map } = buildMap()

    expect(moveNode(map, 'a', 'a1')).toBe(map)
    expect(moveNode(map, 'a', 'a')).toBe(map)
  })

  it('ルートは移動できず、同じマップをそのまま返す', () => {
    const { map, rootId } = buildMap()

    expect(moveNode(map, rootId, 'a')).toBe(map)
  })

  it('ルート直下へ移動すると side が付き、ルート以外へ移動すると side が外れる', () => {
    const { map, rootId } = buildMap()

    const toRoot = moveNode(map, 'a1', rootId)
    const fromRoot = moveNode(map, 'b', 'a')

    expect(toRoot.nodes['a1'].side).toBe('left')
    expect(fromRoot.nodes['b']).not.toHaveProperty('side')
  })

  it('移動先の親が折りたたまれていれば展開する', () => {
    const { map } = buildMap()
    const collapsed = toggleCollapse(map, 'a')

    const next = moveNode(collapsed, 'b', 'a')

    expect(next.nodes['a'].collapsed).toBe(false)
  })

  it('同じ親の中で並べ替えられる。index は自分を除いた並びでの位置', () => {
    const { map } = buildMap()

    expect(moveNode(map, 'a2', 'a', 0).nodes['a'].children).toEqual(['a2', 'a1'])
    expect(moveNode(map, 'a1', 'a').nodes['a'].children).toEqual(['a2', 'a1'])
  })

  it('同じ親の同じ位置への移動は、同じマップをそのまま返す', () => {
    const { map } = buildMap()

    expect(moveNode(map, 'a1', 'a', 0)).toBe(map)
    expect(moveNode(map, 'a2', 'a')).toBe(map)
  })

  it('ルート直下では side を指定して左右を入れ替えられる。省略時は同じルートの中なら今の側のまま', () => {
    const { map, rootId } = buildMap()

    const toLeft = moveNode(map, 'a', rootId, undefined, 'left')

    expect(toLeft.nodes['a'].side).toBe('left')
    expect(moveNode(map, 'a', rootId, 0).nodes['a'].side).toBe('right')
    expect(moveNode(map, 'a', rootId, 0, 'right')).toBe(map)
  })
})

describe('moveNodeTo', () => {
  /** ルート直下に右の r1, r2、左の l1。r1 の下に c1, c2, c3 */
  function buildSides() {
    let map = createMindMap('中心')
    const rootId = map.rootId
    map = addChild(map, rootId, 'r1', 'R1')
    map = addChild(map, rootId, 'l1', 'L1')
    map = addChild(map, rootId, 'r2', 'R2')
    map = moveNode(map, 'r2', rootId, undefined, 'right')
    map = addChild(map, 'r1', 'c1', 'C1')
    map = addChild(map, 'r1', 'c2', 'C2')
    map = addChild(map, 'r1', 'c3', 'C3')
    return { map, rootId }
  }

  it('before / after で兄弟の前・後ろに並べ替える', () => {
    const { map } = buildSides()

    expect(moveNodeTo(map, 'c3', 'c1', 'before').nodes['r1'].children).toEqual(['c3', 'c1', 'c2'])
    expect(moveNodeTo(map, 'c1', 'c2', 'after').nodes['r1'].children).toEqual(['c2', 'c1', 'c3'])
    expect(moveNodeTo(map, 'c1', 'c3', 'after').nodes['r1'].children).toEqual(['c2', 'c3', 'c1'])
  })

  it('並びが変わらないドロップは同じマップをそのまま返す', () => {
    const { map } = buildSides()

    expect(moveNodeTo(map, 'c1', 'c2', 'before')).toBe(map)
    expect(moveNodeTo(map, 'c2', 'c1', 'after')).toBe(map)
    expect(moveNodeTo(map, 'c1', 'c1', 'after')).toBe(map)
  })

  it('別の親のノードの前・後ろに置くと、その親の子として付け替える', () => {
    const { map } = buildSides()

    const next = moveNodeTo(map, 'c2', 'r2', 'before')

    expect(next.nodes['c2'].parentId).toBe(next.rootId)
    expect(next.nodes['c2'].side).toBe('right')
    expect(next.nodes['r1'].children).toEqual(['c1', 'c3'])
    const rootChildren = next.nodes[next.rootId].children
    expect(rootChildren.indexOf('c2')).toBe(rootChildren.indexOf('r2') - 1)
  })

  it('反対側にあるルート直下のノードの前・後ろに置くと、そのノードと同じ側に移る', () => {
    const { map } = buildSides()

    const next = moveNodeTo(map, 'r2', 'l1', 'after')

    expect(next.nodes['r2'].side).toBe('left')
    const rootChildren = next.nodes[next.rootId].children
    expect(rootChildren.indexOf('r2')).toBe(rootChildren.indexOf('l1') + 1)
  })

  it('ルートを子にするドロップでは side の側に置く。同じ側なら変化なし', () => {
    const { map, rootId } = buildSides()

    expect(moveNodeTo(map, 'r1', rootId, 'child', 'left').nodes['r1'].side).toBe('left')
    expect(moveNodeTo(map, 'l1', rootId, 'child', 'right').nodes['l1'].side).toBe('right')
    // すでに末尾にあり、側も同じなら変化しない
    expect(moveNodeTo(map, 'r2', rootId, 'child', 'right')).toBe(map)
  })

  it('ルートに対して before / after を指定しても子として扱う', () => {
    const { map, rootId } = buildSides()

    const next = moveNodeTo(map, 'c1', rootId, 'before', 'left')

    expect(next.nodes['c1']).toMatchObject({ parentId: rootId, side: 'left' })
  })

  it('child で別のノードの子にする。自分の子孫へは移動できない', () => {
    const { map } = buildSides()

    expect(moveNodeTo(map, 'c1', 'l1', 'child').nodes['l1'].children).toEqual(['c1'])
    expect(moveNodeTo(map, 'r1', 'c1', 'child')).toBe(map)
    expect(moveNodeTo(map, 'r1', 'c1', 'after')).toBe(map)
  })
})

describe('isDescendant / collectSubtree / countSubtree', () => {
  it('isDescendant は自分自身と子孫に対して true、それ以外は false を返す', () => {
    const { map } = buildMap()

    expect(isDescendant(map, 'a', 'a')).toBe(true)
    expect(isDescendant(map, 'a', 'a2')).toBe(true)
    expect(isDescendant(map, 'a', 'b')).toBe(false)
  })

  it('collectSubtree は自分自身を先頭に、子を表示順の深さ優先で列挙する', () => {
    const { map } = buildMap()

    expect(collectSubtree(map, 'a')).toEqual(['a', 'a1', 'a2'])
    expect(countSubtree(map, 'a')).toBe(3)
  })
})

describe('フローティングノード', () => {
  it('addFloatingRoot は指定した中心座標で、親を持たない別のツリーの根を追加する', () => {
    const { map, rootId } = buildMap()

    const next = addFloatingRoot(map, 'f', 120, -40, '浮遊')

    expect(next.nodes['f']).toMatchObject({ text: '浮遊', parentId: null, x: 120, y: -40 })
    expect(next.floatingRootIds).toEqual(['f'])
    expect(next.rootId).toBe(rootId)
    expect(allRootIds(next)).toEqual([rootId, 'f'])
  })

  it('同じ id が既にあれば何もしない', () => {
    const { map } = buildMap()

    expect(addFloatingRoot(map, 'a', 0, 0)).toBe(map)
  })

  it('フローティングノードの直下に追加した子には左右の side が付き、左右のバランスが取られる', () => {
    let map = addFloatingRoot(buildMap().map, 'f', 0, 0, '浮遊')

    map = addChild(map, 'f', 'f1')
    map = addChild(map, 'f', 'f2')
    map = addChild(map, 'f1', 'f11')

    expect(map.nodes['f1'].side).toBe('right')
    expect(map.nodes['f2'].side).toBe('left')
    expect(map.nodes['f11'].side).toBeUndefined()
  })

  it('moveRoot はルートの座標だけを変え、同じ位置・ルート以外では同じ参照を返す', () => {
    const { map, rootId } = buildMap()
    const withFloating = addFloatingRoot(map, 'f', 10, 20)

    const moved = moveRoot(withFloating, 'f', 50, 60)
    const mainMoved = moveRoot(withFloating, rootId, 5, 6)

    expect(moved.nodes['f']).toMatchObject({ x: 50, y: 60 })
    expect(mainMoved.nodes[rootId]).toMatchObject({ x: 5, y: 6 })
    expect(moveRoot(withFloating, 'f', 10, 20)).toBe(withFloating)
    expect(moveRoot(withFloating, rootId, 0, 0)).toBe(withFloating)
    expect(moveRoot(withFloating, 'a', 1, 1)).toBe(withFloating)
  })

  it('removeNode はフローティングノードを子孫ごと削除できるが、メインのルートは削除できない', () => {
    let map = addFloatingRoot(buildMap().map, 'f', 0, 0, '浮遊')
    map = addChild(map, 'f', 'f1')

    const next = removeNode(map, 'f')

    expect(next.nodes).not.toHaveProperty('f')
    expect(next.nodes).not.toHaveProperty('f1')
    expect(next.floatingRootIds).toEqual([])
    expect(removeNode(map, map.rootId)).toBe(map)
  })

  it('別のツリーのノードへ付け替えられる', () => {
    let map = addFloatingRoot(buildMap().map, 'f', 0, 0, '浮遊')

    map = moveNode(map, 'a1', 'f')

    expect(map.nodes['a1'].parentId).toBe('f')
    expect(map.nodes['a1'].side).toBeDefined()
    expect(map.nodes['f'].children).toEqual(['a1'])
    expect(map.nodes['a'].children).toEqual(['a2'])
  })
})

describe('テーブルノード', () => {
  const withTable = () => {
    const map = createMindMap('中心')
    return addTableChild(map, map.rootId, 't', [
      ['a', 'b'],
      ['c', 'd'],
    ])
  }

  it('createTable は指定した大きさの空のセルを作る（最低 1 行 1 列）', () => {
    expect(createTable()).toEqual([
      ['', ''],
      ['', ''],
    ])
    expect(createTable(0, 0)).toEqual([['']])
  })

  it('addTableChild は空テキストでテーブルを持つ子ノードを追加する', () => {
    const base = createMindMap('中心')

    const map = addTableChild(base, base.rootId, 't')

    expect(map.nodes['t']).toMatchObject({ text: '', parentId: base.rootId, table: createTable() })
    expect(map.nodes[base.rootId].children).toEqual(['t'])
    expect(addTableChild(map, 'missing', 'x')).toBe(map)
  })

  it('addFloatingTable は指定した中心座標に、テーブルを持つフローティングノードを追加する', () => {
    const base = createMindMap('中心')

    const map = addFloatingTable(base, 'f', 120, -40)

    expect(map.floatingRootIds).toEqual(['f'])
    expect(map.nodes['f']).toMatchObject({ text: '', parentId: null, x: 120, y: -40, table: createTable() })
    expect(addFloatingTable(map, 'f', 0, 0)).toBe(map)
  })

  it('updateTableCell はセルの文字列を変える。範囲外・同じ値なら同じ参照を返す', () => {
    const map = withTable()

    expect(updateTableCell(map, 't', 1, 0, 'X').nodes['t'].table).toEqual([
      ['a', 'b'],
      ['X', 'd'],
    ])
    expect(updateTableCell(map, 't', 0, 0, 'a')).toBe(map)
    expect(updateTableCell(map, 't', 2, 0, 'X')).toBe(map)
    expect(updateTableCell(map, map.rootId, 0, 0, 'X')).toBe(map)
  })

  it('insertTableRow / insertTableColumn は指定位置に空の行・列を挿入する', () => {
    const map = withTable()

    expect(insertTableRow(map, 't', 1).nodes['t'].table).toEqual([
      ['a', 'b'],
      ['', ''],
      ['c', 'd'],
    ])
    expect(insertTableRow(map, 't', 2).nodes['t'].table?.at(-1)).toEqual(['', ''])
    expect(insertTableColumn(map, 't', 0).nodes['t'].table).toEqual([
      ['', 'a', 'b'],
      ['', 'c', 'd'],
    ])
    expect(insertTableColumn(map, 't', 2).nodes['t'].table?.[0]).toEqual(['a', 'b', ''])
    expect(insertTableRow(map, 't', 3)).toBe(map)
    expect(insertTableColumn(map, 't', -1)).toBe(map)
  })

  it('removeTableRow / removeTableColumn は指定した行・列を削除する。最後の 1 行・1 列は消せない', () => {
    const map = withTable()

    expect(removeTableRow(map, 't', 0).nodes['t'].table).toEqual([['c', 'd']])
    expect(removeTableColumn(map, 't', 1).nodes['t'].table).toEqual([['a'], ['c']])
    const single = removeTableColumn(removeTableRow(map, 't', 0), 't', 0)
    expect(single.nodes['t'].table).toEqual([['d']])
    expect(removeTableRow(single, 't', 0)).toBe(single)
    expect(removeTableColumn(single, 't', 0)).toBe(single)
  })
})

describe('expandAncestors', () => {
  it('折りたたまれている祖先をすべて展開する。自分自身の折りたたみは変えない', () => {
    let map = createMindMap('中心')
    map = addChild(map, map.rootId, 'a', 'A')
    map = addChild(map, 'a', 'b', 'B')
    map = addChild(map, 'b', 'c', 'C')
    map = addChild(map, 'c', 'd', 'D')
    map = toggleCollapse(toggleCollapse(toggleCollapse(map, 'a'), 'b'), 'c')

    const next = expandAncestors(map, 'c')

    expect(next.nodes['a'].collapsed).toBe(false)
    expect(next.nodes['b'].collapsed).toBe(false)
    expect(next.nodes['c'].collapsed).toBe(true)
  })

  it('展開する祖先が無ければ同じ参照を返す', () => {
    let map = createMindMap('中心')
    map = addChild(map, map.rootId, 'a', 'A')

    expect(expandAncestors(map, 'a')).toBe(map)
    expect(expandAncestors(map, map.rootId)).toBe(map)
    expect(expandAncestors(map, 'missing')).toBe(map)
  })
})

describe('複数ノードの選択に対する操作', () => {
  /** root の直下に a, b, c（右）、a の下に a1, a2、b の下に b1。フローティングの f も持つ */
  function buildWideMap() {
    let { map } = buildMap()
    map = addChild(map, map.rootId, 'c', 'C')
    map = addChild(map, 'b', 'b1', 'B1')
    map = addFloatingRoot(map, 'f', 100, 100, 'F')
    map = addChild(map, 'f', 'f1', 'F1')
    return map
  }

  describe('topLevelNodeIds', () => {
    it('子孫は祖先にまとめ、表示順（深さ優先）で返す', () => {
      const map = buildWideMap()

      expect(topLevelNodeIds(map, ['b1', 'a1', 'a', 'c'])).toEqual(['a', 'b1', 'c'])
    })

    it('存在しないノードと重複は除く', () => {
      const map = buildWideMap()

      expect(topLevelNodeIds(map, ['missing', 'a1', 'a1'])).toEqual(['a1'])
    })

    it('フローティングノードの部分木も扱う', () => {
      const map = buildWideMap()

      expect(topLevelNodeIds(map, ['f1', 'f', 'a'])).toEqual(['a', 'f'])
    })
  })

  describe('removableNodeIds / movableNodeIds', () => {
    it('削除の対象からはメインのルートだけを除く（フローティングノードは含む）', () => {
      const map = buildWideMap()

      expect(removableNodeIds(map, [map.rootId, 'a', 'f'])).toEqual(['a', 'f'])
    })

    it('移動の対象からはルート（メイン・フローティング）を除く', () => {
      const map = buildWideMap()

      expect(movableNodeIds(map, [map.rootId, 'f', 'a', 'b'])).toEqual(['a', 'b'])
    })

    it('移動では、ルートを除いたうえで子孫を祖先にまとめる', () => {
      const map = buildWideMap()

      // f はルートなので除かれ、その子 f1 は移動の対象として残る
      expect(movableNodeIds(map, ['f', 'f1', 'a', 'a1'])).toEqual(['a', 'f1'])
    })
  })

  describe('removeNodes', () => {
    it('選択したノードを子孫ごとまとめて削除する', () => {
      const map = buildWideMap()

      const next = removeNodes(map, ['a', 'b1'])

      expect(Object.keys(next.nodes).sort()).toEqual(['b', 'c', 'f', 'f1', map.rootId].sort())
      expect(next.nodes[map.rootId].children).toEqual(['b', 'c'])
      expect(next.nodes['b'].children).toEqual([])
    })

    it('祖先と子孫の両方が選ばれていても、問題なく削除できる', () => {
      const map = buildWideMap()

      const next = removeNodes(map, ['a1', 'a'])

      expect(next.nodes).not.toHaveProperty('a')
      expect(next.nodes).not.toHaveProperty('a1')
      expect(next.nodes).not.toHaveProperty('a2')
    })

    it('メインのルートは削除せず、一緒に選ばれた他のノードは削除する', () => {
      const map = buildWideMap()

      const next = removeNodes(map, [map.rootId, 'c'])

      expect(next.nodes).toHaveProperty(map.rootId)
      expect(next.nodes).not.toHaveProperty('c')
    })

    it('フローティングノードも削除できる', () => {
      const map = buildWideMap()

      const next = removeNodes(map, ['f', 'c'])

      expect(next.floatingRootIds).toEqual([])
      expect(next.nodes).not.toHaveProperty('f1')
    })

    it('削除するものが無ければ同じ参照を返す', () => {
      const map = buildWideMap()

      expect(removeNodes(map, [])).toBe(map)
      expect(removeNodes(map, [map.rootId])).toBe(map)
      expect(removeNodes(map, ['missing'])).toBe(map)
    })
  })

  describe('nodeToSelectAfterRemoveNodes', () => {
    it('基準のノードの上の兄弟が残るなら、それを選ぶ', () => {
      const map = buildWideMap()

      expect(nodeToSelectAfterRemoveNodes(map, ['b', 'c'], 'c')).toBe('a')
    })

    it('上の兄弟も削除されるときは、削除されない下の兄弟を選ぶ', () => {
      const map = buildWideMap()

      expect(nodeToSelectAfterRemoveNodes(map, ['a', 'b'], 'b')).toBe('c')
    })

    it('兄弟がすべて削除されるときは親を選ぶ', () => {
      const map = buildWideMap()

      expect(nodeToSelectAfterRemoveNodes(map, ['a1', 'a2'], 'a2')).toBe('a')
    })

    it('親も削除されるときは、削除されない祖先を選ぶ', () => {
      const map = buildWideMap()

      expect(nodeToSelectAfterRemoveNodes(map, ['a', 'a1', 'b', 'c'], 'a1')).toBe(map.rootId)
    })

    it('1 つだけの削除は nodeToSelectAfterRemove と同じ結果になる', () => {
      const map = buildWideMap()

      for (const id of ['a', 'b', 'c', 'a1', 'a2', 'b1', 'f1']) {
        expect(nodeToSelectAfterRemoveNodes(map, [id], id)).toBe(nodeToSelectAfterRemove(map, id))
      }
    })

    it('基準のノードが削除されなければ、そのまま返す', () => {
      const map = buildWideMap()

      expect(nodeToSelectAfterRemoveNodes(map, [map.rootId, 'a'], map.rootId)).toBe(map.rootId)
    })

    it('削除するフローティングノードが基準のときは、メインのルートを選ぶ', () => {
      const map = buildWideMap()

      expect(nodeToSelectAfterRemoveNodes(map, ['f'], 'f')).toBe(map.rootId)
    })
  })

  describe('moveNodesTo', () => {
    it('子として移動すると、表示順のまま末尾に並ぶ', () => {
      const map = buildWideMap()

      // 選んだ順（c, a）ではなく表示順（a, c）で並ぶ
      const next = moveNodesTo(map, ['c', 'a'], 'b', 'child')

      expect(next.nodes['b'].children).toEqual(['b1', 'a', 'c'])
      expect(next.nodes['a'].parentId).toBe('b')
      expect(next.nodes[map.rootId].children).toEqual(['b'])
    })

    it('前の兄弟として移動すると、ドロップ先の直前に連続して置かれる', () => {
      const map = buildWideMap()

      const next = moveNodesTo(map, ['a1', 'a2'], 'c', 'before')

      expect(next.nodes[map.rootId].children).toEqual(['a', 'b', 'a1', 'a2', 'c'])
    })

    it('後ろの兄弟として移動すると、ドロップ先の直後に表示順のまま連続して置かれる', () => {
      const map = buildWideMap()

      const next = moveNodesTo(map, ['a2', 'a1'], 'a', 'after')

      expect(next.nodes[map.rootId].children).toEqual(['a', 'a1', 'a2', 'b', 'c'])
      expect(next.nodes['a'].children).toEqual([])
    })

    it('子孫は祖先と一緒に動き、個別には動かさない', () => {
      const map = buildWideMap()

      const next = moveNodesTo(map, ['a', 'a1'], 'b', 'child')

      expect(next.nodes['b'].children).toEqual(['b1', 'a'])
      expect(next.nodes['a'].children).toEqual(['a1', 'a2'])
    })

    it('ドロップ先が移動するノード自身のときは何もしない', () => {
      const map = buildWideMap()

      expect(moveNodesTo(map, ['a', 'b'], 'a', 'child')).toBe(map)
      expect(moveNodesTo(map, ['a', 'b'], 'b', 'before')).toBe(map)
    })

    it('ドロップ先が移動するノードの子孫のときは何もしない', () => {
      const map = buildWideMap()

      expect(moveNodesTo(map, ['c', 'a'], 'a1', 'child')).toBe(map)
    })

    it('ルートは移動の対象にしない', () => {
      const map = buildWideMap()

      expect(moveNodesTo(map, ['f', map.rootId], 'a', 'child')).toBe(map)

      const next = moveNodesTo(map, ['f', 'c'], 'a', 'child')
      expect(next.nodes['a'].children).toEqual(['a1', 'a2', 'c'])
      expect(next.floatingRootIds).toEqual(['f'])
    })

    it('ルートへ移動するとき、側を指定できる', () => {
      const map = buildWideMap()

      const next = moveNodesTo(map, ['a1', 'b1'], map.rootId, 'child', 'left')

      expect(next.nodes['a1']).toMatchObject({ parentId: map.rootId, side: 'left' })
      expect(next.nodes['b1']).toMatchObject({ parentId: map.rootId, side: 'left' })
    })

    it('移動するものが無い・ドロップ先が無いときは同じ参照を返す', () => {
      const map = buildWideMap()

      expect(moveNodesTo(map, [], 'a', 'child')).toBe(map)
      expect(moveNodesTo(map, ['b'], 'missing', 'child')).toBe(map)
    })

    it('1 つだけの移動は moveNodeTo と同じ結果になる', () => {
      const map = buildWideMap()

      expect(moveNodesTo(map, ['a1'], 'c', 'after')).toEqual(moveNodeTo(map, 'a1', 'c', 'after'))
    })
  })

  describe('moveRoots', () => {
    it('選択したルートを同じ量だけ動かす', () => {
      let map = buildWideMap()
      map = moveRoot(map, map.rootId, 10, 20)

      const next = moveRoots(map, [map.rootId, 'f'], 5, -5)

      expect(next.nodes[map.rootId]).toMatchObject({ x: 15, y: 15 })
      expect(next.nodes['f']).toMatchObject({ x: 105, y: 95 })
    })

    it('ルート以外は動かさない', () => {
      const map = buildWideMap()

      const next = moveRoots(map, ['a', 'f'], 5, 5)

      expect(next.nodes['a']).toBe(map.nodes['a'])
      expect(next.nodes['f']).toMatchObject({ x: 105, y: 105 })
    })

    it('動かす量が 0 や動かすルートが無いときは同じ参照を返す', () => {
      const map = buildWideMap()

      expect(moveRoots(map, ['f'], 0, 0)).toBe(map)
      expect(moveRoots(map, ['a'], 5, 5)).toBe(map)
      expect(moveRoots(map, [], 5, 5)).toBe(map)
    })
  })
})
