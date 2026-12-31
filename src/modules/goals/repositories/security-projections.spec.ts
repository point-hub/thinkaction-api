import type { IDatabase, IPipeline } from '@point-hub/papi';
import { describe, expect, it } from 'bun:test';

import { RetrieveAllRepository as CheersRetrieveAllRepository } from '@/modules/cheers/repositories/retrieve-all.repository';
import { RetrieveAllRepository as CommentsRetrieveAllRepository } from '@/modules/comments/repositories/retrieve-all.repository';
import { RetrieveRepository as GoalsRetrieveRepository } from '@/modules/goals/repositories/retrieve.repository';
import { RetrieveAllRepository as GoalsRetrieveAllRepository } from '@/modules/goals/repositories/retrieve-all.repository';
import { RetrieveRepository as SupportsRetrieveRepository } from '@/modules/supports/repositories/retrieve.repository';
import { RetrieveAllRepository as SupportsRetrieveAllRepository } from '@/modules/supports/repositories/retrieve-all.repository';
import { SAFE_PUBLIC_USER_PROJECT } from '@/modules/users/utils/sanitize-user';

const createMockDb = () => {
  const state: { pipeline: IPipeline[] } = { pipeline: [] };
  const db = {
    collection: () => ({
      aggregate: async (pipeline: IPipeline[]) => {
        state.pipeline = pipeline;
        return {
          data: [{}],
          pagination: { page: 1, page_count: 1, page_size: 10, total_document: 1 },
        };
      },
      retrieveAll: async () => ({ data: [] }),
    }),
  } as unknown as IDatabase;

  return { db, state };
};

const assertSafeUserLookups = (pipeline: IPipeline[]) => {
  const userLookups = pipeline.filter(
    (stage) => '$lookup' in stage && (stage['$lookup'] as { from?: string }).from === 'users',
  ) as { $lookup: { as: string; pipeline?: IPipeline[] } }[];

  expect(userLookups.length).toBeGreaterThan(0);

  for (const stage of userLookups) {
    expect(stage.$lookup.pipeline).toBeDefined();
    expect(stage.$lookup.pipeline?.[0]).toEqual({ $project: { ...SAFE_PUBLIC_USER_PROJECT } });
  }
};

const getFinalProject = (pipeline: IPipeline[]) => {
  const projectStages = pipeline.filter((stage) => '$project' in stage) as { $project: Record<string, unknown> }[];
  expect(projectStages.length).toBeGreaterThan(0);
  return projectStages[projectStages.length - 1]!.$project;
};

describe('public user lookup projections', () => {
  it('goals RetrieveRepository safely projects created_by and comments[].created_by without email or password', async () => {
    const { db, state } = createMockDb();
    const repo = new GoalsRetrieveRepository(db);

    await repo.handle('507f1f77bcf86cd799439011');

    assertSafeUserLookups(state.pipeline);
    const project = getFinalProject(state.pipeline);
    expect(project['created_by']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect((project['comments'] as Record<string, unknown>)['created_by']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect((project['created_by'] as Record<string, unknown>)['email']).toBeUndefined();
    expect((project['created_by'] as Record<string, unknown>)['password']).toBeUndefined();
  });

  it('goals RetrieveAllRepository safely projects created_by and comments[].created_by without email or password', async () => {
    const { db, state } = createMockDb();
    const repo = new GoalsRetrieveAllRepository(db);

    await repo.handle({});

    assertSafeUserLookups(state.pipeline);
    const project = getFinalProject(state.pipeline);
    expect(project['created_by']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect((project['comments'] as Record<string, unknown>)['created_by']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect((project['created_by'] as Record<string, unknown>)['email']).toBeUndefined();
  });

  it('comments RetrieveAllRepository strips email from created_by projection', async () => {
    const { db, state } = createMockDb();
    const repo = new CommentsRetrieveAllRepository(db);

    await repo.handle({});

    assertSafeUserLookups(state.pipeline);
    const project = getFinalProject(state.pipeline);
    expect(project['created_by']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect((project['created_by'] as Record<string, unknown>)['email']).toBeUndefined();
  });

  it('supports RetrieveAllRepository and RetrieveRepository strip email from supporting and supporter', async () => {
    const allMock = createMockDb();
    await new SupportsRetrieveAllRepository(allMock.db).handle({});
    assertSafeUserLookups(allMock.state.pipeline);
    const allProject = getFinalProject(allMock.state.pipeline);
    expect(allProject['supporting']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect(allProject['supporter']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });

    const oneMock = createMockDb();
    await new SupportsRetrieveRepository(oneMock.db).handle('507f1f77bcf86cd799439011');
    assertSafeUserLookups(oneMock.state.pipeline);
    const oneProject = getFinalProject(oneMock.state.pipeline);
    expect(oneProject['supporting']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect(oneProject['supporter']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
  });

  it('cheers RetrieveAllRepository strips email from user projection', async () => {
    const { db, state } = createMockDb();
    const repo = new CheersRetrieveAllRepository(db);

    await repo.handle({});

    assertSafeUserLookups(state.pipeline);
    const project = getFinalProject(state.pipeline);
    expect(project['user']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
  });
});
