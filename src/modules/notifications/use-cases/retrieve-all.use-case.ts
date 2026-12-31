import { BaseUseCase, type IQuery, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';

import type { IRetrieveOutput } from '../repositories/retrieve.repository';
import type { IRetrieveAllRepository } from '../repositories/retrieve-all.repository';

export interface IInput {
  query: IQuery
  recipient_id: string
}

export interface IDeps {
  retrieveAllRepository: IRetrieveAllRepository
}

export interface ISuccessData {
  data: IRetrieveOutput[]
  pagination: {
    page: number
    page_count: number
    page_size: number
    total_document: number
  }
}

/**
 * Use case: Retrieve a paginated list of all notifications.
 *
 * Responsibilities:
 * 1. Validate authenticated recipient identifier.
 * 2. Retrieve notification data and pagination information scoped to recipient_id.
 * 3. Return a standardized success response containing the notification list and pagination details.
 */
export class RetrieveAllUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(input: IInput): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    const recipientId = input.recipient_id?.trim().toLowerCase();
    if (!recipientId) {
      return this.fail({ code: 401, message: 'Unauthorized' });
    }

    // 2. Retrieve notification data and pagination information scoped to recipient_id.
    const response = await this.deps.retrieveAllRepository.handle(input.query, recipientId);
    // 3. Return a standardized success response containing the notification list and pagination details.
    return this.success({
      data: response.data,
      pagination: response.pagination,
    });
  }
}
