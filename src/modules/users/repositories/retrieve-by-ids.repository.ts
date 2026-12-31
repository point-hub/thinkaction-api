import type { IDatabase, IPipeline } from '@point-hub/papi';
import { ObjectId } from 'mongodb';

import { collectionName } from '../entity';

export interface IRetrieveByIdsItem {
  _id: string
  username: string
  name: string
}

export interface IRetrieveByIdsRepository {
  handle(ids: string[]): Promise<IRetrieveByIdsItem[]>
}

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export class RetrieveByIdsRepository implements IRetrieveByIdsRepository {
  constructor(
    public database: IDatabase,
    public options?: Record<string, unknown>,
  ) { }

  async handle(ids: string[]): Promise<IRetrieveByIdsItem[]> {
    const uniqueObjectIds = Array.from(new Set(ids))
      .filter((id) => OBJECT_ID_REGEX.test(id))
      .map((id) => new ObjectId(id));

    if (uniqueObjectIds.length === 0) {
      return [];
    }

    const pipeline: IPipeline[] = [
      {
        $match: {
          _id: { $in: uniqueObjectIds },
        },
      },
      {
        $project: {
          _id: 1,
          username: 1,
          name: 1,
        },
      },
    ];

    const response = await this.database
      .collection(collectionName)
      .aggregate(pipeline, { page_size: uniqueObjectIds.length }, this.options);

    return response.data as unknown as IRetrieveByIdsItem[];
  }
}
