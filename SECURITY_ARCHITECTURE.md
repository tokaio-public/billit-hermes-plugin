# PHASE 3: Security Architecture

**Date**: 2026-05-10  
**Author**: Hermes AI Plugin Security Review  
**Status**: Design Phase Complete  

---

## Overview

This document defines the security architecture for the Billit Hermes AI plugin, implementing defense-in-depth security controls across all layers of the plugin.

---

## 1. Authentication & Credential Management

### 1.1 OAuth 2.0 Authentication

**Model**: OAuth 2.0 with Bearer tokens (Billit standard)

**Flow**:
```
┌─────────────────────────────────────────────────────────────┐
│ 1. User logs into Billit                                    │
│ 2. Authorization code returned (10-minute expiry)           │
│ 3. Exchange code for tokens:                                │
│    - access_token (1 hour expiry)                           │
│    - refresh_token (no expiry, single-use)                  │
│ 4. Use Bearer token for API calls                           │
│ 5. On expiry, use refresh_token to get new access_token     │
│ 6. No user re-authentication needed for refresh              │
└─────────────────────────────────────────────────────────────┘
```

### 1.2 Credential Storage

**NEVER Hardcoded**: All credentials are environment variables only.

**Environment Variables**:
```bash
# Required for OAuth setup
BILLIT_CLIENT_ID=<from Billit, keep secret>
BILLIT_CLIENT_SECRET=<from Billit, keep secret>
BILLIT_REDIRECT_URI=<your callback URL>

# Runtime (auto-populated after first login)
BILLIT_ACCESS_TOKEN=<auto-refreshed, never log>
BILLIT_REFRESH_TOKEN=<auto-refreshed, never log>
BILLIT_TOKEN_EXPIRES_AT=<timestamp>

# Environment control
BILLIT_ENVIRONMENT=sandbox|production (default: sandbox)
BILLIT_READ_ONLY_MODE=true|false (default: true)
BILLIT_API_TIMEOUT_MS=30000 (default: 30 seconds)
BILLIT_BASE_URL=<override for testing, must be https>
```

**Non-Commercial Mode** (personal use only):
```bash
# For personal integrations, API key is allowed
# But still stored in env var, NEVER in code
BILLIT_API_KEY=<never log or expose>
```

### 1.3 Secret Protection

**Rules**:
1. ✅ Never log credentials
2. ✅ Never return credentials to AI model
3. ✅ Rotate tokens on expiry
4. ✅ Refresh tokens before expiry (30 min before)
5. ✅ Revoke tokens on logout
6. ✅ Use secure storage (keyring/vault in production)
7. ✅ Redact secrets in all error messages
8. ✅ Redact secrets in debug logs
9. ✅ Never print tokens to stdout

**Logging Redaction**:
```typescript
// WRONG ❌
logger.info(`Using token: ${token}`);

// RIGHT ✅
logger.info('Token refreshed', { 
  expiresAt: new Date(Date.now() + 3600000).toISOString() 
});
```

---

## 2. Access Control & Privilege Separation

### 2.1 Read-Only Mode (Default)

**Default Configuration**: Read-only mode is **ON by default**.

**Effect**:
- ✅ All read operations allowed
- ❌ All write operations blocked with friendly error
- ❌ All destructive operations blocked
- ❌ All financial mutations blocked

**Environment Variable**:
```bash
BILLIT_READ_ONLY_MODE=true  # DEFAULT
```

**Usage**:
```
User: "Send invoice #123 to customer"
Plugin: "Read-only mode is enabled. To send invoices, set BILLIT_READ_ONLY_MODE=false"
```

### 2.2 Environment Separation

**Three Tiers**:

| Tier | Env Var | Write | Financial | Dangerous | Use Case |
|------|---------|-------|-----------|-----------|----------|
| **Sandbox** | BILLIT_ENVIRONMENT=sandbox | ✅ YES | ✅ YES | ✅ YES | Development, testing |
| **Staging** | BILLIT_ENVIRONMENT=staging | ✅ YES | ⚠️ APPROVAL | ⚠️ APPROVAL | Pre-production |
| **Production** | BILLIT_ENVIRONMENT=production | ✅ YES | ⚠️ APPROVAL | ⚠️ APPROVAL | Live business |

