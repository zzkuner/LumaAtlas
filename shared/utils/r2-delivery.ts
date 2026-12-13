import type { R2StorageConfig } from '../types/storage'

type DeliveryConfig = Pick<R2StorageConfig, 'cdnUrl' | 'deliveryMode'>

// Existing installations used a nonempty domain as the direct-delivery switch.
export function r2DirectDomain(config: DeliveryConfig) {
  return config.deliveryMode !== 'proxy'
    ? config.cdnUrl?.trim().replace(/\/+$/, '') || ''
    : ''
}

export function r2AssetUrl(key: string, domain = '') {
  const path = key
    .replace(/^\/+/, '')
    .split('/')
    .map(encodeURIComponent)
    .join('/')
  return (domain || '/image') + '/' + path
}
