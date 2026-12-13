import { computed, ref, watch, type Ref } from 'vue'

export function usePhotoSelection<T extends { id: string }>(
  photos: Ref<readonly T[]>,
) {
  // Table sorting and mobile filtering must refer to the same photo, never its index.
  const keyFor = (photo: T) => 'photo:' + photo.id
  const selection = ref<Record<string, boolean>>({})
  const selected = computed(() =>
    photos.value.filter((photo) => selection.value[keyFor(photo)]),
  )
  const allSelected = computed(
    () =>
      photos.value.length > 0 && selected.value.length === photos.value.length,
  )

  function setAll(checked: boolean) {
    selection.value = checked
      ? Object.fromEntries(photos.value.map((photo) => [keyFor(photo), true]))
      : {}
  }

  watch(photos, () => {
    if (!Object.keys(selection.value).length) return
    selection.value = Object.fromEntries(
      selected.value.map((photo) => [keyFor(photo), true]),
    )
  })

  return { selection, keyFor, selected, allSelected, setAll }
}
