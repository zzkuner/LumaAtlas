import { PassThrough } from 'node:stream'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { S3Client } from '@aws-sdk/client-s3'
import { r2StorageConfigSchema } from '../../shared/types/storage'
import { R2StorageProvider } from '../../server/services/storage/providers/r2'
import { S3StorageProvider } from '../../server/services/storage/providers/s3'
import { ThumbnailCache } from '../../server/services/storage/thumbnail-cache'

const config = r2StorageConfigSchema.parse({
  provider: 'r2',
  accountId: '0123456789abcdef0123456789abcdef',
  bucket: 'photo-bucket',
  accessKeyId: 'access-key',
  secretAccessKey: 'secret-key',
})

afterEach(() => vi.restoreAllMocks())

describe('Cloudflare R2 storage', () => {
  it('validates an account and bucket before making network requests', () => {
    expect(config.prefix).toBe('photos')
    expect(config.jurisdiction).toBeUndefined()
    expect(
      r2StorageConfigSchema.safeParse({ ...config, accountId: 'bad' }).success,
    ).toBe(false)
    expect(
      r2StorageConfigSchema.safeParse({ ...config, bucket: '../bad' }).success,
    ).toBe(false)
    expect(
      r2StorageConfigSchema.safeParse({
        ...config,
        cdnUrl: 'http://example.com',
      }).success,
    ).toBe(false)
  })

  it('uses the private image proxy unless a public domain is configured', () => {
    const provider = new R2StorageProvider(config)
    expect(provider.getPublicUrl('photos/my image.jpg')).toBe(
      '/image/photos/my%20image.jpg',
    )
    expect('getSignedUrl' in provider).toBe(false)

    const withDomain = new R2StorageProvider({
      ...config,
      cdnUrl: 'https://img.example.com/',
      deliveryMode: 'direct',
    })
    expect(withDomain.getPublicUrl('photos/a.jpg')).toBe(
      'https://img.example.com/photos/a.jpg',
    )
    const preview = new R2StorageProvider({
      ...config,
      cdnUrl: 'https://img.example.com',
    })
    expect(preview.getPublicUrl('photos/a.jpg')).toBe('/image/photos/a.jpg')
    expect(preview.getPublicUrl('photos/thumbnails/a.webp')).toBe(
      'https://img.example.com/photos/thumbnails/a.webp',
    )
  })

  it('maps R2 to path-style S3 without duplicating the photo prefix', async () => {
    const create = vi
      .spyOn(S3StorageProvider.prototype, 'create')
      .mockImplementation(function (this: S3StorageProvider, key, data) {
        expect(this.config.endpoint).toBe(
          'https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com',
        )
        expect(this.config.region).toBe('auto')
        expect(this.config.forcePathStyle).toBe(true)
        expect(this.config.prefix).toBe('')
        return Promise.resolve({ key, size: data.length })
      })
    const listAll = vi
      .spyOn(S3StorageProvider.prototype, 'listAll')
      .mockResolvedValue([])
    const provider = new R2StorageProvider(config)

    await expect(
      provider.create('photos/a.jpg', Buffer.from('image')),
    ).resolves.toMatchObject({ key: 'photos/a.jpg' })
    await provider.listAll()
    expect(create).toHaveBeenCalledOnce()
    expect(listAll).toHaveBeenCalledWith('photos/')
    const eu = new R2StorageProvider({ ...config, jurisdiction: 'eu' })
    expect((eu as any).s3.config.endpoint).toBe(
      'https://0123456789abcdef0123456789abcdef.eu.r2.cloudflarestorage.com',
    )
  })

  it('distinguishes a missing object from a storage failure', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send')
    const provider = new R2StorageProvider(config)

    send.mockRejectedValueOnce({
      name: 'NoSuchKey',
      $metadata: { httpStatusCode: 404 },
    })
    await expect(provider.get('photos/missing.jpg')).resolves.toBeNull()

    send.mockRejectedValueOnce({
      name: 'AccessDenied',
      $metadata: { httpStatusCode: 403 },
    })
    await expect(provider.get('photos/private.jpg')).rejects.toMatchObject({
      name: 'AccessDenied',
    })
  })

  it('keeps original delivery streaming and processing reads buffered', async () => {
    const body = new PassThrough()
    const send = vi.spyOn(S3Client.prototype, 'send')
    send.mockResolvedValueOnce({ Body: body, ContentLength: 9, ETag: '"abc"' })
    const provider = new R2StorageProvider(config)
    const original = await provider.openForDelivery('photos/a.jpg')
    expect(original?.body).toBe(body)
    expect(original?.size).toBe(9)
    body.end()

    const processing = new PassThrough()
    send.mockResolvedValueOnce({ Body: processing })
    processing.end('new bytes')
    await expect(provider.get('photos/a.jpg')).resolves.toEqual(
      Buffer.from('new bytes'),
    )
  })

  it('shares thumbnail downloads, isolates buckets and invalidates writes and deletes', async () => {
    const key = 'photos/thumbnails/a-480w.webp'
    const read = vi
      .spyOn(S3StorageProvider.prototype, 'get')
      .mockResolvedValueOnce(Buffer.from('first'))
      .mockResolvedValueOnce(Buffer.from('other bucket'))
      .mockResolvedValueOnce(Buffer.from('new'))
      .mockResolvedValueOnce(null)
    vi.spyOn(S3StorageProvider.prototype, 'create').mockResolvedValue({ key })
    vi.spyOn(S3StorageProvider.prototype, 'delete').mockResolvedValue()
    const provider = new R2StorageProvider(config)
    const second = new R2StorageProvider({ ...config, bucket: 'other-bucket' })
    const open = () => provider.openForDelivery(key)
    const [first, duplicate] = await Promise.all([open(), open()])
    expect(duplicate).toBe(first)
    expect(first?.etag).toBeTruthy()
    expect(await open()).toBe(first)
    expect(read).toHaveBeenCalledOnce()
    expect((await second.openForDelivery(key))?.body).toEqual(
      Buffer.from('other bucket'),
    )
    await provider.create(key, Buffer.from('new'))
    expect((await open())?.etag).not.toBe(first?.etag)
    await provider.delete(key)
    expect(await open()).toBeNull()
    expect(read).toHaveBeenCalledTimes(4)
  })
})

describe('thumbnail cache', () => {
  it('bounds memory by bytes, refreshes recency and expires old entries', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(100)
    const cache = new ThumbnailCache(4, 10)
    const load = vi.fn().mockResolvedValue(Buffer.from('ok'))
    for (const key of ['a', 'b', 'a', 'c', 'a']) await cache.read(key, load)
    expect(load).toHaveBeenCalledTimes(3)
    await cache.read('b', load)
    expect(load).toHaveBeenCalledTimes(4)
    now.mockReturnValue(111)
    await cache.read('b', load)
    expect(load).toHaveBeenCalledTimes(5)
  })

  it('does not reuse misses, errors or invalidated in-flight reads', async () => {
    const cache = new ThumbnailCache()
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(Buffer.from('old'))
      .mockResolvedValueOnce(Buffer.from('new'))
    const read = () => cache.read('key', load)
    await expect(read()).rejects.toThrow('timeout')
    expect(await read()).toBeNull()
    const old = read()
    cache.invalidate('key')
    const fresh = read()
    await old
    expect((await fresh)?.body).toEqual(Buffer.from('new'))
    expect((await read())?.body).toEqual(Buffer.from('new'))
    expect(load).toHaveBeenCalledTimes(4)
  })
})
