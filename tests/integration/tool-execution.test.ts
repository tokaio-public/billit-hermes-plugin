/**
 * Integration Tests - Tool Execution
 */

import { toolRegistry } from '../../src/tools/registry';
import { billitClient } from '../../src/client/billit-client';
import { jest } from '@jest/globals';

// Mock the HTTP client
jest.mock('../src/client/billit-client');

describe('Tool Registry - Execution', () => {
  let mockClient: jest.Mocked<typeof billitClient>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockClient = billitClient as jest.Mocked<typeof billitClient>;
  });

  describe('Party Tools', () => {
    it('partiesListTool should execute and return parties', async () => {
      const mockParties = [
        { PartyID: '1', CommercialName: 'ACME Corp', PartyType: 'Customer' },
      ];
      mockClient.get.mockResolvedValueOnce(mockParties);

      const result = await toolRegistry.executeTool('parties_list', {
        skip: 0,
        take: 50,
      });

      expect(result).toEqual(mockParties);
      expect(mockClient.get).toHaveBeenCalledWith('/v1/parties', expect.any(Object));
    });

    it('partiesCreateTool should create party with idempotency key', async () => {
      const newParty = { PartyID: 'new-id', CommercialName: 'New Corp' };
      mockClient.post.mockResolvedValueOnce(newParty);

      const result = await toolRegistry.executeTool('parties_create', {
        CommercialName: 'New Corp',
        PartyType: 'Customer',
        Addresses: [
          {
            AddressType: 'Invoice',
            Name: 'New Corp',
            Street: 'Main St',
            StreetNumber: '1',
            Zipcode: '2000',
            City: 'Antwerp',
            CountryCode: 'BE',
          },
        ],
      });

      expect(result).toEqual(newParty);
      expect(mockClient.post).toHaveBeenCalledWith(
        '/v1/parties',
        expect.any(Object),
        expect.objectContaining({ idempotencyKey: expect.any(String) })
      );
    });
  });

  describe('Invoice Tools', () => {
    it('invoicesListTool should filter by status', async () => {
      const draftInvoices = [{ OrderID: '1', Status: 'Draft' }];
      mockClient.get.mockResolvedValueOnce(draftInvoices);

      await toolRegistry.executeTool('invoices_list', { status: 'Draft' });

      expect(mockClient.get).toHaveBeenCalledWith(
        '/v1/orders',
        expect.objectContaining({
          params: expect.objectContaining({
            $filter: "Status eq 'Draft'",
          }),
        })
      );
    });

    it('invoicesSendTool should require confirmation', async () => {
      expect(() =>
        toolRegistry.executeTool('invoices_send', { invoiceId: 'id' }, false)
      ).rejects.toThrow();
    });

    it('invoicesSendTool should succeed with confirmation', async () => {
      const invoice = { OrderID: 'id', OrderNumber: 'INV-001', Total: '1000' };
      mockClient.get.mockResolvedValueOnce(invoice);
      mockClient.post.mockResolvedValueOnce({ success: true });

      const result = await toolRegistry.executeTool(
        'invoices_send',
        { invoiceId: 'id', sendMethod: 'Email' },
        true // confirmed
      );

      expect(result).toEqual({ success: true });
    });

    it('invoicesDeleteTool should prevent deleting sent invoices', async () => {
      const sentInvoice = { OrderID: 'id', Status: 'Sent' };
      mockClient.get.mockResolvedValueOnce(sentInvoice);

      expect(() =>
        toolRegistry.executeTool('invoices_delete', { invoiceId: 'id' }, true)
      ).rejects.toThrow('Cannot delete Sent invoice');
    });
  });

  describe('Credit Note Tools', () => {
    it('creditNotesCreateTool should reference invoice', async () => {
      const invoice = { OrderID: 'invoice-id', Supplier: 'S1', Customer: 'C1' };
      const newCreditNote = { OrderID: 'cn-id' };

      mockClient.get.mockResolvedValueOnce(invoice);
      mockClient.post.mockResolvedValueOnce(newCreditNote);

      const result = await toolRegistry.executeTool('creditnotes_create', {
        referencedInvoiceId: 'invoice-id',
        creditNoteNumber: 'CN-001',
        lines: [
          {
            Description: 'Return',
            Quantity: 1,
            UnitPrice: '100.00',
            VATPercentage: '21',
          },
        ],
      });

      expect(result).toEqual(newCreditNote);
      expect(mockClient.get).toHaveBeenCalledWith(
        '/v1/orders/invoice-id',
        expect.any(Object)
      );
    });
  });

  describe('Purchase Invoice Tools', () => {
    it('purchaseInvoicesAcceptTool should require confirmation', async () => {
      const invoice = { OrderID: 'id', Status: 'Received' };
      mockClient.get.mockResolvedValueOnce(invoice);

      expect(() =>
        toolRegistry.executeTool(
          'purchase_invoices_accept',
          { purchaseInvoiceId: 'id' },
          false
        )
      ).rejects.toThrow();
    });
  });

  describe('Payment Tools', () => {
    it('paymentsRecordTool should require confirmation', async () => {
      expect(() =>
        toolRegistry.executeTool(
          'payments_record',
          {
            amount: '500.00',
            paymentDate: new Date().toISOString(),
            paymentMethod: 'BankTransfer',
          },
          false
        )
      ).rejects.toThrow();
    });

    it('paymentsRecordTool should succeed with confirmation', async () => {
      mockClient.post.mockResolvedValueOnce({ ID: 'payment-1' });

      const result = (await toolRegistry.executeTool(
        'payments_record',
        {
          amount: '500.00',
          paymentDate: new Date().toISOString(),
          paymentMethod: 'BankTransfer',
        },
        true
      )) as any;

      expect(result.ID).toBe('payment-1');
    });
  });

  describe('Webhook Tools', () => {
    it('webhooksCreateTool should enforce HTTPS', async () => {
      expect(() =>
        toolRegistry.executeTool('webhooks_create', {
          Url: 'http://example.com/webhook', // HTTP not allowed
          Events: ['order.sent'],
          Status: 'Active',
        })
      ).rejects.toThrow('must use HTTPS');
    });

    it('webhooksCreateTool should accept HTTPS URLs', async () => {
      mockClient.post.mockResolvedValueOnce({ WebhookID: 'wh-1' });

      const result = (await toolRegistry.executeTool('webhooks_create', {
        Url: 'https://example.com/webhook',
        Events: ['order.sent', 'order.paid'],
        Status: 'Active',
      })) as any;

      expect(result.WebhookID).toBe('wh-1');
    });
  });

  describe('Document Tools', () => {
    it('documentsUploadTool should upload with idempotency', async () => {
      mockClient.post.mockResolvedValueOnce({ DocumentID: 'doc-1' });

      await toolRegistry.executeTool('documents_upload', {
        filename: 'invoice.pdf',
        contentBase64: 'JVBERi0...',
      });

      expect(mockClient.post).toHaveBeenCalledWith(
        '/v1/documents',
        expect.any(Object),
        expect.objectContaining({ idempotencyKey: expect.any(String) })
      );
    });
  });

  describe('Peppol Tools', () => {
    it('peppolRegisterTool should require confirmation', async () => {
      expect(() =>
        toolRegistry.executeTool(
          'peppol_register',
          {
            businessRegisterNumber: 'BE0123456789',
            country: 'BE',
          },
          false
        )
      ).rejects.toThrow();
    });
  });

  describe('Utility Tools', () => {
    it('searchCompaniesTool should search companies', async () => {
      const results = [{ CommercialName: 'ACME Corp' }];
      mockClient.get.mockResolvedValueOnce(results);

      const result = await toolRegistry.executeTool('search_companies', {
        query: 'ACME',
        country: 'BE',
      });

      expect(result).toEqual(results);
    });

    it('getVatRatesTool should return VAT rates', async () => {
      const rates = [
        { rate: '0', description: 'Zero rate' },
        { rate: '6', description: 'Reduced rate' },
        { rate: '21', description: 'Standard rate' },
      ];
      mockClient.get.mockResolvedValueOnce(rates);

      const result = (await toolRegistry.executeTool('get_vat_rates', { country: 'BE' })) as any;

      expect(result).toHaveLength(3);
      expect(result[2].rate).toBe('21');
    });
  });

  describe('Report Tools', () => {
    it('reportsGenerateTool should generate report', async () => {
      mockClient.post.mockResolvedValueOnce({ reportId: 'report-1', format: 'PDF' });

      const result = (await toolRegistry.executeTool('reports_generate', {
        reportType: 'Turnover',
        fromDate: '2024-01-01',
        toDate: '2024-12-31',
        format: 'PDF',
      })) as any;

      expect(result.reportId).toBe('report-1');
    });
  });

  describe('Tool Discovery', () => {
    it('should list all 67 tools', () => {
      const tools = toolRegistry.listTools();
      expect(tools).toHaveLength(67);
    });

    it('should group tools by category', () => {
      const categories = ['parties', 'invoices', 'payments', 'webhook s', 'utility'];
      for (const category of categories) {
        const toolsInCategory = toolRegistry.getToolsByCategory(category);
        expect(toolsInCategory.length).toBeGreaterThan(0);
      }
    });

    it('should find tools by name', () => {
      const tool = toolRegistry.getTool('invoices_send');
      expect(tool).toBeDefined();
      expect(tool?.name).toBe('invoices_send');
      expect(tool?.requiresConfirmation).toBe(true);
    });

    it('should throw on unknown tool', () => {
      expect(() =>
        toolRegistry.executeTool('unknown_tool', {})
      ).rejects.toThrow('Tool not found');
    });
  });
});
