import type { MindMap, MindMapNode, NodeId, Side } from './types'

/**
 * マインドマップのデータ構造に対する純粋関数群。
 * すべて元の MindMap を変更せず、新しい MindMap を返す（変更がない場合は同じ参照を返す）。
 */

export function newId(): NodeId {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

export function createMindMap(rootText = '中心トピック'): MindMap {
  const rootId = newId()
  return {
    rootId,
    floatingRootIds: [],
    nodes: {
      [rootId]: { id: rootId, text: rootText, parentId: null, children: [], collapsed: false },
    },
  }
}

export function getNode(map: MindMap, id: NodeId): MindMapNode | undefined {
  return map.nodes[id]
}

/** 折りたたみを考慮した、表示される子ノードの一覧 */
export function visibleChildren(map: MindMap, id: NodeId): NodeId[] {
  const node = map.nodes[id]
  if (!node || node.collapsed) return []
  return node.children
}

/** id を根とする部分木（id 自身を含む）のノードIDを深さ優先で列挙する */
export function collectSubtree(map: MindMap, id: NodeId): NodeId[] {
  const result: NodeId[] = []
  const stack = [id]
  while (stack.length > 0) {
    const current = stack.pop()!
    const node = map.nodes[current]
    if (!node) continue
    result.push(current)
    for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i])
  }
  return result
}

/** id が ancestorId の部分木に含まれるか（id === ancestorId の場合も true） */
export function isDescendant(map: MindMap, ancestorId: NodeId, id: NodeId): boolean {
  let current: NodeId | null = id
  while (current !== null) {
    if (current === ancestorId) return true
    current = map.nodes[current]?.parentId ?? null
  }
  return false
}

export function countSubtree(map: MindMap, id: NodeId): number {
  return collectSubtree(map, id).length
}

/** メインのルートとフローティングノードをあわせた、すべてのツリーの根（メインが先頭） */
export function allRootIds(map: MindMap): NodeId[] {
  return [map.rootId, ...map.floatingRootIds]
}

/** ルート（メイン・フローティング）直下にノードを追加するとき、左右のバランスが取れる側を選ぶ */
function pickSide(map: MindMap, rootId: NodeId): Side {
  const root = map.nodes[rootId]
  let right = 0
  let left = 0
  for (const childId of root.children) {
    const size = countSubtree(map, childId)
    if ((map.nodes[childId].side ?? 'right') === 'left') left += size
    else right += size
  }
  return right <= left ? 'right' : 'left'
}

function withSide(node: MindMapNode, side: Side | undefined): MindMapNode {
  if (side === undefined) {
    if (node.side === undefined) return node
    const rest = { ...node }
    delete rest.side
    return rest
  }
  return { ...node, side }
}

export function addChild(map: MindMap, parentId: NodeId, id: NodeId, text = ''): MindMap {
  const parent = map.nodes[parentId]
  if (!parent || map.nodes[id]) return map
  const side = parent.parentId === null ? pickSide(map, parentId) : undefined
  const node = withSide({ id, text, parentId, children: [], collapsed: false }, side)
  return {
    ...map,
    nodes: {
      ...map.nodes,
      [id]: node,
      [parentId]: { ...parent, children: [...parent.children, id], collapsed: false },
    },
  }
}

/** nodeId の直後に兄弟ノードを追加する。nodeId がルートの場合は子として追加する */
export function addSibling(map: MindMap, nodeId: NodeId, id: NodeId, text = ''): MindMap {
  const node = map.nodes[nodeId]
  if (!node || map.nodes[id]) return map
  if (node.parentId === null) return addChild(map, nodeId, id, text)
  const parent = map.nodes[node.parentId]
  const index = parent.children.indexOf(nodeId)
  const children = [...parent.children]
  children.splice(index + 1, 0, id)
  const newNode = withSide({ id, text, parentId: parent.id, children: [], collapsed: false }, node.side)
  return {
    ...map,
    nodes: { ...map.nodes, [id]: newNode, [parent.id]: { ...parent, children } },
  }
}

export function updateText(map: MindMap, id: NodeId, text: string): MindMap {
  const node = map.nodes[id]
  if (!node || node.text === text) return map
  return { ...map, nodes: { ...map.nodes, [id]: { ...node, text } } }
}

/**
 * フローティングノードを (x, y) を中心とする位置に追加する。
 * 同じ id のノードが既にある場合は何もしない
 */
