/**
 * Billit API Type Definitions
 * Auto-generated from API documentation
 * Based on: https://docs.billit.be/reference
 */

// ============================================================================
// AUTHENTICATION
// ============================================================================

export interface OAuthTokenResponse {
  token_type: 'Bearer';
  expires_in: number; // Always 3600 (1 hour)
  access_token: string;
  refresh_token: string;
}

export interface TokenConfig {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  tokenType: 'Bearer';
}

// ============================================================================
// PARTIES (Customers/Suppliers)
// ============================================================================

export type PartyType = 'Customer' | 'Supplier';

export interface Address {
  AddressType: string;
  Tav?: string;
  Name: string;
  Street: string;
  StreetNumber: string;
  Box?: string;
  Zipcode: string;
  City: string;
  CountryCode: string;
  Phone?: string;
}

export interface Identifier {
  IdentifierType: string;
  Identifier: string;
}

export interface Party {
  PartyID: string;
  CommercialName: string;
  VATNumber?: string;
  PartyType: PartyType;
  Addresses: Address[];
  Identifiers: Identifier[];
  Contacts?: Contact[];
  CreatedDate: string;
  ModifiedDate: string;
}

export interface Contact {
  Name: string;
  Email?: string;
  Phone?: string;
  Role?: string;
}

export type PartyCreateInput = Omit<Party, 'PartyID' | 'CreatedDate' | 'ModifiedDate'>;

// ============================================================================
// ORDERS (Invoices & Credit Notes)
// ============================================================================

export type OrderType = 'SalesInvoice' | 'CreditNote' | 'PurchaseInvoice';
export type OrderStatus = 'Draft' | 'Sent' | 'Paid' | 'Cancelled' | 'Deleted';
export type DeliveryStatus = 'Awaiting' | 'Sent' | 'Delivered' | 'Failed' | 'Email' | 'Pending';

export interface OrderLine {
  LineID: string;
  Description: string;
  Quantity: number;
  UnitPrice: string; // Decimal as string
  VATPercentage: string; // e.g., "21" for Belgium
  VATCode: string; // Ventilation code
  VAT: string;
  LineTotal: string;
}

export interface Order {
  OrderID: string;
  OrderNumber: string;
  OrderDate: string; // ISO 8601
  DueDate: string; // ISO 8601
  OrderType: OrderType;
  Status: OrderStatus;
  DeliveryStatus: DeliveryStatus;
  Supplier: Party;
  Customer: Party;
  DeliveryParty?: Party;
  Currency: string; // ISO 4217 code
  Subtotal: string;
  VATTotal: string;
  Total: string; // GrandTotal
  Lines: OrderLine[];
  PaymentTerms?: string;
  PaymentMethod?: string;
  References?: OrderReference[];
  Payments: Payment[];
  Documents: Document[];
  ExternalData?: Record<string, unknown>;
  CreatedDate: string;
  ModifiedDate: string;
}

export interface OrderReference {
  ReferenceType: string;
  Reference: string;
}

export interface Payment {
  PaymentID: string;
  Amount: string;
  Currency: string;
  PaymentDate: string;
  PaymentMethod: string;
  Reference?: string;
}

export type OrderCreateInput = Omit<Order, 'OrderID' | 'Status' | 'DeliveryStatus' | 'CreatedDate' | 'ModifiedDate' | 'Payments' | 'Documents'>;

export interface OrderSendInput {
  orderID: string;
  sendMethod?: 'Peppol' | 'Email' | 'Both'; // Default: both
}

export interface PaymentRecordInput {
  Amount: string;
  PaymentDate: string;
  PaymentMethod: string;
  Reference?: string;
}

// ============================================================================
// DOCUMENTS
// ============================================================================

export interface Document {
  DocumentID: string;
  DocumentType: string;
  DocumentDate: string;
  FileID?: string;
  FileName?: string;
  MimeType?: string;
  Size?: number;
  Content?: string; // Base64 encoded
  CreatedDate: string;
}

// ============================================================================
// FILES
// ============================================================================

export interface FileMetadata {
  FileID: string;
  FileName: string;
  MimeType: string;
  Size: number;
  CreatedDate: string;
  Content?: Buffer; // When downloaded
}

// ============================================================================
// FINANCIAL TRANSACTIONS (Bank Transactions)
// ============================================================================

export interface FinancialTransaction {
  TransactionID: string;
  TransactionDate: string;
  Amount: string;
  Currency: string;
  Reference: string;
  Description?: string;
  Status: 'Pending' | 'Matched' | 'Unmatched';
  RelatedOrderID?: string;
  CreatedDate: string;
}

// ============================================================================
// PRODUCTS
// ============================================================================

export interface Product {
  ProductID: string;
  ProductName: string;
  Description?: string;
  UnitPrice: string;
  Currency: string;
  VATPercentage: string;
  ProductCode?: string;
  CreatedDate: string;
  ModifiedDate: string;
}

export type ProductCreateInput = Omit<Product, 'ProductID' | 'CreatedDate' | 'ModifiedDate'>;

