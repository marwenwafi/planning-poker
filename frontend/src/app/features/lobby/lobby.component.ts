import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { SessionService } from '../../core/services/session.service';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';

@Component({
  selector: 'app-lobby',
  standalone: true,
  imports: [CommonModule, AvatarComponent],
  templateUrl: './lobby.component.html',
  styleUrl: './lobby.component.scss',
})
export class LobbyComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly sessionSvc = inject(SessionService);

  sessionId = '';
  shareUrl = signal('');
  copied = signal(false);

  readonly session = this.sessionSvc.session;
  readonly localUser = this.sessionSvc.localUser;
  readonly isHost = this.sessionSvc.isHost;
  readonly connectionStatus = this.sessionSvc.connectionStatus;

  ngOnInit() {
    this.sessionId = this.route.snapshot.params['id'];
    const displayName = sessionStorage.getItem('displayName') ?? 'Guest';

    this.shareUrl.set(`${window.location.origin}/session/${this.sessionId}/join`);
    // No-op if this tab is already connected to the session (e.g. coming from /join).
    this.sessionSvc.connect(this.sessionId, displayName);
  }

  ngOnDestroy() {
    // don't disconnect — user is navigating to voting
  }

  get connectedCount(): number {
    return this.session()?.participants.filter(p => p.isConnected).length ?? 0;
  }

  copyLink() {
    navigator.clipboard.writeText(this.shareUrl()).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  startVoting() {
    this.sessionSvc.startSession(this.sessionId);
    this.router.navigate(['/session', this.sessionId, 'vote']);
  }

  canKick(userId: string): boolean {
    const me = this.localUser();
    if (!this.isHost() || !me) return false;
    return userId !== me.userId;
  }

  kick(userId: string) {
    if (!this.canKick(userId)) return;
    this.sessionSvc.kickParticipant(this.sessionId, userId);
  }

  joinAsGuest() {
    this.router.navigate(['/session', this.sessionId, 'vote']);
  }
}