export function addFloatingRoot(map: MindMap, id: NodeId, x: number, y: number, text = ''): MindMap {
  if (map.nodes[id]) return map
  const node: MindMapNode = { id, text, parentId: null, children: [], collapsed: false, x, y }
  return {
    ...map,
    floatingRootIds: [...map.floatingRootIds, id],
    nodes: { ...map.nodes, [id]: node },
  }
}

/** ルート（メイン・フローティング）の中心座標を変更する。ルート以外や位置が同じ場合は何もしない */
export function moveRoot(map: MindMap, id: NodeId, x: number, y: number): MindMap {
  const node = map.nodes[id]
  if (!node || node.parentId !== null) return map
  if ((node.x ?? 0) === x && (node.y ?? 0) === y) return map
  return { ...map, nodes: { ...map.nodes, [id]: { ...node, x, y } } }
}

/** id とその子孫を削除する。メインのルートは削除できない（フローティングノードは削除できる） */
export function removeNode(map: MindMap, id: NodeId): MindMap {
  const node = map.nodes[id]
  if (!node || id === map.rootId) return map
  const nodes = { ...map.nodes }
  for (const subId of collectSubtree(map, id)) delete nodes[subId]
  if (node.parentId === null) {
    return { ...map, floatingRootIds: map.floatingRootIds.filter((f) => f !== id), nodes }
  }
  const parent = map.nodes[node.parentId]
  nodes[parent.id] = { ...parent, children: parent.children.filter((c) => c !== id) }
  return { ...map, nodes }
}

/**
 * id を削除した後に選択するノードを返す。
 * 直前（上）の兄弟 → 直後（下）の兄弟 → 親 の順に探す。ルートや存在しない id は null
 */
export function nodeToSelectAfterRemove(map: MindMap, id: NodeId): NodeId | null {
  const node = map.nodes[id]
  if (!node || node.parentId === null) return null
  const siblings = map.nodes[node.parentId].children
  const index = siblings.indexOf(id)
  return siblings[index - 1] ?? siblings[index + 1] ?? node.parentId
}

/**
 * ids のうち、存在するノードで、ids に含まれる別のノードの子孫ではないものを、マップの表示順（深さ優先）で返す。
 * 祖先と子孫の両方が選ばれているとき、子孫は祖先の操作にまとめて含まれるため除く
 */
export function topLevelNodeIds(map: MindMap, ids: readonly NodeId[]): NodeId[] {
  const set = new Set(ids.filter((id) => map.nodes[id]))
  const result: NodeId[] = []
  for (const rootId of allRootIds(map)) {
    const stack = [rootId]
    while (stack.length > 0) {
      const current = stack.pop()!
      if (set.has(current)) {
        // 子孫は含めない（祖先が選ばれているので、ここから先は辿らない）
        result.push(current)
        continue
      }
      const children = map.nodes[current]?.children ?? []
      for (let i = children.length - 1; i >= 0; i--) stack.push(children[i])
    }
  }
  return result
}

/** 削除の対象になるノード（メインのルートを除き、子孫は祖先にまとめる）を表示順で返す */
export function removableNodeIds(map: MindMap, ids: readonly NodeId[]): NodeId[] {
  return topLevelNodeIds(
    map,
    ids.filter((id) => id !== map.rootId),
  )
}

/** 付け替え・並び替えの対象になるノード（ルートを除き、子孫は祖先にまとめる）を表示順で返す */
export function movableNodeIds(map: MindMap, ids: readonly NodeId[]): NodeId[] {
  return topLevelNodeIds(
    map,
    ids.filter((id) => map.nodes[id]?.parentId !== null),
  )
}

/**
 * ids のノードとその子孫をまとめて削除する。メインのルートは除く（他のノードは削除する）。
 * 削除するものが無ければ同じ参照を返す
 */
export function removeNodes(map: MindMap, ids: readonly NodeId[]): MindMap {
  return removableNodeIds(map, ids).reduce((current, id) => removeNode(current, id), map)
}

/**
 * ids を削除した後に選択するノードを返す。anchorId（基準のノード）について、
 * 直前（上）の兄弟 → 直後（下）の兄弟 → 親 の順に、削除されずに残るノードを探す。見つからなければメインのルート。
 * anchorId が削除されないとき（メインのルートなど）は anchorId をそのまま返す
 */
