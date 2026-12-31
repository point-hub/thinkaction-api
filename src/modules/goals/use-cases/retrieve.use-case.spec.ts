import { describe, expect, it, mock } from 'bun:test';

import type { IRetrieveOutput } from '../repositories/retrieve.repository';
import { RetrieveUseCase } from './retrieve.use-case';

describe('goals RetrieveUseCase', () => {
  it('returns 404 when goal is not found', async () => {
    const useCase = new RetrieveUseCase({
      retrieveRepository: { handle: mock(async () => undefined as unknown as IRetrieveOutput) },
    });
    const response = await useCase.handle({ _id: '6720b0000000000000000001' });
    expect(response.status).toBe('failed');
    if (response.status === 'failed') expect(response.error.code).toBe(404);
  });

  it('returns full goal document including thumbnail_source and progress', async () => {
    const fullGoal: IRetrieveOutput = {
      _id: '6720b0000000000000000001',
      smart: '',
      specific: 'Journal',
      measurable: 'Done',
      achievable: '-',
      relevant: 'Mind',
      time: new Date('2026-10-19T00:00:00.000Z'),
      thumbnail_url: 'https://images.unsplash.com/photo-1',
      thumbnail_source: {
        source: 'unsplash',
        unsplash_photo_id: 'photo-1',
        photographer_name: 'Alex M.',
        photographer_url: 'https://unsplash.com/@alexm',
      },
      visibility: 'public',
      status: 'in-progress',
      progress: [],
      created_by_id: '6710a0000000000000000001',
      created_by: { _id: '6710a0000000000000000001', username: 'nrainii', email: 'n@example.com' },
      created_at: new Date(),
      updated_at: new Date(),
    };
    const useCase = new RetrieveUseCase({
      retrieveRepository: { handle: mock(async () => fullGoal) },
    });
    const response = await useCase.handle({ _id: fullGoal._id, user_id: fullGoal.created_by_id });
    expect(response.status).toBe('success');
    if (response.status === 'success') {
      expect(response.data).toEqual(fullGoal);
    }
  });
});
