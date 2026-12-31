import { describe, expect, it, mock } from 'bun:test';

import type { IRetrieveOutput } from '../repositories/retrieve.repository';
import { RetrieveUseCase } from './retrieve.use-case';

describe('comments RetrieveUseCase', () => {
  it('returns 404 when comment is missing', async () => {
    const useCase = new RetrieveUseCase({
      retrieveRepository: { handle: mock(async () => ({} as IRetrieveOutput)) },
    });
    const response = await useCase.handle({ _id: '6740d0000000000000000001' });
    expect(response.status).toBe('failed');
    if (response.status === 'failed') expect(response.error.code).toBe(404);
  });

  it('returns mentions, progress_id, and embedded progress summary', async () => {
    const createdAt = new Date('2026-10-12T06:00:00.000Z');
    const comment: IRetrieveOutput = {
      _id: '6740d0000000000000000004',
      goal_id: '6720b0000000000000000002',
      parent_id: null,
      progress_id: '0199b3a1-5c00-7000-8000-000000000002',
      progress: {
        _id: '0199b3a1-5c00-7000-8000-000000000002',
        goal_id: '6720b0000000000000000002',
        caption: 'Day 3 done!',
        created_at: createdAt,
      },
      comment: 'Awesome @helmi.cest!',
      mentions: [{ _id: '6710a0000000000000000003', label: 'helmi.cest', link: '/@helmi.cest' }],
      created_by_id: '6710a0000000000000000001',
      created_at: createdAt,
      updated_at: createdAt,
    };

    const useCase = new RetrieveUseCase({
      retrieveRepository: { handle: mock(async () => comment) },
    });
    const response = await useCase.handle({ _id: comment._id });
    expect(response.status).toBe('success');
    if (response.status === 'success') {
      expect(response.data.mentions).toEqual(comment.mentions!);
      expect(response.data.progress_id).toBe(comment.progress_id);
      expect(response.data.progress).toEqual(comment.progress);
    }
  });
});
