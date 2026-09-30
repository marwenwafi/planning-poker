import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { config } from './config.js';
import { authRouter } from './routes/auth.routes.js';
import { jiraRouter } from './routes/jira.routes.js';
import { sessionRouter } from './routes/session.routes.js';
import { authMiddleware } from './middleware/auth.middleware.js';
import { registerSessionHandlers } from './sockets/session.socket.js';

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: { origin: 'http://localhost:4200', methods: ['GET', 'POST'] },
});

app.use(cors({ origin: 'http://localhost:4200' }));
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
