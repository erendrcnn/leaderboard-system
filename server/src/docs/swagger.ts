import { OpenAPIRegistry, OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import swaggerUi from 'swagger-ui-express';
import { Router } from 'express';
import { loginSchema, refreshSchema } from '../routes/schemas.js';

export const registry = new OpenAPIRegistry();

// Register Bearer Auth
registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

// Register Schemas
registry.register('Login', loginSchema);
registry.register('Refresh', refreshSchema);

registry.registerPath({
  method: 'post',
  path: '/auth/login',
  summary: 'Player Login',
  request: {
    body: {
      content: {
        'application/json': {
          schema: loginSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Login successful',
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/leaderboard',
  summary: 'Get Leaderboard',
  responses: {
    200: {
      description: 'Leaderboard list',
    },
  },
});

const generator = new OpenApiGeneratorV3(registry.definitions);

export const swaggerDocument = generator.generateDocument({
  openapi: '3.0.0',
  info: {
    version: '1.0.0',
    title: 'Leaderboard API',
    description: 'API documentation for the Leaderboard platform',
  },
});

export const docsRouter = Router();

docsRouter.use('/', swaggerUi.serve);
docsRouter.get('/', swaggerUi.setup(swaggerDocument));
