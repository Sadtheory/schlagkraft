export type ImportErrorKind = 'notFound' | 'forbidden' | 'rateLimit' | 'network' | 'server'

export class ImportError extends Error {
  readonly kind: ImportErrorKind
  constructor(kind: ImportErrorKind) {
    super(kind)
    this.kind = kind
  }
}

export async function request(url: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ImportError('network')
  }
  if (response.ok) return response
  if (response.status === 404) throw new ImportError('notFound')
  if (response.status === 401 || response.status === 403) throw new ImportError('forbidden')
  if (response.status === 429) throw new ImportError('rateLimit')
  throw new ImportError('server')
}

export interface FetchOptions {
  max: number
  /** only games from this time on, ms since 1970 */
  since?: number
  signal?: AbortSignal
  onProgress?: (count: number) => void
}
