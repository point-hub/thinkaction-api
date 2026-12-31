import type { IDatabase, IPipeline } from '@point-hub/papi';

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
    const uniqueIds = Array.from(
      new Set(
        ids
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim())
          .filter((id) => OBJECT_ID_REGEX.test(id))
          .map((id) => id.toLowerCase()),
      ),
    );

    if (uniqueIds.length === 0) {
      return [];
    }

    const pipeline: IPipeline[] = [
      {
        $match: {
          _id: { $in: uniqueIds },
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
      .aggregate(pipeline, { page_size: uniqueIds.length }, this.options);

    return response.data as unknown as IRetrieveByIdsItem[];
  }
}
