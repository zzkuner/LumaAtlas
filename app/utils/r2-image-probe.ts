type ProbeFailure = 'network' | 'http' | 'timeout' | 'image'

export class R2ImageProbeError extends Error {
  constructor(
    public readonly code: ProbeFailure,
    public readonly status?: number,
  ) {
    super(code)
    this.name = 'R2ImageProbeError'
  }
}

export async function probeR2Image(
  url: string,
  requireCors: boolean,
  timeoutMs = 20_000,
): Promise<void> {
  const controller = new AbortController()
  const image = new Image()
  let objectUrl: string | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined
  let timedOut = false

  const check = async () => {
    if (requireCors) {
      // Refresh responses cached by a previous non-CORS thumbnail request.
      const response = await fetch(url, {
        mode: 'cors',
        credentials: 'omit',
        cache: 'reload',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      })
      if (!response.ok) throw new R2ImageProbeError('http', response.status)
      const blob = await response.blob()
      if (controller.signal.aborted) return
      if (!blob.size) throw new R2ImageProbeError('image')
      objectUrl = URL.createObjectURL(blob)
      image.src = objectUrl
    } else {
      image.referrerPolicy = 'no-referrer'
      image.src = url
    }
    try {
      await image.decode()
    } catch {
      throw new R2ImageProbeError('image')
    }
  }

  try {
    await Promise.race([
      check(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          timedOut = true
          controller.abort()
          reject(new R2ImageProbeError('timeout'))
        }, timeoutMs)
      }),
    ])
  } catch (error) {
    if (timedOut) throw new R2ImageProbeError('timeout')
    if (error instanceof R2ImageProbeError) throw error
    throw new R2ImageProbeError('network')
  } finally {
    clearTimeout(timeout)
    controller.abort()
    image.removeAttribute('src')
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
}
