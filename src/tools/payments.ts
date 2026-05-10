/**
 * Payment Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { FinancialTransaction } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey, formatMoney } from '../utils';
import { config } from '../config';

/**
 * Record a payment
 */
export const paymentsRecordTool = createTool({
  name: 'payments_record',
  description: 'Record a payment received from a customer or made to a supplier',
  category: 'payments',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: true,
  inputSchema: z.object({
    amount: AllSchemas.DecimalString.describe('Payment amount'),
    paymentDate: AllSchemas.ISODate.describe('Payment date'),
    paymentMethod: z.enum(['BankTransfer', 'Card', 'Cash', 'Check', 'Other']),
    reference: z.string().optional().describe('Payment reference/transaction ID'),
    relatedOrderId: AllSchemas.UUID.optional().describe('Related invoice/order ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { amount, paymentDate, paymentMethod, reference, relatedOrderId } = input as any;

    const confirmationDetails = {
      'Amount': formatMoney(amount) + ' EUR',
      'Date': paymentDate,
      'Method': paymentMethod,
      'Reference': reference || 'Not provided',
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Payment record initiated', {
      amount,
      paymentMethod,
      ...confirmationDetails,
    });

    logger.info('Recording payment', confirmationDetails);

    const paymentData = {
      Amount: amount,
      PaymentDate: paymentDate,
      PaymentMethod: paymentMethod,
      Reference: reference,
      RelatedOrderID: relatedOrderId,
    };

    const result = await billitClient.post<FinancialTransaction>(
      '/v1/payments',
      paymentData,
      {
        idempotencyKey: generateIdempotencyKey('payment-record'),
      }
    );

    logger.audit('Payment recorded successfully', { transactionId: result.ID });
    return result;
  },
});

/**
 * Set payment status
 */
export const paymentsSetStatusTool = createTool({
  name: 'payments_set_status',
  description: 'Update payment status (reconcile, mark as verified)',
  category: 'payments',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: true,
  inputSchema: z.object({
    paymentId: AllSchemas.UUID.describe('Payment/Transaction ID'),
    status: z.enum(['Pending', 'Reconciled', 'Verified', 'Disputed']),
    notes: z.string().optional().describe('Status notes'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { paymentId, status, notes } = input as any;

    const confirmationDetails = {
      'Payment ID': paymentId,
      'New Status': status,
      'Notes': notes || 'Not provided',
      'Environment': config.getConfig().environment.toUpperCase(),
    };

    config.updateSecurityContext({ userConfirmed: true, confirmationTime: new Date() });
    logger.audit('Payment status change initiated', confirmationDetails);

    logger.info('Setting payment status', confirmationDetails);

    const result = await billitClient.patch<FinancialTransaction>(
      `/v1/payments/${paymentId}`,
      {
        Status: status,
        Notes: notes,
      },
      {
        idempotencyKey: generateIdempotencyKey('payment-status'),
      }
    );

    logger.audit('Payment status updated successfully', { paymentId, status });
    return result;
  },
});

// Export all payment tools
export const paymentTools = [paymentsRecordTool, paymentsSetStatusTool];
