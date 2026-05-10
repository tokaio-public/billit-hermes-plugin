# Testing Guide

This document describes the testing strategy, setup, and execution for the Billit Hermes AI Plugin.

## Testing Overview

The plugin includes:
- **Unit Tests** - Individual components (utilities, validation, error handling)
- **Integration Tests** - Tool execution with mocked API
- **Security Tests** - Read-only mode, confirmation workflow, secret redaction
- **Error Tests** - All error scenarios and retry logic

## Quick Start

```bash
# Run all tests
npm test

# Run tests in watch mode
npm test:watch

# Generate coverage report
npm test:coverage

# Run specific test file
npm test schemas.test.ts

# Run tests matching pattern
npm test --testNamePattern="PartyCreateSchema"
```

## Test Structure

```
tests/
├── setup.ts              # Jest configuration
├── schemas.test.ts       # Input validation tests
├── errors.test.ts        # Error type tests
├── utils.test.ts         # Utility function tests
├── auth.test.ts          # OAuth token management
├── config.test.ts        # Configuration loading
├── logger.test.ts        # Logging and redaction
├── client.test.ts        # HTTP client and retries
├── tools/
│   ├── parties.test.ts   # Party management tools
│   ├── invoices.test.ts  # Invoice tools
│   └── registry.test.ts  # Tool registry
└── integration/
    ├── full-workflow.test.ts     # End-to-end workflows
    └── error-scenarios.test.ts   # Error handling
```

## Unit Tests

### Input Validation (schemas.test.ts)

Tests Zod schema validation for all user inputs:

```typescript
describe('PartyCreateSchema', () => {
  it('should validate correct party data', () => {
    const validParty = { /* ... */ };
    const result = AllSchemas.PartyCreate.safeParse(validParty);
    expect(result.success).toBe(true);
  });

  it('should reject party without commercial name', () => {
    const invalidParty = { /* missing CommercialName */ };
    const result = AllSchemas.PartyCreate.safeParse(invalidParty);
    expect(result.success).toBe(false);
  });
});
```

**Test Coverage**:
- ✅ Valid input acceptance
- ✅ Required field validation
- ✅ Type validation (enums, dates, numbers)
- ✅ Format validation (VAT, IBAN, email, URL)
- ✅ Decimal precision (max 4 places for money)
- ✅ Business logic (due date >= order date)
- ✅ Negative amounts rejected
- ✅ Future dates rejected for payments

Run:
```bash
npm test schemas.test.ts
```

### Error Types (errors.test.ts)

Tests all custom error classes and retry logic:

```typescript
describe('AuthenticationError', () => {
  it('should set HTTP status to 401', () => {
    const error = new AuthenticationError();
    expect(error.httpStatus).toBe(401);
  });

  it('should be retryable', () => {
    const error = new AuthenticationError();
    expect(error.retryable).toBe(true);
  });
});
```

**Test Coverage**:
- ✅ Error class creation
- ✅ HTTP status codes correct
- ✅ Retryable flag set properly
- ✅ Details/context preserved
- ✅ Error hierarchy (extends BillitError)

Run:
```bash
npm test errors.test.ts
```

### Utility Functions (utils.test.ts)

Tests all helper functions:

```typescript
describe('Money Handling', () => {
  it('should calculate VAT correctly', () => {
    const amount = createMoney('100.00');
    const vat = calculateVAT(amount, '21');
    expect(vat.toString()).toBe('21.00');
  });

  it('should format money to 2 decimals', () => {
    const money = createMoney('100.5');
    expect(formatMoney(money)).toBe('100.50');
  });
});
```

**Test Coverage**:
- ✅ Money creation and operations
- ✅ VAT calculation (0%, 6%, 21%)
- ✅ Decimal precision (never float)
- ✅ VAT number validation
- ✅ Email/URL validation
- ✅ Date comparisons
- ✅ Text sanitization

Run:
```bash
npm test utils.test.ts
```

## Configuration Tests

Tests environment variable loading and validation:

```typescript
describe('Configuration', () => {
  it('should load from environment', () => {
    process.env.BILLIT_ENVIRONMENT = 'sandbox';
    const cfg = config.getConfig();
    expect(cfg.environment).toBe('sandbox');
  });

  it('should validate credentials are set', () => {
    delete process.env.BILLIT_CLIENT_ID;
    expect(() => config.validateCredentials()).toThrow();
  });
});
```

Run:
```bash
npm test config.test.ts
```

## Logger Tests

Tests logging and secret redaction:

