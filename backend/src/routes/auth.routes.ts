import { Router, Request, Response } from 'express';
import { authService } from '../services/auth.service.js';

export const authRouter = Router();

authRouter.post('/login', async (req: Request, res: Response) => {
  const { email, apiToken } = req.body as { email: string; apiToken: string };

  // Validate input
  if (!email || !apiToken) {
    res.status(400).json({ 
      error: 'Missing credentials',
      message: 'Both email and apiToken are required'
    });
    return;
  }

  try {
    console.log(`[Auth] Login attempt for ${email}`);

    // Validate credentials against Jira
    const isValid = await authService.validateCredentials(email, apiToken);
    
    if (!isValid) {
      console.log(`[Auth] Invalid credentials for ${email}`);
      res.status(401).json({ 
        error: 'Invalid credentials',
        message: 'Email or API token is incorrect'
      });
      return;
    }

    // Generate JWT token
    const token = authService.generateToken(email);
    
    console.log(`[Auth] Login successful for ${email}`);
    res.status(200).json({ 
      token,
      user: { email },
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
