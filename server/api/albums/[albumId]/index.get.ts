import { and, asc, eq } from 'drizzle-orm'
import z from 'zod'
import {
  photoDeliveryColumns,
  presentPhoto,
} from '~~/server/utils/publicPhotoColumns'

export default eventHandler(async (event) => {
  const { albumId } = await getValidatedRouterParams(
    event,
    z.object({
      albumId: z
        .string()
        .regex(/^\d+$/)
        .transform((val) => parseInt(val, 10)),
    }).parse,
  )

  const db = useDB()
  const session = await getUserSession(event)
  const isAdmin = Boolean(session.user?.isAdmin)

  const album = db
    .select()
    .from(tables.albums)
    .where(eq(tables.albums.id, albumId))
    .get()

  if (!album) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Album not found',
    })
  }

  // Private albums require an authenticated owner. Unlisted albums remain
  // reachable by their direct URL but never appear in the public album index.
  if (album.isHidden || album.visibility === 'private') {
    if (!isAdmin) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Album not found',
      })
    }
  }

  // 获取相册中的照片
  const photoQuery = db
    .select(photoDeliveryColumns)
    .from(tables.photos)
    .innerJoin(
      tables.albumPhotos,
      eq(tables.photos.id, tables.albumPhotos.photoId),
    )

  const photos = isAdmin
    ? photoQuery
        .where(eq(tables.albumPhotos.albumId, albumId))
        .orderBy(asc(tables.albumPhotos.position))
        .all()
    : photoQuery
        .where(
          and(
            eq(tables.albumPhotos.albumId, albumId),
            eq(tables.photos.isVisible, true),
          ),
        )
        .orderBy(asc(tables.albumPhotos.position))
        .all()

  // 验证相册数据完整性
  if (!photos || !Array.isArray(photos)) {
    // 空相册也是合法的，只需要返回空数组
    return {
      ...album,
      photos: [],
    }
  }

  return {
    ...album,
    photos: photos.map((row) => presentPhoto(event, row)),
  }
})
