import { z } from 'zod'
import { r2DeliverySchema } from '~~/shared/types/storage'
import { settingsManager } from '~~/server/services/settings/settingsManager'
import {
  localStorageConfigSchema,
  openListStorageConfigSchema,
  r2StorageConfigSchema,
  s3StorageConfigSchema,
} from '~~/server/services/storage'

export default eventHandler(async (event) => {
  await requireAdminSession(event)

  const { id: storageConfigId } = await getValidatedRouterParams(
    event,
    z.object({
      id: z.string().transform((val) => parseInt(val, 10)),
    }).parse,
  )

  const storageConfig =
    await settingsManager.storage.getProviderById(storageConfigId)

  if (!storageConfig) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Storage configuration not found',
    })
  }

  switch (event.method) {
    case 'GET':
      return storageConfig
    case 'PATCH': {
      if (storageConfig.config.provider !== 'r2') {
        throw createError({
          statusCode: 400,
          statusMessage: 'Not an R2 provider',
        })
      }
      const delivery = await readValidatedBody(event, r2DeliverySchema.parse)
      await settingsManager.storage.updateProvider(storageConfigId, {
        config: delivery,
      })
      return { success: true }
    }
    case 'PUT': {
      const updatedStorageConfig = await readValidatedBody(
        event,
        z.discriminatedUnion('provider', [
          z.object({
            name: z.string().optional(),
            provider: z.literal('s3'),
            config: s3StorageConfigSchema.partial(),
          }),
          z.object({
            name: z.string().optional(),
            provider: z.literal('r2'),
            config: r2StorageConfigSchema.partial(),
          }),
          z.object({
            name: z.string().optional(),
            provider: z.literal('local'),
            config: localStorageConfigSchema.partial(),
          }),
          z.object({
            name: z.string().optional(),
            provider: z.literal('openlist'),
            config: openListStorageConfigSchema.partial(),
          }),
        ]).parse,
      )

      await settingsManager.storage.updateProvider(
        storageConfigId,
        updatedStorageConfig,
      )

      return { success: true }
    }
    case 'DELETE': {
      const activeProviderId = await settingsManager.get('storage', 'provider')
      if (Number(activeProviderId) === storageConfigId) {
        throw createError({
          statusCode: 409,
          statusMessage: 'Cannot delete the active storage provider',
        })
      }
      await settingsManager.storage.deleteProvider(storageConfigId)
      return { success: true }
    }
    default: {
      throw createError({
        statusCode: 405,
        statusMessage: 'Method Not Allowed',
      })
    }
  }
})
