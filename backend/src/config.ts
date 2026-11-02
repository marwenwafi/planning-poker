import dotenv from 'dotenv';
dotenv.config();

// Normalize the base URL by stripping any trailing slash so we can safely
// append REST paths (e.g. `${baseUrl}/rest/api/2/...`).
const jiraBaseUrl = (process.env['JIRA_BASE_URL'] ?? '').replace(/\/+$/, '');

// Authentication scheme for the self-hosted Jira (Server / Data Center):
//   - 'basic': username/email + password/token, sent as `Authorization: Basic`
//   - 'pat'  : Personal Access Token (Jira 8.14+), sent as `Authorization: Bearer`
const jiraAuthType = (process.env['JIRA_AUTH_TYPE'] ?? 'basic').toLowerCase() === 'pat'
  ? 'pat'
  : 'basic';

export const config = {
  port: parseInt(process.env['PORT'] ?? '3000', 10),
  jira: {
    baseUrl: jiraBaseUrl,
    // REST API version. Jira Server / Data Center uses v2; Cloud uses v3.
    apiVersion: process.env['JIRA_API_VERSION'] ?? '2',
    authType: jiraAuthType as 'basic' | 'pat',
    email: process.env['JIRA_EMAIL'] ?? '',
    apiToken: process.env['JIRA_API_TOKEN'] ?? '',
    // Service-account Personal Access Token (used when JIRA_AUTH_TYPE=pat).
    personalAccessToken: process.env['JIRA_PERSONAL_ACCESS_TOKEN'] ?? '',
    // Allow self-signed / internal-CA certificates (common for on-prem hosts
    // such as *.ads.local). Set to 'true' only for trusted internal networks.
    allowInsecureTLS: (process.env['JIRA_ALLOW_INSECURE_TLS'] ?? 'false').toLowerCase() === 'true',
    // Story Points field ID - default is Jira's standard "customfield_10016"
    // This may vary by instance. Check your Jira instance's field configuration.
    storyPointsFieldId: process.env['JIRA_STORY_POINTS_FIELD_ID'] ?? 'customfield_10016',
  },
  jwt: {
    // Secret key for signing JWT tokens - generate a strong secret in production
    secret: process.env['JWT_SECRET'] ?? 'your-secret-key-change-in-production',
    // Token expiration time (e.g., '7d', '24h')
    expiresIn: process.env['JWT_EXPIRES_IN'] ?? '7d',
  },
};

if (!config.jira.baseUrl) {
  console.warn('[config] Missing JIRA_BASE_URL — Jira integration will fail. Copy .env.example to .env and fill in values.');
} else if (config.jira.authType === 'pat' && !config.jira.personalAccessToken) {
  console.warn('[config] JIRA_AUTH_TYPE=pat but JIRA_PERSONAL_ACCESS_TOKEN is not set — Jira integration will fail.');
} else if (config.jira.authType === 'basic' && (!config.jira.email || !config.jira.apiToken)) {
  console.warn('[config] Missing JIRA_EMAIL / JIRA_API_TOKEN — Jira integration will fail. Copy .env.example to .env and fill in values.');
}

if (config.jwt.secret === 'your-secret-key-change-in-production') {
  console.warn('[config] Using default JWT secret — set JWT_SECRET in .env for production.');
}

if (config.jira.allowInsecureTLS) {
  console.warn('[config] JIRA_ALLOW_INSECURE_TLS=true — TLS certificate verification is DISABLED for Jira requests. Use only on trusted internal networks.');
}

/**
 * Build the Authorization header value for the service-account Jira client,
 * based on the configured auth scheme.
 */
export function buildJiraAuthHeader(): string {
  if (config.jira.authType === 'pat') {
    return `Bearer ${config.jira.personalAccessToken}`;
  }
  const basic = Buffer.from(`${config.jira.email}:${config.jira.apiToken}`).toString('base64');
  return `Basic ${basic}`;
}

/**
 * In basic mode, allow the backend Jira client to use the credentials of the
 * user that just authenticated. This keeps Jira API calls aligned with login.
 */
export function setRuntimeJiraBasicCredentials(usernameOrEmail: string, passwordOrToken: string): void {
  if (config.jira.authType !== 'basic') {
    return;
  }
  config.jira.email = usernameOrEmail;
  config.jira.apiToken = passwordOrToken;
}
