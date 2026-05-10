/**
 * Invoice Tools (Sales Invoices)
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool, createConfirmationPrompt } from './registry';
import { Order, OrderCreateInput } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey, formatMoney, isReadOnlyMode } from '../utils';
import { SecurityError, ConfirmationRequiredError } from '../types/errors';
import { config } from '../config';

/**
 * List sales invoices
 */
export const invoicesListTool = createTool({
  name: 'invoices_list',
  description: 'List all sales invoices (sent and draft)',
  category: 'invoices',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    status: z.enum(['Draft', 'Sent', 'Paid', 'Cancelled']).optional(),
    skip: z.number().optional().default(0),
    take: z.number().optional().default(50),
  }),
  outputSchema: z.array(z.any()),
  handler: async (input: unknown) => {
    const { status, skip, take } = input as any;

    logger.debug('Listing invoices', { status, skip, take });

    const params: Record<string, unknown> = {};
    if (status) params.$filter = `Status eq '${status}'`;
    params.$skip = skip;
    params.$top = take;

    const invoices = await billitClient.get<Order[]>('/v1/orders', { params });

    logger.info('Retrieved invoices', { count: invoices?.length || 0 });
    return invoices || [];
  },
});

/**
 * Get a specific invoice
 */
export const invoicesGetTool = createTool({
  name: 'invoices_get',
  description: 'Get details of a specific sales invoice',
  category: 'invoices',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    invoiceId: AllSchemas.UUID.describe('Invoice ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { invoiceId } = input as { invoiceId: string };

    logger.debug('Getting invoice', { invoiceId });

    const invoice = await billitClient.get<Order>(`/v1/orders/${invoiceId}`);

    logger.info('Retrieved invoice', { invoiceId });
    return invoice;
  },
});

/**
 * Create a draft invoice
 */
export const invoicesCreateTool = createTool({
  name: 'invoices_create',
  description: 'Create a new draft sales invoice',
  category: 'invoices',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: AllSchemas.OrderCreate,
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const invoiceData = input as OrderCreateInput;

    logger.info('Creating invoice', {
      number: invoiceData.OrderNumber,
      customer: invoiceData.Customer,
      amount: invoiceData.Subtotal,
      currency: invoiceData.Currency,
    });

    // Validate invoice amount against safety limits
    const maxAmount = config.getMaxInvoiceAmount();
    if (parseFloat(invoiceData.Subtotal) > parseFloat(maxAmount)) {
      throw new SecurityError(
        `Invoice amount exceeds maximum allowed: ${invoiceData.Subtotal} > ${maxAmount}`,
        'AMOUNT_EXCEEDS_LIMIT'
      );
    }

    const invoice = await billitClient.post<Order>(
      '/v1/orders',
      invoiceData,
      {
        idempotencyKey: generateIdempotencyKey('invoice-create'),
      }
    );

    logger.info('Created invoice successfully', { invoiceId: invoice.OrderID });
    return invoice;
  },
});

/**
 * Update a draft invoice
 */
export const invoicesUpdateTool = createTool({
  name: 'invoices_update',
  description: 'Update a draft sales invoice',
  category: 'invoices',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    invoiceId: AllSchemas.UUID,
    data: z.any(), // Partial invoice data
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { invoiceId, data } = input as any;

    logger.info('Updating invoice', { invoiceId });

    const invoice = await billitClient.patch<Order>(
      `/v1/orders/${invoiceId}`,
      data,
      {
        idempotencyKey: generateIdempotencyKey('invoice-update'),
      }
    );

    logger.info('Updated invoice successfully', { invoiceId });
    return invoice;
  },
});

/**
 * Send invoice - REQUIRES CONFIRMATION
 */
export const invoicesSendTool = createTool({
  name: 'invoices_send',
  description: 'Send a sales invoice to the customer (creates binding financial record)',
  category: 'invoices',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: true,
  inputSchema: z.object({
    invoiceId: AllSchemas.UUID.describe('Invoice ID to send'),
    sendMethod: z.enum(['Peppol', 'Email', 'Both']).optional().default('Both'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { invoiceId, sendMethod } = input as any;

    // Get invoice details for confirmation
    const invoice = await billitClient.get<Order>(`/v1/orders/${invoiceId}`);

    const confirmationDetails = {
      'Invoice #': invoice.OrderNumber,
      'Customer': invoice.Customer.CommercialName,
      'Amount': formatMoney(invoice.Total) + ' ' + invoice.Currency,
      'Due Date': invoice.DueDate,
      'Send Method': sendMethod,
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    // Log audit trail for compliance
    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Invoice send initiated', {
      invoiceId,
      ...confirmationDetails,
    });

    logger.info('Sending invoice', confirmationDetails);

    const result = await billitClient.post(
      `/v1/orders/commands/send`,
      {
        orderID: invoiceId,
        sendMethod,
      },
      {
        idempotencyKey: generateIdempotencyKey('invoice-send'),
      }
    );

    logger.audit('Invoice sent successfully', { invoiceId });
    return result;
  },
});

/**
 * Delete invoice - REQUIRES CONFIRMATION
 */
export const invoicesDeleteTool = createTool({
  name: 'invoices_delete',
  description: 'Delete a draft sales invoice (cannot be undone)',
  category: 'invoices',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: false,
  inputSchema: z.object({
    invoiceId: AllSchemas.UUID.describe('Invoice ID to delete'),
  }),
  outputSchema: z.object({ success: z.boolean() }),
  handler: async (input: unknown) => {
    const { invoiceId } = input as any;

    // Get invoice to verify it's draft
    const invoice = await billitClient.get<Order>(`/v1/orders/${invoiceId}`);

    if (invoice.Status !== 'Draft') {
      throw new SecurityError(
        `Cannot delete ${invoice.Status} invoice. Only draft invoices can be deleted.`,
        'INVOICE_NOT_DRAFT'
      );
    }

    logger.audit('Invoice deletion initiated', {
      invoiceId,
      number: invoice.OrderNumber,
    });

    await billitClient.delete(`/v1/orders/${invoiceId}`);

    logger.audit('Invoice deleted successfully', { invoiceId });
    return { success: true };
  },
});

/**
 * Get next invoice number
 */
export const invoicesGetInvoiceNumberTool = createTool({
  name: 'invoices_get_invoice_number',
  description: 'Get the next available invoice number',
  category: 'invoices',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({}),
  outputSchema: z.object({ nextNumber: z.number() }),
  handler: async () => {
    logger.debug('Getting next invoice number');

    const sequences = await billitClient.post<any>('/v1/account/sequences', {});

    logger.info('Retrieved next invoice number', { nextNumber: sequences.NextNumber });
    return { nextNumber: sequences.NextNumber };
  },
});

// Export all invoice tools
export const invoiceTools = [
  invoicesListTool,
  invoicesGetTool,
  invoicesCreateTool,
  invoicesUpdateTool,
  invoicesSendTool,
  invoicesDeleteTool,
  invoicesGetInvoiceNumberTool,
];
