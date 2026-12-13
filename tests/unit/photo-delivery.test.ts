import { describe, expect, it } from 'vitest'
import type { H3Event } from 'h3'
import { r2DeliverySchema } from '../../shared/types/storage'
import { withPhotoDelivery } from '../../server/services/storage/photo-delivery'

const cdnUrl = 'https://img.example.com/'
const eventFor = (
  deliveryMode?: 'proxy' | 'preview' | 'direct',
  provider = 'r2',
) =>
  ({
    context: {
      storage: {
        getProvider: () => ({
          config: { provider, cdnUrl, deliveryMode },
        }),
      },
    },
  }) as unknown as H3Event

const photo = {
  storageKey: 'photos/一 100%.jpg',
  originalUrl: '/storage/photos/old.jpg',
  thumbnailKey: 'photos/thumbnails/preview.webp',
  thumbnailUrl: '/storage/photos/thumbnails/preview.webp',
  thumbnailVariants: [
    {
      width: 960,
      height: 540,
      key: 'photos/thumbnails/960.webp',
      url: '/image/photos/thumbnails/960.webp',
      bytes: 12,
    },
  ],
  livePhotoVideoKey: 'photos/video.mov',
  livePhotoVideoUrl: 'https://old.example.com/photos/video.mov',
  isVisible: true,
}

describe('R2 photo delivery', () => {
  it('applies the current domain to old and new public URLs without changing the source', () => {
    const direct = withPhotoDelivery(eventFor('direct'), photo)
    expect(direct.originalUrl).toBe(cdnUrl + 'photos/%E4%B8%80%20100%25.jpg')
    expect(direct.thumbnailUrl).toBe(cdnUrl + photo.thumbnailKey)
    expect(direct.livePhotoVideoUrl).toBe(cdnUrl + photo.livePhotoVideoKey)
    expect(direct.thumbnailVariants[0]?.url).toBe(
      cdnUrl + 'photos/thumbnails/960.webp',
    )
    expect(photo.thumbnailVariants[0]?.url).toMatch(/^\/image\//)

    const proxy = withPhotoDelivery(eventFor('proxy'), direct)
    expect(proxy.originalUrl).toBe('/image/photos/%E4%B8%80%20100%25.jpg')
    expect(proxy.thumbnailVariants[0]?.url).toBe(
      '/image/photos/thumbnails/960.webp',
    )
    expect(
      withPhotoDelivery(eventFor('direct'), { ...photo, isVisible: false })
        .thumbnailUrl,
    ).toBe(proxy.thumbnailUrl)
  })

  it('keeps scripted reads same-origin until a CDN has been verified for CORS', () => {
    const preview = withPhotoDelivery(eventFor('preview'), photo)
    expect(withPhotoDelivery(eventFor(), photo)).toEqual(preview)
    expect(preview.thumbnailUrl).toBe(cdnUrl + photo.thumbnailKey)
    expect(preview.thumbnailVariants[0]?.url).toBe(
      cdnUrl + 'photos/thumbnails/960.webp',
    )
    expect(preview.analysisThumbnailUrl).toBe('/image/' + photo.thumbnailKey)
    expect(preview.originalUrl).toMatch(/^\/image\//)
    expect(preview.livePhotoVideoUrl).toBe('/image/' + photo.livePhotoVideoKey)
    expect(
      r2DeliverySchema.safeParse({ deliveryMode: 'preview', cdnUrl: '' })
        .success,
    ).toBe(false)
  })

  it('preserves non-R2 assets, external imports and browser-friendly JPEG conversions', () => {
    expect(withPhotoDelivery(eventFor('direct', 'local'), photo)).toBe(photo)
    const linked = {
      originalUrl: 'https://external.example/test.png',
      storageKey: null,
      isVisible: true,
    }
    expect(withPhotoDelivery(eventFor('direct'), linked)).toEqual(linked)
    const heic = {
      ...photo,
      storageKey: 'photos/1.heic',
      originalUrl: '/storage/photos/1.jpeg',
    }
    expect(withPhotoDelivery(eventFor('direct'), heic).originalUrl).toBe(
      cdnUrl + 'photos/1.jpeg',
    )
  })

  it('only accepts HTTPS delivery without credentials or query strings', () => {
    for (const url of [
      '',
      'http://cdn.example',
      'https://id:pwd@cdn.example',
      'https://cdn.example/?token=1',
      'https://cdn.example/#hash',
    ]) {
      expect(
        r2DeliverySchema.safeParse({ deliveryMode: 'direct', cdnUrl: url })
          .success,
      ).toBe(false)
    }
    expect(
      r2DeliverySchema.parse({
        deliveryMode: 'proxy',
        cdnUrl,
        bucket: 'changed',
      }),
    ).toEqual({ deliveryMode: 'proxy', cdnUrl })
  })
})
