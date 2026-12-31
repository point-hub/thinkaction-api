import { BaseUseCase, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';

import type { IDeleteRepository } from '../repositories/delete.repository';

export interface IInput {
  _id: string
  recipient_id: string
}

export interface IDeps {
  deleteRepository: IDeleteRepository
}

export interface ISuccessData {
  deleted_count: number
}

/**
 * Use case: Delete notification record owned by the authenticated recipient.
 *
 * Responsibilities:
 * 1. Validate authenticated recipient identifier.
 * 2. Delete the notification record scoped to `_id` and `recipient_id`.
 * 3. Return standardized success response.
 */
export class DeleteUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(input: IInput): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    const recipientId = input.recipient_id?.trim().toLowerCase();
    if (!recipientId) {
      return this.fail({ code: 401, message: 'Unauthorized' });
    }

    // 2. Delete the notification record scoped to `_id` and `recipient_id`.
    const response = await this.deps.deleteRepository.handle(input._id, recipientId);

    // 3. Return standardized success response.
    return this.success({
      deleted_count: response.deleted_count,
    });
  }
}
