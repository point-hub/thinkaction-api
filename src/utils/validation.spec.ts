import { describe, expect, it } from 'bun:test';

import { createRules as commentCreateRules } from '@/modules/comments/rules/create.rules';
import { updateRules as commentUpdateRules } from '@/modules/comments/rules/update.rules';
import { createRules as goalCreateRules } from '@/modules/goals/rules/create.rules';
import { updateRules as goalUpdateRules } from '@/modules/goals/rules/update.rules';
import { searchUnsplashRules } from '@/modules/images/rules/search-unsplash.rules';
import { trackDownloadRules } from '@/modules/images/rules/track-download.rules';

import { schemaValidation } from './validation';

const VALID_OID_1 = '6710a0000000000000000001';
const VALID_OID_2 = '6710a0000000000000000002';
const VALID_UUID_V7 = '0199b3a1-5c00-7000-8000-000000000002';

describe('validation rules', () => {
  it('accepts valid comment with mentions, parent_id, and UUIDv7 progress_id', async () => {
    await expect(
      schemaValidation(
        {
          goal_id: VALID_OID_1,
          parent_id: VALID_OID_2,
          progress_id: VALID_UUID_V7,
          comment: 'Great progress @helmi.cest!',
          mentions: [
            { _id: VALID_OID_2, label: 'helmi.cest', link: '/@helmi.cest' },
          ],
        },
        commentCreateRules,
      ),
    ).resolves.toBeUndefined();
  });

  it('rejects malformed mention _id, missing label, and non-UUIDv7 progress_id', async () => {
    await expect(
      schemaValidation(
        {
          goal_id: VALID_OID_1,
          comment: 'Hi',
          mentions: [{ _id: 'not-an-oid', label: 'helmi.cest' }],
        },
        commentCreateRules,
      ),
    ).rejects.toMatchObject({ code: 422 });

    await expect(
      schemaValidation(
        {
          goal_id: VALID_OID_1,
          comment: 'Hi',
          mentions: [{ _id: VALID_OID_2 }],
        },
        commentCreateRules,
      ),
    ).rejects.toMatchObject({ code: 422 });

    await expect(
      schemaValidation(
        {
          goal_id: VALID_OID_1,
          progress_id: '0199b3a1-5c00-4000-8000-000000000002', // UUIDv4, not v7
          comment: 'Hi',
        },
        commentCreateRules,
      ),
    ).rejects.toMatchObject({ code: 422 });
  });

  it('validates fixed comment updateRules and goal updateRules', async () => {
    await expect(
      schemaValidation({ comment: 'Edited comment' }, commentUpdateRules),
    ).resolves.toBeUndefined();
    await expect(
      schemaValidation({ comment: '' }, commentUpdateRules),
    ).rejects.toMatchObject({ code: 422 });

    await expect(
      schemaValidation({ status: 'achieved' }, goalUpdateRules),
    ).resolves.toBeUndefined();
    await expect(
      schemaValidation({ status: 'invalid-status' }, goalUpdateRules),
    ).rejects.toMatchObject({ code: 422 });
  });

  it('validates goal createRules with Unsplash thumbnail_source', async () => {
    await expect(
      schemaValidation(
        {
          specific: 'Create journal',
          measurable: 'Done',
          achievable: '-',
          relevant: 'Mental health',
          time: '2026-10-19T00:00:00.000Z',
          thumbnail_url: 'https://images.unsplash.com/photo-123?w=400',
          thumbnail_source: {
            source: 'unsplash',
            unsplash_photo_id: 'photo-123',
            photographer_name: 'Alex M.',
            photographer_url: 'https://unsplash.com/@alexm',
          },
          visibility: 'public',
        },
        goalCreateRules,
      ),
    ).resolves.toBeUndefined();

    await expect(
      schemaValidation(
        {
          specific: 'Create journal',
          measurable: 'Done',
          achievable: '-',
          relevant: 'Mental health',
          time: '2026-10-19T00:00:00.000Z',
          thumbnail_url: 'https://images.unsplash.com/photo-123?w=400',
          thumbnail_source: {
            source: 'unsplash',
          },
          visibility: 'public',
        },
        goalCreateRules,
      ),
    ).rejects.toMatchObject({ code: 422 });
  });

  it('validates Unsplash search and download rules', async () => {
    await expect(
      schemaValidation({ query: 'journal', page: 1, per_page: 12 }, searchUnsplashRules),
    ).resolves.toBeUndefined();
    await expect(
      schemaValidation({ query: '', per_page: 12 }, searchUnsplashRules),
    ).rejects.toMatchObject({ code: 422 });
    await expect(
      schemaValidation({ query: 'journal', per_page: 31 }, searchUnsplashRules),
    ).rejects.toMatchObject({ code: 422 });
    await expect(
      schemaValidation({ query: 'journal', page: 0 }, searchUnsplashRules),
    ).rejects.toMatchObject({ code: 422 });

    await expect(
      schemaValidation({ photo_id: 'abc_123-XYZ' }, trackDownloadRules),
    ).resolves.toBeUndefined();
    await expect(
      schemaValidation({ photo_id: '../etc/passwd' }, trackDownloadRules),
    ).rejects.toMatchObject({ code: 422 });
  });
});
