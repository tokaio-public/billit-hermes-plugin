/**
 * Unit Tests - Error Types
 */

import {
  BillitError,
  ValidationError,
  AuthenticationError,
  SecurityError,
  RateLimitError,
  isRetryableError,
} from '../src/types/errors';

describe('Error Types', () => {
  describe('BillitError', () => {
    it('should create error with all fields', () => {
      const error = new BillitError(
        'Test error',
        'TEST_ERROR',
        400,
        false,
        'Test message for user'
      );

      expect(error.message).toBe('Test error');
      expect(error.code).toBe('TEST_ERROR');
      expect(error.httpStatus).toBe(400);
      expect(error.retryable).toBe(false);
      expect(error.publicMessage).toBe('Test message for user');
    });

    it('should have default retryable=false', () => {
      const error = new BillitError('Error', 'CODE', 500);
      expect(error.retryable).toBe(false);
    });
  });

  describe('ValidationError', () => {
    it('should set HTTP status to 400', () => {
      const error = new ValidationError('Invalid input', { field: 'name' });
      expect(error.httpStatus).toBe(400);
      expect(error.details).toEqual({ field: 'name' });
    });

    it('should not be retryable', () => {
      const error = new ValidationError('Invalid input');
      expect(error.retryable).toBe(false);
    });
  });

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

  describe('SecurityError', () => {
    it('should set HTTP status to 403', () => {
      const error = new SecurityError('Access denied');
      expect(error.httpStatus).toBe(403);
    });

    it('should not be retryable', () => {
      const error = new SecurityError('Access denied');
      expect(error.retryable).toBe(false);
    });
  });

  describe('RateLimitError', () => {
    it('should set HTTP status to 429', () => {
      const resetTime = new Date(Date.now() + 60000);
      const error = new RateLimitError(resetTime);
      expect(error.httpStatus).toBe(429);
      expect(error.resetTime).toEqual(resetTime);
    });

    it('should be retryable', () => {
      const resetTime = new Date();
      const error = new RateLimitError(resetTime);
      expect(error.retryable).toBe(true);
    });
  });

  describe('isRetryableError', () => {
    it('should identify retryable errors', () => {
      const retryable = new BillitError('Error', 'CODE', 500, true);
      expect(isRetryableError(retryable)).toBe(true);
    });

    it('should identify non-retryable errors', () => {
      const notRetryable = new BillitError('Error', 'CODE', 400, false);
      expect(isRetryableError(notRetryable)).toBe(false);
    });

    it('should return false for non-BillitError', () => {
      const error = new Error('Generic error');
      expect(isRetryableError(error)).toBe(false);
    });
  });
});
