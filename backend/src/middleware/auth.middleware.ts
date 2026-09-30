import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service.js';

// Extend Express Request to include authenticated user email
declare global {
  namespace Express {
    interface Request {
      userEmail?: string;
    }
  }
}

/**
 * Middleware to verify JWT token and extract user email
 * Attaches userEmail to request object if token is valid
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers['authorization'];
  const token = authService.extractToken(authHeader);

  if (!token) {
    res.status(401).json({ 
      error: 'Unauthorized',
      message: 'No authentication token provided'
    });
    return;
  }

  const payload = authService.verifyToken(token);

  if (!payload) {
    res.status(401).json({ 
      error: 'Unauthorized',
      message: 'Invalid or expired token'
    });
    return;
  }

  // Attach user email to request
  req.userEmail = payload.email;
  next();
}

/**
 * Optional auth middleware - continues if token is valid, but doesn't fail if missing
 */
export function optionalAuthMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers['authorization'];
  const token = authService.extractToken(authHeader);

  if (token) {
    const payload = authService.verifyToken(token);
    if (payload) {
      req.userEmail = payload.email;
    }
  }

  next();
}