export function nodeToSelectAfterRemoveNodes(
  map: MindMap,
  ids: readonly NodeId[],
  anchorId: NodeId,
): NodeId {
  const anchor = map.nodes[anchorId]
  if (!anchor) return map.rootId
  const removed = new Set(removableNodeIds(map, ids).flatMap((id) => collectSubtree(map, id)))
  if (!removed.has(anchorId)) return anchorId
  if (anchor.parentId === null) return map.rootId
  const siblings = map.nodes[anchor.parentId].children
  const index = siblings.indexOf(anchorId)
  const before = siblings
    .slice(0, index)
    .reverse()
    .find((id) => !removed.has(id))
  if (before) return before
  const after = siblings.slice(index + 1).find((id) => !removed.has(id))
  if (after) return after
  let ancestor: NodeId | null = anchor.parentId
  while (ancestor !== null && removed.has(ancestor)) ancestor = map.nodes[ancestor].parentId
  return ancestor ?? map.rootId
}

/**
 * 複数のルート（メイン・フローティング）の中心座標を、同じ量（dx, dy）だけ動かす。
 * ルート以外は無視する。動かすものが無い・動かす量が 0 なら同じ参照を返す
 */
export function moveRoots(map: MindMap, ids: readonly NodeId[], dx: number, dy: number): MindMap {
  return ids.reduce((current, id) => {
    const node = current.nodes[id]
    if (!node || node.parentId !== null) return current
    return moveRoot(current, id, (node.x ?? 0) + dx, (node.y ?? 0) + dy)
  }, map)
}

export function toggleCollapse(map: MindMap, id: NodeId): MindMap {
  const node = map.nodes[id]
  if (!node || node.children.length === 0) return map
  return { ...map, nodes: { ...map.nodes, [id]: { ...node, collapsed: !node.collapsed } } }
}

/**
 * id を newParentId の子に付け替える（同じ親の中での並べ替えも含む）。
 * index は id を取り除いたあとの兄弟の並びでの挿入位置で、省略時は末尾に追加する。
 * side は newParentId がルートのときの配置側。省略時は、同じルートの中の移動なら今の側のまま、
 * 別の親からの移動ならノード数の少ない側にする。
 * ルートの移動や、自分自身・自分の子孫への移動、位置も側も変わらない移動は無視する（同じ参照を返す）。
 */
export function moveNode(
  map: MindMap,
  id: NodeId,
  newParentId: NodeId,
  index?: number,
  side?: Side,
): MindMap {
  const node = map.nodes[id]
  const newParent = map.nodes[newParentId]
  if (!node || !newParent || node.parentId === null) return map
  if (isDescendant(map, id, newParentId)) return map
  const toRoot = newParent.parentId === null
  const sameParent = node.parentId === newParentId

  if (sameParent) {
    const currentIndex = newParent.children.indexOf(id)
    const lastIndex = newParent.children.length - 1
    const insertAt = index === undefined ? lastIndex : Math.max(0, Math.min(index, lastIndex))
    const sameSide = !toRoot || side === undefined || (node.side ?? 'right') === side
    if (insertAt === currentIndex && sameSide) return map
  }

  const nodes = { ...map.nodes }
  const oldParent = nodes[node.parentId]
  nodes[oldParent.id] = { ...oldParent, children: oldParent.children.filter((c) => c !== id) }

  const target = nodes[newParentId]
  const children = [...target.children]
  const insertAt = index === undefined ? children.length : Math.max(0, Math.min(index, children.length))
  children.splice(insertAt, 0, id)
  nodes[newParentId] = { ...target, children, collapsed: false }

  const resolvedSide = !toRoot
    ? undefined
    : (side ?? (sameParent ? (node.side ?? 'right') : pickSide({ ...map, nodes }, newParentId)))
  nodes[id] = withSide({ ...node, parentId: newParentId }, resolvedSide)
  return { ...map, nodes }
}

/** ドロップ先のノードに対してどこへ置くか（前の兄弟 / 後ろの兄弟 / 子） */
export type DropPosition = 'before' | 'after' | 'child'

/**
 * id を targetId の前・後ろ（兄弟として）または子に移動する。
 * 兄弟として置く場合、ドロップ先がルートの直下なら、ドロップ先と同じ側に置く（左右の移動）。
 * 子として置く場合の side は、ドロップ先がルートのときの配置側（省略時は moveNode と同じ）。
 * ドロップ先がルートのときは常に子として置く。移動できない・変化が無い場合は同じ参照を返す
 */
