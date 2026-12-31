import type { IDatabase } from '@point-hub/papi';
import { describe, expect, it, mock } from 'bun:test';

import { RetrieveRepository } from './retrieve.repository';
import { RetrieveAllProgressRepository } from './retrieve-all-progress.repository';

describe('goals repository pipeline fixes', () => {
  it('uses created_by_id for cheers & comments joins and projects thumbnail_source', async () => {
    let capturedPipeline: Record<string, unknown>[] = [];
    const db = {
      collection: () => ({
        aggregate: mock(async (pipeline: Record<string, unknown>[]) => {
          capturedPipeline = pipeline;
          return { data: [], pagination: { page: 1, page_count: 0, page_size: 1, total_document: 0 } };
        }),
      }),
    } as unknown as IDatabase;

    const repo = new RetrieveRepository(db);
    await repo.handle('6720b0000000000000000001', '6710a0000000000000000002');

    const pipelineJson = JSON.stringify(capturedPipeline);
    expect(pipelineJson).toContain('$$c.created_by_id');
    expect(pipelineJson).not.toContain('$$c.user_id');
    expect(pipelineJson).toContain('comments.created_by_id');
    expect(pipelineJson).not.toContain('"comments.created_by"');
    expect(pipelineJson).toContain('$$comment.created_by_id');
    expect(pipelineJson).not.toContain('"$$comment.created_by"');
    expect(pipelineJson).toContain('"thumbnail_source":1');
    expect(pipelineJson).toContain('"created_by_id":1');
  });

  it('does not emit $toObjectId when unauthenticated in RetrieveAllProgressRepository', async () => {
    let capturedPipeline: Record<string, unknown>[] = [];
    const db = {
      collection: () => ({
        aggregate: mock(async (pipeline: Record<string, unknown>[]) => {
          capturedPipeline = pipeline;
          return { data: [], pagination: { page: 1, page_count: 0, page_size: 10, total_document: 0 } };
        }),
      }),
    } as unknown as IDatabase;

    const repo = new RetrieveAllProgressRepository(db);
    await repo.handle({});

    const pipelineJson = JSON.stringify(capturedPipeline);
    expect(pipelineJson).not.toContain('$toObjectId');
    expect(pipelineJson).toContain('"my_support":[]');
  });
});
