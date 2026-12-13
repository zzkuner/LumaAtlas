import type { R2StorageConfig } from '../types/storage'

type DeliveryConfig = Pick<R2StorageConfig, 'cdnUrl' | 'deliveryMode'>

// A legacy public domain can display images but may not support CORS for WebGL.
export function r2DeliveryMode(config: DeliveryConfig) {
  return config.cdnUrl?.trim() ? (config.deliveryMode ?? 'preview') : 'proxy'
}

export function r2DirectDomain(config: DeliveryConfig) {
  return r2DeliveryMode(config) !== 'proxy'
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
