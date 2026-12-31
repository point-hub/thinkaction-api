import type { IController, IControllerInput } from '@point-hub/papi';

import type { IUserEntity } from '@/modules/users/interface';
import { schemaValidation } from '@/utils/validation';

import { CreateRepository } from '../repositories/create.repository';
import { createRules } from '../rules/create.rules';
import { CreateUseCase } from '../use-cases/create.use-case';

export const createController: IController = async (controllerInput: IControllerInput) => {
  let session;
  try {
    // Start database session for transaction
    session = controllerInput.dbConnection.startSession();
    session.startTransaction();

    // Validate request body against schema
    await schemaValidation(controllerInput.req['body'], createRules);

    // Initialize repositories and utilities
    const createRepository = new CreateRepository(controllerInput.dbConnection, { session });

    // Initialize use case with dependencies
    const createUseCase = new CreateUseCase({
      createRepository,
    });

    // Execute business logic
    const response = await createUseCase.handle({
      user: controllerInput.req['user'] as IUserEntity,
      data: controllerInput.req['body'],
    });

    // Handle failed response
    if (response.status === 'failed') {
      await session.abortTransaction();
      controllerInput.res.status(response.error.code);
      controllerInput.res.statusMessage = response.error.message;
      controllerInput.res.json(response.error);
      return;
    }

    // Commit transaction and send response
    await session.commitTransaction();
    controllerInput.res.status(201);
    controllerInput.res.json(response.data);
  } catch (error) {
    await session?.abortTransaction();
    throw error;
  } finally {
    await session?.endSession();
  }
};
