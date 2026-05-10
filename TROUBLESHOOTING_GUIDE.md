# Troubleshooting Guide - Billit Hermes AI Plugin

## Quick Diagnosis

Run the diagnostic command to identify issues:

```bash
npm run diagnose
```

This will check:
- ✓ Node.js version
- ✓ Dependencies installed
- ✓ Environment variables
- ✓ OAuth connection
- ✓ Billit API connectivity

---

## Common Issues and Solutions

### Installation & Setup

#### Issue: `npm ERR! Cannot find module`

**Symptoms:**
```
Cannot find module 'dotenv'
Cannot find module 'axios'
Cannot find module 'zod'
```

**Causes:**
- Dependencies not installed
- Node version mismatch
- Cache corruption

**Solutions:**

```bash
# 1. Clean install
rm -rf node_modules package-lock.json
npm install

# 2. Check Node version (requires >=18.0.0)
node --version

# 3. Clear npm cache
npm cache clean --force
npm install

# 4. Update npm itself
npm install -g npm@latest
npm install
```

---

#### Issue: `Error: Cannot find .env file`

**Symptoms:**
```
BILLIT_OAUTH_CLIENT_ID is undefined
BILLIT_ENVIRONMENT is undefined
```

**Causes:**
- `.env` file not created
- `.env` in wrong directory
- Wrong file name

**Solutions:**

```bash
# 1. Create .env file in project root
cat > .env << EOF
BILLIT_ENVIRONMENT=sandbox
BILLIT_OAUTH_CLIENT_ID=your_id
BILLIT_OAUTH_CLIENT_SECRET=your_secret
BILLIT_SANDBOX_BASE_URL=https://api.sandbox.billit.be/v3
LOG_LEVEL=info
EOF

# 2. Verify file exists
ls -la .env

# 3. Verify file is readable
cat .env
```

---

### Authentication Issues

#### Issue: `401 Unauthorized - Invalid OAuth credentials`

**Symptoms:**
```
BillitError: 401 Unauthorized
AuthenticationError: OAuth token invalid or expired
Error code: auth_invalid_credentials
```

**Causes:**
- Wrong Client ID or Secret
- OAuth credentials expired
- Invalid OAuth endpoint
- Network connectivity issue

**Solutions:**

```bash
# 1. Verify credentials
echo $BILLIT_OAUTH_CLIENT_ID
echo $BILLIT_OAUTH_CLIENT_SECRET

# 2. Test OAuth endpoint
curl -X POST https://api.sandbox.billit.be/oauth/authorize \
  -H "Content-Type: application/json" \
  -d '{"client_id":"YOUR_ID","client_secret":"YOUR_SECRET"}'

# 3. Regenerate credentials
# Go to https://app.billit.be > Settings > API > OAuth Applications
# Create new application and get fresh credentials

# 4. Test connection
npm run test:auth
```

**If still failing:**
```bash
# Check OAuth endpoint is correct for environment
echo $BILLIT_ENVIRONMENT
# Should be 'sandbox' for sandbox endpoint

# Use correct endpoint:
# Sandbox: https://api.sandbox.billit.be/oauth/authorize
# Production: https://api.billit.be/oauth/authorize
```

---

#### Issue: `403 Forbidden - Insufficient permissions`

**Symptoms:**
```
BillitError: 403 Forbidden
SecurityError: Insufficient permissions for this operation
Error code: insufficient_permissions
```

**Causes:**
- OAuth scopes not granted
- API key lacks required permissions
- User doesn't have permission in Billit

**Solutions:**

```bash
# 1. Check granted scopes
npm run config:show | grep scopes

# 2. Re-authorize with correct scopes
# In Billit Dashboard > Settings > API > OAuth Applications:
# - Enable: invoices (read/write)
# - Enable: parties (read/write)
# - Enable: payments (read)
# - Enable: webhooks (read/write)

# 3. Re-authenticate with new scopes
npm run auth:refresh

# 4. Verify permissions in Billit account
# Go to https://app.billit.be > Settings > Users
# Check user has required permissions
```

---

### API Connection Issues

#### Issue: `ECONNREFUSED - Connection refused`

**Symptoms:**
```
Error: connect ECONNREFUSED 127.0.0.1:443
Error: Cannot reach API endpoint
Network Error: getaddrinfo ENOTFOUND api.sandbox.billit.be
```

**Causes:**
- API server down
- No internet connection
- Firewall blocking
- Wrong API endpoint

**Solutions:**

```bash
# 1. Check internet connection
ping google.com

# 2. Check API endpoint is reachable
curl -I https://api.sandbox.billit.be/v3

# 3. Check firewall rules
# Allow HTTPS (port 443) for:
# - api.sandbox.billit.be
# - api.billit.be

# 4. Verify correct endpoint in .env
echo $BILLIT_SANDBOX_BASE_URL
# Should be: https://api.sandbox.billit.be/v3

# 5. Verify environment is correct
echo $BILLIT_ENVIRONMENT
# Should be: sandbox (for testing) or production
```

