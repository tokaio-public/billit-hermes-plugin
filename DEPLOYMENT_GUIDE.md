# Deployment Guide - Billit Hermes AI Plugin

## Overview

This guide covers deployment strategies, environments, and best practices for running the Billit Hermes AI plugin in production.

---

## Pre-Deployment Checklist

- [ ] All tests passing: `npm test` (55+ passing)
- [ ] Code coverage acceptable: `npm test -- --coverage` (75%+)
- [ ] Configuration validated: `npm run config:validate`
- [ ] Security review completed
- [ ] OAuth credentials ready
- [ ] Logging configured
- [ ] Monitoring setup
- [ ] Backup strategy defined
- [ ] Rollback plan ready
- [ ] Documentation reviewed

---

## Deployment Environments

### Development

**Purpose**: Local development and testing

```bash
# .env.development
BILLIT_ENVIRONMENT=sandbox
LOG_LEVEL=debug
ENABLE_AUDIT_LOG=true
READ_ONLY_MODE=false
REQUIRE_CONFIRMATION=false
```

**Start**:
```bash
npm run dev
```

---

### Staging

**Purpose**: Pre-production testing with sandbox API

```bash
# .env.staging
BILLIT_ENVIRONMENT=sandbox
LOG_LEVEL=info
ENABLE_AUDIT_LOG=true
READ_ONLY_MODE=false
REQUIRE_CONFIRMATION=true
RATE_LIMIT_PER_MINUTE=60
```

**Start**:
```bash
NODE_ENV=staging npm run start
```

**Deployment**:
```bash
# Deploy to staging server
git push staging main

# Or manual deploy:
npm install --production
npm run build
npm start
```

---

### Production

**Purpose**: Live API access with real data

```bash
# .env.production
BILLIT_ENVIRONMENT=production
BILLIT_PRODUCTION_BASE_URL=https://api.billit.be/v3
LOG_LEVEL=warn
ENABLE_AUDIT_LOG=true
READ_ONLY_MODE=false
REQUIRE_CONFIRMATION=true
RATE_LIMIT_PER_MINUTE=60
MAX_RETRIES=3
TOKEN_REFRESH_INTERVAL=300
```

**Start**:
```bash
NODE_ENV=production npm run start
```

---

## Deployment Methods

### Method 1: Traditional Server Deployment

#### Prerequisites

- Ubuntu 20.04 LTS or later
- Node.js 18.0.0+
- npm 8.0.0+
- PostgreSQL 13+ (optional, for audit trail)

#### Steps

```bash
# 1. SSH into server
ssh deployer@production.example.com

# 2. Clone repository
cd /opt/applications
git clone https://github.com/tokaio-public/billit-hermes-plugin.git
cd billit-hermes-plugin

# 3. Install dependencies
npm install --production

# 4. Create .env file (use secure method)
sudo nano /opt/applications/billit-hermes-plugin/.env
# Or use environment variable injection

# 5. Build (if needed)
npm run build

# 6. Test configuration
npm run config:validate

# 7. Run tests
npm test

# 8. Start with process manager (recommended: pm2)
npm install -g pm2
pm2 start npm --name "billit-hermes" -- start
pm2 save
pm2 startup

# 9. Setup log rotation
pm2 install pm2-logrotate

# 10. Monitor
pm2 monit
pm2 logs billit-hermes
```

---

### Method 2: Docker Deployment

#### Dockerfile

Create `Dockerfile` in project root:

```dockerfile
FROM node:18-alpine

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install production dependencies
RUN npm ci --production

# Copy application code
COPY . .

# Expose port (if running HTTP server)
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD npm run health-check || exit 1

# Start application
CMD ["npm", "start"]
```

#### Docker Compose

Create `docker-compose.yml`:

```yaml
version: '3.8'

services:
  billit-hermes:
    build: .
    container_name: billit-hermes-plugin
    restart: unless-stopped
    environment:
      - NODE_ENV=production
      - BILLIT_ENVIRONMENT=production
      - LOG_LEVEL=warn
      - ENABLE_AUDIT_LOG=true
      - BILLIT_OAUTH_CLIENT_ID=${BILLIT_OAUTH_CLIENT_ID}
      - BILLIT_OAUTH_CLIENT_SECRET=${BILLIT_OAUTH_CLIENT_SECRET}
      - DATABASE_URL=${DATABASE_URL}
    volumes:
      - ./logs:/app/logs
      - ./config:/app/config
    ports:
      - "3000:3000"
    networks:
      - billit-network
    depends_on:
      - postgres

  postgres:
    image: postgres:15-alpine
    container_name: billit-db
    environment:
      - POSTGRES_DB=billit
      - POSTGRES_PASSWORD=${DB_PASSWORD}
    volumes:
      - postgres-data:/var/lib/postgresql/data
    networks:
      - billit-network

volumes:
  postgres-data:

networks:
  billit-network:
```

