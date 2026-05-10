/**
 * Purchase Invoice Tools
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
 * List purchase invoices
 */
export const purchaseInvoicesListTool = createTool({
  name: 'purchase_invoices_list',
  description: 'List all supplier invoices (purchase orders)',
  category: 'purchase_invoices',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    status: z.enum(['Draft', 'Received', 'Accepted', 'Refused', 'Booked']).optional(),
    skip: z.number().optional().default(0),
    take: z.number().optional().default(50),
  }),
  outputSchema: z.array(z.any()),
  handler: async (input: unknown) => {
    const { status, skip, take } = input as any;

    logger.debug('Listing purchase invoices', { status, skip, take });

    const params: Record<string, unknown> = {};
    let filterParts: string[] = ["OrderType eq 'PurchaseInvoice'"];
    if (status) filterParts.push(`Status eq '${status}'`);
    params.$filter = filterParts.join(' and ');
    params.$skip = skip;
    params.$top = take;

    const invoices = await billitClient.get<Order[]>('/v1/orders', { params });

    logger.info('Retrieved purchase invoices', { count: invoices?.length || 0 });
    return invoices || [];
  },
});

/**
 * Get a specific purchase invoice
 */
export const purchaseInvoicesGetTool = createTool({
  name: 'purchase_invoices_get',
  description: 'Get details of a supplier invoice',
  category: 'purchase_invoices',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    purchaseInvoiceId: AllSchemas.UUID.describe('Purchase invoice ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { purchaseInvoiceId } = input as { purchaseInvoiceId: string };

    logger.debug('Getting purchase invoice', { purchaseInvoiceId });

    const invoice = await billitClient.get<Order>(`/v1/orders/${purchaseInvoiceId}`);

    if (invoice.OrderType !== 'PurchaseInvoice') {
      throw new SecurityError(
        `Expected PurchaseInvoice but got ${invoice.OrderType}`,
        'INVALID_ORDER_TYPE'
      );
    }

    logger.info('Retrieved purchase invoice', { purchaseInvoiceId });
    return invoice;
  },
});

/**
 * Accept (confirm) a purchase invoice - REQUIRES CONFIRMATION
 */
export const purchaseInvoicesAcceptTool = createTool({
  name: 'purchase_invoices_accept',
  description: 'Accept a supplier invoice for booking/payment (creates financial record)',
  category: 'purchase_invoices',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: true,
  inputSchema: z.object({
    purchaseInvoiceId: AllSchemas.UUID.describe('Purchase invoice ID to accept'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { purchaseInvoiceId } = input as any;

    // Get invoice details for confirmation
    const invoice = await billitClient.get<Order>(`/v1/orders/${purchaseInvoiceId}`);

    if (invoice.Status === 'Accepted') {
      throw new SecurityError(
        `Invoice already accepted: ${invoice.OrderNumber}`,
        'ALREADY_ACCEPTED'
      );
    }

    const confirmationDetails = {
      'Invoice #': invoice.OrderNumber,
      'Supplier': invoice.Supplier.CommercialName,
      'Amount': formatMoney(invoice.Total) + ' ' + invoice.Currency,
      'Due Date': invoice.DueDate,
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Purchase invoice acceptance initiated', {
      purchaseInvoiceId,
      ...confirmationDetails,
    });

    logger.info('Accepting purchase invoice', confirmationDetails);

    const result = await billitClient.post(
      `/v1/orders/${purchaseInvoiceId}/commands/accept`,
      {},
      {
        idempotencyKey: generateIdempotencyKey('purchase-invoice-accept'),
      }
    );

    logger.audit('Purchase invoice accepted successfully', { purchaseInvoiceId });
    return result;
  },
});

/**
 * Refuse a purchase invoice - REQUIRES CONFIRMATION
 */
export const purchaseInvoicesRefuseTool = createTool({
  name: 'purchase_invoices_refuse',
  description: 'Reject a supplier invoice',
  category: 'purchase_invoices',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: false,
  inputSchema: z.object({
    purchaseInvoiceId: AllSchemas.UUID.describe('Purchase invoice ID to refuse'),
    reason: z.string().optional().describe('Reason for refusal'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { purchaseInvoiceId, reason } = input as any;

    // Get invoice details for confirmation
    const invoice = await billitClient.get<Order>(`/v1/orders/${purchaseInvoiceId}`);

    if (invoice.Status === 'Refused') {
      throw new SecurityError(
        `Invoice already refused: ${invoice.OrderNumber}`,
        'ALREADY_REFUSED'
      );
    }

    const confirmationDetails = {
      'Invoice #': invoice.OrderNumber,
      'Supplier': invoice.Supplier.CommercialName,
      'Amount': formatMoney(invoice.Total) + ' ' + invoice.Currency,
      'Reason': reason || 'Not provided',
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Purchase invoice refusal initiated', {
      purchaseInvoiceId,
      ...confirmationDetails,
    });

    logger.info('Refusing purchase invoice', confirmationDetails);

    const result = await billitClient.post(
      `/v1/orders/${purchaseInvoiceId}/commands/refuse`,
      { reason },
      {
        idempotencyKey: generateIdempotencyKey('purchase-invoice-refuse'),
      }
    );

    logger.audit('Purchase invoice refused successfully', { purchaseInvoiceId });
    return result;
  },
});

// Export all purchase invoice tools
export const purchaseInvoiceTools = [
  purchaseInvoicesListTool,
  purchaseInvoicesGetTool,
  purchaseInvoicesAcceptTool,
  purchaseInvoicesRefuseTool,
];
