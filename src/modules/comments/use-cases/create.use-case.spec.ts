import { describe, expect, it, mock } from 'bun:test';

import type { IRetrieveOutput as IGoalRetrieveOutput } from '@/modules/goals/repositories/retrieve.repository';
import type { INotificationService } from '@/modules/notifications/services/notification.service';

import type { IRetrieveOutput as ICommentRetrieveOutput } from '../repositories/retrieve.repository';
import { CreateUseCase } from './create.use-case';

const ACTOR_ID = '6710a0000000000000000001';
const GOAL_OWNER_ID = '6710a0000000000000000002';
const HELMI_ID = '6710a0000000000000000003';
const DIIANOK_ID = '6710a0000000000000000004';
const GHOST_ID = '6710a0000000000000000099';
const PROGRESS_ID = '0199b3a1-5c00-7000-8000-000000000002';

const baseGoal: IGoalRetrieveOutput = {
  _id: '6720b0000000000000000002',
  smart: '',
  specific: 'Community event',
  measurable: 'Talk to 3 people',
  achievable: '-',
  relevant: 'Confidence',
  time: new Date('2026-10-19T00:00:00.000Z'),
  thumbnail_url: 'https://images.unsplash.com/photo-1',
  visibility: 'public',
  status: 'in-progress',
  progress: [
    {
      _id: PROGRESS_ID,
      goal_id: '6720b0000000000000000002',
      caption: 'Day 3 done!',
      media_url: 'https://assets.pointhub.net/p.jpg',
      thumbnail_url: 'https://assets.pointhub.net/t.jpg',
      created_at: new Date('2026-10-12T06:00:00.000Z'),
    },
  ],
  created_by_id: GOAL_OWNER_ID,
  created_by: { _id: GOAL_OWNER_ID, username: 'tigermom', email: 'tm@example.com' },
  created_at: new Date(),
  updated_at: new Date(),
};

function makeNotificationSpy() {
  const sent: Array<{ type?: string; recipient_id?: string; message?: string }> = [];
  const service: INotificationService = {
    handle: mock(async (input) => {
      sent.push({
        type: input.data.type,
        recipient_id: input.data.recipient_id,
        message: input.data.message,
      });
      return { status: 'success' as const, data: { inserted_id: 'notif-1' } };
    }),
    getTemplate: mock((type, payload) => `${type}:${payload['[username]']}`),
    getTitle: mock((type) => type),
  };
  return { service, sent };
}