```typescript
describe('Logger', () => {
  it('should redact access tokens', () => {
    const entry = logger.formatLogEntry('info', 'Test', {
      accessToken: 'secret123',
    });
    expect(entry).toContain('***TOKEN_REDACTED***');
    expect(entry).not.toContain('secret123');
  });

  it('should redact IBANs preserving first/last chars', () => {
    const entry = logger.formatLogEntry('info', 'Test', {
      iban: 'BE12345678901234',
    });
    expect(entry).toMatch(/BE\*+78901234/);
  });
});
```

Run:
```bash
npm test logger.test.ts
```

## Tool Tests

### Party Tools (tools/parties.test.ts)

```typescript
describe('Parties Tools', () => {
  let mockClient: jest.Mocked<BillitClient>;

  beforeEach(() => {
    mockClient = mocked(billitClient);
  });

  it('partiesListTool should fetch parties', async () => {
    mockClient.get.mockResolvedValueOnce([
      { PartyID: '1', CommercialName: 'ACME' },
    ]);

    const result = await executeTool('parties_list', { skip: 0, take: 50 });
    expect(result).toHaveLength(1);
    expect(result[0].CommercialName).toBe('ACME');
  });

  it('partiesCreateTool should create party', async () => {
    mockClient.post.mockResolvedValueOnce({
      PartyID: 'new-id',
      CommercialName: 'New Corp',
    });

    const result = await executeTool('parties_create', {
      CommercialName: 'New Corp',
      PartyType: 'Customer',
    });
    expect(result.PartyID).toBe('new-id');
  });
});
```

Run:
```bash
npm test tools/parties.test.ts
```

### Invoice Tools (tools/invoices.test.ts)

```typescript
describe('Invoice Tools', () => {
  it('invoicesSendTool should require confirmation', async () => {
    expect(() =>
      executeTool('invoices_send', { invoiceId: 'id' }, false)
    ).toThrow(SecurityError);
  });

  it('invoicesSendTool should succeed with confirmation', async () => {
    mockClient.get.mockResolvedValueOnce(/* invoice data */);
    mockClient.post.mockResolvedValueOnce({ success: true });

    const result = await executeTool(
      'invoices_send',
      { invoiceId: 'id' },
      true // confirmed
    );
    expect(result.success).toBe(true);
  });

  it('invoicesDeleteTool should prevent deleting sent invoices', async () => {
    mockClient.get.mockResolvedValueOnce({
      OrderID: 'id',
      Status: 'Sent',
    });

    expect(() =>
      executeTool('invoices_delete', { invoiceId: 'id' }, true)
    ).toThrow(SecurityError);
  });
});
```

Run:
```bash
npm test tools/invoices.test.ts
```

## Integration Tests

### Full Workflow Test

```typescript
describe('Full Workflow - Create and Send Invoice', () => {
  it('should execute complete invoice lifecycle', async () => {
    // 1. Create customer
    const customer = await executeTool('parties_create', {
      CommercialName: 'Customer Corp',
      PartyType: 'Customer',
    });

    // 2. Create invoice
    const invoice = await executeTool('invoices_create', {
      OrderNumber: 'INV-001',
      Customer: customer.PartyID,
      Lines: [/* ... */],
    });

    // 3. Send invoice
    const sent = await executeTool(
      'invoices_send',
      { invoiceId: invoice.OrderID },
      true // confirmation
    );

    expect(sent.success).toBe(true);
  });
});
```

Run:
```bash
npm test integration/full-workflow.test.ts
```

### Error Scenarios

```typescript
describe('Error Scenarios', () => {
  it('should handle 401 with retry', async () => {
    mockClient.get
      .mockRejectedValueOnce(new AuthenticationError())
      .mockResolvedValueOnce(/* success */);

    // Should auto-retry on 401
    const result = await executeTool('parties_list', {});
    expect(mockClient.get).toHaveBeenCalledTimes(2);
  });

  it('should not retry 400 validation error', async () => {
    mockClient.get.mockRejectedValueOnce(
      new ValidationError('Invalid input')
    );

    expect(() =>
      executeTool('parties_list', {})
    ).rejects.toThrow(ValidationError);

    expect(mockClient.get).toHaveBeenCalledTimes(1); // No retry
  });

  it('should handle rate limiting with backoff', async () => {
    const resetTime = new Date(Date.now() + 60000);
    mockClient.get.mockRejectedValueOnce(new RateLimitError(resetTime));

    expect(() =>
      executeTool('parties_list', {})
    ).rejects.toThrow(RateLimitError);
  });
});
```

Run:
```bash
npm test integration/error-scenarios.test.ts
```

## Security Tests

### Read-Only Mode

```typescript
describe('Read-Only Mode', () => {
  beforeEach(() => {
    process.env.BILLIT_READ_ONLY_MODE = 'true';
  });

  it('should block write operations', async () => {
    expect(() =>
      executeTool('parties_create', { /* data */ })
    ).rejects.toThrow('Read-only mode enabled');
  });

  it('should allow read operations', async () => {
    // Should not throw
    await executeTool('parties_list', {});
  });
});
```

