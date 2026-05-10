/**
 * Zod Validation Schemas
 * Validates all user inputs before API calls
 */

import { z } from 'zod';

// ============================================================================
// UTILITY SCHEMAS
// ============================================================================

export const UUIDSchema = z.string().uuid('Must be a valid UUID');
export const ISODateSchema = z.coerce.date().pipe(z.date({
  errorMap: () => ({ message: 'Must be a valid date' }),
}));
export const DecimalStringSchema = z.string().regex(
  /^\d+(\.\d{1,4})?$/,
  'Must be a valid decimal with max 4 places'
);
export const CurrencySchema = z.enum(['EUR', 'USD', 'GBP', 'PLN'], {
  errorMap: () => ({ message: 'Invalid currency code' }),
});
export const VATRateSchema = z.enum(['0', '6', '21'], {
  errorMap: () => ({ message: 'VAT rate must be 0, 6, or 21 (Belgium)' }),
});

// ============================================================================
// ADDRESS SCHEMAS
// ============================================================================

export const AddressSchema = z.object({
  AddressType: z.string().min(1),
  Tav: z.string().optional(),
  Name: z.string().min(1, 'Address name required'),
  Street: z.string().min(1, 'Street required'),
  StreetNumber: z.string().min(1, 'Street number required'),
  Box: z.string().optional(),
  Zipcode: z.string().min(4, 'Valid zipcode required'),
  City: z.string().min(1, 'City required'),
  CountryCode: z.string().length(2, 'Valid 2-letter country code required'),
  Phone: z.string().optional(),
});

// ============================================================================
// PARTY (CUSTOMER/SUPPLIER) SCHEMAS
// ============================================================================

export const PartyCreateSchema = z.object({
  CommercialName: z.string().min(1, 'Company name required').max(255),
  VATNumber: z.string().optional(),
  PartyType: z.enum(['Customer', 'Supplier']),
  Addresses: z.array(AddressSchema).min(1, 'At least one address required'),
  Identifiers: z.array(z.object({
    IdentifierType: z.string().min(1),
    Identifier: z.string().min(1),
  })).optional(),
});

export const PartyUpdateSchema = PartyCreateSchema.partial();

// ============================================================================
// ORDER (INVOICE) SCHEMAS
// ============================================================================

export const OrderLineSchema = z.object({
  Description: z.string().min(1, 'Line description required').max(500),
  Quantity: z.coerce.number().positive('Quantity must be positive'),
  UnitPrice: DecimalStringSchema,
  VATPercentage: VATRateSchema,
  VATCode: z.string().optional(),
});

export const OrderCreateSchema = z.object({
  OrderNumber: z.string().min(1, 'Invoice number required'),
  OrderDate: ISODateSchema,
  DueDate: ISODateSchema,
  Supplier: UUIDSchema.describe('Supplier party ID'),
  Customer: UUIDSchema.describe('Customer party ID'),
  Currency: CurrencySchema,
  Lines: z.array(OrderLineSchema).min(1, 'At least one line required'),
  PaymentTerms: z.string().optional(),
  PaymentMethod: z.string().optional(),
}).refine(
  (data) => data.DueDate >= data.OrderDate,
  { message: 'Due date must be >= order date', path: ['DueDate'] }
);

export const OrderSendSchema = z.object({
  orderID: UUIDSchema,
  sendMethod: z.enum(['Peppol', 'Email', 'Both']).optional(),
});

export const PaymentRecordSchema = z.object({
  Amount: DecimalStringSchema.refine(
    (val) => parseFloat(val) > 0,
    'Payment amount must be positive'
  ),
  PaymentDate: ISODateSchema.refine(
    (date) => date <= new Date(),
    'Payment date cannot be in the future'
  ),
  PaymentMethod: z.string().min(1, 'Payment method required'),
  Reference: z.string().optional(),
});

// ============================================================================
// CREDIT NOTE SCHEMAS
// ============================================================================

export const CreditNoteLineSchema = z.object({
  Description: z.string().min(1, 'Line description required'),
  Quantity: z.coerce.number().positive(),
  UnitPrice: DecimalStringSchema,
  VATPercentage: VATRateSchema,
});

