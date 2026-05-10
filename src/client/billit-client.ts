/**
 * Billit API Client
 * Core HTTP client for all Billit API interactions
 */

import axios, {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  AxiosError,
} from 'axios';
import { config } from '../config';
import { authManager } from '../auth/auth-manager';
import { logger } from '../logging/logger';
import {
  BillitError,
  AuthenticationError,
  RateLimitError,
  NetworkError,
  TimeoutError,
  ValidationError,
} from '../types/errors';
import { ApiResponse, ApiError, PaginatedResponse } from '../types';
import { randomUUID } from 'crypto';

export interface RequestOptions {
  idempotencyKey?: string;
  retryCount?: number;
}

export interface ApiRequestConfig extends AxiosRequestConfig {
  idempotencyKey?: string;
}

export class BillitClient {
  private httpClient: AxiosInstance;
  private config = config.getConfig();
  private requestQueue: Map<string, number> = new Map(); // Track request times for rate limiting
  private rateLimitResetTime: number = 0;

  constructor() {
    this.httpClient = axios.create({
      baseURL: this.config.baseUrl,
      timeout: this.config.apiTimeout,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'BillitHermesPlugin/1.0',
      },
    });

    // Add request interceptor for auth
    this.httpClient.interceptors.request.use((reqConfig: any) => {
      return this.addAuthHeaders(reqConfig);
    });

