/**
 * Utility & Search Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { AllSchemas } from '../schemas';

/**
 * Search companies/parties
 */
export const searchCompaniesTool = createTool({
  name: 'search_companies',
  description: 'Search for companies by name or VAT number',
  category: 'utility',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    query: z.string().min(2).describe('Search term (name or VAT)'),
    country: z.string().optional().default('BE'),
  }),
  outputSchema: z.array(z.any()),
  handler: async (input: unknown) => {
    const { query, country } = input as any;

    logger.debug('Searching companies', { query, country });

    const results = await billitClient.get<any[]>('/v1/utility/search', {
      params: {
        q: query,
        country,
      },
    });

    logger.info('Company search results', { count: results?.length || 0 });
    return results || [];
  },
});

/**
 * Get VAT rates for country
 */
export const getVatRatesTool = createTool({
  name: 'get_vat_rates',
  description: 'Get applicable VAT rates for a country',
  category: 'utility',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    country: z.string().optional().default('BE'),
  }),
  outputSchema: z.array(
    z.object({
      rate: z.string(),
      description: z.string(),
    })
  ),
  handler: async (input: unknown) => {
    const { country } = input as any;

    logger.debug('Getting VAT rates', { country });

    const rates = await billitClient.get<any[]>('/v1/utility/vat-rates', {
      params: { country },
    });

    logger.info('Retrieved VAT rates', { country, count: rates?.length || 0 });
    return rates || [];
  },
});

/**
 * Get type codes/enumerations
 */
export const getTypeCodesTool = createTool({
  name: 'get_type_codes',
  description: 'Get available type codes and enumeration values',
  category: 'utility',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    codeType: z.enum([
      'OrderType',
      'PaymentMethod',
      'DocumentType',
      'PartyType',
      'AddressType',
    ]),
  }),
  outputSchema: z.array(
    z.object({
      code: z.string(),
      label: z.string(),
    })
  ),
  handler: async (input: unknown) => {
    const { codeType } = input as any;

    logger.debug('Getting type codes', { codeType });

    const codes = await billitClient.get<any[]>(`/v1/utility/codes/${codeType}`);

    logger.info('Retrieved type codes', { codeType, count: codes?.length || 0 });
    return codes || [];
  },
});

/**
 * Get translations for UI labels
 */
export const getTranslationsTool = createTool({
  name: 'get_translations',
  description: 'Get UI translations for labels and messages',
  category: 'utility',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    language: z.string().optional().default('en'),
  }),
  outputSchema: z.record(z.string()),
  handler: async (input: unknown) => {
    const { language } = input as any;

    logger.debug('Getting translations', { language });

    const translations = await billitClient.get<Record<string, string>>(
      `/v1/utility/translations/${language}`
    );

    logger.info('Retrieved translations', { language });
    return translations || {};
  },
});

// Export all utility tools
export const utilityTools = [
  searchCompaniesTool,
  getVatRatesTool,
  getTypeCodesTool,
  getTranslationsTool,
];
