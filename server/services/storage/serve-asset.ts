import type { H3Event } from 'h3'
import { storageContentType } from './content-type'
import type { StorageAsset, StorageProvider } from './interfaces'

export async function serveStorageAsset(
  event: H3Event,
  provider: StorageProvider,
  key: string,
) {
  // Both current and legacy URLs must pass authorization before reading cached bytes.
  const assetKey = await assertPhotoAssetAccess(event, key)
  let asset: StorageAsset | null
  if (provider.openForDelivery) {
    asset = await provider.openForDelivery(assetKey)
  } else {
    const body = await provider.get(assetKey)
    asset = body ? { body } : null
  }
  if (!asset) {
    throw createError({ statusCode: 404, statusMessage: 'Photo not found' })
  }

  // Revalidate access even for a cached response. Never share an admin preview.
  setHeader(event, 'Cache-Control', 'private, no-cache')
  const { body, etag } = asset
  if (etag) {
    setHeader(event, 'ETag', etag)
    const validators = getHeader(event, 'if-none-match')?.split(',')
    if (
      validators?.some(
        (tag) => tag.trim().replace(/^W\//, '') === etag || tag.trim() === '*',
      )
    ) {
      if (!Buffer.isBuffer(body)) body.destroy()
      setResponseStatus(event, 304)
      return null
    }
  }

  setHeader(event, 'Content-Type', storageContentType(assetKey))
  if (Buffer.isBuffer(body)) {
    setHeader(event, 'Content-Length', body.length)
    return body
  }
  if (asset.size !== undefined) setHeader(event, 'Content-Length', asset.size)
  if (event.node.res.destroyed) {
    body.destroy()
    return null
  }
  event.node.res.once('close', () => {
    if (!body.readableEnded) body.destroy(new Error('Client disconnected'))
  })
  return sendStream(event, body)
}
