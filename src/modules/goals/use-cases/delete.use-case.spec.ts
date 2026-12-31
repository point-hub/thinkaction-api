import { describe, expect, it, mock } from 'bun:test';

import type { IStorageService } from '@/modules/storages/utils/storage-service';

import type { IRetrieveOutput } from '../repositories/retrieve.repository';
import { DeleteUseCase } from './delete.use-case';

const baseGoal: IRetrieveOutput = {
  _id: '6720b0000000000000000001',
  smart: '',
  specific: 'Journal',
  measurable: 'Done',
  achievable: '-',
  relevant: 'Health',
  time: new Date('2026-10-19T00:00:00.000Z'),
  thumbnail_url: 'https://images.unsplash.com/photo-1?w=400',
  visibility: 'public',
  status: 'in-progress',
  created_by_id: '6710a0000000000000000001',
  created_by: { _id: '6710a0000000000000000001', username: 'owner', email: 'owner@example.com' },
  created_at: new Date(),
  updated_at: new Date(),
};

describe('goals DeleteUseCase', () => {
  it('returns 404 if goal does not exist', async () => {
    const deleteRepo = mock(async () => ({ deleted_count: 0 }));
    const useCase = new DeleteUseCase({
      retrieveRepository: { handle: mock(async () => undefined as unknown as IRetrieveOutput) },
      deleteRepository: { handle: deleteRepo },
      commentsDeleteManyRepository: { handle: mock(async () => ({ deleted_count: 0 })) },
      cheersDeleteManyRepository: { handle: mock(async () => ({ deleted_count: 0 })) },
      storageService: { getPublicDomain: () => 'https://assets.pointhub.net/', delete: mock(async () => {}) },
    });

    const result = await useCase.handle({ _id: baseGoal._id, user: { _id: baseGoal.created_by_id } });
    expect(result.status).toBe('failed');
    if (result.status === 'failed') expect(result.error.code).toBe(404);
    expect(deleteRepo).not.toHaveBeenCalled();
  });

  it('returns 403 if requester does not own the goal', async () => {
    const deleteRepo = mock(async () => ({ deleted_count: 0 }));
    const useCase = new DeleteUseCase({
      retrieveRepository: { handle: mock(async () => baseGoal) },
      deleteRepository: { handle: deleteRepo },
      commentsDeleteManyRepository: { handle: mock(async () => ({ deleted_count: 0 })) },
      cheersDeleteManyRepository: { handle: mock(async () => ({ deleted_count: 0 })) },
      storageService: { getPublicDomain: () => 'https://assets.pointhub.net/', delete: mock(async () => {}) },
    });

    const result = await useCase.handle({ _id: baseGoal._id, user: { _id: '6710a0000000000000000099' } });
    expect(result.status).toBe('failed');
    if (result.status === 'failed') expect(result.error.code).toBe(403);
    expect(deleteRepo).not.toHaveBeenCalled();
  });

  it('awaits cascade deletes and does NOT call storageService.delete for Unsplash URLs', async () => {
    const events: string[] = [];
    const storageDelete = mock(async (path: string) => {
      events.push(`storage:${path}`);
    });
    const storageService: IStorageService = {
      getPublicDomain: () => 'https://assets.pointhub.net/',
      delete: storageDelete,
    };

    const useCase = new DeleteUseCase({
      retrieveRepository: {
        handle: mock(async () => ({
          ...baseGoal,
          progress: [
            {
              _id: '0199b3a1-5c00-7000-8000-000000000002',
              goal_id: baseGoal._id,
              caption: 'Day 1',
              media_url: 'https://assets.pointhub.net/progress/day1.jpg',
              thumbnail_url: 'https://images.unsplash.com/external-thumb.jpg',
              created_at: new Date(),
            },
          ],
        })),
      },
      deleteRepository: { handle: mock(async () => ({ deleted_count: 1 })) },
      commentsDeleteManyRepository: {
        handle: mock(async () => {
          await Promise.resolve();
          events.push('comments-deleted');
          return { deleted_count: 2 };
        }),
      },
      cheersDeleteManyRepository: {
        handle: mock(async () => {
          await Promise.resolve();
          events.push('cheers-deleted');
          return { deleted_count: 3 };
        }),
      },
      storageService,
    });

    const result = await useCase.handle({ _id: baseGoal._id, user: { _id: baseGoal.created_by_id } });
    expect(result.status).toBe('success');
    expect(events).toEqual(['comments-deleted', 'cheers-deleted', 'storage:progress/day1.jpg']);
    expect(storageDelete).toHaveBeenCalledTimes(1);
    expect(storageDelete).toHaveBeenCalledWith('progress/day1.jpg');
  });
});
