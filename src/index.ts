/**
 * Billit Hermes AI Plugin - Main Entry Point
 */

import { config } from './config';
import { logger } from './logging/logger';
import { authManager } from './auth/auth-manager';
import { billitClient } from './client/billit-client';
import { toolRegistry } from './tools/registry';
import { partyTools } from './tools/parties';
import { invoiceTools } from './tools/invoices';
import { creditNoteTools } from './tools/credit-notes';
import { purchaseInvoiceTools } from './tools/purchase-invoices';
import { paymentTools } from './tools/payments';
import { productTools } from './tools/products';
import { bankTransactionTools } from './tools/bank-transactions';
import { webhookTools } from './tools/webhooks';
import { documentTools } from './tools/documents';
import { accountTools } from './tools/account';
import { peppolTools } from './tools/peppol';
import { accountingExportTools } from './tools/accounting-export';
import { utilityTools } from './tools/utility';
import { reportTools } from './tools/reports';

/**
 * Initialize the plugin
 */
export async function initializePlugin(): Promise<void> {
  try {
    logger.info('Initializing Billit Hermes AI Plugin');

    // Validate configuration
    logger.info('Validating configuration...');
    config.validateCredentials();

    // Initialize authentication
    logger.info('Initializing authentication...');
    await authManager.initialize();

    // Register all tools
    logger.info('Registering tools...');
    registerAllTools();

    // Test connection
    if (billitClient.isHealthy()) {
      logger.info('✅ Plugin initialized successfully');
    } else {
      logger.warn('Plugin initialized but authentication status unknown');
    }
  } catch (error) {
    logger.error('Failed to initialize plugin', error as Error);
    throw error;
  }
}

/**
 * Register all tools
 */
function registerAllTools(): void {
  const allTools = [
    ...partyTools,
    ...invoiceTools,
    ...creditNoteTools,
    ...purchaseInvoiceTools,
    ...paymentTools,
    ...productTools,
    ...bankTransactionTools,
    ...webhookTools,
    ...documentTools,
    ...accountTools,
    ...peppolTools,
    ...accountingExportTools,
    ...utilityTools,
    ...reportTools,
  ];

  for (const tool of allTools) {
    toolRegistry.register(tool);
  }

  logger.info('Tools registered', { count: allTools.length });
}

/**
 * Get all available tools for Hermes framework
 */
export function getAvailableTools() {
  return toolRegistry.listTools().map((tool) => ({
    name: tool.name,
    description: tool.description,
    category: tool.category,
    readOnly: tool.readOnly,
    requiresConfirmation: tool.requiresConfirmation,
    financialImpact: tool.financialImpact,
    inputSchema: tool.inputSchema,
  }));
}

/**
 * Execute a tool
 */
export async function executeTool(
  toolName: string,
  input: unknown,
  userConfirmed: boolean = false
): Promise<unknown> {
  try {
    logger.debug('Executing tool', { tool: toolName, userConfirmed });
    const result = await toolRegistry.executeTool(toolName, input, userConfirmed);
    logger.debug('Tool execution successful', { tool: toolName });
    return result;
  } catch (error) {
    logger.error('Tool execution failed', error as Error, { tool: toolName });
    throw error;
  }
}

/**
 * Plugin status
 */
export function getPluginStatus() {
  return {
    initialized: billitClient.isHealthy(),
    environment: config.getConfig().environment,
    readOnlyMode: config.getConfig().readOnlyMode,
    toolsAvailable: toolRegistry.listTools().length,
    clientStats: billitClient.getStats(),
  };
}

/**
 * Plugin shutdown (cleanup)
 */
export async function shutdown(): Promise<void> {
  try {
    logger.info('Shutting down Billit Hermes AI Plugin');
    await authManager.revokeToken();
    logger.info('Plugin shutdown complete');
  } catch (error) {
    logger.error('Error during plugin shutdown', error as Error);
  }
}

// Export key components
export { config, logger, authManager, billitClient, toolRegistry };
export * from './types';
export * from './types/errors';
