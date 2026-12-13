import type { R2StorageConfig } from '~~/shared/types/storage'
import {
  r2AssetUrl,
  r2DeliveryMode,
  r2DirectDomain,
} from '../../../../shared/utils/r2-delivery'
import type {
  StorageAsset,
  StorageObject,
  StorageProvider,
} from '../interfaces'
import { isSupportedImageKey } from '../image-formats'
import { ThumbnailCache } from '../thumbnail-cache'

const isThumbnail = (key: string) =>
  /(?:^|\/)thumbnails\/[^/]+\.webp$/i.test(key)
import { S3StorageProvider } from './s3'

export class R2StorageProvider implements StorageProvider {
  readonly config: R2StorageConfig
  private readonly s3: S3StorageProvider
  private readonly thumbnails = new ThumbnailCache()

  constructor(config: R2StorageConfig, logger?: Logger['storage']) {
    this.config = config
    this.s3 = new S3StorageProvider(
      {
        provider: 's3',
        endpoint: `https://${config.accountId}${!config.jurisdiction || config.jurisdiction === 'default' ? '' : `.${config.jurisdiction}`}.r2.cloudflarestorage.com`,
        region: 'auto',
        bucket: config.bucket,
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
        forcePathStyle: true,
        prefix: '',
      },
      logger,
    )
  }

  async create(
    key: string,
    data: Buffer,
    contentType?: string,
  ): Promise<StorageObject> {
    const object = await this.s3.create(key, data, contentType)
    this.thumbnails.invalidate(object.key)
    return object
  }

  async delete(key: string): Promise<void> {
    await this.s3.delete(key)
    this.thumbnails.invalidate(key)
  }

  get(key: string): Promise<Buffer | null> {
    return this.s3.get(key)
  }

  openForDelivery(key: string): Promise<StorageAsset | null> {
    if (isThumbnail(key)) {
      return this.thumbnails.read(key, () => this.s3.get(key))
    }
    return this.s3.openForDelivery(key)
  }

  getFileMeta(key: string): Promise<StorageObject | null> {
    return this.s3.getFileMeta(key)
  }

  listAll(): Promise<StorageObject[]> {
    return this.s3.listAll(`${this.config.prefix.replace(/\/+$/, '')}/`)
  }

  async listImages(): Promise<StorageObject[]> {
    return (await this.listAll()).filter((object) =>
      isSupportedImageKey(object.key),
    )
  }

  getPublicUrl(key: string): string {
    if (!isThumbnail(key) && r2DeliveryMode(this.config) !== 'direct') {
      return r2AssetUrl(key)
    }
    return r2AssetUrl(key, r2DirectDomain(this.config))
  }

  probe(): Promise<void> {
    return this.s3.probe()
  }
}
