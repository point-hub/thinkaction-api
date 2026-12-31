import type { IControllerInput, IDatabase, IPipeline } from '@point-hub/papi';
import { describe, expect, it, mock } from 'bun:test';

import { meController } from '../controllers/me.controller';
import type { IRetrieveRepository } from '../repositories/retrieve.repository';
import { RetrieveAllRepository } from '../repositories/retrieve-all.repository';
import { RetrieveUseCase } from '../use-cases/retrieve.use-case';
import { UpdatePasswordUseCase } from '../use-cases/update-password.use-case';
import { SAFE_PUBLIC_USER_PROJECT, sanitizeAuthUser, toPublicUser } from './sanitize-user';

const sensitiveUser = {
  _id: '507f1f77bcf86cd799439011',
  name: 'Alice Example',
  username: 'alice',
  trimmed_username: 'alice',
  email: 'alice@example.com',
  trimmed_email: 'alice@example.com',
  password: '$argon2id$v=19$m=65536,t=2,p=1$secret',
  email_verification_code: 'raw-legacy-code',
  email_verification: {
    code: '123456',
    url: 'https://example.com/verify?code=123456',
    is_verified: true,
    requested_at: new Date('2026-01-01T00:00:00.000Z'),
  },
  is_email_verified: true,
  request_password: {
    code: 'reset-999',
    url: 'https://example.com/reset?code=reset-999',
    requested_at: new Date('2026-01-02T00:00:00.000Z'),
  },
  fcm_tokens: [{ token: 'fcm-secret-token' }],
  profile: { status: 'Active', bio: 'Hello' },
  avatar: { public_domain: 'https://cdn.example.com', public_path: '/a.png' },
  private_account: false,
  created_at: new Date('2026-01-01T00:00:00.000Z'),
  updated_at: new Date('2026-01-02T00:00:00.000Z'),
};

