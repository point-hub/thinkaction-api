import type { IDatabase, IPipeline, IQuery } from '@point-hub/papi';
import { describe, expect, it, mock } from 'bun:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';

import { CreateUseCase as CheerCreateUseCase } from '@/modules/cheers/use-cases/create.use-case';
import { CreateUseCase as CommentCreateUseCase } from '@/modules/comments/use-cases/create.use-case';
import { CreateUseCase as SupportCreateUseCase } from '@/modules/supports/use-cases/create.use-case';
import { DeleteUseCase as SupportDeleteUseCase } from '@/modules/supports/use-cases/delete.use-case';
import { SAFE_PUBLIC_USER_PROJECT } from '@/modules/users/utils/sanitize-user';

import { DeleteRepository } from './repositories/delete.repository';
import { RetrieveRepository } from './repositories/retrieve.repository';
import { RetrieveAllRepository } from './repositories/retrieve-all.repository';
import makeRouter from './router';
import { DeleteUseCase } from './use-cases/delete.use-case';
import { RetrieveAllUseCase } from './use-cases/retrieve-all.use-case';

const ACTOR_USER = {
  _id: '507F1F77BCF86CD799439011',
  name: 'Actor Name',
  username: 'actor',
  email: 'actor@example.com',
  password: '$argon2id$hashedpassword',
  email_verification_code: 'secret-code',
  trimmed_email: 'actor@example.com',
  request_password: { code: 'reset-code' },
  fcm_tokens: [{ token: 'fcm-token' }],
  profile: { status: 'Active', bio: 'Bio' },
  avatar: { public_domain: 'https://cdn.example.com', public_path: '/actor.png' },
};

const VICTIM_ID = '507f1f77bcf86cd799439099';
const NOTIFICATION_ID = '507F1F77BCF86CD799439022';

