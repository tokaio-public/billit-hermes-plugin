/**
 * Custom Error Types for Billit Plugin
 */

export class BillitError extends Error {
  constructor(
    message: string,
    public code: string,
    public httpStatus?: number,
    public retryable: boolean = false,
    public publicMessage?: string
  ) {
    super(message);
    this.name = 'BillitError';
  }
}

export class ValidationError extends BillitError {
  constructor(message: string, public details: Record<string, unknown> = {}) {
    super(message, 'VALIDATION_ERROR', 400, false, message);
    this.name = 'ValidationError';
  }
}

export class AuthenticationError extends BillitError {
  constructor(message: string = 'Authentication failed') {
    super(message, 'AUTH_ERROR', 401, true, 'Authentication expired or invalid');
    this.name = 'AuthenticationError';
  }
}

export class AuthorizationError extends BillitError {
  constructor(message: string = 'Access denied') {
    super(message, 'AUTH_DENIED', 403, false, 'You do not have permission for this operation');
    this.name = 'AuthorizationError';
  }
}

export class NotFoundError extends BillitError {
  constructor(message: string, resource?: string) {
    super(message, 'NOT_FOUND', 404, false, `${resource || 'Resource'} not found`);
    this.name = 'NotFoundError';
  }
}

export class RateLimitError extends BillitError {
  constructor(
    public resetTime: Date,
    message: string = 'Rate limit exceeded'
  ) {
    super(message, 'RATE_LIMIT', 429, true, 'Too many requests, please try again later');
    this.name = 'RateLimitError';
  }
}

export class NetworkError extends BillitError {
  constructor(message: string, public originalError?: Error) {
    super(message, 'NETWORK_ERROR', undefined, true, 'Network error, please try again');
    this.name = 'NetworkError';
  }
}

export class TimeoutError extends BillitError {
  constructor(message: string = 'Request timeout') {
    super(message, 'TIMEOUT', undefined, true, 'Request took too long, please try again');
    this.name = 'TimeoutError';
  }
}

export class SecurityError extends BillitError {
  constructor(message: string, code: string = 'SECURITY_ERROR') {
    super(message, code, 403, false, 'Security check failed');
    this.name = 'SecurityError';
  }
}

export class ConfigurationError extends BillitError {
  constructor(message: string) {
    super(message, 'CONFIG_ERROR', undefined, false, 'Configuration error');
    this.name = 'ConfigurationError';
  }
}

export class ConfirmationRequiredError extends BillitError {
  constructor(
    message: string,
    public confirmationDetails: Record<string, unknown>
  ) {
    super(message, 'CONFIRMATION_REQUIRED', 403, false, message);
    this.name = 'ConfirmationRequiredError';
  }
}

export function isRetryableError(error: unknown): boolean {
  if (error instanceof BillitError) {
    return error.retryable;
  }
  return false;
}

export function redactError(error: BillitError): string {
  // Never expose internal error details to users
  return error.publicMessage || 'An error occurred. Please try again or contact support.';
}
