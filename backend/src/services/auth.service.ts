import jwt from 'jsonwebtoken';
import axios from 'axios';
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

class AuthService {
  private jwtSecret: string;

  constructor() {
    this.jwtSecret = config.jwt.secret;
  }

  /**
   * Validate Jira credentials by testing against Jira API
   */
  async validateCredentials(email: string, apiToken: string): Promise<boolean> {
    try {
      const auth = Buffer.from(`${email}:${apiToken}`).toString('base64');
      
      const response = await axios.get(
        `${config.jira.baseUrl}/rest/api/3/myself`,
        {
          headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
        }
      );

      // If we get a 200 response, credentials are valid
      return response.status === 200;
    } catch (error: any) {
      console.error('[Auth] Credential validation failed:', error.response?.status);
      return false;
    }
  }

  /**
   * Generate JWT token for authenticated user
   */
  generateToken(email: string): string {
    const payload: Omit<JwtPayload, 'iat' | 'exp'> = { email };
    
    return jwt.sign(payload, this.jwtSecret, {
      expiresIn: config.jwt.expiresIn,
    });
  }

  /**
   * Verify JWT token
   */
  verifyToken(token: string): JwtPayload | null {
    try {
      return jwt.verify(token, this.jwtSecret) as JwtPayload;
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

    return parts[1];
  }
}

export const authService = new AuthService();