describe('notifications security and Ably actor sanitization', () => {
  it('GET /notifications rejects unauthenticated requests with 401', async () => {
    const app = express();
    app.use(cookieParser());
    const dbConnection = {} as IDatabase;
    app.use('/v1/notifications', await makeRouter({ dbConnection }));
    app.use((err: { code?: number; status?: number; message?: string }, _req: express.Request, res: express.Response, next: express.NextFunction) => {
      void next;
      res.status(err.code ?? err.status ?? 500).json({ message: err.message });
    });

    const res = await request(app).get('/v1/notifications');
    expect(res.status).toBe(401);
  });

  it('RetrieveAllRepository enforces lowercase recipient_id and removes email from projections', async () => {
    let capturedPipeline: IPipeline[] = [];
    let capturedQuery: IQuery = {};

    const mockDb = {
      collection: () => ({
        aggregate: async (pipeline: IPipeline[], query: IQuery) => {
          capturedPipeline = pipeline;
          capturedQuery = query;
          return {
            data: [],
            pagination: { page: 1, page_count: 0, page_size: 10, total_document: 0 },
          };
        },
      }),
    } as unknown as IDatabase;

    const repo = new RetrieveAllRepository(mockDb);
    await repo.handle(
      {
        'filter.recipient_id': VICTIM_ID,
        filter: { recipient_id: VICTIM_ID, $or: [{ recipient_id: VICTIM_ID }] },
      },
      ACTOR_USER._id,
    );

    const normalizedActorId = ACTOR_USER._id.toLowerCase();
    expect(capturedQuery['filter.recipient_id']).toBe(normalizedActorId);
    expect((capturedQuery['filter'] as Record<string, unknown>)['recipient_id']).toBeUndefined();
    expect(capturedPipeline[0]).toEqual({ $match: { recipient_id: normalizedActorId } });

    const userLookups = capturedPipeline.filter(
      (stage) => '$lookup' in stage && (stage['$lookup'] as { from?: string }).from === 'users',
    ) as { $lookup: { pipeline?: IPipeline[] } }[];
    expect(userLookups.length).toBe(2);
    for (const lookup of userLookups) {
      expect(lookup.$lookup.pipeline?.[0]).toEqual({ $project: { ...SAFE_PUBLIC_USER_PROJECT } });
    }

    const projectStage = capturedPipeline[capturedPipeline.length - 1] as { $project: Record<string, unknown> };
    expect(projectStage.$project['actor']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect(projectStage.$project['recipient']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
  });

  it('RetrieveAllRepository fails closed when recipient_id is empty', async () => {
    const repo = new RetrieveAllRepository({} as IDatabase);
    await expect(repo.handle({}, '')).rejects.toThrow('recipient_id is required');
  });

  it('notifications RetrieveRepository removes email from actor and recipient projections', async () => {
    let capturedPipeline: IPipeline[] = [];
    const mockDb = {
      collection: () => ({
        aggregate: async (pipeline: IPipeline[]) => {
          capturedPipeline = pipeline;
          return {
            data: [{
              _id: NOTIFICATION_ID,
              type: 'comment',
              message: 'msg',
              is_read: false,
              entity: 'goal',
              created_at: '2026-01-01',
              actor: {},
              recipient: {},
            }],
          };
        },
      }),
    } as unknown as IDatabase;

    await new RetrieveRepository(mockDb).handle(NOTIFICATION_ID);

    const projectStage = capturedPipeline[capturedPipeline.length - 1] as { $project: Record<string, unknown> };
    expect(projectStage.$project['actor']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect(projectStage.$project['recipient']).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
  });

  it('RetrieveAllUseCase fails with 401 when recipient_id is missing', async () => {
    const handle = mock(async () => ({
      data: [],
      pagination: { page: 1, page_count: 0, page_size: 10, total_document: 0 },
    }));
    const useCase = new RetrieveAllUseCase({ retrieveAllRepository: { handle } });

    const result = await useCase.handle({ query: {}, recipient_id: '' });
    expect(result.status).toBe('failed');
    if (result.status === 'failed') {
      expect(result.error.code).toBe(401);
    }
    expect(handle).not.toHaveBeenCalled();
  });

  it('DeleteRepository and DeleteUseCase scope deletion by lowercase _id and recipient_id', async () => {
    const deleteMany = mock(async () => ({ deleted_count: 1 }));
    const deleteOne = mock(async () => ({ deleted_count: 1 }));
    const mockDb = {
      collection: () => ({
        deleteMany,
        delete: deleteOne,
      }),
    } as unknown as IDatabase;

    const repo = new DeleteRepository(mockDb);
    const useCase = new DeleteUseCase({ deleteRepository: repo });

    const missingResult = await useCase.handle({ _id: NOTIFICATION_ID, recipient_id: '' });
    expect(missingResult.status).toBe('failed');
    if (missingResult.status === 'failed') {
      expect(missingResult.error.code).toBe(401);
    }

    const result = await useCase.handle({ _id: NOTIFICATION_ID, recipient_id: ACTOR_USER._id });
    expect(result.status).toBe('success');
    expect(deleteOne).not.toHaveBeenCalled();
    expect(deleteMany).toHaveBeenCalledWith(
      {
        _id: NOTIFICATION_ID.toLowerCase(),
        recipient_id: ACTOR_USER._id.toLowerCase(),
      },
      undefined,
    );
  });

  it('Ably publish calls sanitize actor to public fields only', async () => {
    const publishedPayloads: Record<string, unknown>[] = [];
    const ablyService = {
      publish: async (_channel: string, _event: string, data: Record<string, unknown>) => {
        publishedPayloads.push(data);
      },
    };
    const baseNotificationService = {
      getTemplate: () => 'template message',
      handle: async () => {},
    };

    const assertSanitizedActor = (payload: Record<string, unknown>) => {
      const actor = payload['actor'] as Record<string, unknown>;
      expect(actor).toEqual({
        _id: ACTOR_USER._id,
        name: ACTOR_USER.name,
        username: ACTOR_USER.username,
        profile: ACTOR_USER.profile,
        avatar: ACTOR_USER.avatar,
      });
      expect(actor['password']).toBeUndefined();
      expect(actor['email']).toBeUndefined();
      expect(actor['email_verification_code']).toBeUndefined();
      expect(actor['trimmed_email']).toBeUndefined();
      expect(actor['request_password']).toBeUndefined();
      expect(actor['fcm_tokens']).toBeUndefined();
    };

    await new CommentCreateUseCase({
      createRepository: { handle: async () => ({ inserted_id: 'c1' }) },
      goalRetrieveRepository: {
        handle: async () => ({ _id: 'g1', created_by: { _id: VICTIM_ID }, thumbnail_url: '' }) as never,
      },
      notificationService: baseNotificationService as never,
      ablyService,
    }).handle({
      user: ACTOR_USER,
      data: {
        goal_id: 'g1',
        parent_id: '',
        created_by_id: ACTOR_USER._id,
        comment: 'hi',
        mentions: [{ _id: 'm1', label: '@m' }],
      },
    });

    await new SupportCreateUseCase({
      createRepository: { handle: async () => ({ inserted_id: 's1' }) },
      notificationService: baseNotificationService as never,
      ablyService,
    }).handle({
      user: ACTOR_USER,
      data: { supporter_id: ACTOR_USER._id, supporting_id: VICTIM_ID },
    });

    await new SupportDeleteUseCase({
      retrieveRepository: {
        handle: async () => ({ _id: 's1', supporting: { _id: VICTIM_ID } }) as never,
      },
      deleteRepository: { handle: async () => ({ deleted_count: 1 }) },
      notificationService: baseNotificationService as never,
      ablyService,
    }).handle({ _id: 's1', user: ACTOR_USER });

    await new CheerCreateUseCase({
      createRepository: { handle: async () => ({ inserted_id: 'ch1' }) },
      goalRetrieveRepository: {
        handle: async () => ({ _id: 'g1', created_by: { _id: VICTIM_ID }, thumbnail_url: '' }) as never,
      },
      notificationService: baseNotificationService as never,
      ablyService,
    }).handle({
      user: ACTOR_USER,
      data: {
        goal_id: 'g1',
        measurable: '',
        achievable: '',
        relevant: '',
        time: new Date('2026-01-01T00:00:00.000Z'),
        thumbnail_url: '',
        visibility: 'public',
      },
    });

    expect(publishedPayloads.length).toBe(5);
    for (const payload of publishedPayloads) {
      assertSanitizedActor(payload);
    }
  });
});
