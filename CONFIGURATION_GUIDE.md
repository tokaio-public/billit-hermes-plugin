# Configuration Guide - Billit Hermes AI Plugin

## Overview

This guide covers all configuration options for the Billit Hermes AI plugin, including environment setup, authentication, logging, and runtime behavior.

---

## Environment Variables

### Required Variables

#### Billit API Authentication

```bash
# OAuth 2.0 Credentials (Primary Authentication)
BILLIT_OAUTH_CLIENT_ID=your_client_id_here
BILLIT_OAUTH_CLIENT_SECRET=your_client_secret_here
BILLIT_OAUTH_TOKEN_URL=https://api.billit.be/oauth/authorize
BILLIT_OAUTH_REDIRECT_URI=http://localhost:3000/callback

# OR API Key (Non-commercial only)
BILLIT_API_KEY=your_api_key_here
```

#### Environment Selection

```bash
# Sandbox (testing) or production
BILLIT_ENVIRONMENT=sandbox  # or 'production'

# Sandbox API endpoints
BILLIT_SANDBOX_BASE_URL=https://api.sandbox.billit.be/v3

# Production API endpoints
BILLIT_PRODUCTION_BASE_URL=https://api.billit.be/v3
```

### Optional Variables

#### Logging Configuration

```bash
# Log level: debug, info, warn, error
LOG_LEVEL=info

# Log output format: json, text
LOG_FORMAT=text

# Enable/disable audit logging
ENABLE_AUDIT_LOG=true

# Audit log file path
AUDIT_LOG_PATH=./logs/audit.log
```

#### Rate Limiting

```bash
# Requests per minute
RATE_LIMIT_PER_MINUTE=60

# Enable rate limiting
ENABLE_RATE_LIMITING=true
```

#### Security

```bash
# Enable read-only mode (disables all write operations)
READ_ONLY_MODE=false

# Require confirmation for high-risk operations
REQUIRE_CONFIRMATION=true

# Confirmation timeout (seconds)
CONFIRMATION_TIMEOUT=300

# Secret redaction patterns
REDACT_SECRETS=true
```

#### Token Management

```bash
# OAuth token refresh interval (seconds before expiry)
TOKEN_REFRESH_INTERVAL=300

# Maximum token refresh attempts
MAX_TOKEN_REFRESH_ATTEMPTS=3

# Token cache TTL (seconds)
TOKEN_CACHE_TTL=3600
```

#### Retry Configuration

```bash
# Maximum retries for failed requests
MAX_RETRIES=3

# Initial retry delay (milliseconds)
INITIAL_RETRY_DELAY=1000

# Maximum retry delay (milliseconds)
MAX_RETRY_DELAY=30000
```

---

## Setup Instructions

### 1. Installation

```bash
# Clone the repository
git clone https://github.com/tokaio-public/billit-hermes-plugin.git
cd billit-hermes-plugin

# Install dependencies
npm install

# Verify installation
npm test
```

### 2. Environment Configuration

Create a `.env` file in the project root:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```bash
# Billit API Setup
BILLIT_ENVIRONMENT=sandbox
BILLIT_OAUTH_CLIENT_ID=your_client_id
BILLIT_OAUTH_CLIENT_SECRET=your_client_secret
BILLIT_SANDBOX_BASE_URL=https://api.sandbox.billit.be/v3

# Logging
LOG_LEVEL=info
ENABLE_AUDIT_LOG=true

# Security
READ_ONLY_MODE=false
REQUIRE_CONFIRMATION=true
```

### 3. OAuth 2.0 Setup

#### Step 1: Register Application

