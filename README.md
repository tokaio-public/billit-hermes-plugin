# Billit Hermes AI Plugin

A production-grade Hermes AI plugin for secure, robust integration with the Billit API.

## Overview

This plugin exposes comprehensive Billit API functionality through safe, well-tested Hermes tools, including:

- **Parties Management**: Create and manage customers and suppliers
- **Sales Invoices**: Draft, create, send, and manage sales invoices
- **Credit Notes**: Issue and manage credit notes
- **Purchase Invoices**: Receive and process supplier invoices
- **Payments**: Record and manage payments
- **Products**: Manage product catalog
- **Bank Transactions**: Import and track financial transactions
- **Accounting Export**: Export data for accounting systems
- **Peppol Network**: Register and manage e-invoice capabilities
- **Webhooks**: Subscribe to business events
- **Account Management**: Configure company and account settings

## Security Features

✅ **No hardcoded credentials** - All secrets via environment variables  
✅ **Read-only mode by default** - Explicit opt-in for write operations  
✅ **OAuth 2.0 authentication** - Secure token-based access  
✅ **Automatic token refresh** - Handles expiry transparently  
✅ **Input validation** - Zod schemas for all user inputs  
✅ **Confirmation workflow** - Explicit approval for financial operations  
✅ **Idempotency protection** - Prevents duplicate operations  
✅ **Rate limiting** - Respects API limits with exponential backoff  
✅ **Automatic redaction** - Secrets never logged or returned  
✅ **Decimal-safe money handling** - Uses Decimal.js for accuracy  
✅ **HTTPS only** - Network security enforced  
✅ **Audit logging** - All financial operations tracked  

## Installation

```bash
npm install
```

## Configuration

Copy `.env.example` to `.env` and fill in your Billit credentials:

```bash
cp .env.example .env
```

### Required Environment Variables

**OAuth 2.0 (Recommended)**:
```bash
BILLIT_CLIENT_ID=your_client_id_from_billit
BILLIT_CLIENT_SECRET=your_client_secret_from_billit
BILLIT_REDIRECT_URI=https://your-app.com/callback
BILLIT_ENVIRONMENT=sandbox|production
```

**Or: API Key (non-commercial use only)**:
```bash
BILLIT_API_KEY=your_api_key_from_billit
```

### Optional Configuration

```bash
BILLIT_READ_ONLY_MODE=true              # Default: enable read-only (recommended)
BILLIT_API_TIMEOUT_MS=30000             # Request timeout
LOG_LEVEL=info                           # Logging: debug|info|warn|error
ENABLE_AUDIT_LOGGING=true               # Audit trail for compliance
```

See `.env.example` for comprehensive configuration options.

## Build

```bash
npm run build
```

TypeScript output goes to `dist/`.

## Development

```bash
npm run dev     # Watch mode compilation
npm run lint    # Run ESLint
npm run format  # Format with Prettier
```

## Usage

### Basic Initialization

```typescript
import {
  initializePlugin,
  executeTool,
  getAvailableTools,
  shutdown,
} from './src/index';

// Initialize the plugin
await initializePlugin();

// List available tools
const tools = getAvailableTools();

// Execute a tool
const parties = await executeTool('parties_list', {});

// Shutdown when done
await shutdown();
```

### Example: Create and Send Invoice

```typescript
// 1. Create a customer
const customer = await executeTool('parties_create', {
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
});

// 2. Get next invoice number
const { nextNumber } = await executeTool('invoices_get_invoice_number', {});

// 3. Create invoice
const invoice = await executeTool('invoices_create', {
  OrderNumber: `INV-${nextNumber}`,
  OrderDate: new Date().toISOString(),
  DueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  Supplier: 'your_party_id',
  Customer: customer.PartyID,
  Currency: 'EUR',
  Lines: [
    {
      Description: 'Professional Services',
      Quantity: 10,
      UnitPrice: '100.00',
      VATPercentage: '21',
      VATCode: 'VAT_21',
    },
  ],
});

// 4. Send invoice (requires confirmation)
const result = await executeTool('invoices_send', {
  invoiceId: invoice.OrderID,
  sendMethod: 'Peppol',
}, true); // userConfirmed = true
```

## Testing

### Run Unit Tests

```bash
npm test
npm test:watch    # Watch mode
npm test:coverage # With coverage report
```

### Manual Testing

```bash
# Set up sandbox environment
export BILLIT_ENVIRONMENT=sandbox
export BILLIT_READ_ONLY_MODE=true

# Run tests
npm test
```

**Important**: Never test with production credentials or real data!

## Architecture

```
src/
├── index.ts                 # Main entry point
├── config.ts               # Configuration management
├── types/
│   ├── index.ts           # API type definitions
│   └── errors.ts          # Error types
├── schemas/
│   └── index.ts           # Zod validation schemas
├── client/
│   └── billit-client.ts   # HTTP client with auth & rate limiting
├── auth/
│   └── auth-manager.ts    # OAuth 2.0 token management
├── logging/
│   └── logger.ts          # Logger with secret redaction
├── utils/
│   └── index.ts           # Helper functions (money, validation, etc.)
└── tools/
    ├── registry.ts        # Tool registration & execution
    ├── parties.ts         # Party management tools
    ├── invoices.ts        # Invoice tools
    ├── payments.ts        # Payment tools (template)
    ├── credit-notes.ts    # Credit note tools (template)
    └── ...                # Other tool modules
```

