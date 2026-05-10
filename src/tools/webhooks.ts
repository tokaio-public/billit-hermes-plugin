/**
 * Webhook Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { Webhook } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey } from '../utils';
import { SecurityError } from '../types/errors';

/**
 * List webhooks
 */
export const webhooksListTool = createTool({
  name: 'webhooks_list',
  description: 'List all configured webhooks',
  category: 'webhooks',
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

    logger.debug('Listing webhooks', { skip, take });

    const params: Record<string, unknown> = {
      $skip: skip,
      $top: take,
    };

    const webhooks = await billitClient.get<Webhook[]>('/v1/webhooks', { params });

    logger.info('Retrieved webhooks', { count: webhooks?.length || 0 });
    return webhooks || [];
  },
});

/**
 * Get webhook details
 */
export const webhooksGetTool = createTool({
  name: 'webhooks_get',
  description: 'Get details of a specific webhook',
  category: 'webhooks',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    webhookId: AllSchemas.UUID.describe('Webhook ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { webhookId } = input as { webhookId: string };

    logger.debug('Getting webhook', { webhookId });

    const webhook = await billitClient.get<Webhook>(`/v1/webhooks/${webhookId}`);

    logger.info('Retrieved webhook', { webhookId });
    return webhook;
  },
});

/**
 * Create a webhook
 */
export const webhooksCreateTool = createTool({
  name: 'webhooks_create',
  description: 'Create a new webhook for business events',
  category: 'webhooks',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: AllSchemas.WebhookCreate,
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const webhookData = input as any;

    logger.info('Creating webhook', {
      url: webhookData.Url,
      eventCount: webhookData.Events?.length || 0,
    });

    // Validate HTTPS URL
    if (!webhookData.Url.startsWith('https://')) {
      throw new SecurityError(
        'Webhook URL must use HTTPS (not HTTP)',
        'INSECURE_WEBHOOK_URL'
      );
    }

    const webhook = await billitClient.post<Webhook>(
      '/v1/webhooks',
      webhookData,
      {
        idempotencyKey: generateIdempotencyKey('webhook-create'),
      }
    );

    logger.info('Created webhook successfully', { webhookId: webhook.WebhookID });
    return webhook;
  },
});

/**
 * Update a webhook
 */
export const webhooksUpdateTool = createTool({
  name: 'webhooks_update',
  description: 'Update webhook configuration',
  category: 'webhooks',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    webhookId: AllSchemas.UUID,
    url: z.string().url().optional(),
    events: z.array(z.string()).optional(),
    status: z.enum(['Active', 'Inactive']).optional(),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { webhookId, url, events, status } = input as any;

    if (url && !url.startsWith('https://')) {
      throw new SecurityError(
        'Webhook URL must use HTTPS (not HTTP)',
        'INSECURE_WEBHOOK_URL'
      );
    }

    logger.info('Updating webhook', { webhookId });

    const updateData: Record<string, unknown> = {};
    if (url) updateData.Url = url;
    if (events) updateData.Events = events;
    if (status) updateData.Status = status;

    const webhook = await billitClient.patch<Webhook>(
      `/v1/webhooks/${webhookId}`,
      updateData,
      {
        idempotencyKey: generateIdempotencyKey('webhook-update'),
      }
    );

    logger.info('Updated webhook successfully', { webhookId });
    return webhook;
  },
});

/**
 * Delete a webhook
 */
export const webhooksDeleteTool = createTool({
  name: 'webhooks_delete',
  description: 'Delete a webhook (stops receiving events)',
  category: 'webhooks',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    webhookId: AllSchemas.UUID.describe('Webhook ID to delete'),
  }),
  outputSchema: z.object({ success: z.boolean() }),
  handler: async (input: unknown) => {
    const { webhookId } = input as any;

    logger.info('Deleting webhook', { webhookId });

    await billitClient.delete(`/v1/webhooks/${webhookId}`);

    logger.info('Webhook deleted successfully', { webhookId });
    return { success: true };
  },
});

// Export all webhook tools
export const webhookTools = [
  webhooksListTool,
  webhooksGetTool,
  webhooksCreateTool,
  webhooksUpdateTool,
  webhooksDeleteTool,
];
