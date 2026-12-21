export interface JiraCredentials {
  authType: 'basic' | 'pat';
  username?: string;
  secret: string;
}

/**
 * Login credentials are kept only in backend memory and are selected using
 * the identity in the verified app JWT. Never put Jira secrets in the JWT.
 */
class JiraCredentialsStore {
  private credentials = new Map<string, JiraCredentials>();

  set(userId: string, value: JiraCredentials): void {
    this.credentials.set(userId.trim().toLowerCase(), value);
  }

  get(userId: string): JiraCredentials | undefined {
    return this.credentials.get(userId.trim().toLowerCase());
  }
}

export const jiraCredentialsStore = new JiraCredentialsStore();