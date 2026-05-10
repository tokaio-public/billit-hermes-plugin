/**
 * Unit Tests - Input Validation
 */

import { AllSchemas } from '../src/schemas';
import { ZodError } from 'zod';

describe('Input Validation - Schemas', () => {
  describe('PartyCreateSchema', () => {
    it('should validate correct party data', () => {
      const validParty = {
        CommercialName: 'ACME Corp',
        VATNumber: 'BE0123456789',
        PartyType: 'Customer',
        Addresses: [
          {
            AddressType: 'Invoice',
            Name: 'ACME Corp',
            Street: 'Main Street',
            StreetNumber: '123',
            Zipcode: '2000',
            City: 'Antwerp',
            CountryCode: 'BE',
          },
        ],
      };

      const result = AllSchemas.PartyCreate.safeParse(validParty);
      expect(result.success).toBe(true);
    });

    it('should reject party without commercial name', () => {
      const invalidParty = {
        VATNumber: 'BE0123456789',
        PartyType: 'Customer',
        Addresses: [],
      };

      const result = AllSchemas.PartyCreate.safeParse(invalidParty);
      expect(result.success).toBe(false);
    });

    it('should reject party without address', () => {
      const invalidParty = {
        CommercialName: 'ACME Corp',
        VATNumber: 'BE0123456789',
        PartyType: 'Customer',
        Addresses: [],
      };

      const result = AllSchemas.PartyCreate.safeParse(invalidParty);
      expect(result.success).toBe(false);
    });

    it('should reject invalid party type', () => {
      const invalidParty = {
        CommercialName: 'ACME Corp',
        PartyType: 'InvalidType',
        Addresses: [
          {
            AddressType: 'Invoice',
            Name: 'ACME',
            Street: 'Main',
            StreetNumber: '123',
            Zipcode: '2000',
            City: 'Antwerp',
            CountryCode: 'BE',
          },
        ],
      };

      const result = AllSchemas.PartyCreate.safeParse(invalidParty);
      expect(result.success).toBe(false);
    });
  });

  describe('OrderCreateSchema', () => {
    const validInvoice = {
      OrderNumber: 'INV-001',
      OrderDate: new Date().toISOString(),
      DueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      Supplier: '00000000-0000-0000-0000-000000000001',
      Customer: '00000000-0000-0000-0000-000000000002',
      Currency: 'EUR',
      Subtotal: '1000.00',
      Lines: [
        {
          Description: 'Service',
          Quantity: 10,
          UnitPrice: '100.00',
          VATPercentage: '21',
          VATCode: 'VAT_21',
        },
      ],
    };

    it('should validate correct invoice data', () => {
      const result = AllSchemas.OrderCreate.safeParse(validInvoice);
      expect(result.success).toBe(true);
    });

    it('should reject invoice with due date before order date', () => {
      const invalidInvoice = {
        ...validInvoice,
        DueDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      };

      const result = AllSchemas.OrderCreate.safeParse(invalidInvoice);
      expect(result.success).toBe(false);
    });

    it('should reject invoice without lines', () => {
      const invalidInvoice = {
        ...validInvoice,
        Lines: [],
      };

      const result = AllSchemas.OrderCreate.safeParse(invalidInvoice);
      expect(result.success).toBe(false);
    });

    it('should reject invoice with invalid currency', () => {
      const invalidInvoice = {
        ...validInvoice,
        Currency: 'XXX',
      };

      const result = AllSchemas.OrderCreate.safeParse(invalidInvoice);
      expect(result.success).toBe(false);
    });

    it('should reject invoice with invalid VAT rate', () => {
      const invalidInvoice = {
        ...validInvoice,
        Lines: [
          {
            Description: 'Service',
            Quantity: 10,
            UnitPrice: '100.00',
            VATPercentage: '99', // Invalid
            VATCode: 'VAT_99',
          },
        ],
      };

      const result = AllSchemas.OrderCreate.safeParse(invalidInvoice);
      expect(result.success).toBe(false);
    });

    it('should reject invoice with negative quantity', () => {
      const invalidInvoice = {
        ...validInvoice,
        Lines: [
          {
            Description: 'Service',
            Quantity: -10, // Negative
            UnitPrice: '100.00',
            VATPercentage: '21',
            VATCode: 'VAT_21',
          },
        ],
      };

      const result = AllSchemas.OrderCreate.safeParse(invalidInvoice);
      expect(result.success).toBe(false);
    });

    it('should reject price with too many decimals', () => {
      const invalidInvoice = {
        ...validInvoice,
        Lines: [
          {
            Description: 'Service',
            Quantity: 10,
            UnitPrice: '100.123456', // Too many decimals
            VATPercentage: '21',
            VATCode: 'VAT_21',
          },
        ],
      };

      const result = AllSchemas.OrderCreate.safeParse(invalidInvoice);
      expect(result.success).toBe(false);
    });
  });

  describe('PaymentRecordSchema', () => {
    it('should validate correct payment data', () => {
      const validPayment = {
        Amount: '500.00',
        PaymentDate: new Date().toISOString(),
        PaymentMethod: 'Bank Transfer',
        Reference: 'TRF-001',
      };

      const result = AllSchemas.PaymentRecord.safeParse(validPayment);
      expect(result.success).toBe(true);
    });

    it('should reject negative payment amount', () => {
      const invalidPayment = {
        Amount: '-500.00',
        PaymentDate: new Date().toISOString(),
        PaymentMethod: 'Bank Transfer',
      };

      const result = AllSchemas.PaymentRecord.safeParse(invalidPayment);
      expect(result.success).toBe(false);
    });

    it('should reject payment date in future', () => {
      const futureDate = new Date(Date.now() + 1 * 24 * 60 * 60 * 1000);

      const invalidPayment = {
        Amount: '500.00',
        PaymentDate: futureDate.toISOString(),
        PaymentMethod: 'Bank Transfer',
      };

      const result = AllSchemas.PaymentRecord.safeParse(invalidPayment);
      expect(result.success).toBe(false);
    });

    it('should reject missing payment method', () => {
      const invalidPayment = {
        Amount: '500.00',
        PaymentDate: new Date().toISOString(),
      };

      const result = AllSchemas.PaymentRecord.safeParse(invalidPayment);
      expect(result.success).toBe(false);
    });
  });

  describe('WebhookCreateSchema', () => {
    it('should validate correct webhook data', () => {
      const validWebhook = {
        Url: 'https://example.com/webhook',
        Events: ['order.sent', 'order.paid'],
        Status: 'Active',
      };

      const result = AllSchemas.WebhookCreate.safeParse(validWebhook);
      expect(result.success).toBe(true);
    });

    it('should reject HTTP URLs (HTTPS only)', () => {
      const invalidWebhook = {
        Url: 'http://example.com/webhook',
        Events: ['order.sent'],
      };

      const result = AllSchemas.WebhookCreate.safeParse(invalidWebhook);
      expect(result.success).toBe(false);
    });

    it('should reject invalid URLs', () => {
      const invalidWebhook = {
        Url: 'not-a-url',
        Events: ['order.sent'],
      };

      const result = AllSchemas.WebhookCreate.safeParse(invalidWebhook);
      expect(result.success).toBe(false);
    });

    it('should reject empty event list', () => {
      const invalidWebhook = {
        Url: 'https://example.com/webhook',
        Events: [],
      };

      const result = AllSchemas.WebhookCreate.safeParse(invalidWebhook);
      expect(result.success).toBe(false);
    });
  });
});
