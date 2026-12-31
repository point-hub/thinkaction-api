import { BaseUseCase, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';

import type { IRetrieveOutput, IRetrieveRepository } from '../repositories/retrieve.repository';

export interface IInput {
  _id: string
  user_id?: string
}

export interface IDeps {
  retrieveRepository: IRetrieveRepository
}

export type ISuccessData = IRetrieveOutput

/**
 * Use case: Retrieve a single goal's details.
 *
 * Responsibilities:
 * 1. Retrieve goal data from the repository using the provided unique identifier (`_id`).
 * 2. Return 404 if missing, otherwise return the goal's full details.
 */
export class RetrieveUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(input: IInput): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    // 1. Retrieve goal data from the repository using the provided unique identifier.
    const response = await this.deps.retrieveRepository.handle(input._id, input.user_id);
    if (!response) {
      return this.fail({
        code: 404,
        message: 'Goal not found',
      });
    }

    // 2. Return a standardized success response containing the goal's full details.
    return this.success(response);
  }
}
