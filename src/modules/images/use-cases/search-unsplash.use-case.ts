import { BaseUseCase, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';

import {
  type IUnsplashSearchOutput,
  type IUnsplashService,
  UnsplashServiceError,
} from '../services/unsplash.service';

export interface IInput {
  query: string
  page: number
  per_page: number
}

export interface IDeps {
  unsplashService: IUnsplashService
}

export type ISuccessData = IUnsplashSearchOutput

export class SearchUnsplashUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(
    input: IInput,
  ): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    try {
      const result = await this.deps.unsplashService.searchPhotos({
        query: input.query.trim(),
        page: input.page,
        per_page: input.per_page,
      });

      return this.success(result);
    } catch (error) {
      if (error instanceof UnsplashServiceError) {
        return this.fail({
          code: error.code,
          message: error.message,
        });
      }
      return this.fail({
        code: 502,
        message: 'Failed to search Unsplash photos',
      });
    }
  }
}
