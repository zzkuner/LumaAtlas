import { nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { usePhotoSelection } from '../../app/composables/usePhotoSelection'

describe('dashboard photo selection', () => {
  it('follows IDs after refresh and does not reselect rows after clearing a filter', async () => {
    const photos = ref([{ id: 'a' }, { id: 'b' }])
    const { selection, keyFor, selected, allSelected } =
      usePhotoSelection(photos)
    selection.value[keyFor({ id: 'b' })] = true
    photos.value = [{ id: 'b' }, { id: 'a' }]
    await nextTick()
    expect(selected.value).toEqual([{ id: 'b' }])
    photos.value = [{ id: 'a' }]
    await nextTick()
    photos.value = [{ id: 'a' }, { id: 'b' }]
    expect(selected.value).toEqual([])
    expect(allSelected.value).toBe(false)
  })
  it('selects the current results only and does not include new uploads', async () => {
    const photos = ref([{ id: '1' }, { id: '__proto__' }])
    const { setAll, selected, allSelected } = usePhotoSelection(photos)
    setAll(true)
    expect(allSelected.value).toBe(true)
    photos.value = [...photos.value, { id: '2' }]
    await nextTick()
    expect(selected.value.map((p) => p.id)).toEqual(['1', '__proto__'])
    expect(allSelected.value).toBe(false)
    setAll(false)
    expect(selected.value).toEqual([])
  })
})
