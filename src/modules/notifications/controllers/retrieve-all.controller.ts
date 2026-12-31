import type { IController, IControllerInput } from '@point-hub/papi';

import { RetrieveAllRepository } from '../repositories/retrieve-all.repository';
import { RetrieveAllUseCase } from '../use-cases/retrieve-all.use-case';

export const retrieveAllController: IController = async (controllerInput: IControllerInput) => {
  let session;
  try {
    // Start database session for transaction
    session = controllerInput.dbConnection.startSession();
    session.startTransaction();

    // Initialize repositories and utilities
    const retrieveAllRepository = new RetrieveAllRepository(controllerInput.dbConnection);

    // Initialize use case with dependencies
    const retrieveAllUseCase = new RetrieveAllUseCase({ retrieveAllRepository });

    // Execute business logic
    const response = await retrieveAllUseCase.handle({
      query: controllerInput.req['query'],
      recipient_id: String(controllerInput.req['user']?._id ?? '').toLowerCase(),
    });

    // Handle failed response
    if (response.status === 'failed') {
      controllerInput.res.status(response.error.code);
      controllerInput.res.statusMessage = response.error.message;
      controllerInput.res.json(response.error);
      return;
    }

    // Commit transaction and send response
    await session.commitTransaction();
    controllerInput.res.status(200);
    controllerInput.res.json(response.data);
  } catch (error) {
    await session?.abortTransaction();
    throw error;
  } finally {
    await session?.endSession();
  }
};
