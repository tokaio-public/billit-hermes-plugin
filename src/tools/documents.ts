/**
 * Document Tools
 */

import { z } from 'zod';
import { billitClient } from '../client/billit-client';
import { logger } from '../logging/logger';
import { createTool } from './registry';
import { Document, File } from '../types';
import { AllSchemas } from '../schemas';
import { generateIdempotencyKey } from '../utils';

/**
 * List documents
 */
export const documentsListTool = createTool({
  name: 'documents_list',
  description: 'List all documents (invoices, statements, reports)',
  category: 'documents',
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

    logger.debug('Listing documents', { skip, take });

    const params: Record<string, unknown> = {
      $skip: skip,
      $top: take,
    };

    const documents = await billitClient.get<Document[]>('/v1/documents', { params });

    logger.info('Retrieved documents', { count: documents?.length || 0 });
    return documents || [];
  },
});

/**
 * Get document details
 */
export const documentsGetTool = createTool({
  name: 'documents_get',
  description: 'Get details of a specific document',
  category: 'documents',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    documentId: AllSchemas.UUID.describe('Document ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { documentId } = input as { documentId: string };

    logger.debug('Getting document', { documentId });

    const document = await billitClient.get<Document>(`/v1/documents/${documentId}`);

    logger.info('Retrieved document', { documentId });
    return document;
  },
});

/**
 * Get document file
 */
export const documentsGetFileTool = createTool({
  name: 'documents_get_file',
  description: 'Download a document file (PDF, etc.)',
  category: 'documents',
  readOnly: true,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    fileId: AllSchemas.UUID.describe('File ID'),
  }),
  outputSchema: z.object({
    filename: z.string(),
    contentType: z.string(),
    size: z.number(),
  }),
  handler: async (input: unknown) => {
    const { fileId } = input as { fileId: string };

    logger.debug('Getting document file', { fileId });

    const file = await billitClient.getFile(fileId);

    logger.info('Retrieved document file', { fileId, sizeBytes: file.length });
    return {
      filename: `document-${fileId}.pdf`,
      contentType: 'application/pdf',
      size: file.length,
    };
  },
});

/**
 * Upload a document
 */
export const documentsUploadTool = createTool({
  name: 'documents_upload',
  description: 'Upload a document file',
  category: 'documents',
  readOnly: false,
  requiresConfirmation: false,
  financialImpact: false,
  inputSchema: z.object({
    filename: z.string(),
    contentBase64: z.string().describe('File content in base64'),
    relatedOrderId: AllSchemas.UUID.optional().describe('Related order/invoice ID'),
  }),
  outputSchema: z.any(),
  handler: async (input: unknown) => {
    const { filename, contentBase64, relatedOrderId } = input as any;

    logger.info('Uploading document', {
      filename,
      relatedOrder: relatedOrderId,
    });

    const document = await billitClient.post<Document>(
      '/v1/documents',
      {
        Filename: filename,
        Content: contentBase64,
        RelatedOrderID: relatedOrderId,
      },
      {
        idempotencyKey: generateIdempotencyKey('document-upload'),
      }
    );

    logger.info('Uploaded document successfully', { documentId: document.DocumentID });
    return document;
  },
});

// Export all document tools
export const documentTools = [
  documentsListTool,
  documentsGetTool,
  documentsGetFileTool,
  documentsUploadTool,
];
