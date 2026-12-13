import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { useLivePhotoPreview } from '../../app/composables/useLivePhotoPreview'
import { useLivePhotoProcessor } from '../../app/composables/useLivePhotoProcessor'

function preview(id: string) {
  const scope = effectScope()
  const photo = ref({
    id,
    isLivePhoto: 1,
    livePhotoVideoUrl: '/' + id + '.mov',
  })
  const play = vi.fn()
  const player = scope.run(() => useLivePhotoPreview(() => photo.value, play))!
  return { player, play, photo, scope }
}

describe('on-demand Live Photos', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('sample video')),
    )
    vi.stubGlobal('document', {
      createElement: () => ({
        onloadedmetadata: () => {},
        load() {
          this.onloadedmetadata()
        },
      }),
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('skips passive viewing, a quick hover, a scroll and an unmount', async () => {
    const { player, scope } = preview('passive')
    await vi.advanceTimersByTimeAsync(1000)
    player.request(250)
    await vi.advanceTimersByTimeAsync(100)
    player.cancel()
    player.request(350)
    player.cancel()
    player.request(250)
    scope.stop()
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetch).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('shares a single download, plays on intent and revokes the URL on slide change', async () => {
    const { player, photo, play, scope } = preview('play')
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    player.request()
    await useLivePhotoProcessor().convertMovToMp4('/play.mov', 'play')
    await vi.advanceTimersByTimeAsync(0)
    expect(play).toHaveBeenCalledOnce()
    const url = player.videoUrl.value
    expect(url).toMatch(/^blob:/)
    player.request()
    expect(play).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenCalledOnce()
    photo.value.id = 'next'
    expect(revoke).toHaveBeenCalledWith(url)
    expect(player.videoUrl.value).toBeNull()
    scope.stop()
  })

  it('does not start playback after release or after navigating away', async () => {
    const { player, photo, play, scope } = preview('late')
    player.request()
    player.cancel()
    await vi.advanceTimersByTimeAsync(0)
    expect(player.videoUrl.value).toBeNull()
    player.request()
    photo.value.id = 'other'
    await vi.advanceTimersByTimeAsync(0)
    expect(play).not.toHaveBeenCalled()
    expect(player.videoUrl.value).toBeNull()
    scope.stop()
  })
})