**Deploy with Docker:**

```bash
# Build image
docker build -t billit-hermes:latest .

# Start containers
docker-compose up -d

# View logs
docker-compose logs -f billit-hermes

# Stop containers
docker-compose down

# Scale services
docker-compose up -d --scale billit-hermes=3
```

---

### Method 3: Cloud Deployment

#### AWS Lambda

Deploy as serverless function:

```bash
# 1. Install serverless framework
npm install -g serverless
npm install --save-dev serverless-plugin-tracing

# 2. Create serverless config
serverless create --template aws-nodejs

# 3. Configure handler
cat > handler.js << EOF
import { toolRegistry } from './src/registry/tool-registry.js';

export const executeTool = async (event) => {
  const { toolName, data, confirmation } = JSON.parse(event.body);
  
  try {
    const result = await toolRegistry.executeTool(
      toolName,
      data,
      confirmation
    );
    return {
      statusCode: 200,
      body: JSON.stringify(result)
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message })
    };
  }
};
EOF

# 4. Deploy
serverless deploy
```

#### Google Cloud Run

Deploy as containerized service:

```bash
# 1. Build image
gcloud builds submit --tag gcr.io/YOUR_PROJECT/billit-hermes

# 2. Deploy
gcloud run deploy billit-hermes \
  --image gcr.io/YOUR_PROJECT/billit-hermes \
  --platform managed \
  --region us-central1 \
  --set-env-vars BILLIT_ENVIRONMENT=production,NODE_ENV=production

# 3. Get service URL
gcloud run services describe billit-hermes --region us-central1
```

#### Azure App Service

Deploy to Azure:

```bash
# 1. Create app
az webapp create --resource-group myResourceGroup \
  --plan myAppServicePlan \
  --name billit-hermes-app

# 2. Deploy code
az webapp deployment source config-zip \
  --resource-group myResourceGroup \
  --name billit-hermes-app \
  --src billit-hermes.zip

# 3. Configure environment
az webapp config appsettings set \
  --resource-group myResourceGroup \
  --name billit-hermes-app \
  --settings BILLIT_ENVIRONMENT=production NODE_ENV=production

# 4. Start app
az webapp start --resource-group myResourceGroup --name billit-hermes-app
```

---

## Post-Deployment

### Verification

```bash
# 1. Check application is running
curl http://localhost:3000/health

# 2. Verify configuration
npm run config:check

# 3. Test API connection
npm run test:auth

# 4. Run smoke tests
npm run test:smoke

# 5. Check logs
tail -f logs/application.log
```

### Monitoring

#### Application Health

```bash
# Check status
pm2 status

# Monitor in real-time
pm2 monit

# View logs
pm2 logs billit-hermes

# Describe application
pm2 describe billit-hermes
```

#### Metrics to Monitor

- **Response Time**: Should be <1s for most requests
- **Error Rate**: Should be <1% (threshold: alert >5%)
- **Memory Usage**: Should be <500MB (threshold: alert >1GB)
- **CPU Usage**: Should be <50% idle (threshold: alert <10%)
- **API Calls**: Monitor rate limiting
- **Failed Authentications**: Alert on >5 failures/hour
- **Log Errors**: Alert on any ERROR level logs

#### Logging Configuration

```bash
# Structured logging for monitoring
LOG_FORMAT=json

# Log level for production
LOG_LEVEL=warn

# Send logs to centralized system
LOG_TRANSPORT=syslog  # or splunk, elasticsearch, etc.

# Monitor specific events
MONITOR_EVENTS=error,authentication_failure,rate_limit
```

---

## Updates & Rollbacks

### Updating to New Version

```bash
# 1. Pull latest code
git pull origin main

# 2. Install dependencies
npm install

# 3. Run tests to verify
npm test

# 4. Test in staging first
git push staging main

# 5. Backup current version
pm2 save
cp -r /opt/applications/billit-hermes /opt/backups/billit-hermes-v1.0.0

# 6. Deploy to production
npm install --production
npm run build

# 7. Restart application
pm2 restart billit-hermes

# 8. Verify
npm run health-check
curl http://localhost:3000/health
```

### Rollback to Previous Version

```bash
# 1. Stop current version
pm2 stop billit-hermes

# 2. Restore backup
rm -rf /opt/applications/billit-hermes
cp -r /opt/backups/billit-hermes-v1.0.0 /opt/applications/billit-hermes
cd /opt/applications/billit-hermes

# 3. Install dependencies
npm install --production

# 4. Restart
pm2 start npm --name "billit-hermes" -- start

# 5. Verify
npm run health-check
pm2 logs billit-hermes
```

---

## Security Hardening

### Network Security