## Tool Categories

### Core Tools (Implemented)
- ✅ `parties_*` - Customer/Supplier management
- ✅ `invoices_*` - Sales invoice lifecycle
- 🚧 `payments_*` - Payment recording
- 🚧 `credit_notes_*` - Credit note management

### Extended Tools (Template Ready)
- 📋 `purchase_invoices_*` - Supplier invoice processing
- 📋 `products_*` - Product management
- 📋 `bank_transactions_*` - Financial transaction import
- 📋 `accounting_export_*` - GL account & journal export
- 📋 `peppol_*` - E-invoice network management
- 📋 `webhooks_*` - Event subscriptions
- 📋 `account_*` - Company settings
- 📋 `utility_*` - Search & lookup

## Security Considerations

### Read-Only Mode (Default)

All write operations are disabled by default. Enable explicitly:

```bash
BILLIT_READ_ONLY_MODE=false
```

### Confirmation Workflow

Financial and destructive operations require explicit confirmation:

```typescript
// This will throw ConfirmationRequiredError without userConfirmed
await executeTool('invoices_send', { invoiceId }, false);

// Execute only after user approves
await executeTool('invoices_send', { invoiceId }, true);
```

### Environment Separation

Always test in sandbox before production:

```bash
# Sandbox (safe)
BILLIT_ENVIRONMENT=sandbox

# Production (real transactions)
BILLIT_ENVIRONMENT=production
```

### Logging & Audit

All logs automatically redact secrets. Sensitive operations are audited:

```bash
# View audit log
tail -f logs/audit.log

# Configure audit
ENABLE_AUDIT_LOGGING=true
AUDIT_LOG_FILE=./logs/audit.log
```

## Error Handling

The plugin uses structured error types:

```typescript
import {
  BillitError,
  ValidationError,
  AuthenticationError,
  SecurityError,
  RateLimitError,
} from './src/types/errors';

try {
  await executeTool('invoices_send', input, false);
} catch (error) {
  if (error instanceof SecurityError) {
    console.log('Security check failed:', error.message);
  } else if (error instanceof ValidationError) {
    console.log('Invalid input:', error.details);
  } else if (error instanceof RateLimitError) {
    console.log('Rate limited until:', error.resetTime);
  }
}
```

## API Coverage

| Domain | Status | Tool Count |
|--------|--------|-----------|
| Parties | ✅ Complete | 4 |
| Invoices | ✅ Complete | 7 |
| Payments | 🚧 Template | 2 |
| Credit Notes | 🚧 Template | 4 |
| Purchase Invoices | 📋 Planned | 4 |
| Products | 📋 Planned | 3 |
| Bank Transactions | 📋 Planned | 3 |
| Accounting Export | 📋 Planned | 9 |
| Peppol Network | 📋 Planned | 4 |
| Webhooks | 📋 Planned | 4 |
| Account | 📋 Planned | 3 |
| Utilities | 📋 Planned | 3 |

**Total**: 60+ tools planned

## Contributing

Tool implementations follow a consistent pattern. To add new tools:

1. Create `src/tools/domain.ts`
2. Import `createTool` from `./registry`
3. Define tools with full schema validation
4. Export tool array
5. Register in `src/index.ts`

See `src/tools/parties.ts` and `src/tools/invoices.ts` for examples.

## Documentation

- [SECURITY.md](./SECURITY.md) - Security architecture & controls
- [API_COVERAGE_DESIGN.md](./API_COVERAGE_DESIGN.md) - Complete API endpoint mapping
- [TESTING.md](./TESTING.md) - Testing guide
- [CONFIGURATION.md](./CONFIGURATION.md) - Detailed configuration reference

## Troubleshooting

### "No credentials found"
```
Error: No authentication configured
```
Set `BILLIT_CLIENT_ID`/`BILLIT_CLIENT_SECRET` or `BILLIT_API_KEY` in `.env`

### "Read-only mode enabled"
```
SecurityError: Read-only mode: financial operations disabled
```
Set `BILLIT_READ_ONLY_MODE=false` to enable write operations

### "Rate limit exceeded"
```
RateLimitError: Rate limit exceeded: 60/60 requests/minute
```
The plugin automatically retries with exponential backoff. Configure with:
```bash
MAX_RETRIES=5
RETRY_DELAY_MS=1000
```

### "Token expired"
```
AuthenticationError: Access token expired
```
The plugin automatically refreshes tokens. If it fails, check:
- `BILLIT_REFRESH_TOKEN` is set
- OAuth credentials are still valid
- Network connectivity to Billit

## License

MIT

## Support

For issues with the plugin:
- Check the [Security documentation](./SECURITY.md)
- Review [API coverage](./API_COVERAGE_DESIGN.md)
- Run tests: `npm test`

For Billit API issues:
- Visit https://docs.billit.be/
- Contact support@billit.eu

## Production Readiness Checklist

Before deploying to production:

- [ ] Tested all tools in sandbox environment
- [ ] Configured read-only mode appropriately
- [ ] Enabled audit logging
- [ ] Verified environment variables are secure
- [ ] Tested token refresh flow
- [ ] Configured rate limiting appropriately
- [ ] Set up error monitoring/alerting
- [ ] Reviewed security documentation
- [ ] Load tested with expected volume
- [ ] Prepared rollback procedure
