import { describe, expect, it, mock } from 'bun:test';

import { buildSafeDownloadUrl, UnsplashService, UnsplashServiceError } from './unsplash.service';

describe('buildSafeDownloadUrl', () => {
  it('constructs canonical download URL when download_location is omitted', () => {
    expect(buildSafeDownloadUrl('abc123')).toBe('https://api.unsplash.com/photos/abc123/download');
  });

  it('allows valid api.unsplash.com download URL preserving only ixid', () => {
    expect(
      buildSafeDownloadUrl('abc123', 'https://api.unsplash.com/photos/abc123/download?ixid=test-ixid'),
    ).toBe('https://api.unsplash.com/photos/abc123/download?ixid=test-ixid');
  });

  it('rejects SSRF attempts and mismatched paths/params', () => {
    const badUrls = [
      'http://api.unsplash.com/photos/abc123/download',
      'https://169.254.169.254/latest/meta-data/',
      'https://localhost/photos/abc123/download',
      'https://evil.com/photos/abc123/download',
      'https://api.unsplash.com.evil.com/photos/abc123/download',
      'https://user:pass@api.unsplash.com/photos/abc123/download',
      'https://api.unsplash.com:8443/photos/abc123/download',
      'https://api.unsplash.com/photos/other-id/download',
      'https://api.unsplash.com/photos/abc123/download?ixid=ok&extra=1',
      'https://api.unsplash.com/photos/abc123/download?ixid=a&ixid=b',
      'https://api.unsplash.com/photos/abc123/download#frag',
    ];

    for (const badUrl of badUrls) {
      expect(() => buildSafeDownloadUrl('abc123', badUrl)).toThrow(UnsplashServiceError);
    }
  });
});

describe('UnsplashService', () => {
  it('returns 503 when UNSPLASH_ACCESS_KEY is missing', async () => {
    const service = new UnsplashService(() => '');
    await expect(service.searchPhotos({ query: 'journal', page: 1, per_page: 12 })).rejects.toMatchObject({
      code: 503,
    });
    await expect(service.trackDownload({ photo_id: 'abc123' })).rejects.toMatchObject({
      code: 503,
    });
  });

  it('forwards auth header and maps search response cleanly', async () => {
    const secretKey = 'super-secret-unsplash-key';
    const calls: { url: string; init?: Parameters<typeof fetch>[1] }[] = [];
    const fakeFetch = mock(async (input: string | URL | Request, init?: Parameters<typeof fetch>[1]) => {
      calls.push({ url: String(input), init });
      return new Response(
        JSON.stringify({
          total: 42,
          total_pages: 4,
          results: [
            {
              id: 'photo-1',
              alt_description: 'Open journal',
              width: 4000,
              height: 3000,
              urls: {
                thumb: 'https://images.unsplash.com/photo-1?w=200',
                small: 'https://images.unsplash.com/photo-1?w=400',
                regular: 'https://images.unsplash.com/photo-1?w=1080',
              },
              links: {
                download_location: 'https://api.unsplash.com/photos/photo-1/download?ixid=xyz',
              },
              user: {
                name: 'Alex M.',
                username: 'alexm',
                links: { html: 'https://unsplash.com/@alexm' },
              },
            },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const service = new UnsplashService(() => secretKey, fakeFetch);
    const result = await service.searchPhotos({ query: 'journal', page: 2, per_page: 12 });

    expect(calls[0]?.url).toBe('https://api.unsplash.com/search/photos?query=journal&page=2&per_page=12');
    expect((calls[0]?.init?.headers as Record<string, string>)['Authorization']).toBe(`Client-ID ${secretKey}`);
    expect(calls[0]?.init?.redirect).toBe('error');
    expect(result.pagination).toEqual({ page: 2, per_page: 12, total: 42, total_pages: 4 });
    expect(result.data[0]?.id).toBe('photo-1');
    expect(result.data[0]?.photographer.url).toContain('https://unsplash.com/@alexm');
    expect(JSON.stringify(result)).not.toContain(secretKey);
  });

  it('maps 429 and 500 upstream errors without leaking access key', async () => {
    const secretKey = 'do-not-leak-me';
    const rateLimitFetch = mock(async () => new Response('rate limit', { status: 429 })) as unknown as typeof fetch;
    const rateLimitedService = new UnsplashService(() => secretKey, rateLimitFetch);

    try {
      await rateLimitedService.searchPhotos({ query: 'run', page: 1, per_page: 5 });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(UnsplashServiceError);
      expect((error as UnsplashServiceError).code).toBe(429);
      expect((error as Error).message).not.toContain(secretKey);
    }

    const errorFetch = mock(async () => new Response(`fail ${secretKey}`, { status: 500 })) as unknown as typeof fetch;
    const failingService = new UnsplashService(() => secretKey, errorFetch);

    try {
      await failingService.searchPhotos({ query: 'run', page: 1, per_page: 5 });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(UnsplashServiceError);
      expect((error as UnsplashServiceError).code).toBe(502);
      expect((error as Error).message).not.toContain(secretKey);
    }
  });

  it('tracks download safely and returns tracked true', async () => {
    const calls: string[] = [];
    const fakeFetch = mock(async (input: string | URL | Request) => {
      calls.push(String(input));
      return new Response(JSON.stringify({ url: 'https://images.unsplash.com/photo-1' }), { status: 200 });
    }) as unknown as typeof fetch;

    const service = new UnsplashService(() => 'key', fakeFetch);
    const result = await service.trackDownload({
      photo_id: 'photo-1',
      download_location: 'https://api.unsplash.com/photos/photo-1/download?ixid=abc',
    });

    expect(result).toEqual({ tracked: true });
    expect(calls[0]).toBe('https://api.unsplash.com/photos/photo-1/download?ixid=abc');
  });
});
