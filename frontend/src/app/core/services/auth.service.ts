import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LoginRequest {
  email: string;
  apiToken: string;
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

  private tokenKey = 'planning-poker-token';
  private base = environment.apiUrl + '/auth';

  constructor(private http: HttpClient, private router: Router) {
    // Check if user is already logged in
    this.restoreSession();
  }

  /**
   * Restore session from stored token
   */
  private restoreSession(): void {
    const token = this.getToken();
    if (token) {
      this.validateToken(token).catch(() => this.logout());
    }
  }

  /**
   * Login with Jira credentials
   */
  async login(email: string, apiToken: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const response = await firstValueFrom(
        this.http.post<LoginResponse>(`${this.base}/login`, {
          email,
          apiToken,
        })
      );

      // Store token
      this.storeToken(response.token);
      this.currentUser.set(response.user);
      this.isAuthenticated.set(true);

      console.log(`[Auth] Logged in as ${response.user.email}`);
      this.router.navigate(['/setup']);
    } catch (e: any) {
      const message = e?.error?.message || 'Login failed. Check your credentials.';
      this.error.set(message);
      console.error('[Auth] Login error:', message);
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * Logout
   */
  logout(): void {
    this.clearToken();
    this.currentUser.set(null);
    this.isAuthenticated.set(false);
    this.error.set(null);
    this.router.navigate(['/login']);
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
    return localStorage.getItem(this.tokenKey);
  }

  /**
   * Store token
   */
  private storeToken(token: string): void {
    localStorage.setItem(this.tokenKey, token);
  }

  /**
   * Clear token
   */
  private clearToken(): void {
    localStorage.removeItem(this.tokenKey);
  }
}
