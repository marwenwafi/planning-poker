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
};

if (!config.jira.baseUrl || !config.jira.email || !config.jira.apiToken) {
  console.warn('[config] Missing Jira env vars — Jira integration will fail. Copy .env.example to .env and fill in values.');
}
