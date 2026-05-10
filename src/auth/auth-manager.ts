/**
 * Authentication Module
 * Manages OAuth 2.0 tokens and API authentication
 */

import axios, { AxiosInstance } from 'axios';
import { config } from '../config';
import { logger } from '../logging/logger';
import {
  BillitError,
  AuthenticationError,
  SecurityError,
} from '../types/errors';
import { OAuthTokenResponse, TokenConfig } from '../types';

const OAUTH_TOKEN_ENDPOINT = '/{env}/OAuth2/token';
const OAUTH_REVOKE_ENDPOINT = '/{env}/OAuth2/revoke';

export class AuthManager {
  private tokenConfig: TokenConfig | null = null;
  private tokenRefreshTimer: NodeJS.Timeout | null = null;
  private readonly refreshThresholdMs = 5 * 60 * 1000; // Refresh 5 minutes before expiry

  async initialize(): Promise<void> {
    logger.info('Initializing authentication');

    // Try to load existing token from environment
    const existingToken = process.env.BILLIT_ACCESS_TOKEN;
    const existingRefresh = process.env.BILLIT_REFRESH_TOKEN;
    const expiresAt = process.env.BILLIT_TOKEN_EXPIRES_AT;

    if (existingToken && existingRefresh && expiresAt) {
      this.tokenConfig = {
        accessToken: existingToken,
        refreshToken: existingRefresh,
        expiresAt: new Date(expiresAt),
        tokenType: 'Bearer',
      };

      // Check if token needs refresh
      if (this.shouldRefreshToken()) {
        logger.info('Token expiring soon, refreshing immediately');
        await this.refreshToken();
      }

      // Schedule auto-refresh
      this.scheduleTokenRefresh();
      return;
    }

    // No existing token - OAuth flow required
    logger.info('No existing token found, OAuth authentication required');
  }

