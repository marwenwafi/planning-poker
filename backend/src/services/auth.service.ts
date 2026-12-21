import crypto from 'crypto';
import axios from 'axios';
import https from 'https';
import { config } from '../config.js';

export interface AuthPayload {
  email: string;
  apiToken: string;
}

export interface JwtPayload {
  email: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, 'base64');
}

/**
 * Parse a duration string like '7d', '24h', '60m', '30s' (or plain seconds) into seconds.
 */
function parseExpiresIn(value: string): number {
  const match = /^(\d+)\s*([smhd])?$/.exec(value.trim());
  if (!match) {
    // Fallback to 7 days if unparseable
    return 7 * 24 * 60 * 60;
  }
  const amount = parseInt(match[1]!, 10);
  const unit = match[2];
  switch (unit) {
    case 's': return amount;
    case 'm': return amount * 60;
    case 'h': return amount * 60 * 60;
    case 'd': return amount * 24 * 60 * 60;
    default: return amount; // no unit → seconds
  }
}

class AuthService {
  private jwtSecret: string;
  private expiresInSeconds: number;

  constructor() {
    this.jwtSecret = config.jwt.secret;
    this.expiresInSeconds = parseExpiresIn(config.jwt.expiresIn);
  }

  /**
   * Validate Jira credentials by testing against Jira API.
   *
   * On self-hosted Jira (Server / Data Center) the platform API is at
   * /rest/api/2 and users authenticate with Basic auth (username + password
   * or username + personal access token). Internal/self-signed certificates
   * are tolerated when JIRA_ALLOW_INSECURE_TLS=true.
   *
   * Returns the canonical username as stored in Jira (Jira usernames are
   * case-insensitive, so "wafi.marwen" and "Wafi.Marwen" are the same account),
   * or null if the credentials are invalid.
   */
  async validateCredentials(email: string, apiToken: string): Promise<string | null> {
    try {
      const auth = Buffer.from(`${email}:${apiToken}`).toString('base64');

      const response = await axios.get(
        `${config.jira.baseUrl}/rest/api/${config.jira.apiVersion}/myself`,
        {
          headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          httpsAgent: new https.Agent({
            rejectUnauthorized: !config.jira.allowInsecureTLS,
          }),
        }
      );

      if (response.status !== 200) return null;
      const data = response.data ?? {};
      return data.name || data.emailAddress || email;
    } catch (error: any) {
      const status = error.response?.status;
      const code = error.code;
      const message = error.message;
      console.error('[Auth] Credential validation failed:', status ?? code ?? message);
      return null;
    }
  }

  /**
   * Validate a Jira Personal Access Token (Server / Data Center, Jira 8.14+)
   * by calling /myself with `Authorization: Bearer <token>`. On success it
   * returns the authenticated user's identity for display; otherwise null.
   */
  async validatePersonalAccessToken(
    personalAccessToken: string
  ): Promise<{ email: string; displayName: string } | null> {
    try {
      const response = await axios.get(
        `${config.jira.baseUrl}/rest/api/${config.jira.apiVersion}/myself`,
        {
          headers: {
            'Authorization': `Bearer ${personalAccessToken}`,
            'Accept': 'application/json',
          },
          httpsAgent: new https.Agent({
            rejectUnauthorized: !config.jira.allowInsecureTLS,
          }),
        }
      );

      const data = response.data ?? {};
      // Server/DC uses `name`; some versions also expose `emailAddress`.
      const email = data.emailAddress || data.name || 'unknown';
      const displayName = data.displayName || data.name || email;
      return { email, displayName };
    } catch (error: any) {
      console.error('[Auth] PAT validation failed:', error.response?.status);
      return null;
    }
  }

  /**
   * Generate a signed JWT (HS256) for the authenticated user
   */
  generateToken(email: string): string {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'HS256', typ: 'JWT' };
    const payload: JwtPayload = {
      email,
      iat: now,
      exp: now + this.expiresInSeconds,
    };

    const encodedHeader = base64UrlEncode(JSON.stringify(header));
    const encodedPayload = base64UrlEncode(JSON.stringify(payload));
    const signature = this.sign(`${encodedHeader}.${encodedPayload}`);

    return `${encodedHeader}.${encodedPayload}.${signature}`;
  }

  /**
   * Verify a JWT and return its payload, or null if invalid/expired
   */
  verifyToken(token: string): JwtPayload | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;

      const [encodedHeader, encodedPayload, signature] = parts;
      const expectedSignature = this.sign(`${encodedHeader}.${encodedPayload}`);

      // Constant-time comparison to prevent timing attacks
      const sigBuffer = Buffer.from(signature!);
      const expectedBuffer = Buffer.from(expectedSignature);
      if (
        sigBuffer.length !== expectedBuffer.length ||
        !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
      ) {
        return null;
      }

      const payload = JSON.parse(base64UrlDecode(encodedPayload!).toString('utf8')) as JwtPayload;

      // Check expiration
      const now = Math.floor(Date.now() / 1000);
      if (payload.exp && payload.exp < now) {
        return null;
      }

      return payload;
    } catch (error) {
      console.error('[Auth] Token verification failed:', error);
      return null;
    }
  }

  /**
   * Extract token from Authorization header
   */
  extractToken(authHeader: string | undefined): string | null {
    if (!authHeader) return null;

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return null;
    }

    return parts[1] ?? null;
  }

  private sign(data: string): string {
    return base64UrlEncode(
      crypto.createHmac('sha256', this.jwtSecret).update(data).digest()
    );
  }
}

export const authService = new AuthService();
