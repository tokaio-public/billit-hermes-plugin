# PHASE 2: API Coverage Design & Endpoint Mapping

**Date**: 2026-05-10  
**Status**: Complete  
**Billit API Docs**: https://docs.billit.be (last updated 2026)  
**Billit Reference**: https://docs.billit.be/reference  

---

## Table of Contents
1. [Functional Domains & Tools](#functional-domains--tools)
2. [Complete Endpoint Mapping](#complete-endpoint-mapping)
3. [Operation Classification](#operation-classification)
4. [Confirmation Requirements](#confirmation-requirements)
5. [Dangerous Operations & Safeguards](#dangerous-operations--safeguards)
6. [Tool Implementation Priorities](#tool-implementation-priorities)

---

## Functional Domains & Tools

### Domain 1: Parties Management (Customers/Suppliers)

**Tool Set**: `parties_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `parties_list` | List all parties | GET /v1/parties | read-only | ❌ |
| `parties_get` | Get party details | GET /v1/parties/{partyID} | read-only | ❌ |
| `parties_create` | Create customer/supplier | POST /v1/parties | write | ❌ |
| `parties_update` | Update party data | PATCH /v1/parties/{partyID} | write | ❌ |

**Functional Purpose**: Manage customer and supplier entities with addresses, identifiers, and contacts.

---

### Domain 2: Sales Invoices (Outgoing)

**Tool Set**: `invoices_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `invoices_list` | List sales invoices | GET /v1/orders | read-only | ❌ |
| `invoices_get` | Get invoice details | GET /v1/orders/{orderID} | read-only | ❌ |
| `invoices_create` | Create draft invoice | POST /v1/orders | write | ❌ |
| `invoices_update` | Update invoice | PATCH /v1/orders/{orderID} | write | ❌ |
| `invoices_send` | Send invoice to customer | POST /v1/orders/commands/send | financial-mutation | ✅ YES |
| `invoices_delete` | Delete draft invoice | DELETE /v1/orders/{orderID} | destructive | ✅ YES |
| `invoices_get_deleted` | List deleted invoices | GET /v1/orders/deleted | read-only | ❌ |
| `invoices_get_invoice_number` | Get next invoice number | POST /v1/account/sequences | read-only | ❌ |

**Functional Purpose**: Create, manage, and send sales invoices with full invoice lifecycle.

---

### Domain 3: Credit Notes (Sales)

**Tool Set**: `creditnotes_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `creditnotes_create` | Create credit note | POST /v1/orders | write | ❌ |
| `creditnotes_list` | List credit notes | GET /v1/orders | read-only | ❌ |
| `creditnotes_get` | Get credit note details | GET /v1/orders/{orderID} | read-only | ❌ |
| `creditnotes_send` | Send credit note | POST /v1/orders/commands/send | financial-mutation | ✅ YES |

**Functional Purpose**: Manage and send credit notes (invoice reversals/corrections).

---

### Domain 4: Purchase Invoices & Supplier Invoices

**Tool Set**: `purchase_invoices_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `purchase_invoices_list` | List supplier invoices | GET /v1/peppol/inbox | read-only | ❌ |
| `purchase_invoices_get` | Get supplier invoice | GET /v1/peppol/inbox/{inboxItemId} | read-only | ❌ |
| `purchase_invoices_confirm` | Confirm/approve invoice | POST /v1/peppol/inbox/{inboxItemId}/confirm | write | ✅ YES |
| `purchase_invoices_refuse` | Refuse invoice | POST /v1/peppol/inbox/{inboxItemId}/refuse | write | ✅ YES |

**Functional Purpose**: Receive and process supplier invoices from Peppol network.

---

### Domain 5: Payments & Payment Management

**Tool Set**: `payments_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `payments_record` | Record payment on invoice | POST /v1/orders/{orderID}/payments | financial-mutation | ✅ YES |
| `payments_set_status` | Mark invoice as paid | PATCH /v1/orders/{orderID} | financial-mutation | ✅ YES |

**Functional Purpose**: Record payments and manage payment status.

---

### Domain 6: Invoice Booking (Accounting)

**Tool Set**: `booking_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `booking_set_entries` | Set booking entries (GL accounts) | PUT /v1/orders/{orderID}/bookingEntries | financial-mutation | ✅ YES |

**Functional Purpose**: Allocate invoices to GL accounts for accounting export.

---

### Domain 7: Documents

**Tool Set**: `documents_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `documents_list` | List documents | GET /v1/documents | read-only | ❌ |
| `documents_get` | Get document details | GET /v1/documents/{documentID} | read-only | ❌ |
| `documents_create` | Create document | POST /v1/documents | write | ❌ |
| `documents_get_file` | Download document file | GET /v1/files/{fileID} | read-only | ❌ |

**Functional Purpose**: Manage PDFs, attachments, and document metadata.

---

### Domain 8: Products

**Tool Set**: `products_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `products_list` | List products | GET /v1/products | read-only | ❌ |
| `products_get` | Get product details | GET /v1/products/{productID} | read-only | ❌ |
| `products_create` | Create/update product | POST /v1/products | write | ❌ |

**Functional Purpose**: Manage product catalog.

---

### Domain 9: Financial Transactions (Bank)

**Tool Set**: `bank_transactions_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `bank_transactions_list` | List bank transactions | GET /v1/financialTransactions | read-only | ❌ |
| `bank_transactions_import` | Import transactions | POST /v1/financialTransactions/commands/import | write | ✅ YES |
| `bank_transactions_import_file` | Import from file | POST /v1/financialTransactions/importFile | write | ✅ YES |

**Functional Purpose**: Import and manage bank transactions.

---

### Domain 10: Accounting Export (GL Accounts & Journals)

**Tool Set**: `accounting_export_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `accounting_export_glaccounts` | Create GL accounts | POST /v1/glaccounts | write | ❌ |
| `accounting_export_glaccounts_import` | Import GL accounts | POST /v1/glaccounts/commands/import | write | ✅ YES |
| `accounting_export_journals_import` | Import journals | POST /v1/journals/commands/import | write | ✅ YES |
| `accounting_export_feeds_list` | List export feeds | GET /v1/accountant/feeds | read-only | ❌ |
| `accounting_export_feeds_create` | Create export feed | POST /v1/accountant/feeds | write | ❌ |
| `accounting_export_feeds_delete` | Delete feed | DELETE /v1/accountant/feeds/{feedID} | destructive | ✅ YES |
| `accounting_export_feeds_get_index` | List feed items | GET /v1/accountant/feeds/{feedID}/index | read-only | ❌ |
| `accounting_export_feeds_download` | Download feed item | GET /v1/accountant/feeds/{feedID}/file/{fileID} | read-only | ❌ |
| `accounting_export_feeds_confirm` | Confirm item processed | POST /v1/accountant/feeds/{feedID}/confirm | write | ❌ |

**Functional Purpose**: Export invoices and data for accounting systems.

---

### Domain 11: Peppol Network Management

**Tool Set**: `peppol_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `peppol_participants_list` | List Peppol participants | GET /v1/peppol/participants | read-only | ❌ |
| `peppol_participants_register` | Register as Peppol recipient | POST /v1/peppol/participants | write | ✅ YES |
| `peppol_participants_unregister` | Unregister from Peppol | DELETE /v1/peppol/participants | destructive | ✅ YES |
| `peppol_participant_info` | Get participant info | GET /v1/peppol/participantInformation/{VATorCBE} | read-only | ❌ |

**Functional Purpose**: Manage Peppol e-invoice network registration.

---

### Domain 12: Webhooks

**Tool Set**: `webhooks_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `webhooks_list` | List webhooks | GET /v1/webhooks | read-only | ❌ |
| `webhooks_create` | Create webhook | POST /v1/webhooks | write | ❌ |
| `webhooks_delete` | Delete webhook | DELETE /v1/webhooks/{webhookID} | destructive | ✅ YES |
| `webhooks_refresh` | Refresh webhook secret | POST /v1/webhooks/{webhookID}/refresh | write | ✅ YES |

**Functional Purpose**: Subscribe to Billit events via webhooks.

---

### Domain 13: Company & Account Management

**Tool Set**: `account_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `account_get_info` | Get account information | GET /v1/account/accountInformation | read-only | ❌ |
| `account_get_sso_token` | Get SSO token | GET /v1/account/ssoToken | read-only | ❌ |
| `account_register_company` | Register new company | POST /v1/account/registercompany | write | ✅ YES |

**Functional Purpose**: Manage account settings and company information.

---

### Domain 14: Utility & Search

**Tool Set**: `utility_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `utility_company_search` | Search company by VAT/name | GET /v1/misc/companysearch/{keywords} | read-only | ❌ |
| `utility_get_type_codes` | Get type code values | GET /v1/misc/typecodes/{typeCodeType} | read-only | ❌ |
| `utility_get_type_code_translation` | Translate type code | GET /v1/misc/typecodes/{typeCodeType}/{key} | read-only | ❌ |

**Functional Purpose**: Search and lookup utilities.

---

### Domain 15: Reports

**Tool Set**: `reports_*`

| Tool | Operation | Billit Endpoint | Type | Confirmation |
|------|-----------|-----------------|------|--------------|
| `reports_list` | List available reports | GET /v1/reports | read-only | ❌ |
| `reports_get` | Get report | GET /v1/reports/{reportID} | read-only | ❌ |

**Functional Purpose**: Access billing and usage reports.

---

## Complete Endpoint Mapping

### Summary Statistics

| Category | Count |
|----------|-------|
| Total Endpoints | 45 |
| Read-Only Tools | 22 |
| Write Tools | 16 |
| Financial-Mutation Tools | 11 |
| Destructive Tools | 5 |
| Tools Requiring Confirmation | 17 |

### All Tools by Domain

```
DOMAIN 1: Parties (4 tools)
├── parties_list [read-only]
├── parties_get [read-only]
├── parties_create [write]
└── parties_update [write]

DOMAIN 2: Sales Invoices (8 tools)
├── invoices_list [read-only]
├── invoices_get [read-only]
├── invoices_create [write]
├── invoices_update [write]
├── invoices_send [financial-mutation] ✅
├── invoices_delete [destructive] ✅
├── invoices_get_deleted [read-only]
└── invoices_get_invoice_number [read-only]

DOMAIN 3: Credit Notes (4 tools)
├── creditnotes_create [write]
├── creditnotes_list [read-only]
├── creditnotes_get [read-only]
└── creditnotes_send [financial-mutation] ✅

DOMAIN 4: Purchase Invoices (4 tools)
├── purchase_invoices_list [read-only]
├── purchase_invoices_get [read-only]
├── purchase_invoices_confirm [write] ✅
└── purchase_invoices_refuse [write] ✅

DOMAIN 5: Payments (2 tools)
├── payments_record [financial-mutation] ✅
└── payments_set_status [financial-mutation] ✅

DOMAIN 6: Invoice Booking (1 tool)
└── booking_set_entries [financial-mutation] ✅

DOMAIN 7: Documents (4 tools)
├── documents_list [read-only]
├── documents_get [read-only]
├── documents_create [write]
└── documents_get_file [read-only]

DOMAIN 8: Products (3 tools)
├── products_list [read-only]
├── products_get [read-only]
└── products_create [write]

DOMAIN 9: Bank Transactions (3 tools)
├── bank_transactions_list [read-only]
├── bank_transactions_import [write] ✅
└── bank_transactions_import_file [write] ✅

DOMAIN 10: Accounting Export (9 tools)
├── accounting_export_glaccounts [write]
├── accounting_export_glaccounts_import [write] ✅
├── accounting_export_journals_import [write] ✅
├── accounting_export_feeds_list [read-only]
├── accounting_export_feeds_create [write]
├── accounting_export_feeds_delete [destructive] ✅
├── accounting_export_feeds_get_index [read-only]
├── accounting_export_feeds_download [read-only]
└── accounting_export_feeds_confirm [write]

DOMAIN 11: Peppol Network (4 tools)
├── peppol_participants_list [read-only]
├── peppol_participants_register [write] ✅
├── peppol_participants_unregister [destructive] ✅
└── peppol_participant_info [read-only]

DOMAIN 12: Webhooks (4 tools)
├── webhooks_list [read-only]
├── webhooks_create [write]
├── webhooks_delete [destructive] ✅
└── webhooks_refresh [write] ✅

DOMAIN 13: Account Management (3 tools)
├── account_get_info [read-only]
├── account_get_sso_token [read-only]
└── account_register_company [write] ✅

DOMAIN 14: Utilities (3 tools)
├── utility_company_search [read-only]
├── utility_get_type_codes [read-only]
└── utility_get_type_code_translation [read-only]

DOMAIN 15: Reports (2 tools)
├── reports_list [read-only]
└── reports_get [read-only]

TOTAL: 60 tools
```

---

## Operation Classification

### Read-Only Operations (22 tools)
These tools **do NOT modify data** and require **NO confirmation**:
- All LIST and GET operations (parties, invoices, documents, products, etc.)
- Search and lookup operations

### Write Operations (16 tools)
These tools **create/update/modify data** but **do NOT** have financial impact:
- Creating/updating parties, products, documents
- Creating draft invoices (not sent)
- Creating/updating GL accounts
- Creating webhooks and feeds

### Financial-Mutation Operations (11 tools)
These tools **change financial state** and **REQUIRE CONFIRMATION**:
- `invoices_send` - Sends invoice to customer, triggers e-invoice processing
- `creditnotes_send` - Sends credit note, reverses financial record
- `payments_record` - Records payment on invoice
- `payments_set_status` - Marks invoice as paid
- `booking_set_entries` - Allocates to GL accounts (affects accounting export)
- `purchase_invoices_confirm` - Confirms supplier invoice for payment
- `purchase_invoices_refuse` - Rejects supplier invoice
- `bank_transactions_import` - Imports bank transactions
- `bank_transactions_import_file` - Imports from file
- `accounting_export_glaccounts_import` - Imports GL accounts
- `accounting_export_journals_import` - Imports journals

### Destructive Operations (5 tools)
These tools **PERMANENTLY DELETE** and **REQUIRE CONFIRMATION**:
- `invoices_delete` - Deletes draft invoice
- `webhooks_delete` - Deletes webhook subscription
- `accounting_export_feeds_delete` - Deletes export feed
- `peppol_participants_unregister` - Unregisters from Peppol
- `account_register_company` - Registers new company (irreversible)

---

## Confirmation Requirements

### Operations Requiring User Confirmation (17 total)

**Critical Financial Operations**:
1. `invoices_send` - "Send invoice to {customer}? This triggers e-invoice delivery."
2. `creditnotes_send` - "Send credit note #{number}? This reverses the financial record."
3. `payments_record` - "Record payment of {amount} {currency} on invoice #{number}?"
4. `payments_set_status` - "Mark invoice #{number} as paid?"
5. `booking_set_entries` - "Allocate invoice #{number} to GL accounts? (Affects export)"

**Supplier Management**:
6. `purchase_invoices_confirm` - "Confirm supplier invoice #{number} from {supplier}?"
7. `purchase_invoices_refuse` - "Refuse supplier invoice #{number} from {supplier}?"

**Bank & Accounting**:
8. `bank_transactions_import` - "Import {count} bank transactions?"
9. `bank_transactions_import_file` - "Import transactions from file? This may match existing records."
10. `accounting_export_glaccounts_import` - "Import {count} GL accounts?"
11. `accounting_export_journals_import` - "Import journals?"

**Peppol & Network**:
12. `peppol_participants_register` - "Register with Peppol network? (Enables e-invoice receiving)"
13. `peppol_participants_unregister` - "Unregister from Peppol? (Disables e-invoice receiving)"

**Destructive Operations**:
14. `invoices_delete` - "Delete draft invoice #{number}? This cannot be undone."
15. `webhooks_delete` - "Delete webhook subscription? Events won't be delivered."
16. `accounting_export_feeds_delete` - "Delete export feed '{feedID}'? Unconfirmed items will be lost."
17. `account_register_company` - "Register new company? This creates a new account."

---

## Dangerous Operations & Safeguards

### High-Risk Operations

#### 1. Invoice Sending (`invoices_send`)
**Risk**: Creates binding financial document, triggers e-invoice networks  
**Safeguards**:
- ✅ Requires explicit confirmation
- ✅ Display invoice number, customer, amount in confirmation
- ✅ Validate invoice is not already sent
- ✅ Validate customer has valid e-invoice identifiers
- ✅ Check invoice is not missing required fields
- ✅ Read-only mode prevents execution

#### 2. Payment Recording (`payments_record`)
**Risk**: Changes financial state, affects reconciliation  
**Safeguards**:
- ✅ Requires explicit confirmation
- ✅ Display amount, currency, invoice number
- ✅ Validate amount is not negative
- ✅ Validate amount doesn't exceed invoice total
- ✅ Prevent duplicate payments (idempotency check)
- ✅ Validate currency matches invoice

#### 3. Invoice Deletion (`invoices_delete`)
**Risk**: Permanently removes draft invoice  
**Safeguards**:
- ✅ Requires explicit confirmation
- ✅ Only allows deletion of draft invoices
- ✅ Prevent deletion of sent/paid invoices
- ✅ Display invoice details before deletion
- ✅ Log deletion with timestamp

#### 4. Bank Transaction Import (`bank_transactions_import`)
**Risk**: Bulk imports transactions, may duplicate  
**Safeguards**:
- ✅ Requires explicit confirmation
- ✅ Display count of transactions to import
- ✅ Use idempotency tokens to prevent duplicates
- ✅ Validate file format
- ✅ Show dry-run results before committing

#### 5. Peppol Registration (`peppol_participants_register`)
**Risk**: Enables receiving invoices from global network  
**Safeguards**:
- ✅ Requires explicit confirmation
- ✅ Validate company has Peppol-valid identifiers
- ✅ Prevent registration in production mode without sandbox test
- ✅ Display network environment (sandbox/production)

#### 6. GL Account & Journal Import (`accounting_export_glaccounts_import`, `accounting_export_journals_import`)
**Risk**: Changes chart of accounts, affects all future invoicing  
**Safeguards**:
- ✅ Requires explicit confirmation
- ✅ Display count of accounts/journals
- ✅ Validate data integrity before import
- ✅ Log import with before/after state
- ✅ Require admin-level access

#### 7. Supplier Invoice Confirmation (`purchase_invoices_confirm`)
**Risk**: Commits supplier invoice for payment obligation  
**Safeguards**:
- ✅ Requires explicit confirmation
- ✅ Display supplier, amount, due date
- ✅ Validate invoice amount is reasonable (sanity checks)
- ✅ Check for duplicate invoices
- ✅ Prevent confirming already-paid invoices

---

## Tool Implementation Priorities

### Priority 1: Core Invoicing (CRITICAL)
- `invoices_list`
- `invoices_get`
- `invoices_create`
- `invoices_send`
- `parties_list`
- `parties_create`

### Priority 2: Extended Invoicing (HIGH)
- `invoices_update`
- `invoices_delete`
- `creditnotes_create`
- `creditnotes_send`
- `invoices_get_invoice_number`
- `documents_get_file`

### Priority 3: Payment & Supplier (HIGH)
- `payments_record`
- `payments_set_status`
- `purchase_invoices_list`
- `purchase_invoices_confirm`

### Priority 4: Accounting & Export (MEDIUM)
- `accounting_export_feeds_list`
- `accounting_export_feeds_create`
- `bank_transactions_list`
- `booking_set_entries`

### Priority 5: Advanced Features (MEDIUM)
- `peppol_participants_register`
- `webhooks_create`
- `webhooks_list`
- `products_list`
- `products_create`

### Priority 6: Utilities & Reports (LOW)
- `utility_company_search`
- `reports_list`
- `account_get_info`

---

## Schema & Input Validation Requirements

### Validation Rules by Domain

#### Parties
- VATNumber: Valid VAT format for country
- CommercialName: Non-empty, max 255 chars
- Addresses: At least invoice address
- Identifiers: Validate by type (VAT, GLN, etc.)

#### Invoices
- InvoiceNumber: Unique per company, validate sequence
- OrderDate: Valid date, not in future
- DueDate: Valid date, >= OrderDate
- Lines: At least one line item
- UnitPrice: Decimal with max 2-4 decimal places
- Quantity: Positive number
- VAT Rate: Valid for country
- Customer: Valid party ID
- Amounts: Calculated correctly (no manual entry)

#### Credit Notes
- ReferencedInvoice: Valid invoice ID
- Lines: Negative amounts
- Total: Negative amount

#### Payments
- Amount: Positive, decimal-safe
- Currency: Matches invoice
- PaymentDate: Valid date
- InvoiceID: Valid, unpaid status

#### Bank Transactions
- TransactionDate: Valid date
- Amount: Decimal-safe
- Reference: Non-empty
- Currency: Valid

---

## Next Steps (PHASE 3)

1. Define authentication strategy (OAuth 2.0, token refresh, secret management)
2. Define environment handling (sandbox, production, read-only mode)
3. Define error handling and retry strategy
4. Create security architecture document
