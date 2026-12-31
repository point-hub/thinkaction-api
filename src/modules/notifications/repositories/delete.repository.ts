import type { IDatabase } from '@point-hub/papi';

import { collectionName } from '../entity';

export interface IDeleteRepository {
  handle(_id: string, recipient_id: string): Promise<IDeleteOutput>
}

export interface IDeleteOutput {
  deleted_count: number
}

export class DeleteRepository implements IDeleteRepository {
  constructor(
    public database: IDatabase,
    public options?: Record<string, unknown>,
  ) { }

  async handle(_id: string, recipient_id: string): Promise<IDeleteOutput> {
    const normalizedId = String(_id ?? '').trim().toLowerCase();
    const normalizedRecipientId = String(recipient_id ?? '').trim().toLowerCase();
    if (!normalizedId || !normalizedRecipientId) {
      throw new Error('_id and recipient_id are required to delete a notification');
    }

    return await this.database.collection(collectionName).deleteMany(
      {
        _id: normalizedId,
        recipient_id: normalizedRecipientId,
      },
      this.options,
    );
  }
}
