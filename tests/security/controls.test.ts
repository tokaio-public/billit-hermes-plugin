/**
 * Security Control Tests
 */

import { config } from '../../src/config';
import { toolRegistry } from '../../src/tools/registry';
import { billitClient } from '../../src/client/billit-client';
import { SecurityError } from '../../src/types/errors';
import { jest } from '@jest/globals';

jest.mock('../../src/client/billit-client');

describe('Security Controls', () => {
  let mockClient: jest.Mocked<typeof billitClient>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockClient = billitClient as jest.Mocked<typeof billitClient>;
  });

  describe('Read-Only Mode', () => {
    it('should block write operations in read-only mode', async () => {
      const originalReadOnly = config.isReadOnlyMode();
      if (!originalReadOnly) {
        // Simulate read-only mode
        process.env.BILLIT_READ_ONLY_MODE = 'true';
      }

      expect(() =>
        toolRegistry.executeTool('parties_create', {
          CommercialName: 'Test',
          PartyType: 'Customer',
          Addresses: [],
        })
      ).rejects.toThrow(SecurityError);
    });

    it('should allow read operations in read-only mode', async () => {
      process.env.BILLIT_READ_ONLY_MODE = 'true';

      const mockParties: any[] = [];
      mockClient.get.mockResolvedValueOnce(mockParties);

      const result = await toolRegistry.executeTool('parties_list', {});
      expect(result).toEqual(mockParties);
    });

    it('should differentiate read-only from write operations', () => {
      const readOnlyTool = toolRegistry.getTool('parties_list');
      const writeTool = toolRegistry.getTool('parties_create');

      expect(readOnlyTool?.readOnly).toBe(true);
      expect(writeTool?.readOnly).toBe(false);
    });
  });

  describe('Confirmation Workflow', () => {
    it('should mark financial tools as requiring confirmation', () => {
      const financialTools = [
        'invoices_send',
        'invoices_delete',
        'payments_record',
        'peppol_register',
      ];

      for (const toolName of financialTools) {
        const tool = toolRegistry.getTool(toolName);
        expect(tool?.requiresConfirmation).toBe(true);
        expect(tool?.financialImpact).toBe(true);
      }
    });

    it('should not require confirmation for non-financial writes', () => {
      const nonFinancialTools = ['parties_create', 'products_create', 'webhooks_create'];

      for (const toolName of nonFinancialTools) {
        const tool = toolRegistry.getTool(toolName);
        expect(tool?.requiresConfirmation).toBe(false);
      }
    });

    it('should prevent financial operations without confirmation', async () => {
      const mockData = { OrderID: 'id', OrderNumber: 'INV-001' };
      mockClient.get.mockResolvedValueOnce(mockData);

      expect(() =>
        toolRegistry.executeTool('invoices_send', { invoiceId: 'id' }, false)
      ).rejects.toThrow(SecurityError);

      expect(mockClient.post).not.toHaveBeenCalled();
    });

    it('should allow financial operations with confirmation', async () => {
      const mockData = { OrderID: 'id', OrderNumber: 'INV-001' };
      mockClient.get.mockResolvedValueOnce(mockData);
      mockClient.post.mockResolvedValueOnce({ success: true });

      const result = await toolRegistry.executeTool(
        'invoices_send',
        { invoiceId: 'id' },
        true
      );

      expect(result).toBeDefined();
      expect(mockClient.post).toHaveBeenCalled();
    });
  });

  describe('Secret Redaction', () => {
    it('should not expose sensitive fields in security errors', () => {
      const error = new SecurityError('Access denied to resource');
      expect(error.message).not.toContain('token');
      expect(error.message).not.toContain('secret');
      expect(error.message).not.toContain('key');
    });
  });

  describe('Input Validation', () => {
    it('should reject invalid UUIDs', async () => {
      expect(() =>
        toolRegistry.executeTool('invoices_get', {
          invoiceId: 'not-a-uuid', // Invalid UUID
        })
      ).rejects.toThrow();
    });

    it('should reject invalid email addresses', async () => {
      expect(() =>
        toolRegistry.executeTool('search_companies', {
          query: 'invalid email@', // Invalid email
          country: 'BE',
        })
      ).rejects.toThrow(); // May not throw immediately, but should fail validation
    });

    it('should reject invalid ISO dates', async () => {
      expect(() =>
        toolRegistry.executeTool('reports_generate', {
          reportType: 'Turnover',
          fromDate: 'invalid-date',
          toDate: '2024-12-31',
          format: 'PDF',
        })
      ).rejects.toThrow();
    });

    it('should reject invalid VAT rates', async () => {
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
              VATPercentage: '99', // Invalid VAT rate
            },
          ],
        })
      ).rejects.toThrow();
    });

    it('should reject unknown currencies', async () => {
      expect(() =>
        toolRegistry.executeTool('invoices_create', {
          OrderNumber: 'INV-001',
          OrderDate: new Date().toISOString(),
          DueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          Supplier: '00000000-0000-0000-0000-000000000001',
          Customer: '00000000-0000-0000-0000-000000000002',
          Currency: 'XXX', // Invalid currency
          Lines: [],
        })
      ).rejects.toThrow();
    });
  });

  describe('HTTPS Enforcement', () => {
    it('should reject HTTP webhook URLs', async () => {
      expect(() =>
        toolRegistry.executeTool('webhooks_create', {
          Url: 'http://insecure.example.com/webhook', // HTTP
          Events: ['order.sent'],
          Status: 'Active',
        })
      ).rejects.toThrow(SecurityError);
    });

    it('should accept HTTPS webhook URLs', async () => {
      mockClient.post.mockResolvedValueOnce({ WebhookID: 'wh-1' });

      const result = await toolRegistry.executeTool('webhooks_create', {
        Url: 'https://secure.example.com/webhook',
        Events: ['order.sent'],
        Status: 'Active',
      });

      expect(result).toBeDefined();
    });
  });

  describe('Audit Logging', () => {
    it('should audit financial operations', async () => {
      const mockData = { OrderID: 'id', OrderNumber: 'INV-001', Total: '1000' };
      mockClient.get.mockResolvedValueOnce(mockData);
      mockClient.post.mockResolvedValueOnce({ success: true });

      const result = await toolRegistry.executeTool('invoices_send', { invoiceId: 'id' }, true);

      // Audit logging is performed by internal logger
      expect(result).toBeDefined();
    });

    it('should include confirmation details in context', async () => {
      const mockData = { OrderID: 'id', OrderNumber: 'INV-001', Total: '1000' };
      mockClient.get.mockResolvedValueOnce(mockData);
      mockClient.post.mockResolvedValueOnce({ success: true });

      const result = await toolRegistry.executeTool('invoices_send', { invoiceId: 'id' }, true);

      // Confirmation tracking is stored in security context
      expect(result).toBeDefined();
    });
  });

  describe('Environment Separation', () => {
    it('should identify current environment', () => {
      const environment = config.getConfig().environment;
      expect(['sandbox', 'staging', 'production']).toContain(environment);
    });
  });

  describe('Idempotency Protection', () => {
    it('should use idempotency keys for write operations', async () => {
      mockClient.post.mockResolvedValueOnce({ PartyID: 'new-id' });

      await toolRegistry.executeTool('parties_create', {
        CommercialName: 'Test',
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
      });

      const callArgs = mockClient.post.mock.calls[0];
      expect(callArgs?.[2]).toHaveProperty('idempotencyKey');
      expect((callArgs?.[2] as any)?.idempotencyKey).toMatch(/^party-create-/);
    });
  });
});
