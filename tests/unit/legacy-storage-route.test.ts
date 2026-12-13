import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getProvider = vi.hoisted(() => vi.fn())
vi.mock('../../server/plugins/3.storage', () => ({
  getStorageManager: () => ({ getProvider }),
}))

describe('photo delivery', () => {
  const authorize = vi.fn()
  const setHeader = vi.fn()
  const openForDelivery = vi.fn()
  const provider = { config: { provider: 'r2' }, openForDelivery }

  beforeEach(() => {
    getProvider.mockReturnValue(provider)
    authorize.mockResolvedValue('photos/example image.jpg')
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('eventHandler', (handler: unknown) => handler)
    vi.stubGlobal('useStorageProvider', () => ({ storageProvider: provider }))
    vi.stubGlobal('getRouterParam', () => 'photos/example%20image.jpg')
    vi.stubGlobal('assertPhotoAssetAccess', authorize)
    vi.stubGlobal('setHeader', setHeader)
    vi.stubGlobal('getHeader', () => undefined)
    vi.stubGlobal('createError', (error: unknown) => error)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('serves old links in one request and checks access on every read', async () => {
    const event = {}
    const body = Buffer.from('photo')
    openForDelivery.mockResolvedValue({ body })
    const { default: handler } =
      await import('../../server/routes/storage/[...path]')

    expect(await handler(event as never)).toBe(body)
    expect(authorize).toHaveBeenCalledWith(event, 'photos/example%20image.jpg')
    expect(openForDelivery).toHaveBeenCalledWith('photos/example image.jpg')
    expect(setHeader).toHaveBeenCalledWith(event, 'Content-Length', 5)
    expect(setHeader).toHaveBeenCalledWith(
      event,
      'Cache-Control',
      'private, no-cache',
    )

    authorize.mockRejectedValue(new Error('Not Found'))
    await expect(handler(event as never)).rejects.toThrow('Not Found')
    expect(openForDelivery).toHaveBeenCalledOnce()
  })

  it('streams originals and releases the upstream body on a conditional hit', async () => {
    const event = { node: { res: new EventEmitter() } }
    const sendStream = vi.fn()
    const status = vi.fn()
    vi.stubGlobal('sendStream', sendStream)
    vi.stubGlobal('setResponseStatus', status)
    const { default: handler } =
      await import('../../server/routes/image/[...key].get')
    const body = new PassThrough()
    openForDelivery.mockResolvedValue({ body, size: 1234, etag: '"123"' })
    await handler(event as never)
    expect(sendStream).toHaveBeenCalledWith(event, body)
    expect(setHeader).toHaveBeenCalledWith(event, 'Content-Length', 1234)
    body.end()

    const revalidation = new PassThrough()
    openForDelivery.mockResolvedValue({ body: revalidation, etag: '"123"' })
    vi.stubGlobal('getHeader', () => 'W/"123"')
    expect(await handler(event as never)).toBeNull()
    expect(status).toHaveBeenCalledWith(event, 304)
    expect(revalidation.destroyed).toBe(true)
    expect(sendStream).toHaveBeenCalledOnce()
    expect(authorize).toHaveBeenCalledTimes(2)
  })

  it('preserves buffered providers and 404s for missing assets', async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce(Buffer.from('ok'))
      .mockResolvedValueOnce(null)
    getProvider.mockReturnValue({ config: { provider: 'openlist' }, get })
    const { default: handler } =
      await import('../../server/routes/storage/[...path]')
    expect(await handler({} as never)).toEqual(Buffer.from('ok'))
    await expect(handler({} as never)).rejects.toMatchObject({
      statusCode: 404,
    })
  })
})
