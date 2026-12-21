import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { config } from './config.js';
import { authRouter } from './routes/auth.routes.js';
import { jiraRouter } from './routes/jira.routes.js';
import { sessionRouter } from './routes/session.routes.js';
import { authMiddleware } from './middleware/auth.middleware.js';
import { authService } from './services/auth.service.js';
import { registerSessionHandlers } from './sockets/session.socket.js';

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      callback(null, config.isOriginAllowed(origin));
    },
    methods: ['GET', 'POST'],
  },
  // Detect closed tabs / dropped connections faster than the 25s + 20s default.
  pingInterval: 10000,
  pingTimeout: 15000,
});

// Authenticate every socket with the same JWT used for the REST API.
// The authenticated identity (not a client-supplied id) is used as the userId,
// so the same user can never appear twice in a session.
io.use((socket, next) => {
  const token = socket.handshake.auth?.['token'];
  const payload = typeof token === 'string' ? authService.verifyToken(token) : null;
  if (!payload) {
    next(new Error('Unauthorized'));
    return;
  }
  // Identities are case-insensitive (Jira usernames/emails), so normalize them.
  socket.data.userId = payload.email.trim().toLowerCase();
  next();
});

app.use(cors({
  origin: (origin, callback) => {
    callback(null, config.isOriginAllowed(origin));
  },
}));
app.use(express.json());

// Public routes (no auth required)
app.use('/api/auth', authRouter);

// Health check (no auth required)
app.get('/health', (_req, res) => res.json({ ok: true }));

// Protected routes (auth required)
app.use('/api/jira', authMiddleware, jiraRouter);
app.use('/api/sessions', authMiddleware, sessionRouter);

io.on('connection', (socket) => {
  console.log(`[socket] connected: ${socket.id}`);
  registerSessionHandlers(io, socket);
  socket.on('disconnect', () => console.log(`[socket] disconnected: ${socket.id}`));
});

httpServer.listen(config.port, () => {
  console.log(`[server] running on http://localhost:${config.port}`);
});
