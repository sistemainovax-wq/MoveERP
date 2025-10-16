import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { registry } from './routes';
import { apiSpec } from './apiSpec';

const router = express.Router();

// Gera a documentação OpenAPI
const openApiGenerator = new OpenApiGeneratorV31(registry.definitions, '3.1.0');
const generatedDoc = openApiGenerator.generateDocument(apiSpec);
const fullSpec = {
  ...apiSpec,
  ...generatedDoc
};

// Serve a interface Swagger UI
router.use('/', swaggerUi.serve);
router.get('/', swaggerUi.setup(fullSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Assist Move API Docs'
}));

export { router as docsRouter };