// ============================================================================
// ACCOUNTING
// ============================================================================

export interface GLAccount {
  GLAccountID: string;
  AccountCode: string;
  AccountName: string;
  AccountType: string;
  Description?: string;
  CreatedDate: string;
}

export type GLAccountCreateInput = Omit<GLAccount, 'GLAccountID' | 'CreatedDate'>;

export interface BookingEntry {
  LineID: string;
  GLAccountCode: string;
  Amount: string;
  Currency: string;
  Description?: string;
}

// ============================================================================
// PEPPOL NETWORK
// ============================================================================

export interface PeppolParticipant {
  ParticipantID: string;
  Identifier: string; // VAT or other identifier
  IdentifierType: string;
  Status: 'Active' | 'Inactive' | 'Pending';
  ServiceMetadata?: Record<string, unknown>;
  CreatedDate: string;
  ModifiedDate: string;
}

export interface PeppolParticipantInfo {
  Identifier: string;
  IdentifierType: string;
  Status: 'Active' | 'Inactive';
  CompanyName?: string;
  SupportedDocumentTypes: string[];
  ServiceMetadata?: Record<string, unknown>;
}

// ============================================================================
// PEPPOL INBOX (Supplier Invoices)
// ============================================================================

export interface PeppolInboxItem {
  InboxItemID: string;
  DocumentID: string;
  DocumentType: 'Invoice' | 'CreditNote';
  SenderID: string;
  SenderName: string;
  DocumentNumber: string;
  DocumentDate: string;
  Amount: string;
  Currency: string;
  Status: 'Unread' | 'Read' | 'Confirmed' | 'Refused';
  ReceivedDate: string;
  ExpiryDate?: string;
  FileID?: string;
}

// ============================================================================
// WEBHOOKS
// ============================================================================

export type WebhookEvent = 
  | 'order.sent'
  | 'order.paid'
  | 'order.cancelled'
  | 'inbox.item.received'
  | 'inbox.item.confirmed'
  | 'transaction.imported';

export interface Webhook {
  WebhookID: string;
  Url: string;
  Events: WebhookEvent[];
  Status: 'Active' | 'Inactive' | 'Failed';
  Secret: string;
  CreatedDate: string;
  ModifiedDate: string;
  LastTriggeredDate?: string;
}

export type WebhookCreateInput = Omit<Webhook, 'WebhookID' | 'CreatedDate' | 'ModifiedDate' | 'LastTriggeredDate'>;

// ============================================================================
// ACCOUNTANT FEEDS (Export)
// ============================================================================

export interface AccountantFeed {
  FeedID: string;
  FeedName: string;
  Description?: string;
  Format: 'Coda' | 'Excel' | 'Json'; // Billit supports different formats
  Status: 'Active' | 'Inactive';
  CreatedDate: string;
  ModifiedDate: string;
}

export interface FeedItem {
  FeedItemID: string;
  OrderID: string;
  OrderNumber: string;
  Status: 'Pending' | 'Confirmed' | 'Failed';
  FileID: string;
  FileName: string;
  CreatedDate: string;
  DownloadedDate?: string;
}

// ============================================================================
// ACCOUNT & COMPANY
// ============================================================================

export interface AccountInformation {
  CompanyID: string;
  CompanyName: string;
  VAT Number: string;
  Email: string;
  Address: Address;
  Logo?: string;
  Website?: string;
  Phone?: string;
  CreatedDate: string;
}

export interface InvoiceSequence {
  SequenceID: string;
  SequenceName: string;
  NextNumber: number;
  Prefix?: string;
  Suffix?: string;
  Format: string; // e.g., "INV-{YYYY}-{#####}"
}

// ============================================================================
// API RESPONSE & ERROR TYPES
// ============================================================================

export interface ApiResponse<T> {
  data?: T;
  success: boolean;
  error?: ApiError;
  metadata?: {
    requestId: string;
    timestamp: string;
    version: string;
  };
}

export interface ApiError {
  Code: string;
  Message: string;
  Details?: Record<string, unknown>;
  TraceID?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  pageSize: number;
  pageNumber: number;
  hasMore: boolean;
}

// ============================================================================
// PLUGIN CONFIGURATION
// ============================================================================

export interface PluginConfig {
  environment: 'sandbox' | 'production';
  baseUrl?: string;
  readOnlyMode: boolean;
  apiTimeout: number;
  requireConfirmation: boolean;
  enableDryRun: boolean;
  maxRetries: number;
  retryDelayMs: number;
  maxConcurrentRequests: number;
  rateLimitPerMinute: number;
  logging: {
    level: 'debug' | 'info' | 'warn' | 'error';
    includeInvoiceDetails: boolean;
    includePartyDetails: boolean;
    includePaymentDetails: boolean;
  };
}

// ============================================================================
// SECURITY CONTEXT
// ============================================================================

export interface SecurityContext {
  sessionId: string;
  userId?: string;
  userConfirmed: boolean;
  confirmationTime?: Date;
  environment: 'sandbox' | 'production';
  readOnlyMode: boolean;
}
