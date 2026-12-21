import { Server, Socket } from 'socket.io';
import { sessionStore } from '../services/session.store.js';
import {
  JoinSessionPayload,
  SubmitVotePayload,
  RevealVotesPayload,
  NextIssuePayload,
  EndSessionPayload,
  SkipIssuePayload,
  KickParticipantPayload,
  Participant,
} from '../types/index.js';

/**
 * How long a disconnected participant is kept before being removed from the session.
 * Covers page refreshes and short network blips; closing the tab/browser removes the
 * user once this elapses.
 */
const LEAVE_GRACE_MS = 30000;

const pendingRemovals = new Map<string, NodeJS.Timeout>();
const removalKey = (sessionId: string, userId: string) => `${sessionId}:${userId}`;

function cancelPendingRemoval(sessionId: string, userId: string): void {
  const key = removalKey(sessionId, userId);
  const timer = pendingRemovals.get(key);
  if (timer) {
    clearTimeout(timer);
    pendingRemovals.delete(key);
  }
}

function scheduleRemoval(io: Server, sessionId: string, userId: string): void {
  cancelPendingRemoval(sessionId, userId);
  const key = removalKey(sessionId, userId);
  pendingRemovals.set(
    key,
    setTimeout(() => {
      pendingRemovals.delete(key);
      const participant = sessionStore
        .get(sessionId)
        ?.participants.find(p => p.userId === userId);
      if (!participant || participant.isConnected) return;

      let updated = sessionStore.removeParticipant(sessionId, userId);
      if (participant.isHost) {
        updated = sessionStore.transferHost(sessionId, userId);
      }
      if (updated) {
        io.to(sessionId).emit('session_updated', updated);
      }
    }, LEAVE_GRACE_MS)
  );
}

