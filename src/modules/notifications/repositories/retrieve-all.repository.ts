import type { IDatabase, IPagination, IPipeline, IQuery } from '@point-hub/papi';

import { SAFE_PUBLIC_USER_PROJECT } from '@/modules/users/utils/sanitize-user';

import { collectionName } from '../entity';
import type { IRetrieveOutput } from './retrieve.repository';

export interface IRetrieveAllRepository {
  handle(query: IQuery, recipient_id: string): Promise<IRetrieveAllOutput>
}

export interface IRetrieveAllOutput {
  data: IRetrieveOutput[]
  pagination: IPagination
}

const toBoolean = (value: unknown): boolean => {
  if (value === true || value === false) return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return false; // default
};

export class RetrieveAllRepository implements IRetrieveAllRepository {
  constructor(
    public database: IDatabase,
    public options?: Record<string, unknown>,
  ) {}

  async handle(query: IQuery, recipient_id: string): Promise<IRetrieveAllOutput> {
    const normalizedRecipientId = recipient_id?.trim().toLowerCase();
    if (!normalizedRecipientId) {
      throw new Error('recipient_id is required to retrieve notifications');
    }

    const scopedQuery: IQuery = { ...query };

    // TODO: this is temporary fix because @point-hub/papi not convert boolean correctly
    if (scopedQuery['filter.is_read']) {
      scopedQuery['filter.is_read'] = toBoolean(scopedQuery['filter.is_read']);
    }

    if (!scopedQuery['filter.type']) {
      scopedQuery['filter.type'] = { $ne: 'system' };
    }

    // Never trust caller-supplied recipient_id in either dotted or nested query filter form.
    delete scopedQuery['filter.recipient_id'];
    if (scopedQuery['filter'] && typeof scopedQuery['filter'] === 'object' && !Array.isArray(scopedQuery['filter'])) {
      const filterCopy = { ...(scopedQuery['filter'] as Record<string, unknown>) };
      delete filterCopy['recipient_id'];
      scopedQuery['filter'] = filterCopy;
    }
    scopedQuery['filter.recipient_id'] = normalizedRecipientId;

    const pipeline: IPipeline[] = [];

    // Enforce recipient_id scoping after any caller filter $match that @point-hub/papi unshifts.
    pipeline.push({ $match: { recipient_id: normalizedRecipientId } });
    pipeline.push(...this.pipeRecipient());
    pipeline.push(...this.pipeActor());
    pipeline.push(...this.pipeFinalProjection());

    const response = await this.database.collection(collectionName).aggregate(pipeline, scopedQuery, this.options);

    return {
      data: response.data as unknown as IRetrieveOutput[],
      pagination: response.pagination,
    };
  }

  private pipeRecipient(): IPipeline[] {
    return [
      {
        $lookup: {
          from: 'users',
          localField: 'recipient_id',
          foreignField: '_id',
          pipeline: [{ $project: { ...SAFE_PUBLIC_USER_PROJECT } }],
          as: 'recipient',
        },
      },
      {
        $unwind: {
          path: '$recipient',
          preserveNullAndEmptyArrays: true,
        },
      },
    ];
  }

  private pipeActor(): IPipeline[] {
    return [
      {
        $lookup: {
          from: 'users',
          localField: 'actor_id',
          foreignField: '_id',
          pipeline: [{ $project: { ...SAFE_PUBLIC_USER_PROJECT } }],
          as: 'actor',
        },
      },
      {
        $unwind: {
          path: '$actor',
          preserveNullAndEmptyArrays: true,
        },
      },
    ];
  }

  private pipeFinalProjection(): IPipeline[] {
    return [
      {
        $project: {
          _id: 1,
          type: 1,
          message: 1,
          is_read: 1,
          entities: 1,
          thumbnail_url: 1,
          created_at: 1,
          actor: { ...SAFE_PUBLIC_USER_PROJECT },
          recipient: { ...SAFE_PUBLIC_USER_PROJECT },
        },
      },
    ];
  }
}
