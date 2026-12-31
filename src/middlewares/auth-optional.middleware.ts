import type { IMiddleware, IMiddlewareInput } from '@point-hub/papi';

import { RetrieveRepository } from '@/modules/users/repositories/retrieve.repository';
import { TokenService } from '@/modules/users/utils/jwt';
import { sanitizeAuthUser } from '@/modules/users/utils/sanitize-user';

export const authOptionalMiddleware: IMiddleware = async (middlewareInput: IMiddlewareInput) => {
  const bearer = middlewareInput.req['headers']['authorization'];
  const signedCookie = middlewareInput.req['cookies']['thinkaction_access'];

  const token =
    bearer && bearer.startsWith('Bearer ')
      ? bearer.split(' ')[1]
      : signedCookie;

  if (!token) {
    return;
  }

  const decoded = TokenService.verifyToken(token);
  if (!decoded) {
    return;
  }

  const retrieveRepository = new RetrieveRepository(middlewareInput.dbConnection);
  const user = await retrieveRepository.handle((decoded as { sub: string }).sub);

  middlewareInput.req['user'] = sanitizeAuthUser(user);
};
