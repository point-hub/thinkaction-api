import unsplashConfig from '@/config/unsplash';

export interface IUnsplashSearchInput {
  query: string
  page: number
  per_page: number
}

export interface IUnsplashPhoto {
  id: string
  alt_description: string | null
  width: number
  height: number
  urls: {
    thumb: string
    small: string
    regular: string
  }
  download_location: string
  photographer: {
    name: string
    username: string
    url: string
  }
}

export interface IUnsplashSearchOutput {
  data: IUnsplashPhoto[]
  pagination: {
    page: number
    per_page: number
    total: number
    total_pages: number
  }
}

export interface IUnsplashTrackDownloadInput {
  photo_id: string
  download_location?: string
}

export interface IUnsplashTrackDownloadOutput {
  tracked: boolean
}

export interface IUnsplashService {
  searchPhotos(input: IUnsplashSearchInput): Promise<IUnsplashSearchOutput>
  trackDownload(input: IUnsplashTrackDownloadInput): Promise<IUnsplashTrackDownloadOutput>
}

export class UnsplashServiceError extends Error {
  constructor(
    public code: number,
    message: string,
  ) {
    super(message);
    this.name = 'UnsplashServiceError';
  }
}

const PHOTO_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const UNSPLASH_API_HOST = 'api.unsplash.com';
const REQUEST_TIMEOUT_MS = 5000;

interface RawUnsplashPhoto {
  id: string
  alt_description?: string | null
  width?: number
  height?: number
  urls?: {
    thumb?: string
    small?: string
    regular?: string
  }
  links?: {
    download_location?: string
  }
  user?: {
    name?: string
    username?: string
    links?: {
      html?: string
    }
  }
}

interface RawUnsplashSearchResponse {
  total?: number
  total_pages?: number
  results?: RawUnsplashPhoto[]
}

export function buildSafeDownloadUrl(photoId: string, downloadLocation?: string): string {
  if (!PHOTO_ID_PATTERN.test(photoId)) {
    throw new UnsplashServiceError(422, 'Invalid photo_id');
  }

  const basePath = `/photos/${encodeURIComponent(photoId)}/download`;
  const canonicalUrl = new URL(`https://${UNSPLASH_API_HOST}${basePath}`);

  if (!downloadLocation) {
    return canonicalUrl.toString();
  }

  let parsed: URL;
  try {
    parsed = new URL(downloadLocation);
  } catch {
    throw new UnsplashServiceError(422, 'Invalid download_location URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new UnsplashServiceError(422, 'download_location must use https');
  }
  if (parsed.hostname !== UNSPLASH_API_HOST) {
    throw new UnsplashServiceError(422, 'download_location host is not allowed');
  }
  if (parsed.port !== '') {
    throw new UnsplashServiceError(422, 'download_location port is not allowed');
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw new UnsplashServiceError(422, 'download_location credentials are not allowed');
  }
  if (parsed.pathname !== basePath) {
    throw new UnsplashServiceError(422, 'download_location path is not allowed');
  }
  if (parsed.hash !== '') {
    throw new UnsplashServiceError(422, 'download_location hash is not allowed');
  }

  for (const key of parsed.searchParams.keys()) {
    if (key !== 'ixid') {
      throw new UnsplashServiceError(422, 'download_location contains disallowed query parameter');
    }
  }

  const ixidValues = parsed.searchParams.getAll('ixid');
  if (ixidValues.length > 1) {
    throw new UnsplashServiceError(422, 'download_location contains duplicate ixid parameter');
  }
  if (ixidValues.length === 1 && ixidValues[0]) {
    canonicalUrl.searchParams.set('ixid', ixidValues[0]);
  }

  return canonicalUrl.toString();
}

function buildPhotographerUrl(username: string, rawHtml?: string): string {
  const base = rawHtml && rawHtml.startsWith('https://unsplash.com/')
    ? rawHtml
    : `https://unsplash.com/@${encodeURIComponent(username)}`;

  try {
    const url = new URL(base);
    if (url.protocol === 'https:' && url.hostname === 'unsplash.com') {
      url.searchParams.set('utm_source', 'thinkaction');
      url.searchParams.set('utm_medium', 'referral');
      return url.toString();
    }
  } catch {
    // Fallback to clean profile URL below
  }

  return `https://unsplash.com/@${encodeURIComponent(username)}?utm_source=thinkaction&utm_medium=referral`;
}

export class UnsplashService implements IUnsplashService {
  constructor(
    private readonly getAccessKey: () => string = () => unsplashConfig.accessKey,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly apiBaseUrl: string = unsplashConfig.apiBaseUrl,
  ) {}

  private ensureAccessKey(): string {
    const key = this.getAccessKey().trim();
    if (!key) {
      throw new UnsplashServiceError(503, 'Unsplash integration is not configured');
    }
    return key;
  }

  async searchPhotos(input: IUnsplashSearchInput): Promise<IUnsplashSearchOutput> {
    const key = this.ensureAccessKey();

    const url = new URL('/search/photos', this.apiBaseUrl);
    url.searchParams.set('query', input.query);
    url.searchParams.set('page', String(input.page));
    url.searchParams.set('per_page', String(input.per_page));

    let response: Response;
    try {
      response = await this.fetchFn(url.toString(), {
        method: 'GET',
        headers: {
          Authorization: `Client-ID ${key}`,
          'Accept-Version': 'v1',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new UnsplashServiceError(502, 'Failed to reach Unsplash API');
    }

    if (response.status === 429) {
      throw new UnsplashServiceError(429, 'Unsplash API rate limit exceeded');
    }
    if (!response.ok) {
      throw new UnsplashServiceError(502, 'Unsplash API returned an error');
    }

    let payload: RawUnsplashSearchResponse;
    try {
      payload = (await response.json()) as RawUnsplashSearchResponse;
    } catch {
      throw new UnsplashServiceError(502, 'Invalid response from Unsplash API');
    }

    const results = Array.isArray(payload.results) ? payload.results : [];
    const data: IUnsplashPhoto[] = results.map((photo) => {
      const username = photo.user?.username ?? '';
      return {
        id: photo.id,
        alt_description: photo.alt_description ?? null,
        width: photo.width ?? 0,
        height: photo.height ?? 0,
        urls: {
          thumb: photo.urls?.thumb ?? '',
          small: photo.urls?.small ?? '',
          regular: photo.urls?.regular ?? '',
        },
        download_location: photo.links?.download_location ?? '',
        photographer: {
          name: photo.user?.name ?? username,
          username,
          url: buildPhotographerUrl(username, photo.user?.links?.html),
        },
      };
    });

    return {
      data,
      pagination: {
        page: input.page,
        per_page: input.per_page,
        total: payload.total ?? data.length,
        total_pages: payload.total_pages ?? 0,
      },
    };
  }

  async trackDownload(input: IUnsplashTrackDownloadInput): Promise<IUnsplashTrackDownloadOutput> {
    const key = this.ensureAccessKey();
    const safeUrl = buildSafeDownloadUrl(input.photo_id, input.download_location);

    let response: Response;
    try {
      response = await this.fetchFn(safeUrl, {
        method: 'GET',
        headers: {
          Authorization: `Client-ID ${key}`,
          'Accept-Version': 'v1',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new UnsplashServiceError(502, 'Failed to reach Unsplash API');
    }

    if (response.status === 429) {
      throw new UnsplashServiceError(429, 'Unsplash API rate limit exceeded');
    }
    if (!response.ok) {
      throw new UnsplashServiceError(502, 'Failed to track Unsplash download');
    }

    return { tracked: true };
  }
}

export const defaultUnsplashService = new UnsplashService();
