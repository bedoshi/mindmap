import { useCallback, useReducer } from 'react'
import {
  addChild,
  addFloatingRoot,
  addSibling,
  addFloatingTable,
  addTableChild,
  duplicateNodes,
  expandAncestors,
  insertTemplates,
  insertTableColumn,
  insertTableRow,
  moveNode,
  moveNodeTo,
  moveNodesTo,
  moveRoot,
  moveRoots,
  removeNode,
  removeNodes,
  removeTableColumn,
  removeTableRow,
  toggleCollapse,
  updateTableCell,
  updateText,
  type DropPosition,
  type NodeTemplate,
} from '../model/mindmap'
import type { MindMap, NodeId, Side } from '../model/types'

/**
 * 開いている 1 つのマインドマップの状態管理。
 * useReducer で履歴（Undo/Redo）付きの状態を持つ。保存は呼び出し側（useMapLibrary）が担当する。
 */

const HISTORY_LIMIT = 100

interface HistoryState {
  past: MindMap[]
  present: MindMap
  future: MindMap[]
}

type EditAction =
  | { type: 'addChild'; parentId: NodeId; id: NodeId; text?: string }
  | { type: 'addSibling'; nodeId: NodeId; id: NodeId; text?: string }
  | { type: 'addFloating'; id: NodeId; x: number; y: number; text?: string }
  | { type: 'updateText'; id: NodeId; text: string }
  | { type: 'remove'; id: NodeId }
  | { type: 'paste'; parentId: NodeId; templates: NodeTemplate[]; newIds: NodeId[] }
  | { type: 'duplicate'; ids: NodeId[]; newIds: NodeId[] }
  | { type: 'removeMany'; ids: NodeId[] }
  | { type: 'toggleCollapse'; id: NodeId }
  | { type: 'move'; id: NodeId; parentId: NodeId; index?: number }
  | { type: 'moveTo'; id: NodeId; targetId: NodeId; position: DropPosition; side?: Side }
  | { type: 'moveMany'; ids: NodeId[]; targetId: NodeId; position: DropPosition; side?: Side }
  | { type: 'moveRoot'; id: NodeId; x: number; y: number }
  | { type: 'moveRoots'; ids: NodeId[]; dx: number; dy: number }
  | { type: 'addTableChild'; parentId: NodeId; id: NodeId }
  | { type: 'addFloatingTable'; id: NodeId; x: number; y: number }
  | { type: 'expandAncestors'; id: NodeId }
  | { type: 'updateTableCell'; id: NodeId; row: number; column: number; text: string }
  | { type: 'insertTableRow'; id: NodeId; index: number }
  | { type: 'removeTableRow'; id: NodeId; index: number }
  | { type: 'insertTableColumn'; id: NodeId; index: number }
  | { type: 'removeTableColumn'; id: NodeId; index: number }

type Action = EditAction | { type: 'undo' } | { type: 'redo' }

function applyEdit(map: MindMap, action: EditAction): MindMap {
  switch (action.type) {
    case 'addChild':
      return addChild(map, action.parentId, action.id, action.text)
    case 'addSibling':
      return addSibling(map, action.nodeId, action.id, action.text)
    case 'addFloating':
      return addFloatingRoot(map, action.id, action.x, action.y, action.text)
    case 'updateText':
      return updateText(map, action.id, action.text)
    case 'remove':
      return removeNode(map, action.id)
    case 'paste':
      return insertTemplates(map, action.parentId, action.templates, action.newIds).map
    case 'duplicate':
      return duplicateNodes(map, action.ids, action.newIds).map
    case 'removeMany':
      return removeNodes(map, action.ids)
    case 'toggleCollapse':
      return toggleCollapse(map, action.id)
    case 'move':
      return moveNode(map, action.id, action.parentId, action.index)
    case 'moveTo':
      return moveNodeTo(map, action.id, action.targetId, action.position, action.side)
    case 'moveMany':
      return moveNodesTo(map, action.ids, action.targetId, action.position, action.side)
    case 'moveRoot':
      return moveRoot(map, action.id, action.x, action.y)
    case 'moveRoots':
      return moveRoots(map, action.ids, action.dx, action.dy)
    case 'addTableChild':
      return addTableChild(map, action.parentId, action.id)
    case 'expandAncestors':
      return expandAncestors(map, action.id)
    case 'addFloatingTable':
      return addFloatingTable(map, action.id, action.x, action.y)
    case 'updateTableCell':
      return updateTableCell(map, action.id, action.row, action.column, action.text)
    case 'insertTableRow':
      return insertTableRow(map, action.id, action.index)
    case 'removeTableRow':
      return removeTableRow(map, action.id, action.index)
    case 'insertTableColumn':
      return insertTableColumn(map, action.id, action.index)
    case 'removeTableColumn':
      return removeTableColumn(map, action.id, action.index)
  }
}