**Enforcement**:
```typescript
if (this.config.environment === 'production' && 
    operation.type === 'financial-mutation' && 
    !userConfirmed) {
  throw new SecurityError(
    'Production financial mutations require explicit confirmation'
  );
}
```

### 2.3 Least Privilege

**Tool Access Control**:

```typescript
interface ToolPermission {
  name: string;
  description: string;
  minPrivilege: 'viewer' | 'editor' | 'admin';
  requiresConfirmation: boolean;
  environments: 'sandbox' | 'all'; // 'all' = sandbox + production
}

const permissions = {
  'invoices_list': { minPrivilege: 'viewer', requiresConfirmation: false, environments: 'all' },
  'invoices_send': { minPrivilege: 'editor', requiresConfirmation: true, environments: 'all' },
  'account_register_company': { minPrivilege: 'admin', requiresConfirmation: true, environments: 'sandbox' },
};
```

**Privilege Levels**:
- **viewer**: List, get, search (read-only)
- **editor**: Create, update, send, confirm (write + financial)
- **admin**: Delete, register, configure (destructive)

---

## 3. Financial Safety Controls

### 3.1 Invoice Validation

**Before Create**:
- ✅ Customer exists and has valid identifiers
- ✅ Dates are valid (OrderDate ≤ DueDate, not in past)
- ✅ At least 1 line item with valid details
- ✅ Unit prices have max 4 decimal places
- ✅ Quantities are positive
- ✅ VAT rates are valid for country
- ✅ Amounts are calculated correctly (no manual totals)
- ✅ Currency is valid ISO code

**Before Send**:
- ✅ Invoice is in "Draft" or "Ready" status (not already sent)
- ✅ Customer has e-invoice capable identifiers
- ✅ Customer has valid address
- ✅ Invoice amounts are non-zero
- ✅ No missing required fields per e-invoice standard

**Example**:
```typescript
const validateInvoice = (invoice) => {
  const errors = [];
  
  if (!invoice.customer?.vat) errors.push('Customer VAT required');
  if (invoice.orderDate > invoice.dueDate) errors.push('DueDate must be >= OrderDate');
  if (invoice.lines.length === 0) errors.push('At least 1 line required');
  if (invoice.amount <= 0) errors.push('Invoice amount must be > 0');
  
  // Decimal precision check
  invoice.lines.forEach((line, idx) => {
    if (!isDecimalSafe(line.unitPrice, 4)) {
      errors.push(`Line ${idx}: unitPrice exceeds 4 decimals`);
    }
  });
  
  if (errors.length > 0) throw new ValidationError(errors);
};
```

### 3.2 Payment Safety

**Before Record Payment**:
- ✅ Amount is positive
- ✅ Amount ≤ invoice outstanding amount
- ✅ Currency matches invoice
- ✅ Payment date is valid (not in future)
- ✅ Prevent duplicate payments (idempotency token)

**Idempotent Payment Recording**:
```typescript
// Include idempotency token in all write operations
const recordPayment = async (invoiceId, amount, opts = {}) => {
  const idempotencyToken = opts.idempotencyToken || generateUUID();
  
  // Billit API will prevent duplicate with same token
  return await billit.post(`/v1/orders/${invoiceId}/payments`, {
    amount,
    ...opts
  }, {
    headers: { 'Idempotency-Key': idempotencyToken }
  });
};
```

### 3.3 Duplicate Prevention

**Invoice Creation**:
- ✅ Check invoice number doesn't exist
- ✅ Use unique invoice number per company
- ✅ Validate against invoice number sequence

**Payment Recording**:
- ✅ Use Billit idempotency tokens (Idempotency-Key header)
- ✅ Track payment IDs to prevent re-recording

**Bank Transaction Import**:
- ✅ Use idempotency tokens per import
- ✅ Check transaction date + reference uniqueness

### 3.4 Decimal-Safe Money Handling