describe('user sanitization and projections', () => {
  it('sanitizeAuthUser preserves email for authenticated user while stripping secrets', () => {
    const sanitized = sanitizeAuthUser(sensitiveUser);

    expect(sanitized.email).toBe('alice@example.com');
    expect(sanitized._id).toBe(sensitiveUser._id);
    expect(sanitized.username).toBe('alice');
    expect(sanitized.email_verification?.is_verified).toBe(true);

    expect('password' in sanitized).toBe(false);
    expect('trimmed_email' in sanitized).toBe(false);
    expect('trimmed_username' in sanitized).toBe(false);
    expect('request_password' in sanitized).toBe(false);
    expect('fcm_tokens' in sanitized).toBe(false);
    expect('email_verification_code' in sanitized).toBe(false);
    expect('code' in (sanitized.email_verification ?? {})).toBe(false);
    expect('url' in (sanitized.email_verification ?? {})).toBe(false);
  });

  it('toPublicUser keeps only safe public profile fields', () => {
    const publicUser = toPublicUser(sensitiveUser);

    expect(publicUser).toEqual({
      _id: sensitiveUser._id,
      name: sensitiveUser.name,
      username: sensitiveUser.username,
      profile: sensitiveUser.profile,
      avatar: sensitiveUser.avatar,
    });
    expect('email' in publicUser).toBe(false);
    expect('password' in publicUser).toBe(false);
  });

  it('meController strips sensitive fields even if given a raw user object', async () => {
    let statusCode = 0;
    let body: unknown;
    const input = {
      req: { user: sensitiveUser },
      res: {
        status(code: number) { statusCode = code; },
        json(payload: unknown) { body = payload; },
      },
    } as unknown as IControllerInput;

    await meController(input);

    expect(statusCode).toBe(200);
    const result = body as Record<string, unknown>;
    expect(result['email']).toBe('alice@example.com');
    expect(result['password']).toBeUndefined();
    expect(result['trimmed_email']).toBeUndefined();
    expect(result['trimmed_username']).toBeUndefined();
    expect(result['email_verification_code']).toBeUndefined();
    expect(result['request_password']).toBeUndefined();
    expect(result['fcm_tokens']).toBeUndefined();
    expect((result['email_verification'] as Record<string, unknown>)['code']).toBeUndefined();
    expect((result['email_verification'] as Record<string, unknown>)['url']).toBeUndefined();
  });

  it('users RetrieveAllRepository applies explicit safe public $project', async () => {
    let capturedPipeline: IPipeline[] = [];
    const mockDb = {
      collection: () => ({
        aggregate: async (pipeline: IPipeline[]) => {
          capturedPipeline = pipeline;
          return {
            data: [],
            pagination: { page: 1, page_count: 0, page_size: 10, total_document: 0 },
          };
        },
      }),
    } as unknown as IDatabase;

    const repo = new RetrieveAllRepository(mockDb);
    await repo.handle({ username: 'alice' });

    const projectStage = capturedPipeline.find((stage) => '$project' in stage) as { $project: Record<string, unknown> };
    expect(projectStage).toBeDefined();
    expect(projectStage.$project).toEqual({ ...SAFE_PUBLIC_USER_PROJECT });
    expect(projectStage.$project['password']).toBeUndefined();
    expect(projectStage.$project['email']).toBeUndefined();
  });

  it('users RetrieveUseCase omits email and is_email_verified from public user response', async () => {
    const retrieveRepository: IRetrieveRepository = {
      handle: async () => ({
        _id: sensitiveUser._id,
        name: sensitiveUser.name,
        username: sensitiveUser.username,
        password: sensitiveUser.password,
        email: sensitiveUser.email,
        email_verification_code: sensitiveUser.email_verification_code,
        is_email_verified: true,
        profile: sensitiveUser.profile,
        avatar: sensitiveUser.avatar,
        private_account: false,
        created_at: sensitiveUser.created_at,
        updated_at: sensitiveUser.updated_at,
      }),
    };

    const useCase = new RetrieveUseCase({ retrieveRepository });
    const result = await useCase.handle({ _id: sensitiveUser._id });

    expect(result.status).toBe('success');
    if (result.status === 'success') {
      const data = result.data as unknown as Record<string, unknown>;
      expect(data['username']).toBe('alice');
      expect(data['email']).toBeUndefined();
      expect(data['is_email_verified']).toBeUndefined();
      expect(data['password']).toBeUndefined();
      expect(data['email_verification_code']).toBeUndefined();
    }
  });

  it('UpdatePasswordUseCase verifies password from RetrieveRepository instead of req.user', async () => {
    const verify = mock(async (plain: string, hash: string) => plain === 'old-pass' && hash === sensitiveUser.password);
    const hash = mock(async () => '$argon2id$newhash');
    const updateHandle = mock(async () => ({ matched_count: 1, modified_count: 1 }));
    const retrieveHandle = mock(async () => ({
      _id: sensitiveUser._id,
      name: sensitiveUser.name,
      username: sensitiveUser.username,
      password: sensitiveUser.password,
      email: sensitiveUser.email,
      email_verification_code: sensitiveUser.email_verification_code,
      is_email_verified: true,
      profile: sensitiveUser.profile,
      avatar: sensitiveUser.avatar,
      private_account: false,
      created_at: sensitiveUser.created_at,
      updated_at: sensitiveUser.updated_at,
    }));

    const useCase = new UpdatePasswordUseCase({
      retrieveRepository: { handle: retrieveHandle },
      updateRepository: { handle: updateHandle },
      uniqueValidation: { handle: mock(async () => {}) },
      passwordService: { verify, hash },
    });

    const sanitizedAuth = sanitizeAuthUser(sensitiveUser);
    const result = await useCase.handle({
      filter: { _id: sensitiveUser._id },
      auth: sanitizedAuth,
      data: { current_password: 'old-pass', password: 'new-password-123' },
    });

    expect(result.status).toBe('success');
    expect(retrieveHandle).toHaveBeenCalledWith(sensitiveUser._id);
    expect(verify).toHaveBeenCalledWith('old-pass', sensitiveUser.password);
    expect(updateHandle).toHaveBeenCalledWith(sensitiveUser._id, {
      password: '$argon2id$newhash',
      request_password: undefined,
    });
  });
});