  async requestOAuthToken(authorizationCode: string): Promise<OAuthTokenResponse> {
    logger.info('Exchanging authorization code for tokens');

    const credentials = config.getAuthCredentials();
    if (credentials.type !== 'oauth') {
      throw new SecurityError('OAuth not configured');
    }

    const baseUrl = config.getConfig().baseUrl;
    const redirectUri = config.getRedirectUri();

    try {
      const response = await axios.post<OAuthTokenResponse>(
        `${baseUrl}/OAuth2/token`,
        {
          grant_type: 'authorization_code',
          code: authorizationCode,
          client_id: credentials.clientId,
          client_secret: credentials.clientSecret,
          redirect_uri: redirectUri,
        },
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: config.getConfig().apiTimeout,
        }
      );

      const tokens = response.data;
      this.setTokenConfig(tokens);
      this.scheduleTokenRefresh();

      logger.info('Successfully obtained OAuth tokens', {
        expiresIn: tokens.expires_in,
      });

      return tokens;
    } catch (error) {
      logger.error('Failed to exchange authorization code', error as Error);
      throw new AuthenticationError('Failed to obtain OAuth tokens');
    }
  }

  async refreshToken(): Promise<OAuthTokenResponse> {
    if (!this.tokenConfig?.refreshToken) {
      throw new AuthenticationError('No refresh token available');
    }

    logger.debug('Refreshing access token');

    const credentials = config.getAuthCredentials();
    const baseUrl = config.getConfig().baseUrl;

    try {
      const response = await axios.post<OAuthTokenResponse>(
        `${baseUrl}/OAuth2/token`,
        {
          grant_type: 'refresh_token',
          client_id: credentials.type === 'oauth' ? credentials.clientId : undefined,
          client_secret: credentials.type === 'oauth' ? credentials.clientSecret : undefined,
          refresh_token: this.tokenConfig.refreshToken,
        },
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: config.getConfig().apiTimeout,
        }
      );

      const tokens = response.data;
      this.setTokenConfig(tokens);
      this.scheduleTokenRefresh();

      logger.info('Successfully refreshed access token');

      return tokens;
    } catch (error) {
      logger.error('Failed to refresh token', error as Error);

      // Token refresh failed - might need re-authentication
      this.clearTokens();
      throw new AuthenticationError('Token refresh failed, re-authentication required');
    }
  }

  async revokeToken(): Promise<void> {
    if (!this.tokenConfig) {
      logger.debug('No token to revoke');
      return;
    }

    const credentials = config.getAuthCredentials();
    const baseUrl = config.getConfig().baseUrl;

    try {
      await axios.post(
        `${baseUrl}/OAuth2/revoke`,
        {
          token: this.tokenConfig.refreshToken,
          client_id: credentials.type === 'oauth' ? credentials.clientId : undefined,
          client_secret: credentials.type === 'oauth' ? credentials.clientSecret : undefined,
        },
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: config.getConfig().apiTimeout,
        }
      );

      logger.info('Successfully revoked token');
    } catch (error) {
      logger.warn('Failed to revoke token', { error: (error as Error).message });
      // Don't throw - just log warning
    }

    this.clearTokens();
  }

  getAccessToken(): string {
    if (!this.tokenConfig?.accessToken) {
      throw new AuthenticationError('No access token available');
    }

    if (this.isTokenExpired()) {
      throw new AuthenticationError('Access token expired');
    }

    return this.tokenConfig.accessToken;
  }

  getAuthorizationHeader(): string {
    const token = this.getAccessToken();
    return `Bearer ${token}`;
  }

  private setTokenConfig(tokens: OAuthTokenResponse): void {
    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);

    this.tokenConfig = {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt,
      tokenType: tokens.token_type as 'Bearer',
    };

    // Persist to environment (in production, use secure storage)
    process.env.BILLIT_ACCESS_TOKEN = tokens.access_token;
    process.env.BILLIT_REFRESH_TOKEN = tokens.refresh_token;
    process.env.BILLIT_TOKEN_EXPIRES_AT = expiresAt.toISOString();
  }

  private clearTokens(): void {
    this.tokenConfig = null;
    delete process.env.BILLIT_ACCESS_TOKEN;
    delete process.env.BILLIT_REFRESH_TOKEN;
    delete process.env.BILLIT_TOKEN_EXPIRES_AT;

    if (this.tokenRefreshTimer) {
      clearTimeout(this.tokenRefreshTimer);
      this.tokenRefreshTimer = null;
    }
  }

  private isTokenExpired(): boolean {
    if (!this.tokenConfig?.expiresAt) {
      return true;
    }

    return new Date() >= this.tokenConfig.expiresAt;
  }

  private shouldRefreshToken(): boolean {
    if (!this.tokenConfig?.expiresAt) {
      return false;
    }

    const now = Date.now();
    const expiryTime = this.tokenConfig.expiresAt.getTime();

    return (expiryTime - now) < this.refreshThresholdMs;
  }

  private scheduleTokenRefresh(): void {
    if (this.tokenRefreshTimer) {
      clearTimeout(this.tokenRefreshTimer);
    }

    if (!this.tokenConfig?.expiresAt) {
      return;
    }

    const now = Date.now();
    const expiryTime = this.tokenConfig.expiresAt.getTime();
    const delayUntilRefresh = Math.max(0, expiryTime - now - this.refreshThresholdMs);

    logger.debug('Scheduling token refresh', {
      refreshIn: Math.round(delayUntilRefresh / 1000) + ' seconds',
    });

    this.tokenRefreshTimer = setTimeout(
      async () => {
        try {
          await this.refreshToken();
        } catch (error) {
          logger.error('Automatic token refresh failed', error as Error);
        }
      },
      delayUntilRefresh
    );
  }

  isAuthenticated(): boolean {
    return !!this.tokenConfig && !this.isTokenExpired();
  }
}

export const authManager = new AuthManager();
