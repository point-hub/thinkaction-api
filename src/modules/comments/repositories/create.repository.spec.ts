import type { IDatabase, IDocument } from '@point-hub/papi';
import { describe, expect, it, mock } from 'bun:test';
import { ObjectId } from 'mongodb';

import { CreateRepository } from './create.repository';

describe('comments CreateRepository', () => {
  it('passes plain trimmed lowercase string mention._id values (never mongodb ObjectId instances) to create()', async () => {
    let capturedDoc: IDocument | undefined;

    const db = {
      collection: () => ({
        create: mock(async (document: IDocument) => {
          capturedDoc = document;
          return { inserted_id: '6740d0000000000000000010' };
        }),
      }),
    } as unknown as IDatabase;

    const repo = new CreateRepository(db);
    const result = await repo.handle({
      goal_id: '6720b0000000000000000002',
      comment: 'Hello @helmi.cest',
      created_by_id: '6710a0000000000000000001',
      mentions: [
        { _id: ' 6710A0000000000000000003 ', label: 'helmi.cest', link: '/@helmi.cest' },
        { _id: '6710a0000000000000000004', label: 'diianok', link: '/@diianok' },
        { _id: 'custom-non-hex', label: 'other' },
      ],
    });

    expect(result).toEqual({ inserted_id: '6740d0000000000000000010' });
    expect(capturedDoc?.['created_at']).toBeInstanceOf(Date);

    const mentions = capturedDoc?.['mentions'] as Array<{ _id: unknown; label: string; link?: string }>;
    expect(mentions).toEqual([
      { _id: '6710a0000000000000000003', label: 'helmi.cest', link: '/@helmi.cest' },
      { _id: '6710a0000000000000000004', label: 'diianok', link: '/@diianok' },
      { _id: 'custom-non-hex', label: 'other' },
    ]);

    for (const mention of mentions) {
      expect(typeof mention._id).toBe('string');
      expect(mention._id).not.toBeInstanceOf(ObjectId);
    }
  });

  it('sets created_at and leaves mentions undefined when mentions are omitted', async () => {
    let capturedDoc: IDocument | undefined;

    const db = {
      collection: () => ({
        create: mock(async (document: IDocument) => {
          capturedDoc = document;
          return { inserted_id: '6740d0000000000000000011' };
        }),
      }),
    } as unknown as IDatabase;

    const repo = new CreateRepository(db);
    await repo.handle({
      goal_id: '6720b0000000000000000002',
      comment: 'Plain comment',
      created_by_id: '6710a0000000000000000001',
    });

    expect(capturedDoc?.['created_at']).toBeInstanceOf(Date);
    expect(capturedDoc?.['mentions']).toBeUndefined();
  });
});
