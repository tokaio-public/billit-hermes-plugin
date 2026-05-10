/**
 * Product Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { Product } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey } from '../utils';

/**
 * List products
 */
export const productsListTool = createTool({
  name: 'products_list',
  description: 'List all products in your catalog',
  category: 'products',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    skip: z.number().optional().default(0),
    take: z.number().optional().default(50),
  }),
  outputSchema: z.array(z.any()),
  handler: async (input: unknown) => {
    const { skip, take } = input as any;

    logger.debug('Listing products', { skip, take });

    const params: Record<string, unknown> = {
      $skip: skip,
      $top: take,
    };

    const products = await billitClient.get<Product[]>('/v1/products', { params });

    logger.info('Retrieved products', { count: products?.length || 0 });
    return products || [];
  },
});

/**
 * Get a specific product
 */
export const productsGetTool = createTool({
  name: 'products_get',
  description: 'Get details of a specific product',
  category: 'products',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    productId: AllSchemas.UUID.describe('Product ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { productId } = input as { productId: string };

    logger.debug('Getting product', { productId });

    const product = await billitClient.get<Product>(`/v1/products/${productId}`);

    logger.info('Retrieved product', { productId });
    return product;
  },
});

/**
 * Create a product
 */
export const productsCreateTool = createTool({
  name: 'products_create',
  description: 'Create a new product in your catalog',
  category: 'products',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    code: z.string().describe('Product code/SKU'),
    description: z.string().describe('Product name/description'),
    unitPrice: AllSchemas.DecimalString.describe('Unit price'),
    vatPercentage: AllSchemas.VATRate.optional(),
    unit: z.string().optional().describe('Unit of measure (e.g., pcs, kg)'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { code, description, unitPrice, vatPercentage, unit } = input as any;

    logger.info('Creating product', {
      code,
      description,
      unitPrice,
    });

    const productData = {
      Code: code,
      Description: description,
      UnitPrice: unitPrice,
      VATPercentage: vatPercentage || '21',
      Unit: unit,
    };

    const product = await billitClient.post<Product>(
      '/v1/products',
      productData,
      {
        idempotencyKey: generateIdempotencyKey('product-create'),
      }
    );

    logger.info('Created product successfully', { productId: product.ProductID });
    return product;
  },
});

// Export all product tools
export const productTools = [
  productsListTool,
  productsGetTool,
  productsCreateTool,
];
