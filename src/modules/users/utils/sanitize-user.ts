import type { IUserEntity } from '../interface';

export const SAFE_PUBLIC_USER_PROJECT = {
  _id: 1,
  name: 1,
  username: 1,
  profile: 1,
  avatar: 1,
} as const;

export interface IPublicUser {
  _id?: string
  name?: string
  username?: string
  profile?: {
    status?: string
    bio?: string
  }
  avatar?: {
    public_domain?: string
    public_path?: string
  }
}

export type ISanitizedAuthUser = Omit<
  IUserEntity,
  'password' | 'trimmed_email' | 'trimmed_username' | 'request_password' | 'fcm_tokens' | 'email_verification'
> & {
  email_verification?: Omit<NonNullable<IUserEntity['email_verification']>, 'code' | 'url'>
  email_verification_code?: never
};

export const toPublicUser = (user: IUserEntity): IPublicUser => ({
  _id: user._id,
  name: user.name,
  username: user.username,
  profile: user.profile,
  avatar: user.avatar,
});

export const sanitizeAuthUser = (
  user: IUserEntity & { email_verification_code?: unknown },
): ISanitizedAuthUser => {
  if (!user) {
    return user;
  }

  const safeUser = { ...user } as Record<string, unknown>;
  delete safeUser['password'];
  delete safeUser['trimmed_email'];
  delete safeUser['trimmed_username'];
  delete safeUser['request_password'];
  delete safeUser['fcm_tokens'];
  delete safeUser['email_verification_code'];

  if (safeUser['email_verification'] && typeof safeUser['email_verification'] === 'object') {
    const safeEmailVerification = { ...(safeUser['email_verification'] as Record<string, unknown>) };
    delete safeEmailVerification['code'];
    delete safeEmailVerification['url'];
    safeUser['email_verification'] = safeEmailVerification;
  }

  return safeUser as ISanitizedAuthUser;
};