### Confirmation Workflow

```typescript
describe('Confirmation Workflow', () => {
  it('should require confirmation for invoice_send', async () => {
    expect(() =>
      executeTool('invoices_send', { invoiceId: 'id' }, false)
    ).rejects.toThrow();
  });

  it('should execute with confirmation', async () => {
    const result = await executeTool(
      'invoices_send',
      { invoiceId: 'id' },
      true
    );
    expect(result).toBeDefined();
  });
});
```

### Secret Redaction

```typescript
describe('Secret Redaction', () => {
  it('should not log access tokens', () => {
    logger.info('Test', { accessToken: 'secret123' });
    // Check logs don't contain 'secret123'
    expect(logContent).not.toContain('secret123');
  });

  it('should not return secrets in errors', () => {
    try {
      throw new AuthenticationError();
    } catch (error) {
      const message = error.message;
      expect(message).not.toContain('token');
    }
  });
});
```

## Running Tests

### All Tests
```bash
npm test
```

### Watch Mode (re-run on file change)
```bash
npm test:watch
```

### Coverage Report
```bash
npm test:coverage
```

Coverage thresholds:
- Branches: 70%
- Functions: 70%
- Lines: 70%
- Statements: 70%

### Specific Test File
```bash
npm test schemas.test.ts
```

### Test Pattern
```bash
npm test --testNamePattern="PartyCreateSchema"
```

### Debug Mode
```bash
node --inspect-brk node_modules/jest/bin/jest.js --runInBand
```

Then open `chrome://inspect` in Chrome DevTools.

## Mocking

### Mock BillitClient

```typescript
jest.mock('../src/client/billit-client');
import { billitClient } from '../src/client/billit-client';

const mockClient = mocked(billitClient);

beforeEach(() => {
  mockClient.get.mockResolvedValueOnce({ /* data */ });
  mockClient.post.mockResolvedValueOnce({ /* response */ });
});
```

### Mock Config

```typescript
jest.mock('../src/config');
import { config } from '../src/config';

beforeEach(() => {
  (config.isReadOnlyMode as jest.Mock).mockReturnValueOnce(false);
  (config.getMaxInvoiceAmount as jest.Mock).mockReturnValueOnce('10000.00');
});
```

### Mock Logger

```typescript
jest.mock('../src/logging/logger');
import { logger } from '../src/logging/logger';

(logger.info as jest.Mock).mockImplementation(() => {});
```

## Continuous Integration

### GitHub Actions Example

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: '18'
      - run: npm install
      - run: npm test:coverage
      - uses: codecov/codecov-action@v2
```

## Test Guidelines

### Writing Tests

1. **One assertion per test** (or closely related)
   ```typescript
   // Good
   it('should validate party', () => {
     expect(result.success).toBe(true);
   });

   // Avoid
   it('should handle party and invoice', () => {
     expect(partyResult.success).toBe(true);
     expect(invoiceResult.success).toBe(true);
   });
   ```

2. **Use descriptive names**
   ```typescript
   // Good
   it('should reject invoice with negative amount')

   // Avoid
   it('should reject invalid amount')
   ```

3. **Test one behavior**
   ```typescript
   describe('PartyCreateSchema', () => {
     // Validation tests
     it('should require commercial name', () => { ... });
     it('should require address', () => { ... });

     // Not: it('should validate everything', () => { ... })
   });
   ```

4. **Setup/Teardown properly**
   ```typescript
   beforeEach(() => {
     jest.clearAllMocks();
     process.env.BILLIT_ENVIRONMENT = 'sandbox';
   });

   afterEach(() => {
     jest.restoreAllMocks();
   });
   ```

## Troubleshooting

### Tests Timeout
```
Jest: Timeout - Async callback was not invoked
```
Solution: Check mock returns promises correctly:
```typescript
mockClient.get.mockResolvedValueOnce(data);  // ✅ Returns resolved promise
mockClient.get.mockReturnValueOnce(data);     // ❌ Returns data directly
```

### Mock Not Working
```
ReferenceError: Cannot access config before initialization
```
Solution: Mock before importing:
```typescript
jest.mock('../src/config');
import { config } from '../src/config';
```

### Environment Variables
```
Error: No credentials found
```
Solution: Check `tests/setup.ts` sets test environment:
```typescript
process.env.BILLIT_ENVIRONMENT = 'sandbox';
process.env.BILLIT_CLIENT_ID = 'test-id';
```

## Next Steps

- Add more integration tests for remaining tools
- Add performance tests for large datasets
- Add load tests for rate limiting
- Set up code coverage CI reporting
