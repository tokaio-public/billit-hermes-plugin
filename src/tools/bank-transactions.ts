/**
 * Bank Transaction Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { BankTransaction } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey, formatMoney } from '../utils';
import { config } from '../config';

/**
 * List bank transactions
 */
export const bankTransactionsListTool = createTool({
  name: 'bank_transactions_list',
  description: 'List bank transactions (imports and created)',
  category: 'bank_transactions',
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

    logger.debug('Listing bank transactions', { skip, take });

    const params: Record<string, unknown> = {
      $skip: skip,
      $top: take,
    };

    const transactions = await billitClient.get<BankTransaction[]>(
      '/v1/banktransactions',
      { params }
    );

    logger.info('Retrieved bank transactions', { count: transactions?.length || 0 });
    return transactions || [];
  },
});

/**
 * Import bank transactions from file
 */
export const bankTransactionsImportFileTool = createTool({
  name: 'bank_transactions_import_file',
  description: 'Import bank transactions from a file (CSV, MT940, or OFX)',
  category: 'bank_transactions',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: true,
  inputSchema: z.object({
    fileContent: z.string().describe('File content (CSV, MT940, or OFX)'),
    fileFormat: z.enum(['CSV', 'MT940', 'OFX']).describe('Format of the file'),
    bankAccountId: AllSchemas.UUID.optional().describe('Target bank account ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { fileContent, fileFormat, bankAccountId } = input as any;

    const confirmationDetails = {
      'Format': fileFormat,
      'File Size': fileContent.length + ' bytes',
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Bank transaction import initiated', confirmationDetails);

    logger.info('Importing bank transactions', confirmationDetails);

    const result = await billitClient.post<any>(
      '/v1/banktransactions/import',
      {
        FileContent: fileContent,
        FileFormat: fileFormat,
        BankAccountID: bankAccountId,
      },
      {
        idempotencyKey: generateIdempotencyKey('bank-import'),
      }
    );

    logger.audit('Bank transactions imported successfully', {
      importedCount: result.TransactionCount,
    });
    return result;
  },
});

/**
 * Record a bank transaction manually
 */
export const bankTransactionsRecordTool = createTool({
  name: 'bank_transactions_record',
  description: 'Manually record a bank transaction',
  category: 'bank_transactions',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: true,
  inputSchema: z.object({
    amount: AllSchemas.DecimalString.describe('Transaction amount'),
    transactionDate: AllSchemas.ISODate.describe('Transaction date'),
    description: z.string().describe('Transaction description'),
    reference: z.string().optional().describe('Transaction reference'),
    bankAccountId: AllSchemas.UUID.optional().describe('Bank account ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { amount, transactionDate, description, reference, bankAccountId } = input as any;

    const confirmationDetails = {
      'Amount': formatMoney(amount) + ' EUR',
      'Date': transactionDate,
      'Description': description.substring(0, 50),
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Bank transaction record initiated', confirmationDetails);

    logger.info('Recording bank transaction', confirmationDetails);

    const result = await billitClient.post<BankTransaction>(
      '/v1/banktransactions',
      {
        Amount: amount,
        TransactionDate: transactionDate,
        Description: description,
        Reference: reference,
        BankAccountID: bankAccountId,
      },
      {
        idempotencyKey: generateIdempotencyKey('bank-transaction'),
      }
    );

    logger.audit('Bank transaction recorded successfully', {
      transactionId: result.ID,
    });
    return result;
  },
});

// Export all bank transaction tools
export const bankTransactionTools = [
  bankTransactionsListTool,
  bankTransactionsImportFileTool,
  bankTransactionsRecordTool,
];
