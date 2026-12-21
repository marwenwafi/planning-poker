import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: { email: string };
  expiresIn: string;
  message: string;
}

export interface ValidateResponse {
  valid: boolean;
  user: { email: string };
  expiresAt: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly isAuthenticated = signal(false);
  readonly currentUser = signal<{ email: string } | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly authType = signal<'basic' | 'pat'>('basic');

  private tokenKey = 'planning-poker-token';
  private base = environment.apiUrl + '/auth';

  constructor(private http: HttpClient, private router: Router) {}

  /**
   * Fetch the backend auth scheme so the login form can adapt.
   */
  async loadAuthConfig(): Promise<void> {
    try {
      const cfg = await firstValueFrom(
        this.http.get<{ authType: 'basic' | 'pat' }>(`${this.base}/config`)
      );
      this.authType.set(cfg.authType);
    } catch {
      // Fall back to basic auth if the config endpoint is unavailable
      this.authType.set('basic');
    }
  }

  /**
   * Restore session from stored token
   */
  restoreSession(): void {
    const token = this.getToken();
    if (token) {
      this.validateToken(token)
        .then(valid => {
          if (!valid) {
            this.logout();
          }
        })
        .catch(() => this.logout());
    }
  }

  /**
   * Login with Jira credentials (Basic auth: email + API token).
   */
  async login(email: string, apiToken: string, redirectTo?: string): Promise<void> {
    // Keep `email/apiToken` parameter names for compatibility with callers,
    // but send username/password payload for self-hosted Jira basic auth.
    await this.submitLogin({ username: email, password: apiToken }, redirectTo);
  }

  /**
   * Login with a Jira Personal Access Token (Server / Data Center).
   */
  async loginWithPat(personalAccessToken: string, redirectTo?: string): Promise<void> {
    await this.submitLogin({ personalAccessToken }, redirectTo);
  }

  private async submitLogin(
    payload: {
      email?: string;
      apiToken?: string;
      username?: string;
      password?: string;
      personalAccessToken?: string;
    },
    redirectTo?: string
  ): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.http.post<LoginResponse>(`${this.base}/login`, payload)
      );

      // Store token
      this.storeToken(response.token);
      this.currentUser.set(response.user);
      this.isAuthenticated.set(true);

      console.log(`[Auth] Logged in as ${response.user.email}`);
      const target = redirectTo && redirectTo.startsWith('/') ? redirectTo : '/setup';
      await this.router.navigateByUrl(target);
    } catch (e: any) {
      const message =
        (typeof e?.error === 'string' ? e.error : undefined) ||
        e?.error?.message ||
        e?.message ||
        'Login failed. Check your credentials.';
      this.error.set(message);
      console.error('[Auth] Login error:', message);
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Logout
   */
  logout(returnUrl?: string): void {
    this.clearToken();
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
    this.error.set(null);
    const queryParams =
      returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('/login')
        ? { returnUrl }
        : undefined;
    this.router.navigate(['/login'], { queryParams });
    console.log('[Auth] Logged out');
  }

  /**
   * Validate current token
   */
  async validateToken(token: string): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.http.post<ValidateResponse>(
          `${this.base}/validate`,
          {},
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        )
      );

      if (response.valid) {
        this.currentUser.set(response.user);
        this.isAuthenticated.set(true);
        return true;
      }

      return false;
    } catch (e: any) {
      console.error('[Auth] Token validation failed');
      return false;
    }
  }

  /**
   * Get stored token
   */
  getToken(): string | null {
    const token = sessionStorage.getItem(this.tokenKey);
    if (token) return token;

    // Migrate an existing token from versions that shared it across tabs.
    const legacyToken = localStorage.getItem(this.tokenKey);
    if (legacyToken) {
      sessionStorage.setItem(this.tokenKey, legacyToken);
      localStorage.removeItem(this.tokenKey);
    }
    return legacyToken;
  }

  /**
   * Store token
   */
  private storeToken(token: string): void {
    sessionStorage.setItem(this.tokenKey, token);
    // Remove tokens from older app versions that used shared cross-tab storage.
    localStorage.removeItem(this.tokenKey);
  }

  /**
   * Clear token
   */
  private clearToken(): void {
    sessionStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.tokenKey);
  }
}