export function moveNodeTo(
  map: MindMap,
  id: NodeId,
  targetId: NodeId,
  position: DropPosition,
  side?: Side,
): MindMap {
  const target = map.nodes[targetId]
  if (!target || !map.nodes[id] || id === targetId) return map
  if (position === 'child' || target.parentId === null) {
    return moveNode(map, id, targetId, undefined, side)
  }
  const parent = map.nodes[target.parentId]
  const siblings = parent.children.filter((c) => c !== id)
  const index = siblings.indexOf(targetId) + (position === 'after' ? 1 : 0)
  const targetSide = parent.parentId === null ? (target.side ?? 'right') : undefined
  return moveNode(map, id, parent.id, index, targetSide)
}

/**
 * ids のノードを、targetId の前・後ろ（兄弟として）または子に、表示順のまま連続して移動する。
 * ルートと、ids に含まれる別のノードの子孫は対象にしない（子孫は祖先と一緒に動く）。
 * ドロップ先が移動するノード自身やその子孫のとき、移動するものが無いときは同じ参照を返す
 */
export function moveNodesTo(
  map: MindMap,
  ids: readonly NodeId[],
  targetId: NodeId,
  position: DropPosition,
  side?: Side,
): MindMap {
  const target = map.nodes[targetId]
  if (!target) return map
  const movable = movableNodeIds(map, ids)
  if (movable.length === 0) return map
  if (movable.some((id) => isDescendant(map, id, targetId))) return map
  // 後ろに置くときは、直前に置いたノードの後ろへ続けて置く（順序を保つため）。それ以外は同じ基準に対して順に置く
  const chain = position === 'after' && target.parentId !== null
  let anchor = targetId
  let result = map
  for (const id of movable) {
    result = moveNodeTo(result, id, anchor, position, side)
    if (chain) anchor = id
  }
  return result
}

// ---- コピー・貼り付け・複製 ----

/**
 * コピーしたノードの部分木。ID・親子の ID・座標・左右の側は持たない（貼り付け先で決まるため）。
 * テーブルノードは table を持ち、text は空
 */
export interface NodeTemplate {
  text: string
  collapsed: boolean
  table?: string[][]
  children: NodeTemplate[]
}

/** 部分木（id とその子孫）を ID を持たない形で取り出す。存在しない id は null */
export function extractTemplate(map: MindMap, id: NodeId): NodeTemplate | null {
  const node = map.nodes[id]
  if (!node) return null
  const template: NodeTemplate = {
    text: node.table ? '' : node.text,
    collapsed: node.collapsed,
    children: node.children
      .map((childId) => extractTemplate(map, childId))
      .filter((child): child is NodeTemplate => child !== null),
  }
  if (node.table) template.table = node.table.map((cells) => [...cells])
  return template
}

/**
 * ids のノードの部分木を、表示順に取り出す（子孫は祖先にまとめる）。
 * メインのルートも対象にできる（貼り付けたときは通常のノードになる）
 */
export function extractTemplates(map: MindMap, ids: readonly NodeId[]): NodeTemplate[] {
  return topLevelNodeIds(map, ids)
    .map((id) => extractTemplate(map, id))
    .filter((template): template is NodeTemplate => template !== null)
}

/** templates に含まれるノードの総数（貼り付けに必要な新しい ID の数） */
export function countTemplateNodes(templates: readonly NodeTemplate[]): number {
  return templates.reduce((sum, t) => sum + 1 + countTemplateNodes(t.children), 0)
}

/** 結果のマップと、新しく作った最上位のノードの ID（挿入順） */
export interface InsertResult {
  map: MindMap
  rootIds: NodeId[]
}

/** 新しい ID として使えるか（必要な数があり、重複せず、既存のノードとも重ならない） */
function usableNewIds(map: MindMap, newIds: readonly NodeId[], count: number): boolean {
  if (newIds.length < count) return false
  const used = newIds.slice(0, count)
  return new Set(used).size === count && used.every((id) => !map.nodes[id])
}

/**
 * templates から作ったノード（と子孫）を nodes に書き込み、最上位のノードの ID を返す。
 * newIds を先頭から順に（親 → 子の深さ優先で）使う。take は次の ID を取り出す関数
 */
