import axios, { AxiosInstance } from 'axios';
import https from 'https';
import { config } from '../config.js';
import { JiraProject, JiraSprint, JiraIssue } from '../types/index.js';
import { JiraCredentials } from './jira-credentials.store.js';

/** Jira rejected the credentials (e.g. backend restarted and lost the logged-in user's credentials). */
export class JiraAuthError extends Error {
  constructor() {
    super('Jira authentication failed. Please sign in again.');
  }
}

function rejectJiraAuthErrors(error: any): Promise<never> {
  return Promise.reject(error?.response?.status === 401 ? new JiraAuthError() : error);
}

class JiraService {
  private baseUrl: string;
  private storyPointsFieldId: string;
  private httpsAgent: https.Agent;

  constructor() {
    this.baseUrl = config.jira.baseUrl;
    this.storyPointsFieldId = config.jira.storyPointsFieldId;

    // Self-hosted Jira often uses an internal/self-signed certificate.
    this.httpsAgent = new https.Agent({
      rejectUnauthorized: !config.jira.allowInsecureTLS,
    });

    console.log('[Jira] Service initialized with base URL:', this.baseUrl);
  }

  private createClient(credentials: JiraCredentials, agile = false): AxiosInstance {
    const authorization = credentials.authType === 'pat'
      ? `Bearer ${credentials.secret}`
      : `Basic ${Buffer.from(`${credentials.username}:${credentials.secret}`).toString('base64')}`;
    const client = axios.create({
      baseURL: agile
        ? `${this.baseUrl}/rest/agile/1.0`
        : `${this.baseUrl}/rest/api/${config.jira.apiVersion}`,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': authorization,
      },
      httpsAgent: this.httpsAgent,
    });
    client.interceptors.response.use(undefined, rejectJiraAuthErrors);
    return client;
  }

  async getProjects(credentials: JiraCredentials): Promise<JiraProject[]> {
    const client = this.createClient(credentials);
    try {
      console.log('[Jira] Fetching projects...');
      // Jira Server / Data Center v2 returns a plain array from /project.
      const response = await client.get('/project', {
        params: { expand: 'lead' },
      });

      const projects = (response.data as any[]).map((project: any) => ({
        id: project.id,
        key: project.key,
        name: project.name,
        avatarUrl: project.avatarUrls?.['48x48'] || '',
      }));

      console.log(`[Jira] Retrieved ${projects.length} projects`);
      return projects;
    } catch (error: any) {
      if (error instanceof JiraAuthError) throw error;
      console.error('[Jira] Error fetching projects:', error.response?.data || error.message);
      throw new Error(`Failed to fetch projects: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }

  async getBoards(projectKey: string, credentials: JiraCredentials): Promise<{ id: number; name: string }[]> {
    const client = this.createClient(credentials, true);
    try {
      console.log(`[Jira] Fetching boards for project: ${projectKey}`);
      const response = await client.get('/board', {
        params: { projectKeyOrId: projectKey, maxResults: 100 },
      });

      const boards = response.data.values.map((board: any) => ({
        id: board.id,
        name: board.name,
      }));

      console.log(`[Jira] Retrieved ${boards.length} boards for project ${projectKey}`);
      return boards;
    } catch (error: any) {
      if (error instanceof JiraAuthError) throw error;
      console.error(`[Jira] Error fetching boards for project ${projectKey}:`, error.response?.data || error.message);
      throw new Error(`Failed to fetch boards for project ${projectKey}: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }

  async getSprints(boardId: number, credentials: JiraCredentials): Promise<JiraSprint[]> {
    const client = this.createClient(credentials, true);
    try {
      console.log(`[Jira] Fetching sprints for board: ${boardId}`);

      // The Agile API caps each page at 50 results, so page through until isLast.
      const sprints: JiraSprint[] = [];
      let startAt = 0;
      const pageSize = 50;

      while (true) {
        const response = await client.get(`/board/${boardId}/sprint`, {
          params: { startAt, maxResults: pageSize },
        });

        const values = response.data.values || [];
        for (const sprint of values) {
          sprints.push({
            id: sprint.id,
            name: sprint.name,
            state: sprint.state,
            startDate: sprint.startDate || undefined,
            endDate: sprint.endDate || undefined,
          });
        }

        if (response.data.isLast || values.length === 0) {
          break;
        }
        startAt += values.length;
      }

      // Sort newest to oldest (sprint ids increase over time).
      sprints.sort((a: JiraSprint, b: JiraSprint) => b.id - a.id);

      console.log(`[Jira] Retrieved ${sprints.length} sprints for board ${boardId}`);
      return sprints;
    } catch (error: any) {
      if (error instanceof JiraAuthError) throw error;
      console.error(`[Jira] Error fetching sprints for board ${boardId}:`, error.response?.data || error.message);
      throw new Error(`Failed to fetch sprints for board ${boardId}: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }

  async getIssues(sprintId: number, credentials: JiraCredentials): Promise<JiraIssue[]> {
    const client = this.createClient(credentials);
    try {
      console.log(`[Jira] Fetching issues for sprint: ${sprintId}`);
      const response = await client.get('/search', {
        params: {
          jql: `sprint = ${sprintId} AND type != Sub-task`,
          maxResults: 100,
          fields: `summary,description,issuetype,priority,assignee,${this.storyPointsFieldId},key,url`,
        },
      });

      const issues = response.data.issues.map((issue: any) => ({
        id: issue.id,
        key: issue.key,
        summary: issue.fields.summary,
        description: issue.fields.description || null,
        issueType: issue.fields.issuetype.name,
        currentEstimate: issue.fields[this.storyPointsFieldId] ?? null,
        priority: issue.fields.priority?.name || 'Unknown',
        assignee: issue.fields.assignee?.displayName || null,
        url: `${this.baseUrl}/browse/${issue.key}`,
      }));

      console.log(`[Jira] Retrieved ${issues.length} issues for sprint ${sprintId}`);
      return issues;
    } catch (error: any) {
      if (error instanceof JiraAuthError) throw error;
      console.error(`[Jira] Error fetching issues for sprint ${sprintId}:`, error.response?.data || error.message);
      throw new Error(`Failed to fetch issues for sprint ${sprintId}: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }

  async saveEstimate(
    issueKey: string,
    opts: { originalEstimate?: number; remainingEstimate?: number; assignee?: string },
    credentials: JiraCredentials
  ): Promise<void> {
    const client = this.createClient(credentials);
    try {
      const { originalEstimate, remainingEstimate, assignee } = opts;
      console.log(
        `[Jira] Saving estimate for ${issueKey}: original=${originalEstimate ?? '-'}h remaining=${remainingEstimate ?? '-'}h` +
          (assignee ? `, assignee ${assignee}` : '')
      );

      const fields: Record<string, unknown> = {};

      // Time tracking (Original / Remaining Estimate) expects Jira duration strings.
      if (originalEstimate != null || remainingEstimate != null) {
        const timetracking: Record<string, string> = {};
        if (originalEstimate != null) {
          timetracking['originalEstimate'] = toJiraDuration(originalEstimate);
        }
        if (remainingEstimate != null) {
          timetracking['remainingEstimate'] = toJiraDuration(remainingEstimate);
        }
        fields['timetracking'] = timetracking;
      }

      // Jira Server / Data Center assigns by username via { name }.
      if (assignee) {
        fields['assignee'] = { name: assignee };
      }

      await client.put(`/issue/${issueKey}`, { fields });

      console.log(`[Jira] Successfully saved estimate for ${issueKey}`);
    } catch (error: any) {
      if (error instanceof JiraAuthError) throw error;
      const data = error.response?.data;
      // Jira reports field-level validation problems in `errors` (object),
      // and general problems in `errorMessages` (array).
      const fieldErrors = data?.errors
        ? Object.entries(data.errors).map(([k, v]) => `${k}: ${v}`).join('; ')
        : '';
      const detail =
        data?.errorMessages?.[0] || fieldErrors || error.message;
      console.error(`[Jira] Error saving estimate for ${issueKey}:`, JSON.stringify(data) || error.message);
      throw new Error(`Failed to save estimate for ${issueKey}: ${detail}`);
    }
  }

  /**
   * Return the users in the project's "Developers" role.
   */
  async getDevelopers(projectKey: string, credentials: JiraCredentials): Promise<{ name: string; displayName: string }[]> {
    const client = this.createClient(credentials);
    try {
      console.log(`[Jira] Fetching developers for project: ${projectKey}`);
      const rolesResp = await client.get(`/project/${projectKey}/role`);
      const developersUrl: string | undefined = rolesResp.data['Developers'];
      if (!developersUrl) {
        console.warn(`[Jira] No "Developers" role found for project ${projectKey}`);
        return [];
      }

      const roleId = developersUrl.split('/').pop();
      const roleResp = await client.get(`/project/${projectKey}/role/${roleId}`);
      const actors: any[] = roleResp.data.actors ?? [];

      const users = actors
        .filter(a => a.type === 'atlassian-user-role-actor' && a.name)
        .map(a => ({ name: a.name as string, displayName: (a.displayName as string) ?? a.name }));

      // De-duplicate and sort by display name.
      const unique = Array.from(new Map(users.map(u => [u.name, u])).values());
      unique.sort((a, b) => a.displayName.localeCompare(b.displayName));

      console.log(`[Jira] Retrieved ${unique.length} developers for project ${projectKey}`);
      return unique;
    } catch (error: any) {
      if (error instanceof JiraAuthError) throw error;
      console.error(`[Jira] Error fetching developers for ${projectKey}:`, error.response?.data || error.message);
      throw new Error(`Failed to fetch developers for ${projectKey}: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }
}

/**
 * Convert a number of hours into a Jira duration string (e.g. 1.5 -> "1h 30m").
 */
function toJiraDuration(hours: number): string {
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  return parts.join(' ') || '0h';
}

export const jiraService = new JiraService();