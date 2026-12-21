import { Router, Request, Response } from 'express';
import { authService } from '../services/auth.service.js';
import { config } from '../config.js';
import { jiraCredentialsStore } from '../services/jira-credentials.store.js';

export const authRouter = Router();

/**
 * Expose the configured auth scheme so the frontend can render the correct
 * login form (email + token for basic, single PAT field for pat).
 */
authRouter.get('/config', (_req: Request, res: Response) => {
  res.json({ authType: config.jira.authType });
});

authRouter.post('/login', async (req: Request, res: Response) => {
  // Personal Access Token flow (Jira Server / Data Center).
  if (config.jira.authType === 'pat') {
    const { personalAccessToken } = req.body as { personalAccessToken?: string };

    if (!personalAccessToken) {
      res.status(400).json({
        error: 'Missing token',
        message: 'A personal access token is required',
      });
      return;
    }

    try {
      console.log('[Auth] Login attempt with personal access token');
      const user = await authService.validatePersonalAccessToken(personalAccessToken);

      if (!user) {
        res.status(401).json({
          error: 'Invalid token',
          message: 'The personal access token is invalid or expired',
        });
        return;
      }

      const token = authService.generateToken(user.email);
      jiraCredentialsStore.set(user.email, {
        authType: 'pat',
        secret: personalAccessToken,
      });
      console.log(`[Auth] Login successful for ${user.email}`);
      res.status(200).json({
        token,
        user: { email: user.email },
        expiresIn: '7d',
        message: 'Login successful',
      });
    } catch (err: any) {
      console.error('[Auth] Login error:', err.message);
      res.status(500).json({ error: 'Authentication failed', message: err.message });
    }
    return;
  }

  // Basic auth flow (username/email + password or API token).
  const body = req.body as {
    email?: string;
    apiToken?: string;
    username?: string;
    password?: string;
  };
  const email = body.email ?? body.username;
  const apiToken = body.apiToken ?? body.password;

  // Validate input
  if (!email || !apiToken) {
    res.status(400).json({ 
      error: 'Missing credentials',
        message: 'Both username/email and password/token are required'
    });
    return;
  }

  try {
    console.log(`[Auth] Login attempt for ${email}`);

    // Validate credentials against Jira
    // Returns the canonical Jira username, regardless of how the user typed it
    const username = await authService.validateCredentials(email, apiToken);
    
    if (!username) {
      console.log(`[Auth] Invalid credentials for ${email}`);
      res.status(401).json({ 
        error: 'Invalid credentials',
        message: 'Username/email or password/token is incorrect'
      });
      return;
    }

    // Generate JWT token
    const token = authService.generateToken(username);

    // Keep credentials scoped to this Jira identity; concurrent logins must
    // never overwrite the Jira account used by another user's API requests.
    jiraCredentialsStore.set(username, {
      authType: 'basic',
      username,
      secret: apiToken,
    });
    
    console.log(`[Auth] Login successful for ${username}`);
    res.status(200).json({ 
      token,
      user: { email: username },
      expiresIn: '7d',
      message: 'Login successful'
    });
  } catch (err: any) {
    console.error('[Auth] Login error:', err.message);
    res.status(500).json({ 
      error: 'Authentication failed',
      message: err.message
    });
  }
});

authRouter.post('/validate', (req: Request, res: Response) => {
  const authHeader = req.headers['authorization'];
  const token = authService.extractToken(authHeader);

  if (!token) {
    res.status(401).json({ 
      error: 'No token provided',
      message: 'Authorization header is missing or malformed'
    });
    return;
  }

  const payload = authService.verifyToken(token);

  if (!payload) {
    res.status(401).json({ 
      error: 'Invalid token',
      message: 'Token is invalid or expired'
    });
    return;
  }

  res.json({ 
    valid: true,
    user: { email: payload.email },
    expiresAt: new Date(payload.exp * 1000).toISOString()
  });
});