export function registerSessionHandlers(io: Server, socket: Socket): void {
  // Identity comes from the authenticated handshake (see io.use in index.ts).
  const userId: string = socket.data.userId;

  const advanceToNextIssue = (sessionId: string, finalEstimate: number | null): void => {
    sessionStore.completeRound(sessionId, finalEstimate);
    const session = sessionStore.startRound(sessionId);
    if (session) {
      io.to(sessionId).emit('session_updated', session);
    } else {
      const completed = sessionStore.update(sessionId, { status: 'completed' });
      io.to(sessionId).emit('session_updated', completed);
      io.to(sessionId).emit('session_completed');
    }
  };

  socket.on('join_session', (payload: JoinSessionPayload) => {
    const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId : '';
    const requestedDisplayName =
      (typeof payload?.displayName === 'string' && payload.displayName.trim().slice(0, 64)) ||
      userId;
    const session = sessionStore.get(sessionId);
    if (!session) {
      socket.emit('join_error', {
        message: 'Session not found. It may have ended or the server was restarted.',
      });
      return;
    }

    cancelPendingRemoval(sessionId, userId);

    const existing = session.participants.find(p => p.userId === userId);
    const displayName = requestedDisplayName.toLowerCase() === 'guest' && existing?.displayName
      ? existing.displayName
      : requestedDisplayName;
    const previousSocketId = existing?.socketId;

    // If the host is gone (left and nobody could take over), the joiner takes over.
    const hostPresent = session.participants.some(p => p.userId === session.hostUserId);
    const isHost = userId === session.hostUserId || !hostPresent;

    const participant: Participant = existing
      ? { ...existing, socketId: socket.id, displayName, isHost, isConnected: true }
      : {
          socketId: socket.id,
          userId,
          displayName,
          isHost,
          hasVoted: session.currentRound?.votedUserIds.includes(userId) ?? false,
          vote: null,
          isConnected: true,
        };

    const updated = sessionStore.update(sessionId, {
      hostUserId: isHost ? userId : session.hostUserId,
      participants: existing
        ? session.participants.map(p => (p.userId === userId ? participant : p))
        : [...session.participants, participant],
    });

    socket.join(sessionId);
    socket.data.sessionId = sessionId;

    // Same user already connected from another tab/browser: the newest connection wins.
    // The participant's socketId was already switched, so the old socket's
    // 'disconnecting' handler will not mark the user as gone.
    if (previousSocketId && previousSocketId !== socket.id) {
      const previous = io.sockets.sockets.get(previousSocketId);
      if (previous) {
        previous.emit('duplicate_connection', {
          message: 'You joined this session from another tab or window.',
        });
        previous.disconnect(true);
      }
    }

    socket.emit('session_joined', { userId, session: updated });
    socket.to(sessionId).emit('session_updated', updated);
  });

  socket.on('start_session', (payload: { sessionId: string }) => {
    const session = sessionStore.startRound(payload.sessionId);
    if (session) {
      io.to(payload.sessionId).emit('session_updated', session);
    }
  });

  socket.on('submit_vote', (payload: SubmitVotePayload) => {
    const { sessionId, value } = payload;
    if (socket.data.sessionId !== sessionId) return;
    const session = sessionStore.submitVote(sessionId, userId, value);
    if (!session) return;

    // Broadcast that this user voted (no value revealed)
    io.to(sessionId).emit('vote_submitted', { userId, hasVoted: true });

    // Check if all connected participants have voted
    const connectedCount = session.participants.filter(p => p.isConnected).length;
    const votedCount = session.currentRound?.votedUserIds.length ?? 0;
    if (connectedCount > 0 && votedCount >= connectedCount) {
      io.to(sessionId).emit('all_voted');
    }
  });

  socket.on('reveal_votes', (payload: RevealVotesPayload) => {
    const session = sessionStore.revealVotes(payload.sessionId);
    if (session) {
      io.to(payload.sessionId).emit('session_updated', session);
    }
  });

  socket.on('request_revote', (payload: RevealVotesPayload) => {
    const session = sessionStore.resetVotes(payload.sessionId);
    if (session) {
      io.to(payload.sessionId).emit('session_updated', session);
    }
  });

  socket.on('next_issue', (payload: NextIssuePayload) => {
    const { sessionId, finalEstimate } = payload;
    if (socket.data.sessionId !== sessionId) return;
    const session = sessionStore.get(sessionId);
    if (!session || session.hostUserId !== userId) return;

    advanceToNextIssue(sessionId, finalEstimate);
  });

  socket.on('skip_issue', (payload: SkipIssuePayload) => {
    const { sessionId } = payload;
    if (socket.data.sessionId !== sessionId) return;
    const session = sessionStore.get(sessionId);
    if (!session || session.hostUserId !== userId) return;

    advanceToNextIssue(sessionId, null);
  });

  socket.on('end_session', (payload: EndSessionPayload) => {
    const session = sessionStore.update(payload.sessionId, { status: 'completed' });
    io.to(payload.sessionId).emit('session_updated', session);
    io.to(payload.sessionId).emit('session_completed');
  });

  socket.on('kick_participant', (payload: KickParticipantPayload) => {
    const { sessionId, targetUserId } = payload;
    if (socket.data.sessionId !== sessionId) return;

    const session = sessionStore.get(sessionId);
    if (!session) return;
    if (session.hostUserId !== userId) return;
    if (!targetUserId || targetUserId === userId || targetUserId === session.hostUserId) return;

    const target = session.participants.find(p => p.userId === targetUserId);
    if (!target) return;

    cancelPendingRemoval(sessionId, targetUserId);
    const updated = sessionStore.removeParticipant(sessionId, targetUserId);
    if (!updated) return;

    io.to(sessionId).emit('session_updated', updated);

    const targetSocket = io.sockets.sockets.get(target.socketId);
    if (targetSocket) {
      targetSocket.emit('kicked_from_session', {
        sessionId,
        message: 'You were removed from this session by the host.',
      });
      targetSocket.disconnect(true);
    }
  });

  socket.on('disconnecting', () => {
    const sessionId: string | undefined = socket.data.sessionId;
    if (!sessionId) return;

    const session = sessionStore.get(sessionId);
    const participant = session?.participants.find(p => p.socketId === socket.id);
    // No match means this socket was superseded by a newer connection of the same user.
    if (!session || !participant) return;

    const updated = sessionStore.update(sessionId, {
      participants: session.participants.map(p =>
        p.socketId === socket.id ? { ...p, isConnected: false } : p
      ),
    });

    // Keep host ownership during the reconnect grace period so a page refresh
    // does not unexpectedly hand control to another participant.
    socket.to(sessionId).emit('session_updated', updated);

    // Remove the user (and hand over host role) unless they come back within the grace period.
    scheduleRemoval(io, sessionId, participant.userId);
  });
}
