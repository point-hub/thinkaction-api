import type { IDatabase } from '@point-hub/papi';
import { describe, expect, it, mock } from 'bun:test';

import { RetrieveAllRepository } from './retrieve-all.repository';
import { RetrieveMatchedUsernameRepository } from './retrieve-matched-username.repository';

describe('users repositories regex escaping and safe projection', () => {
  it('escapes regex metacharacters and applies safe $project in RetrieveAllRepository', async () => {
    let capturedPipeline: Record<string, unknown>[] = [];
    const db = {
      collection: () => ({
        aggregate: mock(async (pipeline: Record<string, unknown>[]) => {
          capturedPipeline = pipeline;
          return { data: [], pagination: { page: 1, page_count: 0, page_size: 10, total_document: 0 } };
        }),
      }),
    } as unknown as IDatabase;

    const repo = new RetrieveAllRepository(db);
    await repo.handle({ username: 'helmi.cest' });

    expect(capturedPipeline[0]).toEqual({
      $match: {
        $or: [{ username: { $regex: 'helmi\\.cest', $options: 'i' } }],
      },
    });

    const project = capturedPipeline[1]?.['$project'] as Record<string, unknown>;
    expect(project).toEqual({
      _id: 1,
      name: 1,
      username: 1,
      profile: 1,
      avatar: 1,
      private_account: 1,
      created_at: 1,
    });
    expect(project['password']).toBeUndefined();
    expect(project['email_verification_code']).toBeUndefined();
    expect(project['request_password']).toBeUndefined();
    expect(project['fcm_tokens']).toBeUndefined();
  });

  it('escapes regex metacharacters in RetrieveMatchedUsernameRepository', async () => {
    let capturedQuery: Record<string, unknown> | undefined;
    const db = {
      collection: () => ({
        retrieveAll: mock(async (query: Record<string, unknown>) => {
          capturedQuery = query;
          return { data: [], pagination: { page: 1, page_count: 0, page_size: 10, total_document: 0 } };
        }),
      }),
    } as unknown as IDatabase;

    const repo = new RetrieveMatchedUsernameRepository(db);
    await repo.handle('helmi.cest', 'a+b@example.com');

    expect(capturedQuery).toEqual({
      filter: {
        $or: [
          { trimmed_username: { $regex: '^helmi\\.cest$', $options: 'i' } },
          { trimmed_email: { $regex: '^a\\+b@example\\.com$', $options: 'i' } },
        ],
      },
    });
  });
});
