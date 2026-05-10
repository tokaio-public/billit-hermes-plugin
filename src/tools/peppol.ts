/**
 * Peppol Network Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { PeppolParticipant } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey } from '../utils';
import { config } from '../config';

/**
 * List Peppol registrations
 */
export const peppolListTool = createTool({
  name: 'peppol_list',
  description: 'List current Peppol network registrations',
  category: 'peppol',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({}),
  outputSchema: z.array(z.any()),
  handler: async () => {
    logger.debug('Listing Peppol registrations');

    const participants = await billitClient.get<PeppolParticipant[]>(
      '/v1/peppol/participants'
    );

    logger.info('Retrieved Peppol registrations', {
      count: participants?.length || 0,
    });
    return participants || [];
  },
});

/**
 * Register for Peppol
 */
export const peppolRegisterTool = createTool({
  name: 'peppol_register',
  description: 'Register company for Peppol e-invoice network',
  category: 'peppol',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: false,
  inputSchema: z.object({
    businessRegisterNumber: z.string().describe('Business register number/ID'),
    country: z.string().optional().default('BE'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { businessRegisterNumber, country } = input as any;

    const confirmationDetails = {
      'Country': country,
      'Business Register #': businessRegisterNumber,
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Peppol registration initiated', confirmationDetails);

    logger.info('Registering for Peppol', confirmationDetails);

    const result = await billitClient.post<PeppolParticipant>(
      '/v1/peppol/register',
      {
        BusinessRegisterNumber: businessRegisterNumber,
        Country: country,
      },
      {
        idempotencyKey: generateIdempotencyKey('peppol-register'),
      }
    );

    logger.audit('Peppol registration successful', { peppolId: result.PeppolID });
    return result;
  },
});

/**
 * Unregister from Peppol
 */
export const peppolUnregisterTool = createTool({
  name: 'peppol_unregister',
  description: 'Unregister from Peppol network',
  category: 'peppol',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: false,
  inputSchema: z.object({
    peppolId: z.string().describe('Peppol Identifier'),
  }),
  outputSchema: z.object({ success: z.boolean() }),
  handler: async (input: unknown) => {
    const { peppolId } = input as any;

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Peppol unregistration initiated', { peppolId });

    logger.info('Unregistering from Peppol', { peppolId });

    await billitClient.delete(`/v1/peppol/participants/${peppolId}`);

    logger.audit('Peppol unregistration successful');
    return { success: true };
  },
});

/**
 * Look up Peppol participant
 */
export const peppolLookupTool = createTool({
  name: 'peppol_lookup',
  description: 'Look up a company on the Peppol network',
  category: 'peppol',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    peppolId: z.string().describe('Peppol Identifier to lookup'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { peppolId } = input as any;

    logger.debug('Looking up Peppol participant', { peppolId });

    const participant = await billitClient.get<PeppolParticipant>(
      `/v1/peppol/lookup/${peppolId}`
    );

    logger.info('Retrieved Peppol participant', { peppolId });
    return participant;
  },
});

// Export all Peppol tools
export const peppolTools = [
  peppolListTool,
  peppolRegisterTool,
  peppolUnregisterTool,
  peppolLookupTool,
];