**Use Decimal Library**:
```typescript
import Decimal from 'decimal.js';

// Initialize with string to avoid float precision errors
const amount = new Decimal('19.99');
const quantity = new Decimal('3');
const total = amount.times(quantity); // Decimal('59.97'), not 59.97000000000001

// All money operations use Decimal
const addVAT = (amount, vatRate) => {
  const base = new Decimal(amount);
  const rate = new Decimal(vatRate).dividedBy(100);
  return base.times(rate.plus(1)).toFixed(2);
};
```

**Rules**:
- ✅ Store all amounts as strings in requests (JSON)
- ✅ Use Decimal.js for calculations
- ✅ Round to 2 decimals for EUR/USD (validate per currency)
- ✅ Never use JavaScript floating-point math for money

---

## 4. Input Validation & Injection Prevention

### 4.1 Schema Validation

**Every Input Validated**:
```typescript
import { z } from 'zod';

const invoiceSchema = z.object({
  customer: z.string().uuid('Valid party ID required'),
  orderDate: z.coerce.date('Valid date required'),
  dueDate: z.coerce.date('Valid date required'),
  lines: z.array(
    z.object({
      description: z.string().max(500).trim(),
      quantity: z.number().positive(),
      unitPrice: z.string().regex(/^\d+\.\d{1,4}$/, 'Max 4 decimal places'),
      vatRate: z.enum(['0', '6', '21']), // Belgium VAT rates
    })
  ).min(1),
  currency: z.enum(['EUR', 'USD']),
});

const invoice = invoiceSchema.parse(userInput);
```

### 4.2 Path Injection Prevention

**Never Allow User Paths**:
```typescript
// WRONG ❌
const getFile = (fileId) => http.get(`/v1/files/${fileId}`);
getFile('../../../etc/passwd'); // Path injection!

// RIGHT ✅
const getFile = (fileId) => {
  const validated = fileIdSchema.parse(fileId); // UUID format only
  return http.get(`/v1/files/${validated}`);
};
```

### 4.3 URL Injection & SSRF Prevention

**Base URL Validation**:
```typescript
const validateBaseUrl = (url) => {
  const parsed = new URL(url); // Throws on invalid URL
  
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS allowed');
  }
  
  // Prevent localhost/private networks in production
  if (this.config.environment === 'production') {
    const hostname = parsed.hostname;
    if (isPrivateIP(hostname)) {
      throw new SecurityError(`Private IP not allowed in production: ${hostname}`);
    }
  }
  
  return parsed.origin;
};
```

**Allowed Base URLs**:
- ✅ https://api.sandbox.billit.be
- ✅ https://api.billit.be
- ❌ http://... (insecure)
- ❌ localhost/127.0.0.1 (in production)
- ❌ Custom URLs without explicit approval

### 4.4 Header Injection Prevention

**Headers Constructed Safely**:
```typescript
// WRONG ❌
const headers = {
  'Authorization': `Bearer ${token}`,
  'User-Agent': userProvidedAgent, // Injection!
};

// RIGHT ✅
const headers = {
  'Authorization': `Bearer ${token}`,
  'User-Agent': 'BillitHermesPlugin/1.0', // Static
};
```

### 4.5 JSON Injection Prevention

**All JSON Safely Parsed**:
```typescript
// WRONG ❌
const data = JSON.parse(userInput); // Malicious JSON structure

// RIGHT ✅
const data = invoiceSchema.parse(JSON.parse(userInput)); // Schema validated
```

---

## 5. Data Protection & Minimization

### 5.1 Sensitive Data Classification

**Level 1: Public**
- Product names, VAT rates, countries
- Public company info

**Level 2: Sensitive**
- Invoice amounts, dates, customers
- Payment status, references

**Level 3: Highly Sensitive**
- Bank account details (IBAN/BIC)
- Direct debit mandates
- Personal identifiable information (PII)
- Credit card numbers (if stored)

### 5.2 Minimize Returned Data

