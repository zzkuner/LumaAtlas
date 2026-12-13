import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'
import { useLivePhotoProcessor } from './useLivePhotoProcessor'

interface LivePhotoSource {
  id: string
  isLivePhoto?: number | boolean | null
  livePhotoVideoUrl?: string | null
}

export function useLivePhotoPreview(
  photo: () => LivePhotoSource | undefined,
  play: () => void,
) {
  const { convertMovToMp4, processedLivePhotos } = useLivePhotoProcessor()
  const processingState = computed(() => {
    const item = photo()
    return item ? processedLivePhotos.value.get(item.id) : null
  })
  const videoUrl = ref<string | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  let generation = 0

  function cancel() {
    generation++
    clearTimeout(timer)
  }

  function reset() {
    cancel()
    if (videoUrl.value) URL.revokeObjectURL(videoUrl.value)
    videoUrl.value = null
  }

  function request(delay = 0) {
    cancel()
    const item = photo()
    if (!item?.isLivePhoto || !item.livePhotoVideoUrl) return
    const { id, livePhotoVideoUrl } = item
    const ticket = generation
    const start = async () => {
      if (!videoUrl.value) {
        const blob = await convertMovToMp4(livePhotoVideoUrl, id)
        // A release, slide change or unmount invalidates this playback request.
        if (!blob || ticket !== generation) return
        videoUrl.value = URL.createObjectURL(blob)
        await nextTick()
      }
      if (ticket === generation) play()
    }
    if (delay) timer = setTimeout(start, delay)
    else void start()
  }

  watch([() => photo()?.id, () => photo()?.livePhotoVideoUrl], reset, {
    flush: 'sync',
  })
  onScopeDispose(reset)
  return { videoUrl, processingState, request, cancel }
}