function materialize(
  template: NodeTemplate,
  parentId: NodeId | null,
  take: () => NodeId,
  nodes: Record<NodeId, MindMapNode>,
): NodeId {
  const id = take()
  const node: MindMapNode = {
    id,
    text: template.table ? '' : template.text,
    parentId,
    children: [],
    collapsed: template.collapsed && template.children.length > 0,
  }
  if (template.table) node.table = template.table.map((cells) => [...cells])
  nodes[id] = node
  node.children = template.children.map((child) => materialize(child, id, take, nodes))
  return id
}

/**
 * templates を parentId の子として挿入する（親は展開される）。index は挿入位置で、省略時は末尾。
 * 新しいノードの ID は newIds を先頭から順に使う（reducer を純粋に保つため、呼び出し側が生成して渡す。
 * 必要な数は countTemplateNodes）。親が無い・templates が空・newIds が足りない・重複するときは、変更しない。
 * ルート直下に入るときの側は、side を指定しなければ左右のバランスで決める
 */
export function insertTemplates(
  map: MindMap,
  parentId: NodeId,
  templates: readonly NodeTemplate[],
  newIds: readonly NodeId[],
  options: { index?: number; side?: Side } = {},
): InsertResult {
  const parent = map.nodes[parentId]
  const count = countTemplateNodes(templates)
  if (!parent || count === 0 || !usableNewIds(map, newIds, count)) return { map, rootIds: [] }

  const nodes = { ...map.nodes }
  const children = [...parent.children]
  const at = Math.max(0, Math.min(options.index ?? children.length, children.length))
  const toRoot = parent.parentId === null
  let cursor = 0
  const take = () => newIds[cursor++]
  const rootIds: NodeId[] = []
  for (const template of templates) {
    const id = materialize(template, parentId, take, nodes)
    // 側は、このノードを親の子に加える前の状態で決める（自分自身を数えないため）
    if (toRoot) {
      nodes[id] = withSide(nodes[id], options.side ?? pickSide({ ...map, nodes }, parentId))
    }
    children.splice(at + rootIds.length, 0, id)
    nodes[parentId] = { ...parent, children: [...children], collapsed: false }
    rootIds.push(id)
  }
  return { map: { ...map, nodes }, rootIds }
}

/** フローティングノードを複製したときの、元の位置からのずれ */
export const DUPLICATE_OFFSET = 40

/** 複製に必要な新しい ID の数 */
export function countDuplicateNodes(map: MindMap, ids: readonly NodeId[]): number {
  return topLevelNodeIds(
    map,
    ids.filter((id) => id !== map.rootId),
  ).reduce((sum, id) => sum + countSubtree(map, id), 0)
}

/**
 * ids のノード（子孫を含む）を複製する。メインのルートは複製しない。
 * ルート以外は元のノードのすぐ後ろの兄弟として（同じ側に）置き、フローティングノードは少しずらした位置に
 * 別のフローティングノードとして置く。新しい ID は newIds を使う（必要な数は countDuplicateNodes）。
 * rootIds は新しく作った最上位のノード
 */
export function duplicateNodes(
  map: MindMap,
  ids: readonly NodeId[],
  newIds: readonly NodeId[],
): InsertResult {
  const targets = topLevelNodeIds(
    map,
    ids.filter((id) => id !== map.rootId),
  )
  const count = countDuplicateNodes(map, ids)
  if (targets.length === 0 || !usableNewIds(map, newIds, count)) return { map, rootIds: [] }

  let result = map
  let offset = 0
  const rootIds: NodeId[] = []
  for (const id of targets) {
    const node = map.nodes[id]
    const template = extractTemplate(map, id)!
    const used = countTemplateNodes([template])
    const ids = newIds.slice(offset, offset + used)
    offset += used
    if (node.parentId === null) {
      const nodes = { ...result.nodes }
      let cursor = 0
      const newRootId = materialize(template, null, () => ids[cursor++], nodes)
      nodes[newRootId] = {
        ...nodes[newRootId],
        x: (node.x ?? 0) + DUPLICATE_OFFSET,
        y: (node.y ?? 0) + DUPLICATE_OFFSET,
      }
      result = { ...result, floatingRootIds: [...result.floatingRootIds, newRootId], nodes }
      rootIds.push(newRootId)
    } else {
      const index = result.nodes[node.parentId].children.indexOf(id) + 1
      const inserted = insertTemplates(result, node.parentId, [template], ids, {
        index,
        side: node.side,
      })
      result = inserted.map
      rootIds.push(...inserted.rootIds)
    }
  }
  return { map: result, rootIds }
}

