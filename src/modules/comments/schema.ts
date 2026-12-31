/**
 * MongoDB Schema
 *
 * https://www.mongodb.com/docs/current/core/schema-validation/update-schema-validation/
 * https://www.mongodb.com/docs/drivers/node/current/fundamentals/indexes/
 * https://www.mongodb.com/developer/products/mongodb/mongodb-schema-design-best-practices/
 */

import type { ISchema } from '@point-hub/papi';

import { collectionName } from './entity';

export const schema: ISchema[] = [
  {
    collection: collectionName,
    unique: [],
    uniqueIfExists: [],
    indexes: [
      {
        spec: ['goal_id', 'created_at'],
        options: {},
      },
      {
        spec: ['goal_id', 'progress_id'],
        options: {
          partialFilterExpression: {
            progress_id: { $type: 'string' },
          },
        },
      },
    ],
    schema: {
      bsonType: 'object',
      required: ['goal_id', 'comment', 'created_by_id', 'created_at'],
      properties: {
        goal_id: {
          bsonType: 'objectId',
          description: 'The ID of the goal this comment belongs to.',
        },
        parent_id: {
          bsonType: 'objectId',
          description: 'The ID of the parent comment when this is a reply.',
        },
        progress_id: {
          bsonType: ['string', 'null'],
          pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
          description: 'Optional UUIDv7 referencing parent goal.progress[]._id.',
        },
        comment: {
          bsonType: 'string',
          description: 'The content of the comment.',
        },
        mentions: {
          bsonType: 'array',
          description: 'List of users mentioned in this comment.',
          items: {
            bsonType: 'object',
            required: ['_id', 'label'],
            properties: {
              _id: {
                bsonType: 'objectId',
                description: 'User ID of the mentioned user.',
              },
              label: {
                bsonType: 'string',
                description: 'Mention display label (username without leading @).',
              },
              link: {
                bsonType: 'string',
                description: 'Optional profile link for the mentioned user.',
              },
            },
            additionalProperties: false,
          },
        },
        created_by_id: {
          bsonType: 'objectId',
          description: 'The ID of the user who wrote the comment.',
        },
        created_at: {
          bsonType: 'date',
          description: 'Timestamp when the comment was created.',
        },
        updated_at: {
          bsonType: 'date',
          description: 'Timestamp when the comment was updated.',
        },
      },
    },
  },
];
