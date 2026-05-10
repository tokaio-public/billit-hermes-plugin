/**
 * Party Tools (Customers/Suppliers)
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { Party, PartyCreateInput } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey } from '../utils';

/**
 * List all parties (customers/suppliers)
 */
export const partiesListTool = createTool({
  name: 'parties_list',
  description: 'List all customers and suppliers in your Billit account',
  category: 'parties',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    partyType: z.enum(['Customer', 'Supplier']).optional(),
    skip: z.number().optional().default(0),
    take: z.number().optional().default(50),
  }),
  outputSchema: z.array(z.any()), // Party[]
  handler: async (input: unknown) => {
    const { partyType, skip, take } = input as any;

    logger.debug('Listing parties', { partyType, skip, take });

    const params: Record<string, unknown> = {};
    if (partyType) params.$filter = `PartyType eq '${partyType}'`;
    params.$skip = skip;
    params.$top = take;

    const parties = await billitClient.get<Party[]>('/v1/parties', { params });

    logger.info('Retrieved parties', { count: parties?.length || 0 });
    return parties || [];
  },
});

/**
 * Get a specific party
 */
export const partiesGetTool = createTool({
  name: 'parties_get',
  description: 'Get details of a specific customer or supplier',
  category: 'parties',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    partyId: AllSchemas.UUID.describe('Party/Company ID'),
  }),
  outputSchema: z.any(), // Party
  handler: async (input: unknown) => {
    const { partyId } = input as { partyId: string };

    logger.debug('Getting party', { partyId });

    const party = await billitClient.get<Party>(`/v1/parties/${partyId}`);

    logger.info('Retrieved party', { partyId });
    return party;
  },
});

/**
 * Create a new customer or supplier
 */
export const partiesCreateTool = createTool({
  name: 'parties_create',
  description: 'Create a new customer or supplier in your Billit account',
  category: 'parties',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: AllSchemas.PartyCreate,
  outputSchema: z.any(), // Party
  handler: async (input: unknown) => {
    const partyData = input as PartyCreateInput;

    logger.info('Creating party', {
      name: partyData.CommercialName,
      type: partyData.PartyType,
    });

    const party = await billitClient.post<Party>(
      '/v1/parties',
      partyData,
      {
        idempotencyKey: generateIdempotencyKey('party-create'),
      }
    );

    logger.info('Created party successfully', { partyId: party.PartyID });
    return party;
  },
});

/**
 * Update a party
 */
export const partiesUpdateTool = createTool({
  name: 'parties_update',
  description: 'Update customer or supplier information',
  category: 'parties',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    partyId: AllSchemas.UUID,
    data: AllSchemas.PartyUpdate,
  }),
  outputSchema: z.any(), // Party
  handler: async (input: unknown) => {
    const { partyId, data } = input as any;

    logger.info('Updating party', { partyId });

    const party = await billitClient.patch<Party>(
      `/v1/parties/${partyId}`,
      data,
      {
        idempotencyKey: generateIdempotencyKey('party-update'),
      }
    );

    logger.info('Updated party successfully', { partyId });
    return party;
  },
});

// Export all party tools
export const partyTools = [
  partiesListTool,
  partiesGetTool,
  partiesCreateTool,
  partiesUpdateTool,
];
