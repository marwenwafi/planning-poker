import dotenv from 'dotenv';
dotenv.config();

// Normalize the base URL by stripping any trailing slash so we can safely
// append REST paths (e.g. `${baseUrl}/rest/api/2/...`).
const jiraBaseUrl = (process.env['JIRA_BASE_URL'] ?? '').replace(/\/+$/, '');

// Authentication scheme shown on the login form. Each user's credentials are
// validated at login and kept separately in backend memory for Jira requests.
const jiraAuthType = (process.env['JIRA_AUTH_TYPE'] ?? 'basic').toLowerCase() === 'pat'
  ? 'pat'
  : 'basic';

const corsOrigins = (process.env['CORS_ORIGIN'] ?? 'http://localhost:4200')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

function isOriginAllowed(origin: string | undefined): boolean {
  // Allow non-browser or same-host server-to-server calls with no Origin header.
  if (!origin) {
    return true;
  }
  return corsOrigins.includes('*') || corsOrigins.includes(origin);
}

export const config = {
  port: parseInt(process.env['PORT'] ?? '3000', 10),
  corsOrigins,
  isOriginAllowed,
  jira: {
    baseUrl: jiraBaseUrl,
    // REST API version. Jira Server / Data Center uses v2; Cloud uses v3.
    apiVersion: process.env['JIRA_API_VERSION'] ?? '2',
    authType: jiraAuthType as 'basic' | 'pat',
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
}

if (config.jwt.secret === 'your-secret-key-change-in-production') {
  console.warn('[config] Using default JWT secret — set JWT_SECRET in .env for production.');
}

if (config.jira.allowInsecureTLS) {
  console.warn('[config] JIRA_ALLOW_INSECURE_TLS=true — TLS certificate verification is DISABLED for Jira requests. Use only on trusted internal networks.');
}