    // Add response interceptor for error handling
    this.httpClient.interceptors.response.use(
      (response) => response,
      (error) => this.handleError(error)
    );
  }

  private addAuthHeaders(reqConfig: any): any {
    try {
      const authHeader = authManager.getAuthorizationHeader();
      reqConfig.headers = reqConfig.headers || {};
      reqConfig.headers['Authorization'] = authHeader;

      // Add idempotency key if provided
      if (reqConfig.idempotencyKey) {
        reqConfig.headers['Idempotency-Key'] = reqConfig.idempotencyKey;
      }
    } catch (error) {
      logger.warn('Failed to add auth headers', { error: (error as Error).message });
    }

    return reqConfig;
  }

  private async checkRateLimit(): Promise<void> {
    const now = Date.now();

    // Clear old entries older than 1 minute
    for (const [timestamp, count] of this.requestQueue) {
      if (now - parseInt(timestamp) > 60000) {
        this.requestQueue.delete(timestamp);
      }
    }

    // Count requests in the last minute
    let requestCount = 0;
    for (const [_, count] of this.requestQueue) {
      requestCount += count;
    }

    if (requestCount >= this.config.rateLimitPerMinute) {
      const resetTime = new Date(this.rateLimitResetTime);
      logger.warn('Rate limit approaching', {
        requestCount,
        limit: this.config.rateLimitPerMinute,
      });

      throw new RateLimitError(
        resetTime,
        `Rate limit exceeded: ${requestCount}/${this.config.rateLimitPerMinute} requests/minute`
      );
    }

    // Track this request
    const timeKey = now.toString();
    const existingCount = this.requestQueue.get(timeKey) || 0;
    this.requestQueue.set(timeKey, existingCount + 1);
  }

  private async handleError(error: AxiosError): Promise<never> {
    const status = error.response?.status;
    const data = error.response?.data as ApiError | undefined;

    logger.error('API Error', error, {
      status,
      code: data?.Code,
      path: error.config?.url,
    });

    // Handle specific error codes
    if (status === 401) {
      throw new AuthenticationError(
        data?.Message || 'Unauthorized'
      );
    }

    if (status === 429) {
      const resetTime = new Date(Date.now() + 60000);
      throw new RateLimitError(
        resetTime,
        data?.Message || 'Rate limit exceeded'
      );
    }

    if (status === 400) {
      throw new ValidationError(
        data?.Message || 'Invalid request',
        data?.Details || {}
      );
    }

    if (status === 404) {
      throw new BillitError(
        data?.Message || 'Not found',
        data?.Code || 'NOT_FOUND',
        404,
        false
      );
    }

    if (status && status >= 500) {
      throw new BillitError(
        data?.Message || 'Server error',
        data?.Code || 'SERVER_ERROR',
        status,
        true // Retryable
      );
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ENOTFOUND') {
      throw new TimeoutError(error.message);
    }

    if (error.code === 'ECONNREFUSED') {
      throw new NetworkError('Connection refused', error);
    }

    throw new NetworkError(
      error.message || 'Network error',
      error
    );
  }

  private async executeWithRetry<T>(
    operation: () => Promise<T>,
    retryCount: number = 0
  ): Promise<T> {
    try {
      await this.checkRateLimit();
      return await operation();
    } catch (error) {
      const billitError = error instanceof BillitError ? error : new BillitError(
        error instanceof Error ? error.message : 'Unknown error',
        'UNKNOWN_ERROR'
      );

      if (retryCount < this.config.maxRetries && billitError.retryable) {
        const delayMs = Math.min(
          this.config.retryDelayMs * Math.pow(2, retryCount),
          30000 // Max 30 seconds
        );

        logger.warn('Retrying request', {
          attempt: retryCount + 1,
          delayMs,
          code: billitError.code,
        });

        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return this.executeWithRetry(operation, retryCount + 1);
      }

      throw billitError;
    }
  }

  // ========================================================================
  // PUBLIC API METHODS
  // ========================================================================

  async get<T>(
    url: string,
    options?: RequestOptions & { params?: Record<string, unknown> }
  ): Promise<T> {
    return this.executeWithRetry(async () => {
      const response = await this.httpClient.get<any>(
        url,
        {
          params: options?.params,
          idempotencyKey: options?.idempotencyKey,
        } as any
      );
      return response.data.data || response.data;
    });
  }

  async post<T>(
    url: string,
    data: unknown,
    options?: RequestOptions
  ): Promise<T> {
    return this.executeWithRetry(async () => {
      const response = await this.httpClient.post<any>(
        url,
        data,
        {
          idempotencyKey: options?.idempotencyKey || randomUUID(),
        } as any
      );
      return response.data.data || response.data;
    }, options?.retryCount);
  }

  async patch<T>(
    url: string,
    data: unknown,
    options?: RequestOptions
  ): Promise<T> {
    return this.executeWithRetry(async () => {
      const response = await this.httpClient.patch<any>(
        url,
        data,
        {
          idempotencyKey: options?.idempotencyKey || randomUUID(),
        } as any
      );
      return response.data.data || response.data;
    }, options?.retryCount);
  }

  async put<T>(
    url: string,
    data: unknown,
    options?: RequestOptions
  ): Promise<T> {
    return this.executeWithRetry(async () => {
      const response = await this.httpClient.put<any>(
        url,
        data,
        {
          idempotencyKey: options?.idempotencyKey || randomUUID(),
        } as any
      );
      return response.data.data || response.data;
    }, options?.retryCount);
  }

  async delete<T>(
    url: string,
    options?: RequestOptions
  ): Promise<T> {
    return this.executeWithRetry(async () => {
      const response = await this.httpClient.delete<any>(url, {
        idempotencyKey: options?.idempotencyKey,
      } as any);
      return response.data.data || response.data;
    }, options?.retryCount);
  }

  async getFile(fileId: string): Promise<Buffer> {
    return this.executeWithRetry(async () => {
      const response = await this.httpClient.get(
        `/v1/files/${fileId}`,
        {
          responseType: 'arraybuffer',
        }
      );
      return response.data;
    });
  }

  // ========================================================================
  // HELPER METHODS
  // ========================================================================

  isHealthy(): boolean {
    return authManager.isAuthenticated();
  }

  getStats(): {
    queuedRequests: number;
    rateLimitPerMinute: number;
    currentRateLimitWindow: number;
  } {
    const now = Date.now();
    let totalRequests = 0;

    for (const [timestamp, count] of this.requestQueue) {
      const timeDiff = now - parseInt(timestamp);
      if (timeDiff <= 60000) {
        totalRequests += count;
      }
    }

    return {
      queuedRequests: totalRequests,
      rateLimitPerMinute: this.config.rateLimitPerMinute,
      currentRateLimitWindow: Math.round((Date.now() - this.rateLimitResetTime) / 1000),
    };
  }
}

export const billitClient = new BillitClient();
