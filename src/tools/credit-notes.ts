/**
 * Credit Note Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { Order } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey, formatMoney } from '../utils';
import { SecurityError } from '../types/errors';
import { config } from '../config';

/**
 * List credit notes
 */
export const creditNotesListTool = createTool({
  name: 'creditnotes_list',
  description: 'List all credit notes (credit memos)',
  category: 'creditnotes',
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

    logger.debug('Listing credit notes', { skip, take });

    const params: Record<string, unknown> = {
      $filter: "OrderType eq 'CreditNote'",
      $skip: skip,
      $top: take,
    };

    const creditNotes = await billitClient.get<Order[]>('/v1/orders', { params });

    logger.info('Retrieved credit notes', { count: creditNotes?.length || 0 });
    return creditNotes || [];
  },
});

/**
 * Get a specific credit note
 */
export const creditNotesGetTool = createTool({
  name: 'creditnotes_get',
  description: 'Get details of a specific credit note',
  category: 'creditnotes',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    creditNoteId: AllSchemas.UUID.describe('Credit note ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { creditNoteId } = input as { creditNoteId: string };

    logger.debug('Getting credit note', { creditNoteId });

    const creditNote = await billitClient.get<Order>(`/v1/orders/${creditNoteId}`);

    logger.info('Retrieved credit note', { creditNoteId });
    return creditNote;
  },
});

/**
 * Create a credit note
 */
export const creditNotesCreateTool = createTool({
  name: 'creditnotes_create',
  description: 'Create a new credit note referencing an invoice',
  category: 'creditnotes',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    referencedInvoiceId: AllSchemas.UUID.describe('Invoice ID being credited'),
    creditNoteNumber: z.string().describe('Credit note number'),
    lines: z.array(AllSchemas.OrderLine),
    notes: z.string().optional(),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { referencedInvoiceId, creditNoteNumber, lines, notes } = input as any;

    logger.info('Creating credit note', {
      number: creditNoteNumber,
      referencedInvoice: referencedInvoiceId,
      lineCount: lines.length,
    });

    // Get referenced invoice for context
    const invoice = await billitClient.get<Order>(`/v1/orders/${referencedInvoiceId}`);

    const creditNoteData = {
      OrderNumber: creditNoteNumber,
      OrderType: 'CreditNote',
      ReferencedOrderID: referencedInvoiceId,
      Supplier: invoice.Supplier,
      Customer: invoice.Customer,
      Currency: invoice.Currency,
      Lines: lines,
      Notes: notes,
    };

    const creditNote = await billitClient.post<Order>(
      '/v1/orders',
      creditNoteData,
      {
        idempotencyKey: generateIdempotencyKey('creditnote-create'),
      }
    );

    logger.info('Created credit note successfully', { creditNoteId: creditNote.OrderID });
    return creditNote;
  },
});

/**
 * Send credit note - REQUIRES CONFIRMATION
 */
export const creditNotesSendTool = createTool({
  name: 'creditnotes_send',
  description: 'Send a credit note to the customer (creates binding financial record)',
  category: 'creditnotes',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: true,
  inputSchema: z.object({
    creditNoteId: AllSchemas.UUID.describe('Credit note ID to send'),
    sendMethod: z.enum(['Peppol', 'Email', 'Both']).optional().default('Both'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { creditNoteId, sendMethod } = input as any;

    // Get credit note details for confirmation
    const creditNote = await billitClient.get<Order>(`/v1/orders/${creditNoteId}`);

    const confirmationDetails = {
      'Credit Note #': creditNote.OrderNumber,
      'Customer': creditNote.Customer.CommercialName,
      'Amount': formatMoney(creditNote.Total) + ' ' + creditNote.Currency,
      'Send Method': sendMethod,
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Credit note send initiated', {
      creditNoteId,
      ...confirmationDetails,
    });

    logger.info('Sending credit note', confirmationDetails);

    const result = await billitClient.post(
      `/v1/orders/commands/send`,
      {
        orderID: creditNoteId,
        sendMethod,
      },
      {
        idempotencyKey: generateIdempotencyKey('creditnote-send'),
      }
    );

    logger.audit('Credit note sent successfully', { creditNoteId });
    return result;
  },
});

// Export all credit note tools
export const creditNoteTools = [
  creditNotesListTool,
  creditNotesGetTool,
  creditNotesCreateTool,
  creditNotesSendTool,
];