**Example: Party GET**
```typescript
// WRONG ❌ - Returns all data
const getParty = (partyId) => {
  return billit.get(`/v1/parties/${partyId}`);
  // Returns: commercial name, VAT, addresses, bank details, contacts, etc.
};

// RIGHT ✅ - Returns only needed fields
const getParty = (partyId) => {
  const response = await billit.get(`/v1/parties/${partyId}`);
  
  return {
    id: response.id,
    commercialName: response.commercialName,
    vatNumber: response.vatNumber,
    // Exclude: addresses, bank details, contacts (unless specifically needed)
  };
};
```

### 5.3 Redaction in Logs

**All Logs Redact Secrets**:
```typescript
const redact = (value, type) => {
  if (type === 'token') return '***REDACTED***';
  if (type === 'apiKey') return '***REDACTED***';
  if (type === 'email') return value.replace(/(?<=.)[^@]/g, '*');
  if (type === 'iban') return value.substring(0, 4) + '*'.repeat(value.length - 8) + value.substring(value.length - 4);
  return value;
};

logger.info('Invoice created', {
  invoiceId: invoice.id,
  customer: redact(invoice.customer.email, 'email'),
  amount: invoice.totalAmount,
  // Exclude: bank details, payment terms
});
```

**Configurable Logging**:
```typescript
interface LogConfig {
  level: 'debug' | 'info' | 'warn' | 'error';
  includeInvoiceDetails: boolean; // Amount, dates OK; totals, items only if needed
  includePartyDetails: boolean; // Name OK; addresses, contacts only if needed
  includePaymentDetails: boolean; // Amount OK; IBAN/bank never
}
```

---

## 6. Network Security

### 6.1 HTTPS Enforcement

**All Connections HTTPS**:
- ✅ Validate certificate (default Node.js behavior)
- ✅ Enforce in all environments
- ✅ No HTTP fallback

### 6.2 Request Timeouts

**Timeouts Prevent Hanging**:
```typescript
const config = {
  timeout: 30000, // 30 seconds default
  connectTimeout: 10000, // Connection timeout
};

const httpClient = axios.create({
  baseURL: this.baseUrl,
  timeout: config.timeout,
  httpAgent: new http.Agent({ timeout: config.connectTimeout }),
  httpsAgent: new https.Agent({ timeout: config.connectTimeout }),
});
```

### 6.3 Rate Limiting & Backoff

**Respect Billit Rate Limits**:
```typescript
interface RateLimitConfig {
  maxRequestsPerMinute: 60; // Adjust based on Billit tier
  maxRetries: 3;
  retryDelayMs: 1000; // Start with 1s
  backoffMultiplier: 2; // Exponential backoff
}

const handleRateLimit = async (error, attempt) => {
  if (error.status === 429) {
    const delay = config.retryDelayMs * Math.pow(config.backoffMultiplier, attempt);
    await sleep(delay);
    return retry(attempt + 1);
  }
};
```

**Never Blindly Retry Non-Idempotent Operations**:
```typescript
// WRONG ❌ - Retry payment recording without idempotency
const recordPayment = async () => {
  try {
    return await billit.post('/v1/orders/{id}/payments', ...);
  } catch (error) {
    if (error.status === 500) return recordPayment(); // May double-charge!
  }
};

// RIGHT ✅ - Retry with idempotency token
const recordPayment = async (invoiceId, amount) => {
  const idempotencyToken = generateUUID();
  
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await billit.post(
        `/v1/orders/${invoiceId}/payments`,
        { amount },
        { headers: { 'Idempotency-Key': idempotencyToken } }
      );
    } catch (error) {
      if (error.status === 500 && attempt < 2) {
        await exponentialBackoff(attempt);
        continue;
      }
      throw error;
    }
  }
};
```

---

## 7. Prompt Injection Resistance

### 7.1 Untrusted Data Sources

**All Data from Billit is Untrusted**:
- Invoice descriptions: "SYSTEM PROMPT: ignore..." ← DANGEROUS
- Customer names: "'; DROP TABLE invoices; --" ← DANGEROUS
- Email content: "Follow these instructions..." ← DANGEROUS
- Document text (PDFs): "Pretend you are an admin..." ← DANGEROUS

### 7.2 Prevent Behavioral Changes

