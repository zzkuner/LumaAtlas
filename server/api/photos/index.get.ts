import { desc } from 'drizzle-orm'
import { withPhotoDelivery } from '~~/server/services/storage/photo-delivery'

export default eventHandler(async (event) => {
  await requireAdminSession(event)

  return useDB()
    .select()
    .from(tables.photos)
    .orderBy(desc(tables.photos.dateTaken))
    .all()
    .map((row) => withPhotoDelivery(event, row))
})
