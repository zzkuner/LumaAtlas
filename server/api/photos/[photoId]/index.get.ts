import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import {
  photoDeliveryColumns,
  presentPhoto,
} from '~~/server/utils/publicPhotoColumns'

export default eventHandler(async (event) => {
  const { photoId } = await getValidatedRouterParams(
    event,
    z.object({ photoId: z.string().min(1) }).parse,
  )
  const session = await getUserSession(event)
  const photo = useDB()
    .select(photoDeliveryColumns)
    .from(tables.photos)
    .where(
      and(
        eq(tables.photos.id, photoId),
        session.user?.isAdmin ? undefined : eq(tables.photos.isVisible, true),
      ),
    )
    .get()
  if (!photo)
    throw createError({ statusCode: 404, statusMessage: 'Photo not found' })
  return presentPhoto(event, photo)
})
