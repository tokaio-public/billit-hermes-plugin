/**
 * Integration Tests - Error Scenarios
 */

import { toolRegistry } from '../../src/tools/registry';
import { billitClient } from '../../src/client/billit-client';
import {
  AuthenticationError,
  ValidationError,
  RateLimitError,
  SecurityError,
} from '../../src/types/errors';
import { jest } from '@jest/globals';

jest.mock('../../src/client/billit-client');

describe('Error Scenarios', () => {
  let mockClient: jest.Mocked<typeof billitClient>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockClient = billitClient as jest.Mocked<typeof billitClient>;
  });

  describe('Authentication Errors', () => {
    it('should handle 401 authentication error', async () => {
      const error = new AuthenticationError();
      mockClient.get.mockRejectedValueOnce(error);

      expect(() =>
        toolRegistry.executeTool('parties_list', { skip: 0, take: 50 })
      ).rejects.toThrow(AuthenticationError);
    });

    it('should indicate auth error is retryable', async () => {
      const error = new AuthenticationError();
      expect(error.retryable).toBe(true);
      expect(error.httpStatus).toBe(401);
    });
  });

  describe('Validation Errors', () => {
    it('should reject invalid VAT number', async () => {
      expect(() =>
        toolRegistry.executeTool('parties_create', {
          CommercialName: 'Test',
          VATNumber: 'INVALID', // Invalid format
          PartyType: 'Customer',
          Addresses: [
            {
              AddressType: 'Invoice',
              Name: 'Test',
              Street: 'St',
              StreetNumber: '1',
              Zipcode: '2000',
              City: 'Antwerp',
              CountryCode: 'BE',
            },
          ],
        })
      ).rejects.toThrow(ValidationError);
    });

    it('should indicate validation error is not retryable', async () => {
      const error = new ValidationError('Invalid input');
      expect(error.retryable).toBe(false);
      expect(error.httpStatus).toBe(400);
    });

    it('should reject invoice with future due date before order date', async () => {
      const yesterday = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);
      const today = new Date();

      expect(() =>
        toolRegistry.executeTool('invoices_create', {
          OrderNumber: 'INV-001',
          OrderDate: today.toISOString(),
          DueDate: yesterday.toISOString(), // Before order date
          Supplier: '00000000-0000-0000-0000-000000000001',
          Customer: '00000000-0000-0000-0000-000000000002',
          Currency: 'EUR',
          Lines: [
            {
              Description: 'Service',
              Quantity: 1,
              UnitPrice: '100.00',
              VATPercentage: '21',
            },
          ],
        })
      ).rejects.toThrow();
    });

    it('should reject negative amounts', async () => {
      expect(() =>
        toolRegistry.executeTool('payments_record', {
          amount: '-500.00', // Negative
          paymentDate: new Date().toISOString(),
          paymentMethod: 'BankTransfer',
        }, true)
      ).rejects.toThrow(ValidationError);
    });
  });

  describe('Rate Limiting', () => {
    it('should handle rate limit error', async () => {
      const resetTime = new Date(Date.now() + 60000);
      const error = new RateLimitError(resetTime);
      mockClient.get.mockRejectedValueOnce(error);

      expect(() =>
        toolRegistry.executeTool('parties_list', { skip: 0, take: 50 })
      ).rejects.toThrow(RateLimitError);
    });

    it('should indicate rate limit error is retryable', async () => {
      const resetTime = new Date(Date.now() + 60000);
      const error = new RateLimitError(resetTime);
      expect(error.retryable).toBe(true);
      expect(error.httpStatus).toBe(429);
      expect(error.resetTime).toEqual(resetTime);
    });
  });

  describe('Security Errors', () => {
    it('should reject insecure webhook URLs', async () => {
      expect(() =>
        toolRegistry.executeTool('webhooks_create', {
          Url: 'http://example.com/webhook', // HTTP not HTTPS
          Events: ['order.sent'],
          Status: 'Active',
        })
      ).rejects.toThrow(SecurityError);
    });

    it('should reject operations on read-only mode', async () => {
      // Assuming read-only mode is enabled (default)
      if ((await import('../../src/config')).config.isReadOnlyMode()) {
        expect(() =>
          toolRegistry.executeTool('invoices_create', {
            OrderNumber: 'INV-001',
            OrderDate: new Date().toISOString(),
            DueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            Supplier: '00000000-0000-0000-0000-000000000001',
            Customer: '00000000-0000-0000-0000-000000000002',
            Currency: 'EUR',
            Lines: [
              {
                Description: 'Service',
                Quantity: 1,
                UnitPrice: '100.00',
                VATPercentage: '21',
              },
            ],
          })
        ).rejects.toThrow(SecurityError);
      }
    });

    it('should reject deleting sent invoices', async () => {
      const sentInvoice = { OrderID: 'id', Status: 'Sent' };
      mockClient.get.mockResolvedValueOnce(sentInvoice);

      expect(() =>
        toolRegistry.executeTool('invoices_delete', { invoiceId: 'id' }, true)
      ).rejects.toThrow(SecurityError);
    });

    it('should reject draft-only operations on non-draft', async () => {
      const paidInvoice = { OrderID: 'id', OrderNumber: 'INV-001', Status: 'Paid' };
      mockClient.get.mockResolvedValueOnce(paidInvoice);

      expect(() =>
        toolRegistry.executeTool('invoices_delete', { invoiceId: 'id' }, true)
      ).rejects.toThrow(SecurityError);
    });
  });

  describe('Tool Not Found', () => {
    it('should throw 404 for unknown tool', async () => {
      expect(() =>
        toolRegistry.executeTool('nonexistent_tool', {})
      ).rejects.toThrow('Tool not found');
    });
  });

  describe('Confirmation Workflow', () => {
    it('should require confirmation for financial operations', async () => {
      const mockData = { OrderID: 'id', OrderNumber: 'INV-001' };
      mockClient.get.mockResolvedValueOnce(mockData);

      // Should fail without confirmation
      expect(() =>
        toolRegistry.executeTool('invoices_send', { invoiceId: 'id' }, false)
      ).rejects.toThrow(SecurityError);

      jest.clearAllMocks();
      mockClient.get.mockResolvedValueOnce(mockData);
      mockClient.post.mockResolvedValueOnce({ success: true });

      // Should succeed with confirmation
      const result = await toolRegistry.executeTool(
        'invoices_send',
        { invoiceId: 'id' },
        true
      );
      expect(result).toBeDefined();
    });

    it('should track confirmation in security context', async () => {
      const { config } = await import('../../src/config');
      const originalContext = config.getSecurityContext();

      const mockData = { OrderID: 'id' };
      mockClient.get.mockResolvedValueOnce(mockData);
      mockClient.post.mockResolvedValueOnce({ success: true });

      await toolRegistry.executeTool('invoices_send', { invoiceId: 'id' }, true);

      const newContext = config.getSecurityContext();
      expect(newContext.userConfirmed).toBe(true);
      expect(newContext.confirmationTime).toBeDefined();
    });
  });

  describe('Malformed Responses', () => {
    it('should handle malformed API response', async () => {
      mockClient.get.mockResolvedValueOnce(null); // Malformed

      const result = await toolRegistry.executeTool('parties_list', {});
      expect(Array.isArray(result)).toBe(true); // Should default to empty array
    });

    it('should handle missing required fields', async () => {
      mockClient.get.mockResolvedValueOnce({ /* missing OrderID */ });

      // Output validation is diagnostic only, shouldn't throw
      const result = await toolRegistry.executeTool('invoices_get', {
        invoiceId: '00000000-0000-0000-0000-000000000001',
      });
      expect(result).toBeDefined();
    });
  });
});
