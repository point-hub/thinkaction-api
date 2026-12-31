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
    indexes: [],
    schema: {
      bsonType: 'object',
      required: [
        'specific',
        'measurable',
        'achievable',
        'relevant',
        'time',
        'thumbnail_url',
        'visibility',
        'status',
        'created_by_id',
        'created_at',
      ],
      properties: {
        specific: {
          bsonType: 'string',
          description: 'Details describing the specific objective of the goal.',
        },
        measurable: {
          bsonType: 'string',
          description: 'Information describing how progress can be measured.',
        },
        achievable: {
          bsonType: 'string',
          description: 'Details explaining how the goal is attainable.',
        },
        relevant: {
          bsonType: 'string',
          description: 'Rationale explaining why the goal is meaningful or relevant.',
        },
        time: {
          bsonType: 'date',
          description: 'The target date or deadline for achieving the goal.',
        },
        thumbnail_url: {
          bsonType: 'string',
          description: 'URL of the thumbnail image associated with the goal.',
        },
        thumbnail_source: {
          bsonType: 'object',
          required: ['source'],
          properties: {
            source: {
              bsonType: 'string',
              enum: ['unsplash', 'upload'],
              description: 'Origin of the goal thumbnail image.',
            },
            unsplash_photo_id: {
              bsonType: ['string', 'null'],
              description: 'Unsplash photo ID when source is unsplash.',
            },
            photographer_name: {
              bsonType: ['string', 'null'],
              description: 'Photographer display name for Unsplash attribution.',
            },
            photographer_url: {
              bsonType: ['string', 'null'],
              description: 'Photographer profile URL for Unsplash attribution.',
            },
          },
          additionalProperties: false,
        },
        visibility: {
          bsonType: 'string',
          enum: ['public', 'private', 'supporters'],
          description: 'Controls who can view the goal (public, private, or supporters only).',
        },
        status: {
          bsonType: 'string',
          enum: ['in-progress', 'achieved', 'archived'],
          description: 'The current status of the goal.',
        },
        progress: {
          bsonType: 'array',
          description: 'List of progress updates for this goal.',
          items: {
            bsonType: 'object',
            required: ['_id', 'goal_id', 'caption', 'created_at'],
            properties: {
              _id: {
                bsonType: 'string',
                pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
                description: 'Unique UUIDv7 identifier for the progress entry.',
              },
              goal_id: {
                bsonType: 'objectId',
                description: 'Reference to the parent goal ID.',
              },
              caption: {
                bsonType: 'string',
                description: 'Story or description related to the uploaded photo.',
              },
              media_url: {
                bsonType: 'string',
                description: 'URL of the uploaded media (image/video).',
              },
              thumbnail_url: {
                bsonType: 'string',
                description: 'URL of the thumbnail image for the media.',
              },
              created_at: {
                bsonType: 'date',
                description: 'Timestamp when this progress entry was created.',
              },
            },
            additionalProperties: false,
          },
        },
        created_by_id: {
          bsonType: 'objectId',
          description: 'The ID of the user who created the goal.',
        },
        created_at: {
          bsonType: 'date',
          description: 'Timestamp when the goal was created.',
        },
        updated_at: {
          bsonType: 'date',
          description: 'Timestamp when the goal was updated.',
        },
      },
    },
  },
];
