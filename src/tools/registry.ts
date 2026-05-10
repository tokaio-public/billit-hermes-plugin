/**
 * Tool Implementation Template & Base Classes
 */

import { z } from 'zod';
import { logger } from '../logging/logger';
import { config } from '../config';
import { SecurityError, BillitError } from '../types/errors';

/**
 * Base interface for all tools
 */
export interface HermesTool {
  name: string;
  description: string;
  category: string;
  readOnly: boolean;
  requiresConfirmation: boolean;
  financialImpact: boolean;
  inputSchema: z.ZodSchema;
  outputSchema?: z.ZodSchema;
  handler: (input: unknown) => Promise<unknown>;
  examples?: Array<{
    input: unknown;
    output: unknown;
  }>;
}

/**
 * Tool metadata for Hermes framework
 */
export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, unknown>;
    required: string[];
  };
  category?: string;
  requiresConfirmation?: boolean;
}

/**
 * Tool registry
 */
export class ToolRegistry {
  private tools: Map<string, HermesTool> = new Map();

  register(tool: HermesTool): void {
    logger.info('Registering tool', { name: tool.name });

    // Validate tool definition
    if (!tool.name || !tool.description) {
      throw new Error('Tool must have name and description');
    }

    if (this.tools.has(tool.name)) {
      logger.warn('Overwriting existing tool', { name: tool.name });
    }

    this.tools.set(tool.name, tool);
  }

  getTool(name: string): HermesTool | undefined {
    return this.tools.get(name);
  }

  listTools(): HermesTool[] {
    return Array.from(this.tools.values());
  }

  getToolsByCategory(category: string): HermesTool[] {
    return Array.from(this.tools.values()).filter((t) => t.category === category);
  }

  async executeTool(
    toolName: string,
    input: unknown,
    userConfirmed: boolean = false
  ): Promise<unknown> {
    const tool = this.getTool(toolName);
    if (!tool) {
      throw new BillitError(
        `Tool not found: ${toolName}`,
        'TOOL_NOT_FOUND',
        404,
        false
      );
    }

    // Check read-only mode
    if (config.isReadOnlyMode() && !tool.readOnly) {
      throw new SecurityError(
        `Read-only mode enabled. Cannot execute write operation: ${toolName}`,
        'READ_ONLY_MODE'
      );
    }

    // Check confirmation for sensitive operations
    if (tool.requiresConfirmation && config.getConfig().requireConfirmation && !userConfirmed) {
      throw new SecurityError(
        `Tool requires user confirmation: ${toolName}`,
        'CONFIRMATION_REQUIRED'
      );
    }

    // Validate input
    let validatedInput: unknown;
    try {
      validatedInput = tool.inputSchema.parse(input);
    } catch (error) {
      const zodError = error as z.ZodError;
      logger.warn('Input validation failed', {
        tool: toolName,
        errors: zodError.errors.length,
      });
      throw error;
    }

    // Execute tool
    logger.info('Executing tool', {
      tool: toolName,
      readOnly: tool.readOnly,
      requiresConfirmation: tool.requiresConfirmation,
    });

    const result = await tool.handler(validatedInput);

    // Validate output if schema defined
    if (tool.outputSchema) {
      try {
        tool.outputSchema.parse(result);
      } catch (error) {
        logger.error('Output validation failed', error as Error, { tool: toolName });
        // Log but don't throw - output validation is for diagnostics
      }
    }

    logger.info('Tool executed successfully', { tool: toolName });
    return result;
  }
}

/**
 * Create tool from handler
 */
export function createTool(config: {
  name: string;
  description: string;
  category: string;
  readOnly: boolean;
  requiresConfirmation: boolean;
  financialImpact: boolean;
  inputSchema: z.ZodSchema;
  outputSchema?: z.ZodSchema;
  handler: (input: unknown) => Promise<unknown>;
  examples?: Array<{ input: unknown; output: unknown }>;
}): HermesTool {
  return {
    name: config.name,
    description: config.description,
    category: config.category,
    readOnly: config.readOnly,
    requiresConfirmation: config.requiresConfirmation,
    financialImpact: config.financialImpact,
    inputSchema: config.inputSchema,
    outputSchema: config.outputSchema,
    handler: config.handler,
    examples: config.examples,
  };
}

/**
 * Global tool registry
 */
export const toolRegistry = new ToolRegistry();
