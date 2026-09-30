import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-container">
      <div class="login-card">
        <h1>Planning Poker</h1>
        <p class="subtitle">Login with your Jira credentials</p>

        <form (ngSubmit)="onLogin()" [formGroup]="null">
          <div class="form-group">
            <label for="email">Email:</label>
            <input
              id="email"
              type="email"
              [(ngModel)]="email"
              [name]="'email'"
              placeholder="your-email@company.com"
              [disabled]="auth.loading()"
              required
            />
          </div>

          <div class="form-group">
            <label for="apiToken">API Token:</label>
            <input
              id="apiToken"
              type="password"
              [(ngModel)]="apiToken"
              [name]="'apiToken'"
              placeholder="Your Jira API token"
              [disabled]="auth.loading()"
              required
            />
            <small>
              Get your token at:
              <a href="https://id.atlassian.com/manage-profile/security/api-tokens" target="_blank">
                Atlassian API Tokens
              </a>
            </small>
          </div>

          <button
            type="submit"
            [disabled]="!email || !apiToken || auth.loading()"
            class="btn-login"
          >
            {{ auth.loading() ? 'Logging in...' : 'Login' }}
          </button>
        </form>

        <div *ngIf="auth.error()" class="error-message">
          <strong>Error:</strong> {{ auth.error() }}
        </div>

        <div class="info-box">
          <h3>How it works:</h3>
          <ol>
            <li>Enter your email and Jira API token</li>
            <li>Your credentials are validated against Jira</li>
            <li>You'll receive a secure authentication token</li>
            <li>Select a sprint and start estimating!</li>
          </ol>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-container {
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }

    .login-card {
      background: white;
      border-radius: 12px;
      padding: 2rem;
      width: 100%;
      max-width: 400px;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
    }

    h1 {
      text-align: center;
      color: #333;
      margin: 0 0 0.5rem 0;
      font-size: 2rem;
    }

    .subtitle {
      text-align: center;
      color: #666;
      margin: 0 0 2rem 0;
      font-size: 0.95rem;
    }

    .form-group {
      margin-bottom: 1.5rem;
    }

    label {
      display: block;
      margin-bottom: 0.5rem;
      color: #333;
      font-weight: 500;
      font-size: 0.9rem;
    }

    input {
      width: 100%;
      padding: 0.75rem;
      border: 2px solid #e0e0e0;
      border-radius: 6px;
      font-size: 0.95rem;
      transition: border-color 0.2s;
      box-sizing: border-box;
    }

    input:focus {
      outline: none;
      border-color: #667eea;
    }

    input:disabled {
      background: #f5f5f5;
      cursor: not-allowed;
    }

    small {
      display: block;
      margin-top: 0.5rem;
      color: #666;
      font-size: 0.85rem;
    }

    small a {
      color: #667eea;
      text-decoration: none;
    }

    small a:hover {
      text-decoration: underline;
    }

    .btn-login {
      width: 100%;
      padding: 0.75rem;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 6px;
      font-size: 1rem;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }

    .btn-login:hover:not(:disabled) {
      transform: translateY(-2px);
      box-shadow: 0 5px 20px rgba(102, 126, 234, 0.4);
    }

    .btn-login:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .error-message {
      margin-top: 1.5rem;
      padding: 1rem;
      background: #fee;
      border: 1px solid #fcc;
      border-radius: 6px;
      color: #c33;
      font-size: 0.9rem;
    }

    .info-box {
      margin-top: 2rem;
      padding: 1rem;
      background: #f0f4ff;
      border-left: 4px solid #667eea;
      border-radius: 6px;
      font-size: 0.85rem;
      color: #333;
    }

    .info-box h3 {
      margin: 0 0 0.5rem 0;
      color: #667eea;
      font-size: 0.95rem;
    }

    .info-box ol {
      margin: 0;
      padding-left: 1.5rem;
    }

    .info-box li {
      margin: 0.25rem 0;
    }
  `],
})
export class LoginComponent {
  auth = inject(AuthService);

  email = '';
  apiToken = '';

  async onLogin(): Promise<void> {
    if (!this.email || !this.apiToken) {
      return;
    }

    await this.auth.login(this.email, this.apiToken);
  }
}