---

#### Issue: `429 Too Many Requests - Rate limit exceeded`

**Symptoms:**
```
BillitError: 429 Too Many Requests
RateLimitError: Rate limit exceeded
Error code: rate_limit_exceeded
Retry-After: 60
```

**Causes:**
- Making too many requests
- Rate limit quota exceeded
- Burst limit exceeded

**Solutions:**

```bash
# 1. Check rate limit settings
echo $RATE_LIMIT_PER_MINUTE
# Default: 60 requests/minute

# 2. Check if hitting rate limit
npm run diagnose | grep rate_limit

# 3. Increase rate limit (if allowed by Billit)
RATE_LIMIT_PER_MINUTE=120

# 4. Implement request batching
npm run example:batch-requests

# 5. Add exponential backoff
# Already implemented - automatic retry with delay

# 6. Check Billit account rate limit
# Go to https://app.billit.be > Settings > API > Rate Limits
# Contact support to increase if needed
```

---

### Tool Execution Issues

#### Issue: `Tool not found - 'tool_name' is not registered`

**Symptoms:**
```
Error: Tool 'invoices_create' not found in registry
Unknown tool: parties_list
Tool registry not initialized
```

**Causes:**
- Tool name misspelled
- Tool not registered
- Registry not initialized
- Tool not implemented

**Solutions:**

```bash
# 1. List all available tools
npm run list:tools

# 2. Check tool is registered
npm run list:tools | grep invoices_create

# 3. Check tool name spelling
# Tools use snake_case: invoices_create, parties_list
# Not camelCase: invoicesCreate, partiesList

# 4. Check tool is implemented
grep -r "invoices_create" src/tools/

# 5. Verify registry initialized
npm test -- tests/integration/tool-execution.test.ts
```

---

#### Issue: `ValidationError - Invalid input data`

**Symptoms:**
```
ValidationError: Invalid input for tool
Error: parties_create validation failed
- name: String must contain at least 1 character
- email: Invalid email format
```

**Causes:**
- Missing required fields
- Invalid field values
- Wrong data types
- Format errors

**Solutions:**

```bash
# 1. Check required fields
npm run show:schemas parties_create
# Shows required fields and validation rules

# 2. Validate data before sending
npm run validate-data << EOF
{
  "tool": "parties_create",
  "data": {
    "name": "Company Inc",
    "email": "contact@company.com"
  }
}
EOF

# 3. Check field formats
# Email: must be valid email
# Date: must be ISO 8601 format
# Currency: must be valid ISO 4217 code
# IBAN: must be valid IBAN format

# 4. Common field requirements:
# - name: string, 1-255 chars
# - email: valid email format
# - amount: decimal string, >= 0
# - date: ISO 8601 (2024-01-15)
# - currency: ISO code (EUR, USD, etc)
# - vatRate: 0, 6, 21 (Belgium)
```

---

#### Issue: `Tool requires confirmation but confirmation not provided`

**Symptoms:**
```
SecurityError: Confirmation required for high-risk operation
Tool 'invoices_create' requires user confirmation
readOnlyMode enabled - write operations disabled
```

**Causes:**
- Confirmation flag not set
- Read-only mode enabled
- Confirmation expired
- Confirmation timeout

**Solutions:**

```bash
# 1. Enable confirmation in tool call
await toolRegistry.executeTool(
  'invoices_create',
  data,
  true  // confirmation: true
);

# 2. Check read-only mode
echo $READ_ONLY_MODE
# Should be: false (for write operations)

# 3. Disable read-only mode if needed
READ_ONLY_MODE=false npm start

# 4. Check confirmation timeout
echo $CONFIRMATION_TIMEOUT
# Default: 300 seconds (5 minutes)

# 5. Increase confirmation timeout if needed
CONFIRMATION_TIMEOUT=600  # 10 minutes
```

---

### Logging & Debugging

#### Issue: `No logs appearing`

**Symptoms:**
```
No log output
Logs not being written to files
Debug info not showing
```

**Causes:**
- Log level too high
- Log file permissions
- Logger not configured
- Output redirected

**Solutions:**

```bash
# 1. Check log level
echo $LOG_LEVEL
# Set to: debug or info (not warn/error)

# 2. Change log level
LOG_LEVEL=debug npm start

# 3. Check log file permissions
ls -la logs/
chmod 755 logs/

# 4. Check logs are being written
tail -f logs/application.log

# 5. Check audit logs for financial operations
tail -f logs/audit.log

# 6. Enable verbose logging
npm start -- --verbose
```

---

#### Issue: `Sensitive data exposed in logs`

**Symptoms:**
```
OAuth tokens visible in logs
API keys printed to console
Email addresses in debug output
IBAN numbers in log files
```

**Causes:**
- Secret redaction disabled
- Debug logging too verbose
- Logs not being sanitized

**Solutions:**

