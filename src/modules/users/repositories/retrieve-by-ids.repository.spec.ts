import type { IDatabase } from '@point-hub/papi';
import { describe, expect, it, mock } from 'bun:test';
import { ObjectId } from 'mongodb';

import { RetrieveByIdsRepository } from './retrieve-by-ids.repository';

describe('users RetrieveByIdsRepository', () => {
  it('passes plain trimmed lowercase string IDs (never mongodb ObjectId instances) to aggregate()', async () => {
    let capturedPipeline: Record<string, unknown>[] = [];
    let capturedQuery: Record<string, unknown> | undefined;

    const db = {
      collection: () => ({
        aggregate: mock(async (pipeline: Record<string, unknown>[], query?: Record<string, unknown>) => {
          capturedPipeline = pipeline;
          capturedQuery = query;
          return {
            data: [{ _id: '6710a0000000000000000003', username: 'helmi.cest', name: 'Helmi' }],
            pagination: { page: 1, page_count: 1, page_size: 2, total_document: 1 },
          };
        }),
      }),
    } as unknown as IDatabase;

    const repo = new RetrieveByIdsRepository(db);
    const result = await repo.handle([
      ' 6710A0000000000000000003 ',
      '6710a0000000000000000003',
      '6710a0000000000000000004',
      'not-an-object-id',
      '',
    ]);

    const matchStage = capturedPipeline[0]?.['$match'] as { _id: { $in: unknown[] } };
    expect(matchStage._id.$in).toEqual([
      '6710a0000000000000000003',
      '6710a0000000000000000004',
    ]);
    for (const id of matchStage._id.$in) {
      expect(typeof id).toBe('string');
      expect(id).not.toBeInstanceOf(ObjectId);
    }

    expect(capturedPipeline[1]).toEqual({
      $project: {
        _id: 1,
        username: 1,
        name: 1,
      },
    });
    expect(capturedQuery).toEqual({ page_size: 2 });
    expect(result).toEqual([{ _id: '6710a0000000000000000003', username: 'helmi.cest', name: 'Helmi' }]);
  });

  it('returns empty array without calling aggregate() when no valid ObjectId strings are provided', async () => {
    const aggregateMock = mock(async () => ({
      data: [],
      pagination: { page: 1, page_count: 0, page_size: 0, total_document: 0 },
    }));
    const db = {
      collection: () => ({
        aggregate: aggregateMock,
      }),
    } as unknown as IDatabase;

    const repo = new RetrieveByIdsRepository(db);
    const result = await repo.handle(['invalid', '123', '']);

    expect(result).toEqual([]);
    expect(aggregateMock).not.toHaveBeenCalled();
  });
});
