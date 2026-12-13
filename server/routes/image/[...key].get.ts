import { serveStorageAsset } from '../../services/storage/serve-asset'

export default eventHandler(async (event) => {
  const { storageProvider } = useStorageProvider(event)
  const requestedKey = getRouterParam(event, 'key')

  if (!requestedKey) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid key' })
  }

  return serveStorageAsset(event, storageProvider, requestedKey)
})
