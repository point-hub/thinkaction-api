import { BaseUseCase, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';

import type { IUserEntity } from '@/modules/users/interface';

import type { IDeleteRepository } from '../repositories/delete.repository';
import type { IDeleteManyRepository } from '../repositories/delete-many.repository';
import type { IRetrieveRepository } from '../repositories/retrieve.repository';

export interface IInput {
  _id: string
  user: IUserEntity
}

export interface IDeps {
  retrieveRepository: IRetrieveRepository
  deleteRepository: IDeleteRepository
  deleteManyRepository: IDeleteManyRepository
}

export interface ISuccessData {
  deleted_count: number
  deleted_replies_count: number
}

/**
 * Use case: Delete comment (strict author-only) and its direct replies.
 *
 * Responsibilities:
 * 1. Fetch comment and return 404 if missing.
 * 2. Enforce strict author-only ownership (403 even for goal owner).
 * 3. Hard-delete the comment and cascade-delete direct replies in the transaction.
 * 4. Return deleted counts.
 */
export class DeleteUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(input: IInput): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    // 1. Fetch comment and ensure it exists.
    const comment = await this.deps.retrieveRepository.handle(input._id);
    if (!comment || !comment._id) {
      return this.fail({
        code: 404,
        message: 'Comment not found',
      });
    }

    // 2. Enforce strict author-only authorization (even goal owners cannot delete others' comments).
    if (!comment.created_by_id || comment.created_by_id.toString() !== input.user._id?.toString()) {
      return this.fail({
        code: 403,
        message: 'You are not allowed to delete this comment',
      });
    }

    // 3. Hard-delete comment and direct replies atomically within the session transaction.
    const response = await this.deps.deleteRepository.handle(input._id);
    const repliesResponse = await this.deps.deleteManyRepository.handle({ parent_id: input._id });

    // 4. Return standardized success response.
    return this.success({
      deleted_count: response.deleted_count,
      deleted_replies_count: repliesResponse.deleted_count,
    });
  }
}
