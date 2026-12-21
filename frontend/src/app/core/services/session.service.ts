import { Injectable, signal, computed, inject } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import {
  PlanningSession,
  CardValue,
  VotingRound,
} from '../models';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private auth = inject(AuthService);
  private socket: Socket | null = null;
  private sessionId: string | null = null;

  readonly session = signal<PlanningSession | null>(null);
  readonly localUser = signal<{ userId: string; displayName: string } | null>(null);
  readonly connectionStatus = signal<ConnectionStatus>('disconnected');
  /** Fatal error that stops (re)connecting, e.g. session not found or opened elsewhere. */
  readonly joinError = signal<string | null>(null);

  readonly currentIssue = computed(() => {
    const s = this.session();
    if (!s || s.currentIssueIndex < 0) return null;
    return s.issues[s.currentIssueIndex] ?? null;
  });

  readonly currentRound = computed((): VotingRound | null => this.session()?.currentRound ?? null);

  readonly myVote = computed((): CardValue | null => {
    const round = this.currentRound();
    const user = this.localUser();
    if (!round || !user) return null;
    return round.votes[user.userId] ?? null;
  });

  readonly isHost = computed(() => {
    const s = this.session();
    const u = this.localUser();
    return !!s && !!u && s.hostUserId === u.userId;
  });

  readonly allVoted = computed(() => {
    const round = this.currentRound();
    const participants = this.session()?.participants.filter(p => p.isConnected) ?? [];
    if (participants.length === 0) return false;
    return participants.every(p => round?.votedUserIds.includes(p.userId));
  });

  readonly iHaveVoted = computed(() => {
    const round = this.currentRound();
    const user = this.localUser();
    if (!round || !user) return false;
    return round.votedUserIds.includes(user.userId);
  });

  connect(sessionId: string, displayName: string): void {
    // Reuse the existing socket when navigating between pages of the same session.
    // Opening a second socket from the same tab would show the user twice / kick itself.
    if (this.socket && this.sessionId === sessionId) return;
    this.disconnect();

    this.sessionId = sessionId;
    this.joinError.set(null);
    this.connectionStatus.set('connecting');

    const storedName = sessionStorage.getItem('displayName')?.trim() ?? '';
    const identity = this.auth.currentUser()?.email?.trim() ?? '';
    const identityName = identity ? (identity.includes('@') ? identity.split('@')[0] : identity) : '';
    const resolvedDisplayName = [displayName.trim(), storedName, identityName]
      .find(name => name && name.toLowerCase() !== 'guest') ?? 'Guest';

    const socketUrl = environment.socketUrl?.trim() || undefined;
    // Default transports: start with HTTP long-polling and upgrade to WebSocket when possible,
    // so users behind proxies/VPNs that block WebSockets can still connect.
    const socket = io(socketUrl, {
      auth: cb => cb({ token: this.auth.getToken() }),
      // Close the connection immediately when the tab/browser is closed.
      closeOnBeforeunload: true,
    });
    this.socket = socket;

    // Fires on the first connection and after every automatic reconnection.
    socket.on('connect', () => {
      socket.emit('join_session', { sessionId, displayName: resolvedDisplayName });
    });

    socket.on('session_joined', ({ userId, session }: { userId: string; session: PlanningSession }) => {
      this.localUser.set({ userId, displayName: resolvedDisplayName });
      this.session.set(session);
      this.connectionStatus.set('connected');
    });

    socket.on('join_error', ({ message }: { message: string }) => this.fail(message));

    socket.on('duplicate_connection', () =>
      this.fail('This session is open in another tab or window. Reload this page to use it here.')
    );

    socket.on('kicked_from_session', ({ message }: { message?: string }) => {
      this.fail(message || 'You were removed from this session by the host.');
    });

    socket.on('connect_error', (err) => {
      console.error('[Socket] Connection error:', err.message);
      if (socket.active) {
        // Temporary failure: socket.io retries automatically.
        this.connectionStatus.set('connecting');
      } else if (err.message === 'Unauthorized') {
        // Login expired: back to the login page, then return here.
        const returnUrl = window.location.pathname;
        this.disconnect();
        this.auth.logout(returnUrl);
      } else {
        // Rejected by the server: no automatic retry.
        this.fail(`Unable to connect: ${err.message}`);
      }
    });

    socket.on('disconnect', () => {
      this.connectionStatus.set(socket.active ? 'connecting' : 'disconnected');
    });

    socket.on('session_updated', (s: PlanningSession) => this.session.set(s));

    socket.on('vote_submitted', ({ userId: uid, hasVoted }: { userId: string; hasVoted: boolean }) => {
      const s = this.session();
      if (!s) return;
      const round = s.currentRound
        ? {
            ...s.currentRound,
            votedUserIds:
              hasVoted && !s.currentRound.votedUserIds.includes(uid)
                ? [...s.currentRound.votedUserIds, uid]
                : s.currentRound.votedUserIds.filter(id => hasVoted || id !== uid),
          }
        : s.currentRound;
      this.session.set({
        ...s,
        currentRound: round,
        participants: s.participants.map(p =>
          p.userId === uid ? { ...p, hasVoted } : p
        ),
      });
    });
  }

  private fail(message: string): void {
    this.disconnect();
    this.joinError.set(message);
  }

  startSession(sessionId: string): void {
    this.socket?.emit('start_session', { sessionId });
  }

  submitVote(sessionId: string, value: CardValue): void {
    this.socket?.emit('submit_vote', { sessionId, value });
  }

  revealVotes(sessionId: string): void {
    this.socket?.emit('reveal_votes', { sessionId });
  }

  requestRevote(sessionId: string): void {
    this.socket?.emit('request_revote', { sessionId });
  }

  nextIssue(sessionId: string, finalEstimate: number): void {
    this.socket?.emit('next_issue', { sessionId, finalEstimate });
  }

  skipIssue(sessionId: string): void {
    this.socket?.emit('skip_issue', { sessionId });
  }

  endSession(sessionId: string): void {
    this.socket?.emit('end_session', { sessionId });
  }

  kickParticipant(sessionId: string, targetUserId: string): void {
    this.socket?.emit('kick_participant', { sessionId, targetUserId });
  }

  disconnect(): void {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    this.sessionId = null;
    this.session.set(null);
    this.connectionStatus.set('disconnected');
  }

  onSessionCompleted(callback: () => void): void {
    this.socket?.on('session_completed', callback);
  }
}
