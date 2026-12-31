import { describe, expect, it, mock } from 'bun:test';

import type { IRetrieveOutput } from '../repositories/retrieve.repository';
import { DeleteUseCase } from './delete.use-case';

const AUTHOR_ID = '6710a0000000000000000001';
const OTHER_USER_ID = '6710a0000000000000000002';
const GOAL_OWNER_ID = '6710a0000000000000000003';

const comment: IRetrieveOutput = {
  _id: '6740d0000000000000000001',
  goal_id: '6720b0000000000000000002',
  parent_id: null,
  progress_id: null,
  progress: null,
  comment: 'Nice!',
  created_by_id: AUTHOR_ID,
  created_at: new Date(),
  updated_at: new Date(),
};

describe('comments DeleteUseCase', () => {
  it('returns 404 when comment is missing', async () => {
    const deleteHandle = mock(async () => ({ deleted_count: 1 }));
    const deleteManyHandle = mock(async () => ({ deleted_count: 0 }));
    const useCase = new DeleteUseCase({
      retrieveRepository: { handle: mock(async () => ({} as IRetrieveOutput)) },
      deleteRepository: { handle: deleteHandle },
      deleteManyRepository: { handle: deleteManyHandle },
    });

    const response = await useCase.handle({ _id: comment._id, user: { _id: AUTHOR_ID } });
    expect(response.status).toBe('failed');
    if (response.status === 'failed') expect(response.error.code).toBe(404);
    expect(deleteHandle).not.toHaveBeenCalled();
    expect(deleteManyHandle).not.toHaveBeenCalled();
  });

  it('returns 403 for non-author and even for goal owner', async () => {
    const deleteHandle = mock(async () => ({ deleted_count: 1 }));
    const deleteManyHandle = mock(async () => ({ deleted_count: 0 }));
    const useCase = new DeleteUseCase({
      retrieveRepository: { handle: mock(async () => comment) },
      deleteRepository: { handle: deleteHandle },
      deleteManyRepository: { handle: deleteManyHandle },
    });

    const nonAuthorResult = await useCase.handle({ _id: comment._id, user: { _id: OTHER_USER_ID } });
    expect(nonAuthorResult.status).toBe('failed');
    if (nonAuthorResult.status === 'failed') expect(nonAuthorResult.error.code).toBe(403);

    const goalOwnerResult = await useCase.handle({ _id: comment._id, user: { _id: GOAL_OWNER_ID } });
    expect(goalOwnerResult.status).toBe('failed');
    if (goalOwnerResult.status === 'failed') expect(goalOwnerResult.error.code).toBe(403);

    expect(deleteHandle).not.toHaveBeenCalled();
    expect(deleteManyHandle).not.toHaveBeenCalled();
  });

  it('allows author to delete comment and cascades direct replies', async () => {
    const deleteHandle = mock(async () => ({ deleted_count: 1 }));
    const deleteManyHandle = mock(async () => ({ deleted_count: 2 }));
    const useCase = new DeleteUseCase({
      retrieveRepository: { handle: mock(async () => comment) },
      deleteRepository: { handle: deleteHandle },
      deleteManyRepository: { handle: deleteManyHandle },
    });

    const response = await useCase.handle({ _id: comment._id, user: { _id: AUTHOR_ID } });
    expect(response.status).toBe('success');
    if (response.status === 'success') {
      expect(response.data).toEqual({ deleted_count: 1, deleted_replies_count: 2 });
    }
    expect(deleteHandle).toHaveBeenCalledWith(comment._id);
    expect(deleteManyHandle).toHaveBeenCalledWith({ parent_id: comment._id });
  });
});
