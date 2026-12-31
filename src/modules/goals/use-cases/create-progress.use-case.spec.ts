import { describe, expect, it, mock } from 'bun:test';

import type { IRetrieveOutput } from '../repositories/retrieve.repository';
import { CreateProgressUseCase } from './create-progress.use-case';

const goal: IRetrieveOutput = {
  _id: '6720b0000000000000000002',
  smart: '',
  specific: 'Run',
  measurable: '5k',
  achievable: '-',
  relevant: 'Health',
  time: new Date('2026-10-19T00:00:00.000Z'),
  thumbnail_url: 'https://images.unsplash.com/photo-1',
  visibility: 'public',
  status: 'in-progress',
  created_by_id: '6710a0000000000000000002',
  created_by: { _id: '6710a0000000000000000002', username: 'tigermom', email: 'tm@example.com' },
  created_at: new Date(),
  updated_at: new Date(),
};

describe('goals CreateProgressUseCase', () => {
  it('returns 404 when goal is missing and 403 for non-owner', async () => {
    const updateHandle = mock(async () => ({ matched_count: 1, modified_count: 1 }));
    const missingUseCase = new CreateProgressUseCase({
      retrieveRepository: { handle: mock(async () => undefined as unknown as IRetrieveOutput) },
      updateRepository: { handle: updateHandle },
    });
    const missing = await missingUseCase.handle({
      _id: goal._id,
      user: { _id: goal.created_by_id },
      data: { caption: 'Day 1' },
    });
    expect(missing.status).toBe('failed');
    if (missing.status === 'failed') expect(missing.error.code).toBe(404);

    const forbiddenUseCase = new CreateProgressUseCase({
      retrieveRepository: { handle: mock(async () => goal) },
      updateRepository: { handle: updateHandle },
    });
    const forbidden = await forbiddenUseCase.handle({
      _id: goal._id,
      user: { _id: '6710a0000000000000000099' },
      data: { caption: 'Day 1' },
    });
    expect(forbidden.status).toBe('failed');
    if (forbidden.status === 'failed') expect(forbidden.error.code).toBe(403);
    expect(updateHandle).not.toHaveBeenCalled();
  });

  it('derives goal_id from route param and returns created progress with UUIDv7 _id', async () => {
    let pushedDoc: Record<string, unknown> | undefined;
    const useCase = new CreateProgressUseCase({
      retrieveRepository: { handle: mock(async () => goal) },
      updateRepository: {
        handle: mock(async (_id, doc) => {
          pushedDoc = doc;
          return { matched_count: 1, modified_count: 1 };
        }),
      },
    });

    const response = await useCase.handle({
      _id: goal._id,
      user: { _id: goal.created_by_id },
      data: {
        goal_id: 'spoofed-goal-id',
        caption: 'Day 3 done!',
        media_url: 'https://assets.pointhub.net/p.jpg',
      },
    });

    expect(response.status).toBe('success');
    if (response.status === 'success') {
      expect(response.data.matched_count).toBe(1);
      expect(response.data.modified_count).toBe(1);
      expect(response.data.progress.goal_id).toBe(goal._id);
      expect(response.data.progress._id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(response.data.progress.caption).toBe('Day 3 done!');
      expect('thumbnail_url' in response.data.progress).toBe(false);
    }
    expect(pushedDoc).toBeDefined();
  });
});
