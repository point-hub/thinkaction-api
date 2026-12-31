import { BaseUseCase, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';

import s3Config from '@/config/s3';
import type { IUserEntity } from '@/modules/users/interface';

import { GoalEntity } from '../entity';
import type { IGoalThumbnailSource } from '../interface';
import type { ICreateRepository } from '../repositories/create.repository';

export interface IInput {
  user: IUserEntity
  data: {
    specific: string
    measurable: string
    achievable: string
    relevant: string
    time: Date
    thumbnail_url: string
    thumbnail_source?: IGoalThumbnailSource
    visibility: 'public' | 'private' | 'supporters'
  }
}

export interface IDeps {
  createRepository: ICreateRepository
  s3PublicDomain?: string
}

export interface ISuccessData {
  inserted_id: string
}

function getValidS3PublicDomain(override?: string): string {
  const domain = (override ?? s3Config.publicDomain ?? '').trim();
  if (!domain || domain === 'undefined') {
    return '';
  }
  return domain;
}

function isAllowedThumbnailUrl(rawUrl: string, source: 'unsplash' | 'upload' | undefined, s3PublicDomain: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return false;
  }

  const matchesS3 = Boolean(s3PublicDomain && rawUrl.startsWith(s3PublicDomain));
  if (source === 'unsplash') {
    return (parsed.protocol === 'https:' && parsed.hostname === 'images.unsplash.com') || matchesS3;
  }

  return parsed.protocol === 'https:' || matchesS3;
}

function isValidUnsplashProfileUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:'
      && parsed.hostname === 'unsplash.com'
      && parsed.username === ''
      && parsed.password === ''
      && parsed.port === '';
  } catch {
    return false;
  }
}

/**
 * Use case: Handle goal creation.
 *
 * Responsibilities:
 * 1. Validate thumbnail URL and optional Unsplash attribution metadata.
 * 2. Create a GoalEntity and apply necessary transformations.
 * 3. Persist the goal data into the repository.
 * 4. Return success response with the inserted ID.
 */
export class CreateUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(
    input: IInput,
  ): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    const s3PublicDomain = getValidS3PublicDomain(this.deps.s3PublicDomain);
    const source = input.data.thumbnail_source?.source;

    if (!isAllowedThumbnailUrl(input.data.thumbnail_url, source, s3PublicDomain)) {
      return this.fail({
        code: 422,
        message: 'Invalid thumbnail_url',
        errors: {
          thumbnail_url: ['The thumbnail_url must be a valid https URL (or https://images.unsplash.com/... for Unsplash photos).'],
        },
      });
    }

    let normalizedThumbnailSource: IGoalThumbnailSource | undefined;
    if (input.data.thumbnail_source) {
      if (input.data.thumbnail_source.source === 'unsplash') {
        const photoId = input.data.thumbnail_source.unsplash_photo_id?.trim();
        const photographerName = input.data.thumbnail_source.photographer_name?.trim();
        const photographerUrl = input.data.thumbnail_source.photographer_url?.trim();

        if (!photoId || !photographerName || !photographerUrl || !isValidUnsplashProfileUrl(photographerUrl)) {
          return this.fail({
            code: 422,
            message: 'Invalid Unsplash attribution metadata',
            errors: {
              thumbnail_source: ['Unsplash goals require unsplash_photo_id, photographer_name, and a valid https://unsplash.com/ photographer_url.'],
            },
          });
        }

        normalizedThumbnailSource = {
          source: 'unsplash',
          unsplash_photo_id: photoId,
          photographer_name: photographerName,
          photographer_url: photographerUrl,
        };
      } else {
        normalizedThumbnailSource = {
          source: 'upload',
          unsplash_photo_id: null,
          photographer_name: null,
          photographer_url: null,
        };
      }
    }

    // 2. Create a GoalEntity and apply necessary transformations.
    const goalEntity = new GoalEntity({
      specific: input.data.specific,
      measurable: input.data.measurable,
      achievable: input.data.achievable,
      relevant: input.data.relevant,
      time: new Date(input.data.time),
      thumbnail_url: input.data.thumbnail_url,
      ...(normalizedThumbnailSource ? { thumbnail_source: normalizedThumbnailSource } : {}),
      visibility: input.data.visibility,
      status: 'in-progress',
      created_by_id: input.user._id,
    });

    // 3. Persist the goal data into the repository.
    const responseCreate = await this.deps.createRepository.handle(goalEntity.data);

    // 4. Return success response with the inserted ID.
    return this.success({
      inserted_id: responseCreate.inserted_id,
    });
  }
}
