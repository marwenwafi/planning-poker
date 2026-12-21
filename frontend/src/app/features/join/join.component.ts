import { Component, OnInit, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { SessionService } from '../../core/services/session.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-join',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="join-page">
      <div class="join-card">
        @if (sessionSvc.joinError(); as error) {
          <h2>Unable to join</h2>
          <p>{{ error }}</p>
        } @else {
          <div class="spinner"></div>
          <h2>Joining session...</h2>
          <p *ngIf="sessionSvc.connectionStatus() !== 'connected'">Connecting to host...</p>
          <p *ngIf="sessionSvc.connectionStatus() === 'connected'">Connected. Redirecting...</p>
        }
      </div>
    </div>
  `,
  styles: [`
    .join-page {
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: var(--color-bg);
      padding: 1rem;
    }

    .join-card {
      background: var(--color-surface);
      border-radius: 12px;
      padding: 1.5rem;
      width: 100%;
      max-width: 420px;
      text-align: center;
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.08);
    }

    h2 {
      margin: 0.25rem 0 0.5rem;
    }

    p {
      margin: 0;
      color: var(--color-text-muted);
    }

    .spinner {
      width: 28px;
      height: 28px;
      border: 3px solid rgba(var(--color-primary-rgb), 0.2);
      border-top-color: var(--color-primary);
      border-radius: 50%;
      margin: 0 auto 0.75rem;
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `],
})
export class JoinComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private auth = inject(AuthService);
  readonly sessionSvc = inject(SessionService);

  private sessionId = '';

  constructor() {
    effect(() => {
      const s = this.sessionSvc.session();
      if (!s || !this.sessionId) {
        return;
      }

      if (s.status === 'active') {
        this.router.navigate(['/session', this.sessionId, 'vote']);
        return;
      }
      if (s.status === 'completed') {
        this.router.navigate(['/session', this.sessionId, 'summary']);
        return;
      }

      this.router.navigate(['/session', this.sessionId, 'lobby']);
    });
  }

  ngOnInit(): void {
    this.sessionId = this.route.snapshot.params['id'];

    const identity = this.auth.currentUser()?.email?.trim() ?? '';
    const storedDisplayName = sessionStorage.getItem('displayName')?.trim() ?? '';
    const fallbackName = this.deriveDisplayName(identity);
    const displayName =
      storedDisplayName && storedDisplayName.toLowerCase() !== 'guest'
        ? storedDisplayName
        : fallbackName;

    sessionStorage.setItem('displayName', displayName);

    this.sessionSvc.connect(this.sessionId, displayName);
  }

  private deriveDisplayName(identity: string): string {
    if (identity) {
      return identity.includes('@') ? identity.split('@')[0] : identity;
    }
    return 'Guest';
  }
}