describe('comments CreateUseCase', () => {
  it('returns 404 when goal is not found', async () => {
    const { service } = makeNotificationSpy();
    const useCase = new CreateUseCase({
      createRepository: { handle: mock(async () => ({ inserted_id: 'never' })) },
      goalRetrieveRepository: { handle: mock(async () => undefined as unknown as IGoalRetrieveOutput) },
      userRetrieveByIdsRepository: { handle: mock(async () => []) },
      notificationService: service,
      ablyService: { publish: mock(async () => {}) },
    });

    const response = await useCase.handle({
      user: { _id: ACTOR_ID, username: 'nrainii' },
      data: { goal_id: baseGoal._id, comment: 'Hi' },
    });
    expect(response.status).toBe('failed');
    if (response.status === 'failed') expect(response.error.code).toBe(404);
  });

  it('validates parent_id belongs to goal_id', async () => {
    const { service } = makeNotificationSpy();
    const useCaseMissing = new CreateUseCase({
      createRepository: { handle: mock(async () => ({ inserted_id: 'never' })) },
      commentRetrieveRepository: { handle: mock(async () => ({} as ICommentRetrieveOutput)) },
      goalRetrieveRepository: { handle: mock(async () => baseGoal) },
      userRetrieveByIdsRepository: { handle: mock(async () => []) },
      notificationService: service,
      ablyService: { publish: mock(async () => {}) },
    });
    const missingRes = await useCaseMissing.handle({
      user: { _id: ACTOR_ID, username: 'nrainii' },
      data: { goal_id: baseGoal._id, parent_id: '6740d0000000000000000088', comment: 'Reply' },
    });
    expect(missingRes.status).toBe('failed');
    if (missingRes.status === 'failed') expect(missingRes.error.code).toBe(404);

    const useCaseWrongGoal = new CreateUseCase({
      createRepository: { handle: mock(async () => ({ inserted_id: 'never' })) },
      commentRetrieveRepository: {
        handle: mock(async () => ({
          _id: '6740d0000000000000000088',
          goal_id: '6720b0000000000000000999',
        } as ICommentRetrieveOutput)),
      },
      goalRetrieveRepository: { handle: mock(async () => baseGoal) },
      userRetrieveByIdsRepository: { handle: mock(async () => []) },
      notificationService: service,
      ablyService: { publish: mock(async () => {}) },
    });
    const wrongGoalRes = await useCaseWrongGoal.handle({
      user: { _id: ACTOR_ID, username: 'nrainii' },
      data: { goal_id: baseGoal._id, parent_id: '6740d0000000000000000088', comment: 'Reply' },
    });
    expect(wrongGoalRes.status).toBe('failed');
    if (wrongGoalRes.status === 'failed') expect(wrongGoalRes.error.code).toBe(422);
  });

  it('returns 404 for unknown progress_id and returns embedded progress summary when valid', async () => {
    const { service } = makeNotificationSpy();
    const useCase = new CreateUseCase({
      createRepository: { handle: mock(async () => ({ inserted_id: '6740d0000000000000000004' })) },
      goalRetrieveRepository: { handle: mock(async () => baseGoal) },
      userRetrieveByIdsRepository: { handle: mock(async () => []) },
      notificationService: service,
      ablyService: { publish: mock(async () => {}) },
    });

    const badRes = await useCase.handle({
      user: { _id: ACTOR_ID, username: 'nrainii' },
      data: {
        goal_id: baseGoal._id,
        progress_id: '0199b3a1-5c00-7000-8000-000000000999',
        comment: 'Keep it up!',
      },
    });
    expect(badRes.status).toBe('failed');
    if (badRes.status === 'failed') expect(badRes.error.code).toBe(404);

    const okRes = await useCase.handle({
      user: { _id: ACTOR_ID, username: 'nrainii' },
      data: {
        goal_id: baseGoal._id,
        progress_id: PROGRESS_ID,
        comment: 'Keep it up!',
      },
    });
    expect(okRes.status).toBe('success');
    if (okRes.status === 'success') {
      expect(okRes.data.progress_id).toBe(PROGRESS_ID);
      expect(okRes.data.progress).toEqual({
        _id: PROGRESS_ID,
        goal_id: baseGoal._id,
        caption: 'Day 3 done!',
        media_url: 'https://assets.pointhub.net/p.jpg',
        thumbnail_url: 'https://assets.pointhub.net/t.jpg',
        created_at: baseGoal.progress![0]!.created_at,
      });
    }
  });

  it('canonicalizes, deduplicates mentions, excludes self-notifications, and suppresses duplicate goal-owner comment notification', async () => {
    const { service, sent } = makeNotificationSpy();
    const ablyPublish = mock(async () => {});
    const createHandle = mock(async () => ({ inserted_id: '6740d0000000000000000010' }));

    const useCase = new CreateUseCase({
      createRepository: { handle: createHandle },
      goalRetrieveRepository: { handle: mock(async () => baseGoal) },
      userRetrieveByIdsRepository: {
        handle: mock(async () => [
          { _id: GOAL_OWNER_ID, username: 'tigermom', name: 'Tiger Mom' },
          { _id: HELMI_ID, username: 'helmi.cest', name: 'Helmi' },
          { _id: DIIANOK_ID, username: 'diianok', name: 'Dian' },
          { _id: ACTOR_ID, username: 'nrainii', name: 'Raini' },
        ]),
      },
      notificationService: service,
      ablyService: { publish: ablyPublish },
    });

    const response = await useCase.handle({
      user: { _id: ACTOR_ID, username: 'nrainii' },
      data: {
        goal_id: baseGoal._id,
        comment: 'Great @tigermom @helmi.cest @diianok @nrainii!',
        mentions: [
          { _id: GOAL_OWNER_ID, label: 'spoofed', link: '/evil' },
          { _id: HELMI_ID, label: '@helmi.cest', link: '/wrong' },
          { _id: HELMI_ID, label: 'helmi.cest' }, // duplicate
          { _id: DIIANOK_ID, label: 'diianok' },
          { _id: ACTOR_ID, label: 'nrainii' }, // self-mention
          { _id: GHOST_ID, label: 'ghost' }, // non-existent user
        ],
      },
    });

    expect(response.status).toBe('success');
    if (response.status === 'success') {
      expect(response.data.mentions).toEqual([
        { _id: GOAL_OWNER_ID, label: 'tigermom', link: '/@tigermom' },
        { _id: HELMI_ID, label: 'helmi.cest', link: '/@helmi.cest' },
        { _id: DIIANOK_ID, label: 'diianok', link: '/@diianok' },
        { _id: ACTOR_ID, label: 'nrainii', link: '/@nrainii' },
      ]);
    }

    // tigermom, helmi.cest, diianok each receive exactly ONE mention notification (no self, no duplicate comment+mention)
    expect(sent).toEqual([
      { type: 'mention', recipient_id: GOAL_OWNER_ID, message: 'mention:nrainii' },
      { type: 'mention', recipient_id: HELMI_ID, message: 'mention:nrainii' },
      { type: 'mention', recipient_id: DIIANOK_ID, message: 'mention:nrainii' },
    ]);
    expect(ablyPublish).toHaveBeenCalledTimes(3);
  });
});
