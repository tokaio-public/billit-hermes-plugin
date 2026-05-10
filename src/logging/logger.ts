/**
 * Logging Module
 * Handles all logging with automatic secret redaction
 */

import * as fs from 'fs';
import * as path from 'path';
import { config } from '../config';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
}

const SENSITIVE_KEYS = [
  'token',
  'secret',
  'password',
  'key',
  'credential',
  'iban',
  'bic',
  'email',
  'phone',
];

export class Logger {
  private config = config.getConfig();

  private redactValue(key: string, value: unknown): unknown {
    const keyLower = key.toLowerCase();

    // Check if key is sensitive
    const isSensitive = SENSITIVE_KEYS.some((sensitive) =>
      keyLower.includes(sensitive)
    );

    if (!isSensitive) {
      return value;
    }

    if (typeof value === 'string') {
      if (key.toLowerCase().includes('token')) {
        return '***TOKEN_REDACTED***';
      }
      if (key.toLowerCase().includes('secret')) {
        return '***SECRET_REDACTED***';
      }
      if (key.toLowerCase().includes('key')) {
        return '***KEY_REDACTED***';
      }
      if (key.toLowerCase().includes('iban')) {
        return value.substring(0, 4) + '*'.repeat(value.length - 8) + value.substring(value.length - 4);
      }
      if (key.toLowerCase().includes('email')) {
        const [local, domain] = value.split('@');
        return local?.charAt(0) + '*'.repeat(Math.max(0, local?.length ?? 0 - 1)) + '@' + domain;
      }
      if (key.toLowerCase().includes('phone')) {
        return value.substring(0, 2) + '*'.repeat(value.length - 4) + value.substring(value.length - 2);
      }
      return '***REDACTED***';
    }

    return value;
  }

  private redactContext(context?: Record<string, unknown>): Record<string, unknown> {
    if (!context) {
      return {};
    }

    const redacted: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(context)) {
      redacted[key] = this.redactValue(key, value);
    }
    return redacted;
  }

  private formatLogEntry(entry: LogEntry): string {
    const { timestamp, level, message, context, error } = entry;
    const levelPad = level.toUpperCase().padEnd(5);
    let output = `[${timestamp}] [${levelPad}] ${message}`;

    if (context && Object.keys(context).length > 0) {
      output += '\n  ' + JSON.stringify(context, null, 2).split('\n').join('\n  ');
    }

    if (error) {
      output += `\n  Error: ${error.name}: ${error.message}`;
      if (error.stack && this.config.logging.level === 'debug') {
        output += '\n  ' + error.stack.split('\n').slice(1).join('\n  ');
      }
    }

    return output;
  }

  private shouldLog(level: LogLevel): boolean {
    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
    const configLevel = this.config.logging.level;
    return levels.indexOf(level) >= levels.indexOf(configLevel);
  }

  private writeLog(entry: LogEntry): void {
    if (!this.shouldLog(entry.level)) {
      return;
    }

    const formatted = this.formatLogEntry(entry);
    console.log(formatted);
  }

  private auditLog(entry: LogEntry): void {
    if (!config.shouldEnableAuditLogging()) {
      return;
    }

    const auditFile = config.getAuditLogFile();
    const dir = path.dirname(auditFile);

    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const formatted = this.formatLogEntry(entry) + '\n';
      fs.appendFileSync(auditFile, formatted);
    } catch (error) {
      console.error('Failed to write audit log:', error);
    }
  }

  debug(message: string, context?: Record<string, unknown>): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'debug',
      message,
      context: this.redactContext(context),
    };
    this.writeLog(entry);
  }

  info(message: string, context?: Record<string, unknown>): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'info',
      message,
      context: this.redactContext(context),
    };
    this.writeLog(entry);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'warn',
      message,
      context: this.redactContext(context),
    };
    this.writeLog(entry);
  }

  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'error',
      message,
      context: this.redactContext(context),
      error: error ? {
        name: error.name,
        message: error.message,
        stack: error.stack,
      } : undefined,
    };
    this.writeLog(entry);
  }

  audit(message: string, context?: Record<string, unknown>): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'info',
      message,
      context: this.redactContext(context),
    };
    this.auditLog(entry);
  }
}

export const logger = new Logger();
