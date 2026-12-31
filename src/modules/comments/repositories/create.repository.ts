import type { IDatabase, IDocument } from '@point-hub/papi';

import { collectionName } from '../entity';

export interface ICreateRepository {
  handle(document: IDocument): Promise<ICreateOutput>
}

export interface ICreateOutput {
  inserted_id: string
}

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export class CreateRepository implements ICreateRepository {
  constructor(
    public database: IDatabase,
    public options?: Record<string, unknown>,
  ) { }

  async handle(document: IDocument): Promise<ICreateOutput> {
    const rawMentions = document['mentions'];
    const normalizedDocument: IDocument = {
      ...document,
      created_at: new Date(),
    };

    if (Array.isArray(rawMentions)) {
      normalizedDocument['mentions'] = rawMentions.map((mention) => {
        const rawId = mention._id;
        const normalizedId = typeof rawId === 'string' && OBJECT_ID_REGEX.test(rawId.trim())
          ? rawId.trim().toLowerCase()
          : rawId;

        return {
          ...mention,
          _id: normalizedId,
        };
      });
    }

    return await this.database.collection(collectionName).create(normalizedDocument, this.options);
  }
}
