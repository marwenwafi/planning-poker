import { Injectable, inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Injectable({ providedIn: 'root' })
export class AuthGuardService {
  constructor(private auth: AuthService, private router: Router) {}

  async canActivate(): Promise<boolean> {
    if (this.auth.isAuthenticated()) {
      return true;
    }

    const token = this.auth.getToken();
    if (token) {
      const valid = await this.auth.validateToken(token);
      if (valid) {
        return true;
      }
    }

    // Not authenticated, redirect to login
    this.router.navigate(['/login']);
    return false;
  }
}

/**
 * Functional route guard for protecting routes
 * Usage: canActivate: [authGuard]
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return true;
  }

  const token = auth.getToken();
  if (token) {
    return auth.validateToken(token).then(valid => {
      if (valid) {
        return true;
      }

      return router.createUrlTree(['/login'], {
        queryParams: { returnUrl: state.url },
      });
    });
  }

  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url },
  });
};

// Export the service as AuthGuard for compatibility
export { AuthGuardService as AuthGuard };