1. Log in to [Billit Dashboard](https://app.billit.be)
2. Go to **Settings > API > OAuth Applications**
3. Click **Create New Application**
4. Enter application details:
   - **Name**: Hermes AI Plugin
   - **Redirect URI**: `http://localhost:3000/callback` (development) or your production URL
   - **Scopes**: Select required permissions

#### Step 2: Get Credentials

After registration, you'll receive:
- **Client ID**: Copy to `BILLIT_OAUTH_CLIENT_ID`
- **Client Secret**: Copy to `BILLIT_OAUTH_CLIENT_SECRET`

#### Step 3: Test Authentication

```bash
npm run test:auth
```

Expected output:
```
✓ OAuth token obtained successfully
✓ Token valid for 3600 seconds
✓ Can refresh token successfully
```

### 4. Sandbox Testing

```bash
# Set environment to sandbox
BILLIT_ENVIRONMENT=sandbox

# Run tests with sandbox
npm test

# Try example workflow
npm run example:create-invoice
```

---

## Configuration Profiles

### Development Profile

```bash
# .env.development
BILLIT_ENVIRONMENT=sandbox
LOG_LEVEL=debug
ENABLE_AUDIT_LOG=true
READ_ONLY_MODE=false
REQUIRE_CONFIRMATION=false  # Skip confirmation in dev
MAX_RETRIES=3
```

### Staging Profile

```bash
# .env.staging
BILLIT_ENVIRONMENT=sandbox
LOG_LEVEL=info
ENABLE_AUDIT_LOG=true
READ_ONLY_MODE=false
REQUIRE_CONFIRMATION=true
MAX_RETRIES=3
```

### Production Profile

```bash
# .env.production
BILLIT_ENVIRONMENT=production
LOG_LEVEL=warn
ENABLE_AUDIT_LOG=true
READ_ONLY_MODE=false
REQUIRE_CONFIRMATION=true
MAX_RETRIES=3
RATE_LIMIT_PER_MINUTE=60
```

### Load Profile

```bash
# Load specific profile
NODE_ENV=production npm start
```

---

## Advanced Configuration

### Custom Logger Configuration

```typescript
import { logger } from './src/logging/logger';

// Change log level at runtime
logger.setLevel('debug');

// Add custom fields to all logs
logger.addContext({
  userId: 'user123',
  version: '1.0.0'
});
```

### Custom Rate Limiter

```typescript
import { RateLimiter } from './src/utils/rate-limiter';

const limiter = new RateLimiter({
  requestsPerMinute: 120,
  burstSize: 30
});

// Check if request allowed
if (limiter.tryConsume(1)) {
  // Make request
}
```

### Security Context

```typescript
import { SecurityContext } from './src/types/security';

const context: SecurityContext = {
  userConfirmed: true,
  confirmationTime: Date.now(),
  environment: 'production',
  readOnlyMode: false
};

// Use context with tools
await toolRegistry.executeTool('invoices_create', data, true, context);
```

### Custom Error Handling

```typescript
import { BillitError, ValidationError } from './src/types/errors';

try {
  await client.createInvoice(data);
} catch (error) {
  if (error instanceof ValidationError) {
    // Handle validation errors
    console.error('Invalid data:', error.message);
  } else if (error instanceof BillitError) {
    // Handle API errors
    if (error.isRetryable) {
      // Retry logic
    }
  }
}
```

---

## Database Configuration (Optional)

If storing tool results in a database:

```bash
# Database Connection
DATABASE_URL=postgresql://user:password@localhost:5432/billit
DATABASE_POOL_SIZE=10
DATABASE_TIMEOUT=30000

# Enable audit trail storage
STORE_AUDIT_TRAIL=true
```

---

## Webhook Configuration

### Setting Up Webhooks

```bash
# Webhook Receiver URL
WEBHOOK_URL=https://your-domain.com/webhooks/billit

# Webhook Secret (for signature verification)
WEBHOOK_SECRET=your_webhook_secret_here

# Webhook Events to listen for
WEBHOOK_EVENTS=invoice_created,invoice_paid,invoice_sent
```

### Test Webhook

```bash
npm run test:webhook
```

---

## Security Best Practices

### 1. Secret Management

✅ **DO:**
```bash
# Use environment variables
BILLIT_OAUTH_CLIENT_SECRET=$(aws secretsmanager get-secret-value --secret-id billit/oauth/secret)

# Use .env files (git ignored)
echo "BILLIT_OAUTH_CLIENT_SECRET=xxx" >> .env
```

❌ **DON'T:**
```bash
# Don't commit secrets
git add .env

# Don't hardcode secrets
const SECRET = "my-secret-key";
```

### 2. Network Security

```bash
# Only allow HTTPS in production
BILLIT_REQUIRE_HTTPS=true

# Set security headers
SECURITY_HEADERS=true

# Enable CORS only for trusted domains
CORS_ORIGINS=https://trusted-domain.com
```

### 3. Access Control

```bash
# Limit API key access
API_KEY_RATE_LIMIT=100/hour

# Enable API key rotation
API_KEY_ROTATION_INTERVAL=86400  # 24 hours

# Log all API access
LOG_API_ACCESS=true
```

---

## Performance Tuning

### Request Optimization

```bash
# Connection pooling
HTTP_POOL_SIZE=50
HTTP_POOL_TIMEOUT=30000

# Request batching
BATCH_SIZE=100
BATCH_TIMEOUT=5000
```

### Caching

```bash
# Cache OAuth tokens
TOKEN_CACHE_ENABLED=true
TOKEN_CACHE_TTL=3600

# Cache API responses
RESPONSE_CACHE_ENABLED=true
RESPONSE_CACHE_TTL=300
```

### Memory Management

```bash
# Node.js heap size
NODE_MAX_OLD_SPACE_SIZE=2048

# Log rotation
LOG_ROTATION_SIZE=10m
LOG_MAX_FILES=10
```

---

## Troubleshooting Configuration

### Check Configuration

```bash
# Print active configuration (without secrets)
npm run config:check

# Validate configuration
npm run config:validate
```

### Common Issues

**Issue**: `Cannot find module 'dotenv'`
```bash
# Solution: Install dependencies
npm install
```

**Issue**: `OAuth token expired`
```bash
# Solution: Check token refresh settings
TOKEN_REFRESH_INTERVAL=300  # Refresh 5 min before expiry

# Or manually refresh
npm run auth:refresh
```

**Issue**: `Rate limit exceeded`
```bash
# Solution: Check rate limit settings
RATE_LIMIT_PER_MINUTE=60

# Or increase if needed
RATE_LIMIT_PER_MINUTE=120
```

---

## Configuration Validation Schema

All configuration values are validated against:

```typescript
const ConfigSchema = z.object({
  billit: z.object({
    environment: z.enum(['sandbox', 'production']),
    oauthClientId: z.string().min(1),
    oauthClientSecret: z.string().min(1),
    baseUrl: z.string().url()
  }),
  logging: z.object({
    level: z.enum(['debug', 'info', 'warn', 'error']),
    format: z.enum(['json', 'text']),
    enableAuditLog: z.boolean()
  }),
  security: z.object({
    readOnlyMode: z.boolean(),
    requireConfirmation: z.boolean(),
    redactSecrets: z.boolean()
  }),
  rateLimit: z.object({
    perMinute: z.number().min(1),
    enabled: z.boolean()
  })
});
```

---

## Next Steps

1. **Configure Environment**: Set up `.env` file with your credentials
2. **Test Connection**: Run `npm run test:auth` to verify setup
3. **Try Examples**: Run example workflows to familiarize yourself
4. **Read Troubleshooting Guide**: See TROUBLESHOOTING_GUIDE.md for common issues

For more information, see:
- [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md) - Security details
- [PRODUCTION_READINESS_REPORT.md](PRODUCTION_READINESS_REPORT.md) - Production setup
- [TROUBLESHOOTING_GUIDE.md](TROUBLESHOOTING_GUIDE.md) - Common issues

