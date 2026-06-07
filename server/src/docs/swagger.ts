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

const FAVICON_B64 =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIj4gIDxkZWZzPiAgICA8bGluZWFyR3JhZGllbnQgaWQ9ImdyYWQiIHgxPSIwJSIgeTE9IjAlIiB4Mj0iMTAwJSIgeTI9IjEwMCUiPiAgICAgIDxzdG9wIG9mZnNldD0iMCUiIHN0eWxlPSJzdG9wLWNvbG9yOiM5ZDRlZGQ7c3RvcC1vcGFjaXR5OjEiIC8+ICAgICAgPHN0b3Agb2Zmc2V0PSIxMDAlIiBzdHlsZT0ic3RvcC1jb2xvcjojZmY5ZTAwO3N0b3Atb3BhY2l0eToxIiAvPiAgICA8L2xpbmVhckdyYWRpZW50PiAgICA8ZmlsdGVyIGlkPSJnbG93IiB4PSItMjAlIiB5PSItMjAlIiB3aWR0aD0iMTQwJSIgaGVpZ2h0PSIxNDAlIj4gICAgICA8ZmVHYXVzc2lhbkJsdXIgc3RkRGV2aWF0aW9uPSIzIiByZXN1bHQ9ImJsdXIiIC8+ICAgICAgPGZlQ29tcG9zaXRlIGluPSJTb3VyY2VHcmFwaGljIiBpbjI9ImJsdXIiIG9wZXJhdG9yPSJvdmVyIiAvPiAgICA8L2ZpbHRlcj4gIDwvZGVmcz4gIDxwYXRoIGQ9Ik01MCAxMCBMOTAgMzUgTDUwIDkwIEwxMCAzNSBaIiBmaWxsPSJ1cmwoI2dyYWQpIiBmaWx0ZXI9InVybCgjZ2xvdykiLz4gIDxwYXRoIGQ9Ik01MCAyMCBMODAgMzggTDUwIDgwIEwyMCAzOCBaIiBmaWxsPSJyZ2JhKDI1NSwyNTUsMjU1LDAuMikiLz4gIDxwYXRoIGQ9Ik01MCAzMCBMNzAgNDEgTDUwIDcwIEwzMCA0MSBaIiBmaWxsPSJyZ2JhKDI1NSwyNTUsMjU1LDAuNCkiLz4gIDxjaXJjbGUgY3g9IjUwIiBjeT0iNTAiIHI9IjgiIGZpbGw9IiNmZmYiIGZpbHRlcj0idXJsKCNnbG93KSIvPjwvc3ZnPg==';

docsRouter.use('/', swaggerUi.serve);
docsRouter.get(
  '/',
  swaggerUi.setup(swaggerDocument, {
    customSiteTitle: 'Leaderboard API Docs',
    customfavIcon: FAVICON_B64,
  }),
);
