/**
 * Configuration Management
 * Loads and validates configuration from environment variables
 */

import * as dotenv from 'dotenv';
import { PluginConfig, SecurityContext } from './types/index';
import { ConfigurationError } from './types/errors';

dotenv.config();

const VALID_ENVIRONMENTS = ['sandbox', 'production'] as const;
const VALID_LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export class Config {
  private config: PluginConfig;
  private securityContext: SecurityContext;

  constructor() {
    this.config = this.loadConfig();
    this.securityContext = {
      sessionId: this.generateUUID(),
      userConfirmed: false,
      environment: this.config.environment,
      readOnlyMode: this.config.readOnlyMode,
    };
  }

  private loadConfig(): PluginConfig {
    const environment = this.getEnv('BILLIT_ENVIRONMENT', 'sandbox') as 'sandbox' | 'production';
    const readOnlyMode = this.getEnvBoolean('BILLIT_READ_ONLY_MODE', true);

    if (!VALID_ENVIRONMENTS.includes(environment)) {
      throw new ConfigurationError(
        `Invalid environment: ${environment}. Must be 'sandbox' or 'production'`
      );
    }

    const logLevel = (this.getEnv('LOG_LEVEL', 'info') as any);
    if (!VALID_LOG_LEVELS.includes(logLevel)) {
      throw new ConfigurationError(
        `Invalid log level: ${logLevel}. Must be one of: ${VALID_LOG_LEVELS.join(', ')}`
      );
    }

    const baseUrl = this.getBaseUrl(environment);

    return {
      environment,
      baseUrl,
      readOnlyMode,
      apiTimeout: this.getEnvNumber('BILLIT_API_TIMEOUT_MS', 30000),
      requireConfirmation: this.getEnvBoolean('REQUIRE_CONFIRMATION_FOR_FINANCIAL_OPS', true),
      enableDryRun: this.getEnvBoolean('ENABLE_DRY_RUN', false),
      maxRetries: this.getEnvNumber('MAX_RETRIES', 3),
      retryDelayMs: this.getEnvNumber('RETRY_DELAY_MS', 1000),
      maxConcurrentRequests: this.getEnvNumber('MAX_CONCURRENT_REQUESTS', 5),
      rateLimitPerMinute: this.getEnvNumber('RATE_LIMIT_PER_MINUTE', 60),
      logging: {
        level: logLevel,
        includeInvoiceDetails: this.getEnvBoolean('LOG_INCLUDE_INVOICE_DETAILS', false),
        includePartyDetails: this.getEnvBoolean('LOG_INCLUDE_PARTY_DETAILS', false),
        includePaymentDetails: this.getEnvBoolean('LOG_INCLUDE_PAYMENT_DETAILS', false),
      },
    };
  }

  private getBaseUrl(environment: 'sandbox' | 'production'): string {
    const customUrl = process.env.BILLIT_BASE_URL;

    if (customUrl) {
      if (!customUrl.startsWith('https://')) {
        throw new ConfigurationError('Base URL must use HTTPS');
      }
      return customUrl;
    }

    if (environment === 'sandbox') {
      return 'https://api.sandbox.billit.be';
    } else {
      return 'https://api.billit.be';
    }
  }

  private getEnv(key: string, defaultValue?: string): string {
    const value = process.env[key];
    if (!value && defaultValue === undefined) {
      throw new ConfigurationError(`Missing required environment variable: ${key}`);
    }
    return value || defaultValue || '';
  }

  private getEnvNumber(key: string, defaultValue: number): number {
    const value = process.env[key];
    if (!value) return defaultValue;

    const num = parseInt(value, 10);
    if (isNaN(num)) {
      throw new ConfigurationError(
        `Invalid number for ${key}: ${value}`
      );
    }
    return num;
  }

  private getEnvBoolean(key: string, defaultValue: boolean): boolean {
    const value = process.env[key];
    if (!value) return defaultValue;

    return value.toLowerCase() === 'true' || value === '1';
  }

  private generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  public getConfig(): PluginConfig {
    return this.config;
  }

  public getSecurityContext(): SecurityContext {
    return this.securityContext;
  }

  public updateSecurityContext(updates: Partial<SecurityContext>): void {
    this.securityContext = { ...this.securityContext, ...updates };
  }

  public isProduction(): boolean {
    return this.config.environment === 'production';
  }

  public isSandbox(): boolean {
    return this.config.environment === 'sandbox';
  }

  public isReadOnlyMode(): boolean {
    return this.config.readOnlyMode;
  }

  public validateCredentials(): void {
    const hasOAuth = process.env.BILLIT_CLIENT_ID && process.env.BILLIT_CLIENT_SECRET;
    const hasApiKey = process.env.BILLIT_API_KEY;
    const hasToken = process.env.BILLIT_ACCESS_TOKEN;

    if (!hasOAuth && !hasApiKey && !hasToken) {
      throw new ConfigurationError(
        'No authentication configured. Set either:\n' +
        '  - BILLIT_CLIENT_ID + BILLIT_CLIENT_SECRET (OAuth2)\n' +
        '  - BILLIT_API_KEY (non-commercial use only)\n' +
        '  - BILLIT_ACCESS_TOKEN (if already authenticated)'
      );
    }
  }

  public getAuthCredentials(): {
    type: 'oauth' | 'apikey' | 'token';
    clientId?: string;
    clientSecret?: string;
    apiKey?: string;
    accessToken?: string;
  } {
    const clientId = process.env.BILLIT_CLIENT_ID;
    const clientSecret = process.env.BILLIT_CLIENT_SECRET;
    const apiKey = process.env.BILLIT_API_KEY;
    const accessToken = process.env.BILLIT_ACCESS_TOKEN;

    if (accessToken) {
      return { type: 'token', accessToken };
    }

    if (clientId && clientSecret) {
      return { type: 'oauth', clientId, clientSecret };
    }

    if (apiKey) {
      return { type: 'apikey', apiKey };
    }

    throw new ConfigurationError('No valid credentials found');
  }

  public getRedirectUri(): string {
    const uri = process.env.BILLIT_REDIRECT_URI;
    if (!uri) {
      throw new ConfigurationError('BILLIT_REDIRECT_URI is required for OAuth');
    }
    return uri;
  }

  public getMaxInvoiceAmount(): string {
    return process.env.MAX_INVOICE_AMOUNT_EUR || '999999.99';
  }

  public shouldEnableAuditLogging(): boolean {
    return this.getEnvBoolean('ENABLE_AUDIT_LOGGING', true);
  }

  public getAuditLogFile(): string {
    return process.env.AUDIT_LOG_FILE || './logs/audit.log';
  }

  public getPartyId(): string | undefined {
    return process.env.BILLIT_PARTY_ID;
  }
}

// Export singleton instance
export const config = new Config();
