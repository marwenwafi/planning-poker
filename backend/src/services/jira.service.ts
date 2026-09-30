import axios, { AxiosInstance } from 'axios';
import { config } from '../config.js';
import { JiraProject, JiraSprint, JiraIssue } from '../types/index.js';

class JiraService {
  private client: AxiosInstance;
  private baseUrl: string;
  private storyPointsFieldId: string;

  constructor() {
    this.baseUrl = config.jira.baseUrl;
    this.storyPointsFieldId = config.jira.storyPointsFieldId;
    
    const auth = Buffer.from(`${config.jira.email}:${config.jira.apiToken}`).toString('base64');

    this.client = axios.create({
      baseURL: `${this.baseUrl}/rest/api/3`,
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
    });

    console.log('[Jira] Service initialized with base URL:', this.baseUrl);
  }

  async getProjects(): Promise<JiraProject[]> {
    try {
      console.log('[Jira] Fetching projects...');
      const response = await this.client.get('/projects', {
        params: { expand: 'lead', maxResults: 100 },
      });

      const projects = response.data.values.map((project: any) => ({
        id: project.id,
        key: project.key,
        name: project.name,
        avatarUrl: project.avatarUrls?.['48x48'] || '',
      }));

      console.log(`[Jira] Retrieved ${projects.length} projects`);
      return projects;
    } catch (error: any) {
      console.error('[Jira] Error fetching projects:', error.response?.data || error.message);
      throw new Error(`Failed to fetch projects: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }

  async getBoards(projectKey: string): Promise<{ id: number; name: string }[]> {
    try {
      console.log(`[Jira] Fetching boards for project: ${projectKey}`);
      const response = await this.client.get('/boards', {
        params: { projectKeyOrId: projectKey, maxResults: 100 },
      });

      const boards = response.data.values.map((board: any) => ({
        id: board.id,
        name: board.name,
      }));

      console.log(`[Jira] Retrieved ${boards.length} boards for project ${projectKey}`);
      return boards;
    } catch (error: any) {
      console.error(`[Jira] Error fetching boards for project ${projectKey}:`, error.response?.data || error.message);
      throw new Error(`Failed to fetch boards for project ${projectKey}: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }

  async getSprints(boardId: number): Promise<JiraSprint[]> {
    try {
      console.log(`[Jira] Fetching sprints for board: ${boardId}`);
      const response = await this.client.get(`/boards/${boardId}/sprints`, {
        params: { maxResults: 100 },
      });

      const sprints = response.data.values.map((sprint: any) => ({
        id: sprint.id,
        name: sprint.name,
        state: sprint.state,
        startDate: sprint.startDate || undefined,
        endDate: sprint.endDate || undefined,
      }));

      console.log(`[Jira] Retrieved ${sprints.length} sprints for board ${boardId}`);
      return sprints;
    } catch (error: any) {
      console.error(`[Jira] Error fetching sprints for board ${boardId}:`, error.response?.data || error.message);
      throw new Error(`Failed to fetch sprints for board ${boardId}: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }

  async getIssues(sprintId: number): Promise<JiraIssue[]> {
    try {
      console.log(`[Jira] Fetching issues for sprint: ${sprintId}`);
      const response = await this.client.get('/search', {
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
        currentEstimate: issue.fields[this.storyPointsFieldId] || null,
        priority: issue.fields.priority?.name || 'Unknown',
        assignee: issue.fields.assignee?.displayName || null,
        url: issue.self,
      }));

      console.log(`[Jira] Retrieved ${issues.length} issues for sprint ${sprintId}`);
      return issues;
    } catch (error: any) {
      console.error(`[Jira] Error fetching issues for sprint ${sprintId}:`, error.response?.data || error.message);
      throw new Error(`Failed to fetch issues for sprint ${sprintId}: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }

  async saveEstimate(issueKey: string, estimate: number): Promise<void> {
    try {
      console.log(`[Jira] Saving estimate for ${issueKey}: ${estimate} story points`);
      
      // Save estimate to custom field (Story Points field)
      await this.client.put(`/issues/${issueKey}`, {
        fields: {
          [this.storyPointsFieldId]: estimate,
        },
      });
      
      console.log(`[Jira] Successfully saved estimate for ${issueKey}`);
    } catch (error: any) {
      console.error(`[Jira] Error saving estimate for ${issueKey}:`, error.response?.data || error.message);
      throw new Error(`Failed to save estimate for ${issueKey}: ${error.response?.data?.errorMessages?.[0] || error.message}`);
    }
  }
}

export const jiraService = new JiraService();
