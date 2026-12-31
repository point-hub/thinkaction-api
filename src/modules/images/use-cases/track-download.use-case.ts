import { BaseUseCase, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';

import {
  type IUnsplashService,
  type IUnsplashTrackDownloadOutput,
  UnsplashServiceError,
} from '../services/unsplash.service';

export interface IInput {
  photo_id: string
  download_location?: string
}

export interface IDeps {
  unsplashService: IUnsplashService
}

export type ISuccessData = IUnsplashTrackDownloadOutput

export class TrackDownloadUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(
    input: IInput,
  ): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    try {
      const result = await this.deps.unsplashService.trackDownload({
        photo_id: input.photo_id,
        download_location: input.download_location,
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
        message: 'Failed to track Unsplash download',
      });
    }
  }
}
