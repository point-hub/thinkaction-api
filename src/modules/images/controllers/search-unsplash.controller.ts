import type { IController, IControllerInput } from '@point-hub/papi';

import { schemaValidation } from '@/utils/validation';

import { searchUnsplashRules } from '../rules/search-unsplash.rules';
import { defaultUnsplashService } from '../services/unsplash.service';
import { SearchUnsplashUseCase } from '../use-cases/search-unsplash.use-case';

function parseIntegerQueryParam(value: unknown, fallback: number): number | unknown {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return value;
}

export const searchUnsplashController: IController = async (controllerInput: IControllerInput) => {
  const rawQuery = typeof controllerInput.req['query']['query'] === 'string'
    ? controllerInput.req['query']['query'].trim()
    : controllerInput.req['query']['query'];
  const page = parseIntegerQueryParam(controllerInput.req['query']['page'], 1);
  const perPage = parseIntegerQueryParam(controllerInput.req['query']['per_page'], 12);

  await schemaValidation(
    {
      query: rawQuery,
      page,
      per_page: perPage,
    },
    searchUnsplashRules,
  );

  const useCase = new SearchUnsplashUseCase({
    unsplashService: defaultUnsplashService,
  });

  const response = await useCase.handle({
    query: rawQuery as string,
    page: page as number,
    per_page: perPage as number,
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
