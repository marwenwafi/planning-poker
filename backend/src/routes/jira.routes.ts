import { Router, Request, Response } from 'express';
import { jiraService, JiraAuthError } from '../services/jira.service.js';
import { jiraCredentialsStore } from '../services/jira-credentials.store.js';

export const jiraRouter = Router();

/** Jira 401 -> 401 so the frontend sends the user back to the login page. */
export function sendJiraError(res: Response, err: any, extra: Record<string, unknown> = {}): void {
  if (err instanceof JiraAuthError) {
    res.status(401).json({ error: 'JiraUnauthorized', message: err.message });
    return;
  }
  res.status(500).json({ error: err.message, ...extra });
}

function getCredentials(req: Request, res: Response) {
  const credentials = req.userEmail ? jiraCredentialsStore.get(req.userEmail) : undefined;
  if (!credentials) {
    res.status(401).json({
      error: 'JiraUnauthorized',
      message: 'Jira credentials are no longer available. Please sign in again.',
    });
    return undefined;
  }
  return credentials;
}

jiraRouter.get('/projects', async (req: Request, res: Response) => {
  const credentials = getCredentials(req, res);
  if (!credentials) return;
  try {
    const projects = await jiraService.getProjects(credentials);
    res.json(projects);
  } catch (err: any) {
    console.error('[Jira] Get projects error:', err.message);
    sendJiraError(res, err, {
      hint: 'Ensure JIRA_BASE_URL, JIRA_EMAIL, and JIRA_API_TOKEN are correctly configured in .env'
    });
  }
});

jiraRouter.get('/boards', async (req: Request, res: Response) => {
  const credentials = getCredentials(req, res);
  if (!credentials) return;
  const projectKey = req.query['projectKey'] as string;
  if (!projectKey) { 
    res.status(400).json({ error: 'projectKey query parameter required' }); 
    return; 
  }
  try {
    const boards = await jiraService.getBoards(projectKey, credentials);
    res.json(boards);
  } catch (err: any) {
    console.error(`[Jira] Get boards error for project ${projectKey}:`, err.message);
    sendJiraError(res, err);
  }
});

jiraRouter.get('/sprints', async (req: Request, res: Response) => {
  const credentials = getCredentials(req, res);
  if (!credentials) return;
  const boardId = parseInt(req.query['boardId'] as string, 10);
  if (isNaN(boardId)) { 
    res.status(400).json({ error: 'boardId query parameter required (must be a number)' }); 
    return; 
  }
  try {
    const sprints = await jiraService.getSprints(boardId, credentials);
    res.json(sprints);
  } catch (err: any) {
    console.error(`[Jira] Get sprints error for board ${boardId}:`, err.message);
    sendJiraError(res, err);
  }
});

jiraRouter.get('/issues', async (req: Request, res: Response) => {
  const credentials = getCredentials(req, res);
  if (!credentials) return;
  const sprintId = parseInt(req.query['sprintId'] as string, 10);
  if (isNaN(sprintId)) { 
    res.status(400).json({ error: 'sprintId query parameter required (must be a number)' }); 
    return; 
  }
  try {
    const issues = await jiraService.getIssues(sprintId, credentials);
    res.json(issues);
  } catch (err: any) {
    console.error(`[Jira] Get issues error for sprint ${sprintId}:`, err.message);
    sendJiraError(res, err);
  }
});

jiraRouter.put('/estimate', async (req: Request, res: Response) => {
  const credentials = getCredentials(req, res);
  if (!credentials) return;
  const { issueKey, originalEstimate, remainingEstimate, assignee } = req.body as {
    issueKey: string;
    originalEstimate?: number;
    remainingEstimate?: number;
    assignee?: string;
  };
  if (!issueKey || (originalEstimate == null && remainingEstimate == null)) {
    res.status(400).json({ error: 'issueKey and at least one of originalEstimate/remainingEstimate required' });
    return;
  }
  try {
    await jiraService.saveEstimate(issueKey, { originalEstimate, remainingEstimate, assignee }, credentials);
    res.json({ ok: true, message: `Estimate saved for ${issueKey}` });
  } catch (err: any) {
    console.error(`[Jira] Save estimate error for ${issueKey}:`, err.message);
    sendJiraError(res, err);
  }
});

jiraRouter.get('/developers', async (req: Request, res: Response) => {
  const credentials = getCredentials(req, res);
  if (!credentials) return;
  const projectKey = req.query['projectKey'] as string;
  if (!projectKey) {
    res.status(400).json({ error: 'projectKey query parameter required' });
    return;
  }
  try {
    const developers = await jiraService.getDevelopers(projectKey, credentials);
    res.json(developers);
  } catch (err: any) {
    console.error(`[Jira] Get developers error for ${projectKey}:`, err.message);
    sendJiraError(res, err);
  }
});