function reducer(state: HistoryState, action: Action): HistoryState {
  switch (action.type) {
    case 'undo': {
      const previous = state.past.at(-1)
      if (!previous) return state
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
      }
    }
    case 'redo': {
      const [next, ...rest] = state.future
      if (!next) return state
      return { past: [...state.past, state.present], present: next, future: rest }
    }
    default: {
      const next = applyEdit(state.present, action)
      if (next === state.present) return state
      return {
        past: [...state.past.slice(-(HISTORY_LIMIT - 1)), state.present],
        present: next,
        future: [],
      }
    }
  }
}

export function useMindMap(initialMap: MindMap) {
  const [state, dispatch] = useReducer(reducer, initialMap, (map) => ({
    past: [],
    present: map,
    future: [],
  }))

  const addChildNode = useCallback(
    (parentId: NodeId, id: NodeId, text?: string) =>
      dispatch({ type: 'addChild', parentId, id, text }),
    [],
  )
  const addSiblingNode = useCallback(
    (nodeId: NodeId, id: NodeId, text?: string) =>
      dispatch({ type: 'addSibling', nodeId, id, text }),
    [],
  )
  const addFloating = useCallback(
    (id: NodeId, x: number, y: number, text?: string) =>
      dispatch({ type: 'addFloating', id, x, y, text }),
    [],
  )
  const setText = useCallback(
    (id: NodeId, text: string) => dispatch({ type: 'updateText', id, text }),
    [],
  )
  const remove = useCallback((id: NodeId) => dispatch({ type: 'remove', id }), [])
  const removeMany = useCallback((ids: NodeId[]) => dispatch({ type: 'removeMany', ids }), [])
  /** templates を parentId の子として貼り付ける。newIds は呼び出し側が生成した新しいノード ID（必要な数だけ） */
  const paste = useCallback(
    (parentId: NodeId, templates: NodeTemplate[], newIds: NodeId[]) =>
      dispatch({ type: 'paste', parentId, templates, newIds }),
    [],
  )
  /** ids のノードを複製する。newIds は呼び出し側が生成した新しいノード ID（必要な数だけ） */
  const duplicate = useCallback(
    (ids: NodeId[], newIds: NodeId[]) => dispatch({ type: 'duplicate', ids, newIds }),
    [],
  )
  const toggle = useCallback((id: NodeId) => dispatch({ type: 'toggleCollapse', id }), [])
  const move = useCallback(
    (id: NodeId, parentId: NodeId, index?: number) =>
      dispatch({ type: 'move', id, parentId, index }),
    [],
  )
  const moveTo = useCallback(
    (id: NodeId, targetId: NodeId, position: DropPosition, side?: Side) =>
      dispatch({ type: 'moveTo', id, targetId, position, side }),
    [],
  )
  const moveMany = useCallback(
    (ids: NodeId[], targetId: NodeId, position: DropPosition, side?: Side) =>
      dispatch({ type: 'moveMany', ids, targetId, position, side }),
    [],
  )
  const moveRootTo = useCallback(
    (id: NodeId, x: number, y: number) => dispatch({ type: 'moveRoot', id, x, y }),
    [],
  )
  const moveRootsBy = useCallback(
    (ids: NodeId[], dx: number, dy: number) => dispatch({ type: 'moveRoots', ids, dx, dy }),
    [],
  )
  const addTable = useCallback(
    (parentId: NodeId, id: NodeId) => dispatch({ type: 'addTableChild', parentId, id }),
    [],
  )
  const addFloatingTableNode = useCallback(
    (id: NodeId, x: number, y: number) => dispatch({ type: 'addFloatingTable', id, x, y }),
    [],
  )
  const setTableCell = useCallback(
    (id: NodeId, row: number, column: number, text: string) =>
      dispatch({ type: 'updateTableCell', id, row, column, text }),
    [],
  )
  const insertRow = useCallback(
    (id: NodeId, index: number) => dispatch({ type: 'insertTableRow', id, index }),
    [],
  )
  const removeRow = useCallback(
    (id: NodeId, index: number) => dispatch({ type: 'removeTableRow', id, index }),
    [],
  )
  const insertColumn = useCallback(
    (id: NodeId, index: number) => dispatch({ type: 'insertTableColumn', id, index }),
    [],
  )
  const removeColumn = useCallback(
    (id: NodeId, index: number) => dispatch({ type: 'removeTableColumn', id, index }),
    [],
  )
  const reveal = useCallback((id: NodeId) => dispatch({ type: 'expandAncestors', id }), [])
  const undo = useCallback(() => dispatch({ type: 'undo' }), [])
  const redo = useCallback(() => dispatch({ type: 'redo' }), [])

  return {
    map: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    addChild: addChildNode,
    addSibling: addSiblingNode,
    addFloating,
    setText,
    remove,
    removeMany,
    paste,
    duplicate,
    toggleCollapse: toggle,
    move,
    moveTo,
    moveMany,
    moveRoot: moveRootTo,
    moveRoots: moveRootsBy,
    addTableChild: addTable,
    addFloatingTable: addFloatingTableNode,
    expandAncestors: reveal,
    setTableCell,
    insertTableRow: insertRow,
    removeTableRow: removeRow,
    insertTableColumn: insertColumn,
    removeTableColumn: removeColumn,
    undo,
    redo,
  }
}

export type MindMapStore = ReturnType<typeof useMindMap>
