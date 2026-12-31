import { describe, expect, it, mock } from 'bun:test';

import type { IUserEntity } from '@/modules/users/interface';

import type { ICreateRepository } from '../repositories/create.repository';
import { CreateUseCase } from './create.use-case';

const owner: IUserEntity = { _id: '6710a0000000000000000001', username: 'nrainii' };

describe('goals CreateUseCase', () => {
  it('persists Unsplash goal with direct images.unsplash.com URL and attribution', async () => {
    let savedDoc: Record<string, unknown> | undefined;
    const createRepository: ICreateRepository = {
      handle: mock(async (doc) => {
        savedDoc = doc;
        return { inserted_id: '6720b0000000000000000001' };
      }),
    };

    const useCase = new CreateUseCase({ createRepository, s3PublicDomain: 'https://assets.pointhub.net/' });
    const response = await useCase.handle({
      user: owner,
      data: {
        specific: 'Journal daily',
        measurable: '7 days',
        achievable: '-',
        relevant: 'Focus',
        time: new Date('2026-10-19T00:00:00.000Z'),
        thumbnail_url: 'https://images.unsplash.com/photo-1?w=400',
        thumbnail_source: {
          source: 'unsplash',
          unsplash_photo_id: 'photo-1',
          photographer_name: 'Alex M.',
          photographer_url: 'https://unsplash.com/@alexm',
        },
        visibility: 'public',
      },
    });

    expect(response.status).toBe('success');
    expect(savedDoc?.['thumbnail_source']).toEqual({
      source: 'unsplash',
      unsplash_photo_id: 'photo-1',
      photographer_name: 'Alex M.',
      photographer_url: 'https://unsplash.com/@alexm',
    });
  });

  it('allows cropped Unsplash photo uploaded to S3 public domain', async () => {
    const createRepository: ICreateRepository = {
      handle: mock(async () => ({ inserted_id: '6720b0000000000000000002' })),
    };
    const useCase = new CreateUseCase({ createRepository, s3PublicDomain: 'https://assets.pointhub.net/' });

    const response = await useCase.handle({
      user: owner,
      data: {
        specific: 'Journal daily',
        measurable: '7 days',
        achievable: '-',
        relevant: 'Focus',
        time: new Date('2026-10-19T00:00:00.000Z'),
        thumbnail_url: 'https://assets.pointhub.net/goals/cropped.jpg',
        thumbnail_source: {
          source: 'unsplash',
          unsplash_photo_id: 'photo-1',
          photographer_name: 'Alex M.',
          photographer_url: 'https://unsplash.com/@alexm',
        },
        visibility: 'public',
      },
    });

    expect(response.status).toBe('success');
  });

  it('rejects non-https thumbnail_url and invalid Unsplash photographer_url', async () => {
    const createRepository: ICreateRepository = {
      handle: mock(async () => ({ inserted_id: 'never' })),
    };
    const useCase = new CreateUseCase({ createRepository, s3PublicDomain: 'https://assets.pointhub.net/' });

    const httpResult = await useCase.handle({
      user: owner,
      data: {
        specific: 'Run',
        measurable: '5k',
        achievable: '-',
        relevant: 'Health',
        time: new Date('2026-10-19T00:00:00.000Z'),
        thumbnail_url: 'http://example.com/photo.jpg',
        visibility: 'public',
      },
    });
    expect(httpResult.status).toBe('failed');
    if (httpResult.status === 'failed') expect(httpResult.error.code).toBe(422);

    const badAttr = await useCase.handle({
      user: owner,
      data: {
        specific: 'Run',
        measurable: '5k',
        achievable: '-',
        relevant: 'Health',
        time: new Date('2026-10-19T00:00:00.000Z'),
        thumbnail_url: 'https://images.unsplash.com/photo-1',
        thumbnail_source: {
          source: 'unsplash',
          unsplash_photo_id: 'photo-1',
          photographer_name: 'Alex M.',
          photographer_url: 'https://evil.com/@alexm',
        },
        visibility: 'public',
      },
    });
    expect(badAttr.status).toBe('failed');
    if (badAttr.status === 'failed') expect(badAttr.error.code).toBe(422);
  });
});
