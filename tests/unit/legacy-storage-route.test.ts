import { afterEach, describe, expect, it, vi } from 'vitest'

const getProvider = vi.hoisted(() => vi.fn())
vi.mock('../../server/plugins/3.storage', () => ({
  getStorageManager: () => ({ getProvider }),
}))

describe('legacy storage route', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('checks access before redirecting old URLs to the active provider', async () => {
    getProvider.mockReturnValue({ config: { provider: 'r2' } })
    const event = {}
    const authorize = vi.fn().mockResolvedValue('photos/example image.jpg')
    const redirect = vi.fn().mockReturnValue('redirected')
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getRouterParam', () => 'photos/example%20image.jpg')
    vi.stubGlobal('assertPhotoAssetAccess', authorize)
    vi.stubGlobal('sendRedirect', redirect)
    const { default: handler } =
      await import('../../server/routes/storage/[...path]')

    expect(await handler(event as never)).toBe('redirected')
    expect(authorize).toHaveBeenCalledWith(event, 'photos/example image.jpg')
    expect(redirect).toHaveBeenCalledWith(
      event,
      '/image/photos/example%20image.jpg',
      302,
    )

    authorize.mockRejectedValue(new Error('Not Found'))
    redirect.mockClear()
    await expect(handler(event as never)).rejects.toThrow('Not Found')
    expect(redirect).not.toHaveBeenCalled()
  })
})
