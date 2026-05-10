/**
 * Accounting Export Tools (GL Accounts, Journals, Feeds)
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { GLAccount } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey } from '../utils';
import { config } from '../config';

/**
 * List GL Accounts
 */
export const glAccountsListTool = createTool({
  name: 'gl_accounts_list',
  description: 'List general ledger accounts for accounting export',
  category: 'accounting_export',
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

    logger.debug('Listing GL accounts', { skip, take });

    const params: Record<string, unknown> = {
      $skip: skip,
      $top: take,
    };

    const accounts = await billitClient.get<GLAccount[]>('/v1/accounting/accounts', { params });

    logger.info('Retrieved GL accounts', { count: accounts?.length || 0 });
    return accounts || [];
  },
});

/**
 * Get GL Account details
 */
export const glAccountsGetTool = createTool({
  name: 'gl_accounts_get',
  description: 'Get details of a general ledger account',
  category: 'accounting_export',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    accountCode: z.string().describe('GL Account code'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { accountCode } = input as { accountCode: string };

    logger.debug('Getting GL account', { accountCode });

    const account = await billitClient.get<GLAccount>(
      `/v1/accounting/accounts/${accountCode}`
    );

    logger.info('Retrieved GL account', { accountCode });
    return account;
  },
});

/**
 * Export journal entries
 */
export const journalsExportTool = createTool({
  name: 'journals_export',
  description: 'Export journal entries for accounting system',
  category: 'accounting_export',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    fromDate: AllSchemas.ISODate.describe('Start date for export'),
    toDate: AllSchemas.ISODate.describe('End date for export'),
    format: z.enum(['CSV', 'JSON', 'XML']).optional().default('CSV'),
  }),
  outputSchema: z.object({
    format: z.string(),
    entryCount: z.number(),
  }),
  handler: async (input: unknown) => {
    const { fromDate, toDate, format } = input as any;

    logger.info('Exporting journal entries', { fromDate, toDate, format });

    const result = await billitClient.get<any>('/v1/accounting/journals/export', {
      params: {
        fromDate,
        toDate,
        format,
      },
    });

    logger.audit('Journal entries exported', {
      format,
      fromDate,
      toDate,
      entryCount: result.EntryCount,
    });
    return result;
  },
});

/**
 * Export accounting feed (transaction log)
 */
export const accountingFeedExportTool = createTool({
  name: 'accounting_feed_export',
  description: 'Export accounting transaction feed',
  category: 'accounting_export',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    feedType: z.enum(['Invoices', 'Payments', 'CreditNotes', 'All']).optional().default('All'),
    skip: z.number().optional().default(0),
    take: z.number().optional().default(100),
  }),
  outputSchema: z.array(z.any()),
  handler: async (input: unknown) => {
    const { feedType, skip, take } = input as any;

    logger.debug('Exporting accounting feed', { feedType, skip, take });

    const params: Record<string, unknown> = {
      type: feedType,
      $skip: skip,
      $top: take,
    };

    const feed = await billitClient.get<any[]>('/v1/accounting/feed', { params });

    logger.info('Retrieved accounting feed', { entryCount: feed?.length || 0 });
    return feed || [];
  },
});

/**
 * Create GL Account booking entry
 */
export const bookingEntriesTool = createTool({
  name: 'booking_entries_create',
  description: 'Create a general ledger booking entry',
  category: 'accounting_export',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: true,
  inputSchema: z.object({
    accountCode: z.string().describe('GL Account code'),
    amount: AllSchemas.DecimalString.describe('Booking amount'),
    description: z.string().describe('Booking description'),
    bookingDate: AllSchemas.ISODate.describe('Booking date'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { accountCode, amount, description, bookingDate } = input as any;

    const confirmationDetails = {
      'Account': accountCode,
      'Amount': amount,
      'Description': description.substring(0, 50),
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('GL Booking entry created', confirmationDetails);

    logger.info('Creating GL booking entry', confirmationDetails);

    const result = await billitClient.post<any>(
      '/v1/accounting/bookings',
      {
        AccountCode: accountCode,
        Amount: amount,
        Description: description,
        BookingDate: bookingDate,
      },
      {
        idempotencyKey: generateIdempotencyKey('booking-entry'),
      }
    );

    logger.audit('GL Booking entry created successfully', { bookingId: result.ID });
    return result;
  },
});

// Export all accounting export tools
export const accountingExportTools = [
  glAccountsListTool,
  glAccountsGetTool,
  journalsExportTool,
  accountingFeedExportTool,
  bookingEntriesTool,
];
