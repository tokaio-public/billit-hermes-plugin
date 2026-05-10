/**
 * Unit Tests - Utilities
 */

import {
  createMoney,
  addMoney,
  subtractMoney,
  multiplyMoney,
  calculateVAT,
  formatMoney,
  validateMoneyAmount,
  isValidVAT,
  isValidEmail,
  isValidDate,
  isDateInFuture,
  isDateInPast,
  sanitizeText,
} from '../src/utils';
import Decimal from 'decimal.js';

describe('Utility Functions', () => {
  describe('Money Handling', () => {
    it('should create money from string', () => {
      const money = createMoney('100.50');
      expect(money.toFixed(2)).toBe('100.50');
    });

    it('should add money correctly', () => {
      const a = createMoney('100.00');
      const b = createMoney('50.50');
      const result = addMoney(a, b);
      expect(result.toFixed(2)).toBe('150.50');
    });

    it('should subtract money correctly', () => {
      const a = createMoney('100.00');
      const b = createMoney('30.50');
      const result = subtractMoney(a, b);
      expect(result.toFixed(2)).toBe('69.50');
    });

    it('should multiply money with correct decimal places', () => {
      const a = createMoney('19.99');
      const b = createMoney('3');
      const result = multiplyMoney(a, b);
      expect(result.toFixed(2)).toBe('59.97');
    });

    it('should calculate VAT correctly', () => {
      const amount = createMoney('100.00');
      const vat = calculateVAT(amount, '21');
      expect(vat.toFixed(2)).toBe('21.00');
    });

    it('should calculate VAT with 6% correctly', () => {
      const amount = createMoney('100.00');
      const vat = calculateVAT(amount, '6');
      expect(vat.toFixed(2)).toBe('6.00');
    });

    it('should format money to 2 decimals', () => {
      const money = createMoney('100.5');
      expect(formatMoney(money)).toBe('100.50');
    });

    it('should validate positive money amount', () => {
      const money = createMoney('100.00');
      expect(validateMoneyAmount(money)).toBe(true);
    });

    it('should validate zero money amount', () => {
      const money = createMoney('0.00');
      expect(validateMoneyAmount(money)).toBe(true);
    });

    it('should reject negative money amount', () => {
      const money = createMoney('-100.00');
      expect(validateMoneyAmount(money)).toBe(false);
    });

    it('should reject invalid money format', () => {
      expect(validateMoneyAmount('not a number')).toBe(false);
    });
  });

  describe('Validation Helpers', () => {
    it('should validate Belgium VAT number', () => {
      expect(isValidVAT('BE0123456789', 'BE')).toBe(true);
    });

    it('should reject invalid VAT format', () => {
      expect(isValidVAT('INVALID', 'BE')).toBe(false);
    });

    it('should reject Belgium VAT without country code', () => {
      expect(isValidVAT('0123456789', 'BE')).toBe(false);
    });

    it('should validate email addresses', () => {
      expect(isValidEmail('user@example.com')).toBe(true);
      expect(isValidEmail('test+tag@domain.co.uk')).toBe(true);
    });

    it('should reject invalid email addresses', () => {
      expect(isValidEmail('invalid')).toBe(false);
      expect(isValidEmail('user@')).toBe(false);
      expect(isValidEmail('@example.com')).toBe(false);
    });

    it('should validate dates', () => {
      expect(isValidDate(new Date())).toBe(true);
      expect(isValidDate(new Date().toISOString())).toBe(true);
    });

    it('should reject invalid dates', () => {
      expect(isValidDate('invalid')).toBe(false);
      expect(isValidDate(new Date('invalid'))).toBe(false);
    });

    it('should detect future dates', () => {
      const future = new Date(Date.now() + 1 * 24 * 60 * 60 * 1000);
      expect(isDateInFuture(future)).toBe(true);
      expect(isDateInFuture(new Date())).toBe(false);
    });

    it('should detect past dates', () => {
      const past = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);
      expect(isDateInPast(past)).toBe(true);
      expect(isDateInPast(new Date())).toBe(false);
    });
  });

  describe('Text Sanitization', () => {
    it('should remove HTML characters', () => {
      const dirty = "Hello <script>alert('xss')</script>";
      const clean = sanitizeText(dirty);
      expect(clean).not.toContain('<');
      expect(clean).not.toContain('>');
    });

    it('should limit text length', () => {
      const long = 'a'.repeat(600);
      const sanitized = sanitizeText(long, 500);
      expect(sanitized.length).toBeLessThanOrEqual(500);
    });

    it('should trim whitespace', () => {
      const dirty = '  Hello World  ';
      expect(sanitizeText(dirty)).toBe('Hello World');
    });
  });
});
