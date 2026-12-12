import { afterEach, describe, expect, it, vi } from 'vitest'
import { ImageLoaderManager } from '../../app/libs/image-loader-manager'

vi.mock('file-type', () => ({
  fileTypeFromBlob: vi.fn(async (blob: Blob) =>
    blob.type === 'image/jpeg' ? { mime: 'image/jpeg' } : undefined,
  ),
}))

describe('image loader', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('uses the downloaded blob and reuses it without another request', async () => {
    vi.useFakeTimers()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:original-test')
    const send = vi.fn()
    class FakeXHR {
      status = 200
      response = new Blob(['image'], { type: 'image/jpeg' })
      responseType = ''
      onload?: () => void
      onprogress?: (event: {
        lengthComputable: boolean
        loaded: number
      }) => void
      open() {}
      send() {
        send(this)
      }
      abort() {}
    }
    vi.stubGlobal('XMLHttpRequest', FakeXHR)
    const updates = vi.fn()
    const loader = new ImageLoaderManager()
    const pending = loader.loadImage('/image/cache-test.jpg', {
      onUpdateLoadingState: updates,
    })
    await vi.advanceTimersByTimeAsync(300)
    const xhr = send.mock.calls[0]![0] as FakeXHR
    xhr.onprogress?.({ lengthComputable: false, loaded: 10 })
    expect(updates).toHaveBeenCalledWith({ bytesLoaded: 10, bytesTotal: 0 })
    await xhr.onload?.()
    await expect(pending).resolves.toEqual({ blobSrc: 'blob:original-test' })
    await expect(loader.loadImage('/image/cache-test.jpg')).resolves.toEqual({
      blobSrc: 'blob:original-test',
    })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid image data instead of leaving the load pending', async () => {
    vi.useFakeTimers()
    const send = vi.fn()
    class FakeXHR {
      status = 200
      response = new Blob(['not-an-image'], { type: 'text/plain' })
      responseType = ''
      onload?: () => void
      open() {}
      send() {
        send(this)
      }
      abort() {}
    }
    vi.stubGlobal('XMLHttpRequest', FakeXHR)
    const pending = new ImageLoaderManager().loadImage('/image/invalid-test')
    const result = expect(pending).rejects.toThrow('Invalid image data')
    await vi.advanceTimersByTimeAsync(300)
    const xhr = send.mock.calls[0]![0] as FakeXHR
    await xhr.onload?.()
    await result
  })
})
