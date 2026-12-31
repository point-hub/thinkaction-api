import { BaseUseCase, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';

import type { IDeleteManyRepository as ICheersDeleteManyRepository } from '@/modules/cheers/repositories/delete-many.repository';
import type { IDeleteManyRepository as ICommentsDeleteManyRepository } from '@/modules/comments/repositories/delete-many.repository';
import type { IStorageService } from '@/modules/storages/utils/storage-service';
import type { IUserEntity } from '@/modules/users/interface';

import type { IDeleteRepository } from '../repositories/delete.repository';
import type { IRetrieveRepository } from '../repositories/retrieve.repository';

export interface IInput {
  _id: string
  user: IUserEntity
}

export interface IDeps {
  retrieveRepository: IRetrieveRepository
  deleteRepository: IDeleteRepository
  commentsDeleteManyRepository: ICommentsDeleteManyRepository
  cheersDeleteManyRepository: ICheersDeleteManyRepository
  storageService: IStorageService
}

export interface ISuccessData {
  deleted_count: number
}

function isOwnedStorageUrl(url: string | undefined | null, publicDomain: string): url is string {
  if (!url || !publicDomain || publicDomain === 'undefined') {
    return false;
  }
  return url.startsWith(publicDomain);
}

/**
 * Use case: Delete goal.
 *
 * Responsibilities:
 * 1. Retrieve the goal data by ID and verify existence & ownership.
 * 2. Delete the goal record and cascade delete comments & cheers.
 * 3. Delete associated uploaded files from storage (skipping external URLs).
 * 4. Return standardized success response.
 */
export class DeleteUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(
    input: IInput,
  ): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    // 1. Retrieve the goal data by ID.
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
        message: 'You are not allowed to delete this goal',
      });
    }

    // 2. Delete the goal record and cascade related records.
    const response = await this.deps.deleteRepository.handle(input._id);
    await this.deps.commentsDeleteManyRepository.handle({ goal_id: goal._id });
    await this.deps.cheersDeleteManyRepository.handle({ goal_id: goal._id });

    // 3. Delete the associated thumbnail and progress media from storage if owned by S3/R2.
    const publicDomain = this.deps.storageService.getPublicDomain();
    if (isOwnedStorageUrl(goal.thumbnail_url, publicDomain)) {
      await this.deps.storageService.delete(goal.thumbnail_url.replace(publicDomain, ''));
    }

    if (goal.progress) {
      for (const element of goal.progress) {
        if (isOwnedStorageUrl(element.media_url, publicDomain)) {
          await this.deps.storageService.delete(element.media_url.replace(publicDomain, ''));
        }
        if (isOwnedStorageUrl(element.thumbnail_url, publicDomain)) {
          await this.deps.storageService.delete(element.thumbnail_url.replace(publicDomain, ''));
        }
      }
    }

    // 4. Return standardized success response.
    return this.success({
      deleted_count: response.deleted_count,
    });
  }
}