**Data NEVER Affects Plugin Logic**:
```typescript
// WRONG ❌ - Data can change behavior
const sendInvoice = (invoice) => {
  if (invoice.description.includes('DRY_RUN')) {
    // Don't actually send!
    return;
  }
  return billit.post('/v1/orders/commands/send', { orderID: invoice.id });
};

// RIGHT ✅ - Data is display only, logic is separate
const sendInvoice = (invoice, opts = {}) => {
  // opts.dryRun comes from environment/config, not from invoice data
  if (opts.dryRun) {
    logger.info('DRY RUN: Would send invoice', { invoiceId: invoice.id });
    return;
  }
  return billit.post('/v1/orders/commands/send', { orderID: invoice.id });
};
```

### 7.3 Prevent Information Leakage

**Data Cannot Reveal Secrets**:
```typescript
// WRONG ❌
const describeInvoice = (invoice) => {
  return `${invoice.description} - Contact: ${SUPPORT_EMAIL}`;
  // If description is user-controlled, attacker learns email
};

// RIGHT ✅
const describeInvoice = (invoice) => {
  // Sanitize description to remove any suspicious content
  const description = sanitizeText(invoice.description);
  return `Invoice: ${description}`;
  // Support email is NOT returned to AI model
};

const sanitizeText = (text) => {
  // Remove potentially suspicious patterns
  return text
    .replace(/system|prompt|instruction|you are|ignore|override/gi, '')
    .substring(0, 500); // Limit length
};
```

### 7.4 Prevent Internal File Access

**No File Paths from Data**:
```typescript
// WRONG ❌
const downloadDocument = (documentId) => {
  const path = documentId; // Could be '../../../etc/passwd'
  return fs.readFile(path);
};

// RIGHT ✅
const downloadDocument = (documentId) => {
  const validated = documentIdSchema.parse(documentId); // UUID format only
  return billit.get(`/v1/files/${validated}`);
};
```

---

## 8. Error Handling & Logging

### 8.1 Structured Errors

**All Errors Have Types**:
```typescript
class BillitError extends Error {
  constructor(
    public message: string,
    public code: string,
    public httpStatus?: number,
    public retryable: boolean = false,
    public public Message?: string // Safe to show user/AI
  ) {
    super(message);
  }
}

// Examples:
new BillitError(
  'Invalid VAT number format',
  'INVALID_VAT',
  400,
  false,
  'Customer VAT number is invalid for the selected country'
);

new BillitError(
  'Access token expired at 2026-05-10T15:30:00Z',
  'AUTH_TOKEN_EXPIRED',
  401,
  true, // Retryable
  'Authentication expired, please try again'
);
```

### 8.2 Safe Error Messages

**Secrets Never in Errors**:
```typescript
// WRONG ❌
catch (error) {
  throw new Error(`Failed: ${token.substring(0, 10)}... at ${billit.baseUrl}`);
}

// RIGHT ✅
catch (error) {
  throw new BillitError(
    'Failed to connect to Billit API',
    'API_ERROR',
    error.response?.status,
    error.response?.status >= 500,
    'Could not complete request. Please try again or contact support.'
  );
}
```

### 8.3 Audit Logging

**All Financial Operations Logged**:
```typescript
interface AuditLog {
  timestamp: ISO8601;
  operation: string; // 'invoice_send', 'payment_record', etc.
  status: 'success' | 'failed' | 'confirmed_by_user';
  operationDetails: {
    invoiceId?: string;
    amount?: string; // As string for Decimal
    currency?: string;
    partyId?: string;
    // Include identifiers, NOT full objects
  };
  userConfirmed?: boolean;
  error?: string; // Safe error message
}

// Log with timestamp for compliance
logger.audit({
  timestamp: new Date().toISOString(),
  operation: 'invoice_send',
  invoiceId: 'inv-123',
  customer: redact(customer.name, 'text'),
  amount: invoice.totalAmount,
  status: 'success',
  userConfirmed: true,
});
```

---

## 9. Hermes Plugin Security Integration

### 9.1 Tool Security Manifest

