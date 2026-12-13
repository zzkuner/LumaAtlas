import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { probeR2Image } from '../../app/utils/r2-image-probe'

const url = 'https://images.example.com/photos/thumbnails/test.webp'
const decode = vi.fn()
const removeAttribute = vi.fn()

describe('R2 browser delivery probe', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    decode.mockReset().mockResolvedValue(undefined)
    removeAttribute.mockReset()
    vi.stubGlobal(
      'Image',
      class {
        src = ''
        referrerPolicy = ''
        decode = decode
        removeAttribute = removeAttribute
      },
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        blob: async () => new Blob(['webp'], { type: 'image/webp' }),
      })),
    )
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:probe')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('refreshes the actual image URL in CORS mode without credentials or custom headers', async () => {
    await probeR2Image(url, true)
    expect(fetch).toHaveBeenCalledWith(url, {
      cache: 'reload',
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: expect.any(AbortSignal),
    })
    expect(decode).toHaveBeenCalledOnce()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:probe')
    expect(removeAttribute).toHaveBeenCalledWith('src')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not require CORS for the preview-only delivery mode', async () => {
    await probeR2Image(url, false)
    expect(fetch).not.toHaveBeenCalled()
    expect(decode).toHaveBeenCalledOnce()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([403, 404, 500])(
    'reports HTTP %i rather than a generic CORS error',
    async (status) => {
      vi.mocked(fetch).mockResolvedValue(new Response(null, { status }))
      await expect(probeR2Image(url, true)).rejects.toMatchObject({
        code: 'http',
        status,
      })
      expect(decode).not.toHaveBeenCalled()
    },
  )

  it('keeps network or CORS rejections distinct from HTTP or decoding failures', async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(probeR2Image(url, true)).rejects.toMatchObject({
      code: 'network',
    })
  })

  it('does not treat an empty response as a successful test', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null))
    await expect(probeR2Image(url, true)).rejects.toMatchObject({
      code: 'image',
    })
  })

  it('validates the image data and revokes its object URL on decoding failure', async () => {
    decode.mockRejectedValue(new Error('Invalid image'))
    await expect(probeR2Image(url, true)).rejects.toMatchObject({
      code: 'image',
    })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:probe')
  })

  it('aborts a stalled request and reports a timeout rather than a CORS failure', async () => {
    vi.mocked(fetch).mockImplementation(
      (_url, options) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          )
        }),
    )
    const result = expect(probeR2Image(url, true)).rejects.toMatchObject({
      code: 'timeout',
    })
    await vi.advanceTimersByTimeAsync(20_000)
    await result
    expect(vi.getTimerCount()).toBe(0)
  })

  it('bounds the complete test, including a stalled decoder', async () => {
    decode.mockReturnValue(new Promise(() => {}))
    const result = expect(probeR2Image(url, true)).rejects.toMatchObject({
      code: 'timeout',
    })
    await vi.advanceTimersByTimeAsync(20_000)
    await result
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:probe')
    expect(removeAttribute).toHaveBeenCalledWith('src')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not create an object URL if a late response finishes after timeout', async () => {
    let finish: (blob: Blob) => void = () => {}
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      blob: () =>
        new Promise<Blob>((resolve) => {
          finish = resolve
        }),
    } as Response)
    const result = expect(probeR2Image(url, true)).rejects.toMatchObject({
      code: 'timeout',
    })
    await vi.advanceTimersByTimeAsync(20_000)
    await result
    finish(new Blob(['webp']))
    await vi.advanceTimersByTimeAsync(0)
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(decode).not.toHaveBeenCalled()
  })
})