```bash
# 1. Enable secret redaction
REDACT_SECRETS=true

# 2. Lower log level
LOG_LEVEL=warn  # Don't log debug info

# 3. Check redaction is working
grep -i token logs/application.log
# Should show: [REDACTED]

# 4. Review which fields are redacted
npm run show:redaction-config

# 5. Rotate logs to prevent old data exposure
LOG_ROTATION_SIZE=10m
LOG_MAX_FILES=10
```

---

### Database Issues (if applicable)

#### Issue: `Database connection failed`

**Symptoms:**
```
Error: Cannot connect to database
ECONNREFUSED postgres://localhost:5432
Connection timeout
```

**Causes:**
- Database not running
- Wrong connection string
- Database credentials wrong
- Firewall blocking

**Solutions:**

```bash
# 1. Check database is running
ps aux | grep postgres
# Or for Docker:
docker ps | grep postgres

# 2. Test connection
psql $DATABASE_URL

# 3. Check connection string format
# Should be: postgresql://user:password@host:port/database
echo $DATABASE_URL

# 4. Verify credentials
# User: check database user exists
# Password: verify correct
# Database: verify database created

# 5. Check firewall allows connection
# Default port: 5432
nmap localhost -p 5432
```

---

### Performance Issues

#### Issue: `Requests are slow - high latency`

**Symptoms:**
```
Tool execution taking >5 seconds
API calls delayed
Timeout errors

```
**Causes:**
- Network latency
- API under load
- Rate limiting delays
- Large response size

**Solutions:**

```bash
# 1. Check network latency
curl -w "Time: %{time_total}\n" https://api.sandbox.billit.be/v3

# 2. Check if rate limited
npm run diagnose | grep rate_limit_remaining

# 3. Reduce request size
# Filter results: use pagination
# Limit fields: use select parameter
npm run example:optimized-query

# 4. Enable response caching
RESPONSE_CACHE_ENABLED=true
RESPONSE_CACHE_TTL=300

# 5. Increase connection pool size
HTTP_POOL_SIZE=50

# 6. Check Billit API status
curl https://status.billit.be/api
```

---

#### Issue: `High memory usage - memory leak`

**Symptoms:**
```
Process using >1GB memory
Memory usage increasing over time
Heap size exceeded
Process crashes due to memory
```

**Causes:**
- Memory leak in code
- Large results not freed
- Event listeners not cleaned up
- Circular references

**Solutions:**

```bash
# 1. Monitor memory usage
node --max-old-space-size=2048 src/index.js

# 2. Check for memory leaks
npm install --save-dev clinic
clinic doctor -- npm start

# 3. Restart process periodically
# Use process manager: pm2
npm install -g pm2
pm2 start src/index.js --max-memory-restart 1G

# 4. Clear caches periodically
npm run cache:clear

# 5. Check for circular references in code
npm run lint -- --warn
```

---

## Getting Help

### Before Contacting Support

```bash
# Gather diagnostic information
npm run diagnose > diagnosis.txt

# Collect recent logs
tail -100 logs/application.log > recent_logs.txt
tail -100 logs/audit.log > audit_logs.txt

# Check error details
npm test 2>&1 | head -50 > test_errors.txt

# Validate configuration
npm run config:validate > config_validation.txt
```

### Support Resources

- **Documentation**: [README.md](README.md)
- **Configuration**: [CONFIGURATION_GUIDE.md](CONFIGURATION_GUIDE.md)
- **Security**: [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md)
- **Testing**: [TESTING.md](TESTING.md)
- **Production**: [PRODUCTION_READINESS_REPORT.md](PRODUCTION_READINESS_REPORT.md)

### Contact Billit Support

- **Website**: https://www.billit.be
- **API Documentation**: https://api.billit.be/docs
- **Support Email**: support@billit.be
- **Status Page**: https://status.billit.be

---

## Advanced Debugging

### Enable Debug Mode

```bash
DEBUG=billit:* npm start
```

### Trace HTTP Requests

```bash
curl -v https://api.sandbox.billit.be/v3/invoices
```

### Inspect Network Traffic

```bash
# Using mitmproxy
mitmproxy --listen-host 0.0.0.0 --listen-port 8080
# Then route through proxy:
HTTP_PROXY=http://localhost:8080 npm start
```

### Debug Mode in Code

```typescript
import { logger } from './src/logging/logger';

logger.setLevel('debug');

// Add breakpoints
debugger;

// Or use Node.js debugger
// node inspect src/index.js
```

---

## Checklist for Issue Resolution

- [ ] Checked error message carefully
- [ ] Searched this guide for the issue
- [ ] Ran diagnostic: `npm run diagnose`
- [ ] Verified .env file exists and correct
- [ ] Checked internet connection
- [ ] Verified API endpoint is reachable
- [ ] Tested OAuth credentials
- [ ] Reviewed recent logs
- [ ] Tried restarting the application
- [ ] Cleared node_modules and reinstalled
- [ ] Checked Node.js version >= 18.0.0
- [ ] Verified all dependencies installed

If issue persists after checklist, contact support with:
- diagnostic.txt output
- relevant log files
- reproduction steps
- expected vs actual behavior