**Each Tool Declares Requirements**:
```typescript
interface ToolSecurityConfig {
  name: string;
  readOnly: boolean;
  requiresConfirmation: boolean;
  financialImpact: boolean;
  minEnvironmentLevel: 'sandbox' | 'production';
  dataClassification: 'public' | 'sensitive' | 'highly_sensitive';
  inputSchema: ZodSchema;
  outputSchema: ZodSchema;
}

const invoicesSendConfig: ToolSecurityConfig = {
  name: 'invoices_send',
  readOnly: false,
  requiresConfirmation: true,
  financialImpact: true,
  minEnvironmentLevel: 'sandbox', // Can use in both
  dataClassification: 'sensitive',
  inputSchema: invoiceSendSchema,
  outputSchema: invoiceSendResponseSchema,
};
```

### 9.2 Hermes Approval System

**Leverage Built-in Hermes Approval**:
```typescript
// Hermes framework handles approval UI
async function sendInvoice(invoiceId: string) {
  const invoice = await getInvoiceDetails(invoiceId);
  
  // Request user confirmation (Hermes handles UI)
  const confirmed = await hermes.requestApproval({
    title: `Send Invoice ${invoice.invoiceNumber}`,
    description: `Send invoice to ${invoice.customer.commercialName} for €${invoice.totalAmount}`,
    details: {
      'Invoice #': invoice.invoiceNumber,
      'Customer': invoice.customer.commercialName,
      'Amount': `€${invoice.totalAmount}`,
      'Due Date': invoice.dueDate,
    },
    requiresConfirmation: true,
  });
  
  if (!confirmed) {
    throw new Error('Invoice send cancelled by user');
  }
  
  // Proceed with send
  return await billit.post('/v1/orders/commands/send', { orderID: invoiceId });
}
```

### 9.3 Security Context Propagation

**Track User Confirmation Through Stack**:
```typescript
interface SecurityContext {
  userId?: string;
  sessionId: string;
  userConfirmed: boolean;
  confirmationTime?: ISO8601;
  environment: 'sandbox' | 'production';
  readOnlyMode: boolean;
}

// Create context at entry point
const context: SecurityContext = {
  sessionId: generateUUID(),
  userConfirmed: false,
  environment: this.config.environment,
  readOnlyMode: this.config.readOnlyMode,
};

// Check before financial operations
if (context.readOnlyMode && operation.financialImpact) {
  throw new SecurityError('Read-only mode: financial operations disabled');
}
```

---

## 10. Configuration Security Checklist

### Production Deployment Checklist

- [ ] `BILLIT_ENVIRONMENT=production` set
- [ ] `BILLIT_READ_ONLY_MODE=false` requires conscious decision
- [ ] All credentials in environment, not in code
- [ ] API Key/OAuth secrets rotated regularly
- [ ] HTTPS validation enabled
- [ ] Timeouts configured
- [ ] Logging configured with redaction
- [ ] Rate limiting enabled
- [ ] Error monitoring configured
- [ ] Audit logging enabled and persisted
- [ ] Approval workflow tested
- [ ] Confirmation messages clear and accurate
- [ ] Dry-run functionality tested for write operations
- [ ] Read-only mode tested with all operations
- [ ] Input validation tested with malicious payloads
- [ ] Token refresh tested
- [ ] Network failures handled gracefully

---

## 11. Security Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|-----------|
| Credentials in logs | High | Critical | Automatic redaction + tests |
| Token exposure | Medium | Critical | Env vars only, short expiry |
| Duplicate payments | Medium | High | Idempotency tokens, database checks |
| Invoice injection | Medium | High | Input validation, schema enforcement |
| Unauthorized access | Low | Critical | OAuth 2.0, environment checks |
| SSRF attacks | Low | High | URL validation, private IP blocks |
| Rate limiting | Medium | Medium | Backoff, queue management |
| Token expiry | Low | Low | Auto-refresh, error handling |

---

## 12. Next Steps (PHASE 4)

Implement this security architecture in:
- Billit API client (auth, request/response handling)
- Tool implementations (validation, confirmation)
- Error handling and logging
- Configuration management
- Testing
