import type { H3Event } from 'h3'
import type { Photo } from '../../utils/db'
import type { StorageProvider } from './interfaces'
import {
  r2AssetUrl,
  r2DirectDomain,
  r2DeliveryMode,
} from '../../../shared/utils/r2-delivery'

// For converted HEICs the browser uses a separate JPEG, not the original object.
function displayKey(key: string, url?: string | null) {
  if (!/\.(heic|heif|hif)$/i.test(key) || !url) return key
  try {
    const path = decodeURIComponent(
      new URL(url, 'https://local.invalid').pathname,
    )
    if (/\.jpe?g$/i.test(path))
      return path.replace(/^\/(?:image\/|storage\/)?/, '')
  } catch {
    // A malformed historical URL must not break the entire gallery.
  }
  return key
}

export function withPhotoDelivery<T extends Partial<Photo>>(
  event: H3Event,
  photo: T,
): T & { analysisThumbnailUrl?: string } {
  const provider: StorageProvider | undefined =
    event.context.storage?.getProvider()
  if (provider?.config?.provider !== 'r2') return photo
  const domain = photo.isVisible ? r2DirectDomain(provider.config) : ''
  const mediaDomain = r2DeliveryMode(provider.config) === 'direct' ? domain : ''
  const result: T & { analysisThumbnailUrl?: string } = { ...photo }
  if (photo.storageKey && photo.originalUrl) {
    result.originalUrl = r2AssetUrl(
      displayKey(photo.storageKey, photo.originalUrl),
      mediaDomain,
    )
  }
  if (photo.thumbnailKey && photo.thumbnailUrl) {
    result.thumbnailUrl = r2AssetUrl(photo.thumbnailKey, domain)
    if (domain && !mediaDomain)
      result.analysisThumbnailUrl = r2AssetUrl(photo.thumbnailKey)
  }
  if (photo.thumbnailVariants) {
    result.thumbnailVariants = photo.thumbnailVariants.map((variant) =>
      variant.key
        ? { ...variant, url: r2AssetUrl(variant.key, domain) }
        : variant,
    )
  }
  if (photo.livePhotoVideoKey && photo.livePhotoVideoUrl) {
    result.livePhotoVideoUrl = r2AssetUrl(photo.livePhotoVideoKey, mediaDomain)
  }
  return result
}
