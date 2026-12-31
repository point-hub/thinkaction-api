import { type IController, type IControllerInput } from '@point-hub/papi';

import type { IUserEntity } from '../interface';
import { sanitizeAuthUser } from '../utils/sanitize-user';

export const meController: IController = async (controllerInput: IControllerInput) => {
  controllerInput.res.status(200);
  controllerInput.res.json(sanitizeAuthUser(controllerInput.req['user'] as IUserEntity));
};
