import { Router, Request, Response } from 'express';
import { jiraService } from '../services/jira.service.js';

export const jiraRouter = Router();

jiraRouter.get('/projects', async (_req: Request, res: Response) => {
  try {
    const projects = await jiraService.getProjects();
    res.json(projects);
  } catch (err: any) {
    console.error('[Jira] Get projects error:', err.message);
    res.status(500).json({ 
      error: err.message,
      hint: 'Ensure JIRA_BASE_URL, JIRA_EMAIL, and JIRA_API_TOKEN are correctly configured in .env'
    });
  }
});

jiraRouter.get('/boards', async (req: Request, res: Response) => {
  const projectKey = req.query['projectKey'] as string;
  if (!projectKey) { 
    res.status(400).json({ error: 'projectKey query parameter required' }); 
    return; 
  }
  try {
    const boards = await jiraService.getBoards(projectKey);
    res.json(boards);
  } catch (err: any) {
    console.error(`[Jira] Get boards error for project ${projectKey}:`, err.message);
    res.status(500).json({ error: err.message });
  }
});

jiraRouter.get('/sprints', async (req: Request, res: Response) => {
  const boardId = parseInt(req.query['boardId'] as string, 10);
  if (isNaN(boardId)) { 
    res.status(400).json({ error: 'boardId query parameter required (must be a number)' }); 
    return; 
  }
  try {
    const sprints = await jiraService.getSprints(boardId);
    res.json(sprints);
  } catch (err: any) {
    console.error(`[Jira] Get sprints error for board ${boardId}:`, err.message);
    res.status(500).json({ error: err.message });
  }
});

jiraRouter.get('/issues', async (req: Request, res: Response) => {
  const sprintId = parseInt(req.query['sprintId'] as string, 10);
  if (isNaN(sprintId)) { 
    res.status(400).json({ error: 'sprintId query parameter required (must be a number)' }); 
    return; 
  }
  try {
    const issues = await jiraService.getIssues(sprintId);
    res.json(issues);
  } catch (err: any) {
    console.error(`[Jira] Get issues error for sprint ${sprintId}:`, err.message);
    res.status(500).json({ error: err.message });
  }
});

jiraRouter.put('/estimate', async (req: Request, res: Response) => {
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
    await jiraService.saveEstimate(issueKey, { originalEstimate, remainingEstimate, assignee });
    res.json({ ok: true, message: `Estimate saved for ${issueKey}` });
  } catch (err: any) {
    console.error(`[Jira] Save estimate error for ${issueKey}:`, err.message);
    res.status(500).json({ error: err.message });
  }
});

jiraRouter.get('/developers', async (req: Request, res: Response) => {
  const projectKey = req.query['projectKey'] as string;
  if (!projectKey) {
    res.status(400).json({ error: 'projectKey query parameter required' });
    return;
  }
  try {
    const developers = await jiraService.getDevelopers(projectKey);
    res.json(developers);
  } catch (err: any) {
    console.error(`[Jira] Get developers error for ${projectKey}:`, err.message);
    res.status(500).json({ error: err.message });
  }
});