```bash
# 1. Firewall configuration
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 443/tcp   # HTTPS
sudo ufw allow 80/tcp    # HTTP redirect
sudo ufw enable

# 2. SSL/TLS certificate
# Use Let's Encrypt with Certbot
sudo apt-get install certbot
sudo certbot certonly --standalone -d yourdomain.com

# 3. Nginx reverse proxy with SSL
cat > /etc/nginx/sites-available/billit << EOF
server {
    listen 443 ssl http2;
    server_name yourdomain.com;
    
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}

server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$server_name$request_uri;
}
EOF

# 4. Enable
sudo ln -s /etc/nginx/sites-available/billit /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### Secrets Management

```bash
# 1. Store secrets securely
# Option A: Environment variables (preferred)
export BILLIT_OAUTH_CLIENT_SECRET=$(aws secretsmanager get-secret-value --secret-id billit/oauth/secret --query SecretString --output text)

# Option B: AWS Secrets Manager
npm install aws-sdk
import { SecretsManager } from 'aws-sdk';

# Option C: HashiCorp Vault
npm install node-vault

# 2. Never commit secrets
echo ".env" >> .gitignore
git rm --cached .env
```

### Access Control

```bash
# 1. Restrict file permissions
chmod 600 .env
chmod 700 logs/
chmod 755 src/

# 2. Run as non-root user
useradd -m -s /bin/bash billit-app
chown -R billit-app:billit-app /opt/applications/billit-hermes

# 3. Use sudo with restrictions
echo "billit-app ALL=(ALL) NOPASSWD: /usr/bin/pm2" >> /etc/sudoers
```

---

## Backup & Disaster Recovery

### Backup Strategy

```bash
# 1. Regular backups
# Every day at 2 AM
0 2 * * * tar -czf /backups/billit-hermes-$(date +\%Y\%m\%d).tar.gz /opt/applications/billit-hermes

# 2. Database backups
# Every day at 3 AM
0 3 * * * pg_dump $DATABASE_URL | gzip > /backups/billit-db-$(date +\%Y\%m\%d).sql.gz

# 3. Offsite backup
0 4 * * * aws s3 sync /backups/ s3://backup-bucket/billit-hermes/
```

### Disaster Recovery

```bash
# 1. Restore from backup
tar -xzf /backups/billit-hermes-20240115.tar.gz -C /opt/applications/

# 2. Restore database
psql -d billit < /backups/billit-db-20240115.sql

# 3. Verify
npm run health-check
npm test

# 4. Restart
pm2 restart all
```

---

## Performance Optimization

### Caching Strategy

```bash
# 1. Enable caching
RESPONSE_CACHE_ENABLED=true
RESPONSE_CACHE_TTL=300  # 5 minutes

# 2. Use CDN for static assets
# If serving frontend: use CloudFront, Cloudflare, etc.

# 3. Database query caching
QUERY_CACHE_ENABLED=true
QUERY_CACHE_TTL=600
```

### Load Balancing

```bash
# 1. Multiple instances with PM2
pm2 start npm -i 4 --name "billit-hermes"  # 4 instances

# 2. Nginx load balancing
upstream billit {
    server localhost:3000;
    server localhost:3001;
    server localhost:3002;
    server localhost:3003;
}

server {
    listen 80;
    server_name yourdomain.com;
    
    location / {
        proxy_pass http://billit;
        proxy_set_header Host $host;
    }
}
```

---

## Monitoring & Alerting

### Prometheus Metrics

```bash
# 1. Export metrics
npm install prom-client

# 2. Configure alerts
# - High error rate: >5% errors
# - High latency: >1s response time
# - Low availability: <99.9% uptime
# - Memory leak: memory increasing >10% over 1 hour
```

### Alert Configuration

```bash
# Example: Alert on 5 errors in 1 minute
alert: BillitPluginHighErrorRate
expr: rate(billit_errors_total[1m]) > 0.05
for: 1m
annotations:
  summary: "High error rate in Billit plugin"
  description: "Error rate > 5% for 1 minute"
```

---

## Support

- **Issues**: [GitHub Issues](https://github.com/tokaio-public/billit-hermes-plugin/issues)
- **Documentation**: [README.md](README.md)
- **Configuration**: [CONFIGURATION_GUIDE.md](CONFIGURATION_GUIDE.md)
- **Troubleshooting**: [TROUBLESHOOTING_GUIDE.md](TROUBLESHOOTING_GUIDE.md)

---

## Deployment Checklist

- [ ] All tests passing
- [ ] Code reviewed and approved
- [ ] Configuration validated
- [ ] Secrets stored securely
- [ ] Backups created
- [ ] Monitoring configured
- [ ] Logging configured
- [ ] SSL/TLS certificate installed
- [ ] Firewall rules configured
- [ ] Health checks passing
- [ ] Rollback plan documented
- [ ] On-call support ready

