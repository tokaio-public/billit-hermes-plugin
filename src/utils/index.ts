/**
 * Utility Functions
 */

import Decimal from 'decimal.js';
import { config } from '../config';

/**
 * Safe decimal arithmetic for money
 */
export function createMoney(amount: string | number): Decimal {
  return new Decimal(amount);
}

export function addMoney(a: Decimal, b: Decimal): Decimal {
  return a.plus(b);
}

export function subtractMoney(a: Decimal, b: Decimal): Decimal {
  return a.minus(b);
}

export function multiplyMoney(a: Decimal, b: Decimal, decimals: number = 2): Decimal {
  return a.times(b).toDecimalPlaces(decimals);
}

export function calculateVAT(amount: Decimal, vatRate: Decimal | string): Decimal {
  const rate = new Decimal(vatRate).dividedBy(100);
  return amount.times(rate).toDecimalPlaces(2);
}

export function formatMoney(amount: Decimal | string | number): string {
  const decimal = amount instanceof Decimal ? amount : new Decimal(amount);
  return decimal.toFixed(2);
}

export function validateMoneyAmount(amount: Decimal | string): boolean {
  try {
    const decimal = amount instanceof Decimal ? amount : new Decimal(amount);
    return decimal.isPositive() || decimal.isZero();
  } catch {
    return false;
  }
}

/**
 * UUID generation
 */
export function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Idempotency key generation
 */
export function generateIdempotencyKey(prefix: string = 'hermes'): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(7);
  return `${prefix}-${timestamp}-${random}`;
}

/**
 * Validation helpers
 */
export function isValidVAT(vat: string, country: string = 'BE'): boolean {
  // Belgium VAT format: BE + 10 digits
  if (country === 'BE') {
    return /^BE\d{10}$/.test(vat);
  }
  // Simplified: just check it's not empty and alphanumeric
  return /^[A-Z]{2}\d+$/.test(vat);
}

export function isValidIBAN(iban: string): boolean {
  // Simplified IBAN validation (format only)
  return /^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban) && iban.length >= 15 && iban.length <= 34;
}

export function isValidEmail(email: string): boolean {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}

export function isValidDate(date: Date | string): boolean {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d instanceof Date && !isNaN(d.getTime());
}

export function isDateInFuture(date: Date | string): boolean {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d > new Date();
}

export function isDateInPast(date: Date | string): boolean {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d < new Date();
}

export function sanitizeText(text: string, maxLength: number = 500): string {
  return text
    .replace(/[<>'"]/g, '') // Remove HTML-like characters
    .substring(0, maxLength)
    .trim();
}

/**
 * Query parameter builders
 */
export function buildQueryParams(params: Record<string, unknown>): Record<string, unknown> {
  const filtered: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      filtered[key] = value;
    }
  }

  return filtered;
}

/**
 * Environment checks
 */
export function isProduction(): boolean {
  return config.getConfig().environment === 'production';
}

export function isSandbox(): boolean {
  return config.getConfig().environment === 'sandbox';
}

export function isReadOnlyMode(): boolean {
  return config.getConfig().readOnlyMode;
}

/**
 * Confirmation context
 */
export interface ConfirmationPrompt {
  title: string;
  description: string;
  details: Record<string, string>;
  requiresConfirmation: boolean;
}

export function createConfirmationPrompt(
  title: string,
  description: string,
  details: Record<string, unknown>
): ConfirmationPrompt {
  // Format details for display
  const formattedDetails: Record<string, string> = {};
  for (const [key, value] of Object.entries(details)) {
    formattedDetails[key] = String(value);
  }

  return {
    title,
    description,
    details: formattedDetails,
    requiresConfirmation: config.getConfig().requireConfirmation,
  };
}
