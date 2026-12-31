import { type IDatabase, type IPagination, type IPipeline, type IQuery } from '@point-hub/papi';

import { escapeRegex } from '@/utils/escape-regex';

import { collectionName } from '../entity';
import { type IRetrieveOutput } from './retrieve.repository';

export interface IRetrieveAllRepository {
  handle(query: IQuery): Promise<IRetrieveAllOutput>
}

export interface IRetrieveAllOutput {
  data: IRetrieveOutput[]
  pagination: IPagination
}

export class RetrieveAllRepository implements IRetrieveAllRepository {
  constructor(
    public database: IDatabase,
    public options?: Record<string, unknown>,
  ) { }

  async handle(query: IQuery): Promise<IRetrieveAllOutput> {
    const pipeline: IPipeline[] = [];

    const filter: Record<string, unknown>[] = [];

    if (query['filter.name']) filter.push({ name: { $regex: escapeRegex(String(query['filter.name'])), $options: 'i' } });
    if (query['filter.username']) filter.push({ username: { $regex: escapeRegex(String(query['filter.username'])), $options: 'i' } });
    if (query['name']) filter.push({ name: { $regex: escapeRegex(String(query['name'])), $options: 'i' } });
    if (query['username']) filter.push({ username: { $regex: escapeRegex(String(query['username'])), $options: 'i' } });

    pipeline.push({
      $match: filter.length ? { $or: filter } : {},
    });

    pipeline.push({
      $project: {
        _id: 1,
        name: 1,
        username: 1,
        profile: 1,
        avatar: 1,
        private_account: 1,
        created_at: 1,
      },
    });

    const response = await this.database
      .collection(collectionName)
      .aggregate(pipeline, query, this.options);

    return {
      data: response.data as unknown as IRetrieveOutput[],
      pagination: response.pagination,
    };
  }
}
