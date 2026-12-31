import { BaseUseCase, type IUseCaseOutputFailed, type IUseCaseOutputSuccess } from '@point-hub/papi';

import { type IAblyService } from '@/modules/ably/services/ably.service';
import type { IRetrieveRepository as IGoalRetrieveRepository } from '@/modules/goals/repositories/retrieve.repository';
import type { INotificationService, NotificationType } from '@/modules/notifications/services/notification.service';
import type { IUserEntity } from '@/modules/users/interface';
import type { IRetrieveByIdsRepository as IUserRetrieveByIdsRepository } from '@/modules/users/repositories/retrieve-by-ids.repository';

import { CommentEntity } from '../entity';
import type { IProgressSummary } from '../interface';
import type { ICreateRepository } from '../repositories/create.repository';
import type { IRetrieveRepository as ICommentRetrieveRepository } from '../repositories/retrieve.repository';

export interface ICommentMention {
  _id: string
  label: string
  link: string
}

export interface IInput {
  user: IUserEntity
  data: {
    goal_id: string
    comment: string
    parent_id?: string
    progress_id?: string | null
    mentions?: {
      _id: string
      label: string
      link?: string
    }[]
  }
}

export interface IDeps {
  createRepository: ICreateRepository
  commentRetrieveRepository?: ICommentRetrieveRepository
  goalRetrieveRepository: IGoalRetrieveRepository
  userRetrieveByIdsRepository: IUserRetrieveByIdsRepository
  notificationService: INotificationService
  ablyService: IAblyService
}

export interface ISuccessData {
  inserted_id: string
  goal_id: string
  parent_id: string | null
  progress_id: string | null
  mentions: ICommentMention[]
  progress: IProgressSummary | null
}

/**
 * Use case: Handle comment creation.
 *
 * Responsibilities:
 * 1. Retrieve the goal and validate it exists (plus optional parent_id and progress_id).
 * 2. Deduplicate and canonicalize mentioned users from the DB.
 * 3. Create a CommentEntity and persist it.
 * 4. Notify goal owner (unless self or already mentioned) and mentioned users (excluding self).
 * 5. Return success response with inserted comment ID, canonicalized mentions, and embedded progress.
 */
export class CreateUseCase extends BaseUseCase<IInput, IDeps, ISuccessData> {
  async handle(input: IInput): Promise<IUseCaseOutputSuccess<ISuccessData> | IUseCaseOutputFailed> {
    const actorId = input.user._id?.toString() ?? '';

    // 1. Retrieve the goal and ensure it exists.
    const goal = await this.deps.goalRetrieveRepository.handle(input.data.goal_id, actorId);
    if (!goal) {
      return this.fail({
        code: 404,
        message: 'Goal not found',
      });
    }

    // 1b. Validate optional parent_id belongs to the same goal.
    if (input.data.parent_id && this.deps.commentRetrieveRepository) {
      const parentComment = await this.deps.commentRetrieveRepository.handle(input.data.parent_id);
      if (!parentComment || !parentComment._id) {
        return this.fail({
          code: 404,
          message: 'Parent comment not found',
        });
      }
      if (parentComment.goal_id?.toString() !== input.data.goal_id) {
        return this.fail({
          code: 422,
          message: 'Parent comment does not belong to this goal',
        });
      }
    }

    // 1c. Validate optional progress_id exists in goal.progress[] and build embedded summary.
    let embeddedProgress: IProgressSummary | null = null;
    if (input.data.progress_id) {
      const matched = goal.progress?.find((item) => item._id === input.data.progress_id);
      if (!matched) {
        return this.fail({
          code: 404,
          message: 'Progress entry not found for this goal',
        });
      }

      embeddedProgress = {
        _id: matched._id,
        goal_id: input.data.goal_id,
        caption: matched.caption,
        ...(matched.media_url !== undefined ? { media_url: matched.media_url } : {}),
        ...(matched.thumbnail_url !== undefined ? { thumbnail_url: matched.thumbnail_url } : {}),
        created_at: matched.created_at,
      };
    }

    // 2. Deduplicate and canonicalize mentions from real DB user records.
    const normalizedMentions: ICommentMention[] = [];
    if (input.data.mentions && input.data.mentions.length > 0) {
      const uniqueIds = Array.from(new Set(input.data.mentions.map((m) => m._id.toString())));
      const users = await this.deps.userRetrieveByIdsRepository.handle(uniqueIds);
      const userMap = new Map(users.map((u) => [u._id.toString(), u]));

      for (const id of uniqueIds) {
        const user = userMap.get(id);
        if (!user || !user.username) continue;
        normalizedMentions.push({
          _id: user._id.toString(),
          label: user.username,
          link: `/@${user.username}`,
        });
      }
    }

    // 3. Create a CommentEntity and persist it.
    const commentEntity = new CommentEntity({
      goal_id: input.data.goal_id,
      comment: input.data.comment,
      created_by_id: actorId,
      ...(input.data.parent_id ? { parent_id: input.data.parent_id } : {}),
      ...(input.data.progress_id ? { progress_id: input.data.progress_id } : {}),
      ...(normalizedMentions.length > 0 ? { mentions: normalizedMentions } : {}),
    });

    const responseCreate = await this.deps.createRepository.handle(commentEntity.data);

    // 4. Prepare notifications without duplicates or self-mentions.
    const goalOwnerId = (goal.created_by_id ?? goal.created_by?._id ?? '').toString();
    const mentionedRecipientIds = new Set(
      normalizedMentions
        .map((m) => m._id)
        .filter((id) => id !== actorId),
    );

    const baseData = {
      type: 'comment' as NotificationType,
      actor_id: actorId,
      recipient_id: goalOwnerId,
      message: this.deps.notificationService.getTemplate('comment', {
        '[username]': input.user.username ?? '',
      }),
      is_read: false,
      thumbnail_url: goal.thumbnail_url,
      created_at: new Date(),
      entities: {
        goals: input.data.goal_id,
      },
    };

    // Send 'comment' notification only if goal owner is neither self nor already mentioned.
    if (goalOwnerId && goalOwnerId !== actorId && !mentionedRecipientIds.has(goalOwnerId)) {
      await this.deps.notificationService.handle({ data: baseData });
      this.deps.ablyService.publish(`notifications:${goalOwnerId}`, 'new', {
        ...baseData,
        actor: input.user,
      });
    }

    // Send 'mention' notification to each unique mentioned user (excluding self).
    const mentionMessage = this.deps.notificationService.getTemplate('mention', {
      '[username]': input.user.username ?? '',
    });

    for (const recipientId of mentionedRecipientIds) {
      const mentionData = {
        ...baseData,
        type: 'mention' as NotificationType,
        recipient_id: recipientId,
        message: mentionMessage,
      };

      await this.deps.notificationService.handle({ data: mentionData });
      this.deps.ablyService.publish(`notifications:${recipientId}`, 'new', {
        ...mentionData,
        actor: input.user,
      });
    }

    // 5. Return success response including canonicalized mentions and embedded progress.
    return this.success({
      inserted_id: responseCreate.inserted_id,
      goal_id: input.data.goal_id,
      parent_id: input.data.parent_id ?? null,
      progress_id: input.data.progress_id ?? null,
      mentions: normalizedMentions,
      progress: embeddedProgress,
    });
  }
}
