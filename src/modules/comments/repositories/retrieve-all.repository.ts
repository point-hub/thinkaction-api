import type { IDatabase, IPagination, IPipeline, IQuery } from '@point-hub/papi';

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
    const pipeline:IPipeline[] = [];

    pipeline.push({
      $lookup: {
        from: 'users',
        localField: 'created_by_id',
        foreignField: '_id',
        as: 'created_by',
      },
    });

    pipeline.push({
      $unwind: {
        path: '$created_by',
        preserveNullAndEmptyArrays: true,
      },
    });

    pipeline.push({
      $lookup: {
        from: 'goals',
        let: { goalId: '$goal_id', progressId: '$progress_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $ne: ['$$progressId', null] },
                  { $eq: ['$_id', '$$goalId'] },
                ],
              },
            },
          },
          {
            $project: {
              _id: 0,
              matched: {
                $first: {
                  $filter: {
                    input: { $ifNull: ['$progress', []] },
                    as: 'p',
                    cond: { $eq: ['$$p._id', '$$progressId'] },
                  },
                },
              },
            },
          },
        ],
        as: 'temp_progress_goal',
      },
    });

    pipeline.push({
      $addFields: {
        progress: {
          $let: {
            vars: { item: { $first: '$temp_progress_goal.matched' } },
            in: {
              $cond: [
                { $ifNull: ['$$item._id', false] },
                {
                  _id: '$$item._id',
                  goal_id: '$goal_id',
                  caption: '$$item.caption',
                  media_url: '$$item.media_url',
                  thumbnail_url: '$$item.thumbnail_url',
                  created_at: '$$item.created_at',
                },
                null,
              ],
            },
          },
        },
      },
    });

    pipeline.push({
      $unset: 'temp_progress_goal',
    });

    pipeline.push({
      $project: {
        '_id': 1,
        'goal_id': 1,
        'parent_id': 1,
        'progress_id': 1,
        'progress': 1,
        'comment': 1,
        'mentions': 1,
        'created_at': 1,
        'updated_at': 1,
        'created_by': {
          '_id': 1,
          'name': 1,
          'username': 1,
          'email': 1,
          'profile': 1,
          'avatar': 1,
        },
      },
    });

    const response = await this.database.collection(collectionName).aggregate(pipeline, query, this.options);

    return {
      data: response.data as unknown as IRetrieveOutput[],
      pagination: response.pagination,
    };
  }
}
