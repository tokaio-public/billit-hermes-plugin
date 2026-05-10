/**
 * Account Management Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { AllSchemas } from '../schemas';
import { SecurityError } from '../types/errors';

/**
 * Get account info
 */
export const accountGetInfoTool = createTool({
  name: 'account_get_info',
  description: 'Get current account and company information',
  category: 'account',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({}),
  outputSchema: z.any(),
  handler: async () => {
    logger.debug('Getting account information');

    const accountInfo = await billitClient.get<any>('/v1/account');

    logger.info('Retrieved account information', {
      company: accountInfo.CompanyName,
    });
    return accountInfo;
  },
});

/**
 * Get account settings
 */
export const accountGetSettingsTool = createTool({
  name: 'account_get_settings',
  description: 'Get account settings and preferences',
  category: 'account',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({}),
  outputSchema: z.any(),
  handler: async () => {
    logger.debug('Getting account settings');

    const settings = await billitClient.get<any>('/v1/account/settings');

    logger.info('Retrieved account settings');
    return settings;
  },
});

/**
 * Update account settings
 */
export const accountUpdateSettingsTool = createTool({
  name: 'account_update_settings',
  description: 'Update account settings',
  category: 'account',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    currency: AllSchemas.Currency.optional(),
    language: z.string().optional(),
    timezone: z.string().optional(),
    companyName: z.string().optional(),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const settings = input as any;

    logger.info('Updating account settings', {
      hasCompanyName: !!settings.companyName,
      hasCurrency: !!settings.currency,
    });

    const updated = await billitClient.patch<any>(
      '/v1/account/settings',
      settings
    );

    logger.info('Updated account settings successfully');
    return updated;
  },
});

// Export all account tools
export const accountTools = [
  accountGetInfoTool,
  accountGetSettingsTool,
  accountUpdateSettingsTool,
];
