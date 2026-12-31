import { BaseUseCase, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';
import { randomUUIDv7 } from 'bun';

import type { IUserEntity } from '@/modules/users/interface';

import type { IRetrieveRepository } from '../repositories/retrieve.repository';
import type { IUpdateRepository } from '../repositories/update.repository';

export interface IInput {
  _id: string
  user: IUserEntity
  data: {
    goal_id?: string
    caption: string
    media_url?: string
    thumbnail_url?: string
  }
}

export interface IDeps {
  retrieveRepository: IRetrieveRepository
  updateRepository: IUpdateRepository
}

export interface ICreatedProgress {
  _id: string
  goal_id: string
  caption: string
  media_url?: string
  thumbnail_url?: string
  created_at: Date
}

export interface ISuccessData {
  matched_count: number
  modified_count: number
  progress: ICreatedProgress
}

/**
 * Use case: Create goal progress.
 *
 * Responsibilities:
 * 1. Verify the goal exists (404) and requester owns the goal (403).
 * 2. Build a progress payload using the route param as authoritative goal_id.
 * 3. Prepend the progress entry to the goal progress list and persist via repository.
 * 4. Return standardized success response including the created progress item.
 */
export class CreateProgressUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(
    input: IInput,
  ): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    // 1. Verify goal exists and requester owns it.
    const goal = await this.deps.retrieveRepository.handle(input._id);
    if (!goal) {
      return this.fail({
        code: 404,
        message: 'Goal not found',
      });
    }

    const ownerId = goal.created_by_id ?? goal.created_by?._id;
    if (!ownerId || ownerId.toString() !== input.user._id?.toString()) {
      return this.fail({
        code: 403,
        message: 'You are not allowed to add progress to this goal',
      });
    }

    // 2. Build a progress payload using route param input._id as goal_id.
    const progress: ICreatedProgress = {
      _id: randomUUIDv7(),
      goal_id: input._id,
      caption: input.data.caption,
      ...(input.data.media_url !== undefined ? { media_url: input.data.media_url } : {}),
      ...(input.data.thumbnail_url !== undefined ? { thumbnail_url: input.data.thumbnail_url } : {}),
      created_at: new Date(),
    };

    // 3. Prepend the progress entry to the goal progress list and persist the update via repository.
    const response = await this.deps.updateRepository.handle(input._id, {
      progress: {
        $push: {
          $each: [progress],
          $position: 0,
        },
      },
      updated_at: new Date(),
    });

    // 4. Return standardized success response.
    return this.success({
      matched_count: response.matched_count,
      modified_count: response.modified_count,
      progress,
    });
  }
}
