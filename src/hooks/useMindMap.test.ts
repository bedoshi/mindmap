import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { addChild, addFloatingRoot, createMindMap, extractTemplates } from '../model/mindmap'
import { useMindMap } from './useMindMap'

describe('useMindMap', () => {
  it('子ノードを追加すると、マップに反映され Undo が可能になる', () => {
    const initial = createMindMap('root')
    const { result } = renderHook(() => useMindMap(initial))

    act(() => result.current.addChild(initial.rootId, 'c1', '子'))

    expect(result.current.map.nodes['c1']).toMatchObject({ text: '子', parentId: initial.rootId })
    expect(result.current.canUndo).toBe(true)
    expect(result.current.canRedo).toBe(false)
  })

  it('Undo で直前の状態に戻り、Redo でやり直せる', () => {
    const initial = createMindMap('root')
    const { result } = renderHook(() => useMindMap(initial))
    act(() => result.current.addChild(initial.rootId, 'c1', '子'))

    act(() => result.current.undo())

    expect(result.current.map).toBe(initial)
    expect(result.current.canRedo).toBe(true)

    act(() => result.current.redo())

    expect(result.current.map.nodes).toHaveProperty('c1')
  })

  it('変更後に新しい編集をすると、Redo の履歴は破棄される', () => {
    const initial = createMindMap('root')
    const { result } = renderHook(() => useMindMap(initial))
    act(() => result.current.addChild(initial.rootId, 'c1', '子'))
    act(() => result.current.undo())

    act(() => result.current.addChild(initial.rootId, 'c2', '別の子'))

    expect(result.current.canRedo).toBe(false)
    expect(result.current.map.nodes).not.toHaveProperty('c1')
  })

  it('変化のない操作は履歴に積まない', () => {
    const initial = createMindMap('root')
    const { result } = renderHook(() => useMindMap(initial))

    act(() => result.current.setText(initial.rootId, 'root'))

    expect(result.current.canUndo).toBe(false)
    expect(result.current.map).toBe(initial)
  })

  it('フローティングノードの追加とルートの移動が履歴に積まれ、Undo で戻せる', () => {
    const initial = createMindMap('root')
    const { result } = renderHook(() => useMindMap(initial))

    act(() => result.current.addFloating('f', 10, 20, '浮遊'))
    act(() => result.current.moveRoot('f', 30, 40))

    expect(result.current.map.nodes['f']).toMatchObject({ x: 30, y: 40 })

    act(() => result.current.undo())
    expect(result.current.map.nodes['f']).toMatchObject({ x: 10, y: 20 })

    act(() => result.current.undo())
    expect(result.current.map).toBe(initial)
  })

  describe('複数ノードの操作', () => {
    function buildInitial() {
      let map = createMindMap('root')
      map = addChild(map, map.rootId, 'a', 'A')
      map = addChild(map, map.rootId, 'b', 'B')
      map = addChild(map, map.rootId, 'c', 'C')
      map = addFloatingRoot(map, 'f', 10, 20, 'F')
      map = addFloatingRoot(map, 'g', 30, 40, 'G')
      return map
    }

    it('複数のノードをまとめて削除でき、Undo 1 回で元に戻る', () => {
      const initial = buildInitial()
      const { result } = renderHook(() => useMindMap(initial))

      act(() => result.current.removeMany(['a', 'c']))

      expect(Object.keys(result.current.map.nodes)).not.toContain('a')
      expect(Object.keys(result.current.map.nodes)).not.toContain('c')
      expect(result.current.map.nodes).toHaveProperty('b')

      act(() => result.current.undo())

      expect(result.current.map).toBe(initial)
    })

    it('複数のノードをまとめて移動でき、Undo 1 回で元に戻る', () => {
      const initial = buildInitial()
      const { result } = renderHook(() => useMindMap(initial))

      act(() => result.current.moveMany(['a', 'c'], 'b', 'child'))

      expect(result.current.map.nodes['b'].children).toEqual(['a', 'c'])

      act(() => result.current.undo())

      expect(result.current.map).toBe(initial)
    })

    it('複数のルートを同じ量だけ動かせ、Undo 1 回で元に戻る', () => {
      const initial = buildInitial()
      const { result } = renderHook(() => useMindMap(initial))

      act(() => result.current.moveRoots(['f', 'g'], 5, 6))

      expect(result.current.map.nodes['f']).toMatchObject({ x: 15, y: 26 })
      expect(result.current.map.nodes['g']).toMatchObject({ x: 35, y: 46 })

      act(() => result.current.undo())

      expect(result.current.map).toBe(initial)
    })

    it('変化のない複数ノードの操作は履歴に積まない', () => {
      const initial = buildInitial()
      const { result } = renderHook(() => useMindMap(initial))

      act(() => result.current.removeMany([initial.rootId]))
      act(() => result.current.moveMany(['a'], 'a', 'child'))
      act(() => result.current.moveRoots(['f'], 0, 0))

      expect(result.current.canUndo).toBe(false)
      expect(result.current.map).toBe(initial)
    })
  })

  describe('貼り付けと複製', () => {
    function buildInitial() {
      let map = createMindMap('root')
      map = addChild(map, map.rootId, 'a', 'A')
      map = addChild(map, 'a', 'a1', 'A1')
      map = addChild(map, map.rootId, 'b', 'B')
      return map
    }

    it('貼り付けると、渡した ID のノードが子として追加され、Undo 1 回で元に戻る', () => {
      const initial = buildInitial()
      const templates = extractTemplates(initial, ['a'])
      const { result } = renderHook(() => useMindMap(initial))

      act(() => result.current.paste('b', templates, ['n0', 'n1']))

      expect(result.current.map.nodes['b'].children).toEqual(['n0'])
      expect(result.current.map.nodes['n1']).toMatchObject({ text: 'A1', parentId: 'n0' })

      act(() => result.current.undo())

      expect(result.current.map).toBe(initial)
    })

    it('複製すると、元のノードのすぐ後ろに追加され、Undo 1 回で元に戻る', () => {
      const initial = buildInitial()
      const { result } = renderHook(() => useMindMap(initial))

      act(() => result.current.duplicate(['a'], ['n0', 'n1']))

      expect(result.current.map.nodes[initial.rootId].children).toEqual(['a', 'n0', 'b'])

      act(() => result.current.undo())

      expect(result.current.map).toBe(initial)
    })

    it('同じ操作でも、同じ結果になる（reducer が ID を生成しない）', () => {
      const initial = buildInitial()
      const first = renderHook(() => useMindMap(initial))
      const second = renderHook(() => useMindMap(initial))

      act(() => first.result.current.duplicate(['a'], ['n0', 'n1']))
      act(() => second.result.current.duplicate(['a'], ['n0', 'n1']))

      expect(first.result.current.map).toEqual(second.result.current.map)
    })

    it('変化のない貼り付け・複製は履歴に積まない', () => {
      const initial = buildInitial()
      const { result } = renderHook(() => useMindMap(initial))

      act(() => result.current.paste('missing', extractTemplates(initial, ['a']), ['n0', 'n1']))
      act(() => result.current.duplicate([initial.rootId], ['n0']))

      expect(result.current.canUndo).toBe(false)
      expect(result.current.map).toBe(initial)
    })
  })
})
