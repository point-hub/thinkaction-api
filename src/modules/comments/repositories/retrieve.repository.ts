import type { IDatabase, IPipeline } from '@point-hub/papi';

import { collectionName } from '../entity';
import type { IProgressSummary } from '../interface';

export interface IRetrieveRepository {
  handle(_id: string): Promise<IRetrieveOutput>
}

export interface IRetrieveOutput {
  _id: string
  goal_id: string
  parent_id: string | null
  progress_id: string | null
  progress: IProgressSummary | null
  comment: string
  mentions?: {
    _id: string
    label: string
    link?: string
  }[]
  created_by_id: string
  created_at: Date
  updated_at: Date
}

export class RetrieveRepository implements IRetrieveRepository {
  constructor(
    public database: IDatabase,
    public options?: Record<string, unknown>,
  ) { }

  async handle(_id: string): Promise<IRetrieveOutput> {
    const pipeline: IPipeline[] = [
      { $match: { _id } },
      {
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
      },
      {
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
      },
      {
        $unset: 'temp_progress_goal',
      },
    ];

    const response = await this.database
      .collection(collectionName)
      .aggregate(pipeline, { page_size: 1 }, this.options);

    const doc = response.data[0] as unknown as Partial<IRetrieveOutput> | undefined;

    return {
      _id: doc?._id as string,
      goal_id: doc?.goal_id as string,
      parent_id: (doc?.parent_id ?? null) as string | null,
      progress_id: (doc?.progress_id ?? null) as string | null,
      progress: (doc?.progress ?? null) as IProgressSummary | null,
      comment: doc?.comment as string,
      mentions: doc?.mentions,
      created_by_id: doc?.created_by_id as string,
      created_at: doc?.created_at as Date,
      updated_at: doc?.updated_at as Date,
    };
  }
}
