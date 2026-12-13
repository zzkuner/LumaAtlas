import { createHash } from 'node:crypto'

interface Preview {
  body: Buffer
  etag: string
  expiresAt: number
}

// One cache per provider. Processing and migration always read the source directly.
export class ThumbnailCache {
  private readonly entries = new Map<string, Preview>()
  private readonly pending = new Map<string, Promise<Preview | null>>()
  private bytes = 0

  constructor(
    private readonly maxBytes = 32 * 1024 * 1024,
    private readonly ttl = 10 * 60 * 1000,
  ) {}

  invalidate(key: string) {
    const entry = this.entries.get(key)
    if (entry) {
      this.bytes -= entry.body.length
      this.entries.delete(key)
    }
    this.pending.delete(key)
  }

  async read(key: string, load: () => Promise<Buffer | null>) {
    const cached = this.entries.get(key)
    if (cached) {
      if (cached.expiresAt > Date.now()) {
        this.entries.delete(key)
        this.entries.set(key, cached)
        return cached
      }
      this.invalidate(key)
    }

    const existing = this.pending.get(key)
    if (existing) return existing

    const request = load().then((body) => {
      if (!body) return null
      const entry = {
        body,
        etag: '"' + createHash('sha256').update(body).digest('base64url') + '"',
        expiresAt: Date.now() + this.ttl,
      }

      // A concurrent overwrite or deletion must not repopulate stale bytes.
      if (this.pending.get(key) === request && body.length <= this.maxBytes) {
        while (
          this.bytes + body.length > this.maxBytes ||
          this.entries.size >= 512
        ) {
          const oldest = this.entries.keys().next().value
          if (oldest === undefined) break
          this.invalidate(oldest)
        }
        this.entries.set(key, entry)
        this.bytes += body.length
      }
      return entry
    })
    this.pending.set(key, request)
    try {
      return await request
    } finally {
      if (this.pending.get(key) === request) this.pending.delete(key)
    }
  }
}
