/**
 * Report Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { AllSchemas } from '../schemas';

/**
 * List available reports
 */
export const reportsListTool = createTool({
  name: 'reports_list',
  description: 'List available reports (turnover, tax, compliance)',
  category: 'reports',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({}),
  outputSchema: z.array(
    z.object({
      reportId: z.string(),
      name: z.string(),
      description: z.string(),
    })
  ),
  handler: async () => {
    logger.debug('Listing available reports');

    const reports = await billitClient.get<any[]>('/v1/reports');

    logger.info('Retrieved available reports', { count: reports?.length || 0 });
    return reports || [];
  },
});

/**
 * Generate a report
 */
export const reportsGenerateTool = createTool({
  name: 'reports_generate',
  description: 'Generate a financial or tax report',
  category: 'reports',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    reportType: z.enum([
      'Turnover',
      'TaxSummary',
      'VAT',
      'Compliance',
      'Invoice',
      'Payment',
    ]),
    fromDate: AllSchemas.ISODate.describe('Report start date'),
    toDate: AllSchemas.ISODate.describe('Report end date'),
    format: z.enum(['PDF', 'CSV', 'JSON']).optional().default('PDF'),
  }),
  outputSchema: z.object({
    reportId: z.string(),
    format: z.string(),
    url: z.string().optional(),
  }),
  handler: async (input: unknown) => {
    const { reportType, fromDate, toDate, format } = input as any;

    logger.info('Generating report', {
      type: reportType,
      fromDate,
      toDate,
      format,
    });

    const result = await billitClient.post<any>(
      '/v1/reports/generate',
      {
        ReportType: reportType,
        FromDate: fromDate,
        ToDate: toDate,
        Format: format,
      }
    );

    logger.audit('Report generated', {
      reportType,
      format,
      fromDate,
      toDate,
    });
    return result;
  },
});

// Export all report tools
export const reportTools = [reportsListTool, reportsGenerateTool];
