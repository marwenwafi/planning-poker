import { Component, OnInit, OnDestroy, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { SessionService } from '../../core/services/session.service';
import { JiraService } from '../../core/services/jira.service';
import { environment } from '../../../environments/environment';
import { CARD_VALUES, CardValue } from '../../core/models';
import { PokerCardComponent } from '../../shared/components/poker-card/poker-card.component';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';

@Component({
  selector: 'app-voting',
  standalone: true,
  imports: [CommonModule, PokerCardComponent, AvatarComponent],
  templateUrl: './voting.component.html',
  styleUrl: './voting.component.scss',
})
export class VotingComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private jira = inject(JiraService);
  readonly sessionSvc = inject(SessionService);

  readonly CARD_VALUES = CARD_VALUES;
  sessionId = '';

  readonly session = this.sessionSvc.session;
  readonly localUser = this.sessionSvc.localUser;
  readonly currentIssue = this.sessionSvc.currentIssue;
  readonly currentRound = this.sessionSvc.currentRound;
  readonly myVote = this.sessionSvc.myVote;
  readonly isHost = this.sessionSvc.isHost;
  readonly allVoted = this.sessionSvc.allVoted;
  readonly iHaveVoted = this.sessionSvc.iHaveVoted;

  selectedEstimate = signal<CardValue | null>(null);
  saving = signal(false);

  shareUrl = signal('');
  copied = signal(false);
  originalEstimate = signal<number | null>(null);
  remainingEstimate = signal<number | null>(null);

  developers = signal<{ name: string; displayName: string }[]>([]);
  private developersLoaded = signal(false);
  selectedAssignee = signal<string>('');
  savingEstimate = signal(false);
  saveError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const s = this.session();
      if (s?.status === 'completed') {
        this.router.navigate(['/session', this.sessionId, 'summary']);
      }
    });

    // The developers list is only needed by the host for assigning tickets.
    effect(() => {
      if (!this.isHost() || this.developersLoaded()) {
        return;
      }

      this.developersLoaded.set(true);
      this.jira
        .getDevelopers(environment.jiraProjectKey)
        .then(devs => this.developers.set(devs))
        .catch(() => {
          // Keep the session usable when Jira role APIs are restricted.
          this.developers.set([]);
        });
    });

    // Default the estimates to the suggested value whenever votes are revealed.
    effect(() => {
      if (this.currentRound()?.phase === 'revealed') {
        if (this.originalEstimate() === null) {
          this.originalEstimate.set(this.suggestedEstimate);
        }
        if (this.remainingEstimate() === null) {
          this.remainingEstimate.set(this.suggestedEstimate);
        }
      } else {
        this.originalEstimate.set(null);
        this.remainingEstimate.set(null);
        this.selectedAssignee.set('');
      }
    });
  }

  ngOnInit() {
    this.sessionId = this.route.snapshot.params['id'];
    this.shareUrl.set(`${window.location.origin}/session/${this.sessionId}/join`);
    // Reconnect if navigated directly (e.g. page refresh); no-op if already connected.
    this.sessionSvc.connect(this.sessionId, sessionStorage.getItem('displayName') ?? 'Guest');
    this.sessionSvc.onSessionCompleted(() => {
      this.router.navigate(['/session', this.sessionId, 'summary']);
    });
  }

  ngOnDestroy() {}

  vote(value: CardValue) {
    this.selectedEstimate.set(value);
    this.sessionSvc.submitVote(this.sessionId, value);
  }

  reveal() {
    this.sessionSvc.revealVotes(this.sessionId);
  }

  revote() {
    this.selectedEstimate.set(null);
    this.sessionSvc.requestRevote(this.sessionId);
  }

  confirmAndNext(estimate: number) {
    this.selectedEstimate.set(null);
    this.sessionSvc.nextIssue(this.sessionId, estimate);
  }

  skipTicket() {
    this.selectedEstimate.set(null);
    this.sessionSvc.skipIssue(this.sessionId);
  }

  async confirmCustom() {
    const original = this.originalEstimate();
    const remaining = this.remainingEstimate();
    if (original === null || isNaN(original) || remaining === null || isNaN(remaining)) return;
    const issue = this.currentIssue();
    if (!issue) return;

    this.savingEstimate.set(true);
    this.saveError.set(null);
    try {
      await this.jira.saveEstimate(issue.key, {
        originalEstimate: original,
        remainingEstimate: remaining,
        assignee: this.selectedAssignee() || undefined,
      });
      this.confirmAndNext(original);
    } catch (e: any) {
      this.saveError.set(e?.error?.error ?? `Failed to save estimate for ${issue.key}`);
    } finally {
      this.savingEstimate.set(false);
    }
  }

  copyLink() {
    this.copyToClipboard(this.shareUrl()).then(copied => {
      if (!copied) return;
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  private async copyToClipboard(text: string): Promise<boolean> {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall back to the legacy approach when clipboard permissions are denied.
      }
    }

    if (typeof document === 'undefined') return false;

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    let copied = false;
    try {
      copied = document.execCommand('copy');
    } finally {
      document.body.removeChild(textarea);
    }

    return copied;
  }

  get ticketProgress(): string {
    const s = this.session();
    if (!s) return '';
    return `${s.currentIssueIndex + 1} / ${s.issues.length}`;
  }

  get voteValues(): CardValue[] {
    const round = this.currentRound();
    if (!round) return [];
    return Object.values(round.votes) as CardValue[];
  }

  get suggestedEstimate(): CardValue | null {
    const votes = this.voteValues;
    if (votes.length === 0) return null;
    const numericVotes = votes.filter(v => typeof v === 'number') as number[];
    if (numericVotes.length === 0) return null;
    const avg = numericVotes.reduce((a, b) => a + b, 0) / numericVotes.length;
    // Find nearest card value
    return CARD_VALUES.reduce((nearest, v) =>
      Math.abs(v - avg) < Math.abs(nearest - avg) ? v : nearest
    );
  }

  get formattedIssueDescription(): string {
    const description = this.currentIssue()?.description;
    if (!description) return '';

    const lines = description.split(/\r?\n/);
    const formattedLines = lines.map(line => {
      const trimmed = line.trim();
      if (!trimmed) return '';

      return trimmed
        .replace(/^h[1-6]\.\s*/i, '')
        .replace(/^\*\s+/, '• ')
        .replace(/^-\s+/, '• ')
        .replace(/^#\s+/, '');
    });

    return formattedLines.join('\n').trim();
  }

  getParticipantVote(userId: string): CardValue | null {
    return this.currentRound()?.votes[userId] ?? null;
  }

  canKick(userId: string): boolean {
    const me = this.localUser();
    if (!this.isHost() || !me) return false;
    return userId !== me.userId;
  }

  kick(userId: string): void {
    if (!this.canKick(userId)) return;
    this.sessionSvc.kickParticipant(this.sessionId, userId);
  }
}
