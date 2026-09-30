import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env['PORT'] ?? '3000', 10),
  jira: {
    baseUrl: process.env['JIRA_BASE_URL'] ?? '',
    email: process.env['JIRA_EMAIL'] ?? '',
    apiToken: process.env['JIRA_API_TOKEN'] ?? '',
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

if (!config.jira.baseUrl || !config.jira.email || !config.jira.apiToken) {
  console.warn('[config] Missing Jira env vars — Jira integration will fail. Copy .env.example to .env and fill in values.');
}

if (config.jwt.secret === 'your-secret-key-change-in-production') {
  console.warn('[config] Using default JWT secret — set JWT_SECRET in .env for production.');
}
