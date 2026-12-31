import type { IController, IControllerInput } from '@point-hub/papi';

import { schemaValidation } from '@/utils/validation';

import { trackDownloadRules } from '../rules/track-download.rules';
import { defaultUnsplashService } from '../services/unsplash.service';
import { TrackDownloadUseCase } from '../use-cases/track-download.use-case';

export const trackDownloadController: IController = async (controllerInput: IControllerInput) => {
  await schemaValidation(controllerInput.req['body'], trackDownloadRules);

  const useCase = new TrackDownloadUseCase({
    unsplashService: defaultUnsplashService,
  });

  const response = await useCase.handle({
    photo_id: controllerInput.req['body']['photo_id'],
    download_location: controllerInput.req['body']['download_location'],
  });

  if (response.status === 'failed') {
    controllerInput.res.status(response.error.code);
    controllerInput.res.statusMessage = response.error.message;
    controllerInput.res.json(response.error);
    return;
  }

  controllerInput.res.status(200);
  controllerInput.res.json(response.data);
};
