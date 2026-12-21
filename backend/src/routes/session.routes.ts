import { Router, Request, Response } from 'express';
import { sessionStore } from '../services/session.store.js';
import { jiraService } from '../services/jira.service.js';
import { jiraCredentialsStore } from '../services/jira-credentials.store.js';
import { sendJiraError } from './jira.routes.js';

export const sessionRouter = Router();

sessionRouter.post('/', async (req: Request, res: Response) => {
  const { jiraProjectKey, sprintId, sprintName } = req.body;
  const credentials = req.userEmail ? jiraCredentialsStore.get(req.userEmail) : undefined;
  if (!credentials) {
    res.status(401).json({
      error: 'JiraUnauthorized',
      message: 'Jira credentials are no longer available. Please sign in again.',
    });
    return;
  }
  if (!jiraProjectKey || !sprintId) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  try {
    const issues = await jiraService.getIssues(sprintId, credentials);
    const session = sessionStore.create({
      // Host is the authenticated user; they are added as a participant when their socket joins.
      hostUserId: req.userEmail!.trim().toLowerCase(),
      jiraProjectKey,
      sprintId,
      sprintName: sprintName ?? `Sprint ${sprintId}`,
      issues,
    });
    res.status(201).json(session);
  } catch (err: any) {
    sendJiraError(res, err);
  }
});

sessionRouter.get('/:id', (req: Request, res: Response) => {
  const session = sessionStore.get(req.params['id']!);
  if (!session) { res.status(404).json({ error: 'Session not found' }); return; }
  res.json(session);
});