export const CreditNoteCreateSchema = z.object({
  OrderNumber: z.string().min(1, 'Credit note number required'),
  OrderDate: ISODateSchema,
  ReferencedOrderID: UUIDSchema.describe('Original invoice ID'),
  Supplier: UUIDSchema,
  Customer: UUIDSchema,
  Currency: CurrencySchema,
  Lines: z.array(CreditNoteLineSchema).min(1, 'At least one line required'),
  Reason: z.string().optional(),
});

// ============================================================================
// PRODUCT SCHEMAS
// ============================================================================

export const ProductCreateSchema = z.object({
  ProductName: z.string().min(1, 'Product name required'),
  Description: z.string().optional(),
  UnitPrice: DecimalStringSchema,
  Currency: CurrencySchema,
  VATPercentage: VATRateSchema,
  ProductCode: z.string().optional(),
});

// ============================================================================
// FINANCIAL TRANSACTION SCHEMAS
// ============================================================================

export const BankTransactionImportSchema = z.object({
  Transactions: z.array(z.object({
    TransactionDate: ISODateSchema,
    Amount: DecimalStringSchema,
    Currency: CurrencySchema,
    Reference: z.string().min(1, 'Transaction reference required'),
    Description: z.string().optional(),
  })).min(1, 'At least one transaction required'),
});

// ============================================================================
// PEPPOL SCHEMAS
// ============================================================================

export const PeppolRegistrationSchema = z.object({
  Identifier: z.string().min(1, 'Participant identifier required'),
  IdentifierType: z.enum(['VAT', 'GLN', 'DUNS']),
  ServiceMetadata: z.record(z.unknown()).optional(),
});

// ============================================================================
// WEBHOOK SCHEMAS
// ============================================================================

export const WebhookCreateSchema = z.object({
  Url: z.string().url('Must be a valid HTTPS URL').refine(
    (url) => url.startsWith('https://'),
    'Webhook URL must use HTTPS'
  ),
  Events: z.array(z.enum([
    'order.sent',
    'order.paid',
    'order.cancelled',
    'inbox.item.received',
    'inbox.item.confirmed',
    'transaction.imported',
  ])).min(1, 'At least one event required'),
  Status: z.enum(['Active', 'Inactive']).optional(),
});

// ============================================================================
// ACCOUNTING SCHEMAS
// ============================================================================

export const BookingEntrySchema = z.object({
  LineID: UUIDSchema,
  GLAccountCode: z.string().min(1, 'GL account code required'),
  Amount: DecimalStringSchema,
  Currency: CurrencySchema,
  Description: z.string().optional(),
});

export const BookingEntriesSchema = z.array(BookingEntrySchema).min(1);

// ============================================================================
// PAGINATION SCHEMAS
// ============================================================================

export const PaginationQuerySchema = z.object({
  skip: z.coerce.number().int().min(0).optional().default(0),
  take: z.coerce.number().int().min(1).max(100).optional().default(50),
});

// ============================================================================
// EXPORT ALL SCHEMAS
// ============================================================================

export const AllSchemas = {
  // Utilities
  UUID: UUIDSchema,
  ISODate: ISODateSchema,
  DecimalString: DecimalStringSchema,
  Currency: CurrencySchema,
  VATRate: VATRateSchema,

  // Party
  PartyCreate: PartyCreateSchema,
  PartyUpdate: PartyUpdateSchema,

  // Order
  OrderCreate: OrderCreateSchema,
  OrderSend: OrderSendSchema,
  PaymentRecord: PaymentRecordSchema,

  // Credit Note
  CreditNoteCreate: CreditNoteCreateSchema,

  // Product
  ProductCreate: ProductCreateSchema,

  // Transactions
  BankTransactionImport: BankTransactionImportSchema,

  // Peppol
  PeppolRegistration: PeppolRegistrationSchema,

  // Webhook
  WebhookCreate: WebhookCreateSchema,

  // Accounting
  BookingEntry: BookingEntrySchema,
  BookingEntries: BookingEntriesSchema,

  // Pagination
  PaginationQuery: PaginationQuerySchema,
} as const;