// ---- テーブルノード ----

/** 新しく追加するテーブルの既定の大きさ */
export const DEFAULT_TABLE_ROWS = 2
export const DEFAULT_TABLE_COLUMNS = 2

export function createTable(rows = DEFAULT_TABLE_ROWS, columns = DEFAULT_TABLE_COLUMNS): string[][] {
  return Array.from({ length: Math.max(1, rows) }, () =>
    Array.from({ length: Math.max(1, columns) }, () => ''),
  )
}

export function isTableNode(node: MindMapNode | undefined): boolean {
  return node?.table !== undefined
}

/** parentId の末尾に、空のテーブルを持つ子ノード（テーブルノード）を追加する */
export function addTableChild(
  map: MindMap,
  parentId: NodeId,
  id: NodeId,
  table: string[][] = createTable(),
): MindMap {
  const added = addChild(map, parentId, id, '')
  if (added === map) return map
  return { ...added, nodes: { ...added.nodes, [id]: { ...added.nodes[id], table } } }
}

/** (x, y) を中心とする位置に、空のテーブルを持つフローティングノードを追加する */
export function addFloatingTable(
  map: MindMap,
  id: NodeId,
  x: number,
  y: number,
  table: string[][] = createTable(),
): MindMap {
  const added = addFloatingRoot(map, id, x, y, '')
  if (added === map) return map
  return { ...added, nodes: { ...added.nodes, [id]: { ...added.nodes[id], table } } }
}

function withTable(map: MindMap, id: NodeId, table: string[][]): MindMap {
  return { ...map, nodes: { ...map.nodes, [id]: { ...map.nodes[id], table } } }
}

export function updateTableCell(
  map: MindMap,
  id: NodeId,
  row: number,
  column: number,
  text: string,
): MindMap {
  const table = map.nodes[id]?.table
  if (!table || table[row]?.[column] === undefined || table[row][column] === text) return map
  return withTable(
    map,
    id,
    table.map((cells, r) => (r === row ? cells.map((c, col) => (col === column ? text : c)) : cells)),
  )
}

/** index の位置（0 〜 行数）に空の行を挿入する */
export function insertTableRow(map: MindMap, id: NodeId, index: number): MindMap {
  const table = map.nodes[id]?.table
  if (!table || index < 0 || index > table.length) return map
  const rows = [...table]
  rows.splice(index, 0, table[0].map(() => ''))
  return withTable(map, id, rows)
}

/** index の行を削除する。最後の 1 行は削除できない */
export function removeTableRow(map: MindMap, id: NodeId, index: number): MindMap {
  const table = map.nodes[id]?.table
  if (!table || table.length <= 1 || index < 0 || index >= table.length) return map
  return withTable(
    map,
    id,
    table.filter((_, r) => r !== index),
  )
}

/** index の位置（0 〜 列数）に空の列を挿入する */
export function insertTableColumn(map: MindMap, id: NodeId, index: number): MindMap {
  const table = map.nodes[id]?.table
  if (!table || index < 0 || index > table[0].length) return map
  return withTable(
    map,
    id,
    table.map((cells) => {
      const next = [...cells]
      next.splice(index, 0, '')
      return next
    }),
  )
}

/** index の列を削除する。最後の 1 列は削除できない */
export function removeTableColumn(map: MindMap, id: NodeId, index: number): MindMap {
  const table = map.nodes[id]?.table
  if (!table || table[0].length <= 1 || index < 0 || index >= table[0].length) return map
  return withTable(
    map,
    id,
    table.map((cells) => cells.filter((_, c) => c !== index)),
  )
}

/**
 * id の祖先のうち折りたたまれているものをすべて展開し、id が表示されるようにする。
 * 展開する祖先が無ければ同じ参照を返す
 */
export function expandAncestors(map: MindMap, id: NodeId): MindMap {
  let nodes: Record<NodeId, MindMapNode> | null = null
  let current = map.nodes[id]?.parentId ?? null
  while (current !== null) {
    const ancestor = map.nodes[current]
    if (!ancestor) break
    if (ancestor.collapsed) {
      nodes ??= { ...map.nodes }
      nodes[current] = { ...ancestor, collapsed: false }
    }
    current = ancestor.parentId
  }
  return nodes ? { ...map, nodes } : map
}
