# Planning Poker - Jira Integration Setup Guide

This guide walks you through setting up real Jira integration for the Planning Poker application.

## Prerequisites

- A Jira Cloud instance (Atlassian)
- A service account email
- A Jira API token

## Step 1: Generate Jira API Token

1. Go to [Atlassian API Tokens](https://id.atlassian.com/manage-profile/security/api-tokens)
2. Click **Create API Token**
3. Give it a name (e.g., "Planning Poker")
4. Copy the generated token (you won't be able to see it again)
5. Keep it secure - treat it like a password

## Step 2: Configure Environment Variables

### In the `backend/.env` file:

```env
PORT=3000
JIRA_BASE_URL=https://yourcompany.atlassian.net
JIRA_EMAIL=your-email@company.com
JIRA_API_TOKEN=your-api-token-here
```

### Finding Your Jira Base URL

1. Open your Jira instance
2. The URL will be something like: `https://yourcompany.atlassian.net`
3. Copy just the base domain (without any path)

### Using Your Service Account

- **JIRA_EMAIL**: Use the email address of your Jira service account
- **JIRA_API_TOKEN**: Use the token you generated in Step 1

## Step 3: Verify Story Points Field ID (Optional)

By default, the app uses `customfield_10016`, which is Jira's standard Story Points field.

If your Jira instance uses a different custom field ID for Story Points:

1. Go to **Jira Settings → Custom Fields**
2. Search for "Story Points"
3. Click **Configure**
4. In the URL, you'll see the field ID (e.g., `customfield_10018`)
5. Update your `.env` file:
   ```env
   JIRA_STORY_POINTS_FIELD_ID=customfield_10018
   ```

## Step 4: Start the Backend

```bash
cd backend
npm install
npm start
```

The backend should initialize the Jira service and log:
```
[Jira] Service initialized with base URL: https://yourcompany.atlassian.net
```

## Step 5: Verify the Integration

### Test the Jira Projects Endpoint

```bash
curl http://localhost:3000/api/jira/projects
```

This should return an array of your Jira projects:
```json
[
  {
    "id": "10000",
    "key": "PROJ",
    "name": "Project Name",
    "avatarUrl": "https://..."
  }
]
```

If you get an error, check:
- Is `.env` properly configured with correct credentials?
- Are the credentials correct in Jira?
- Does your service account have permission to view projects?

## How It Works

### Data Flow

```
Frontend Setup Component
    ↓
GET /api/jira/projects
    ↓ (select project)
GET /api/jira/boards?projectKey=PROJ
    ↓ (select board)
GET /api/jira/sprints?boardId=10
    ↓ (select sprint)
GET /api/jira/issues?sprintId=100
    ↓ (issues display in voting component)
During Session: Vote and estimate issues
    ↓
GET /api/jira/estimate
    ↓ (saves estimates to Jira)
```

### API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/jira/projects` | GET | List all Jira projects |
| `/api/jira/boards` | GET | Get boards for a project (requires `projectKey` param) |
| `/api/jira/sprints` | GET | Get sprints for a board (requires `boardId` param) |
| `/api/jira/issues` | GET | Get issues in a sprint (requires `sprintId` param) |
| `/api/jira/estimate` | PUT | Save estimate to Jira issue |

## Troubleshooting

### "Failed to fetch projects" error

**Problem**: The Jira API returns a 401 or 403 error

**Solutions**:
- Verify `JIRA_EMAIL` is correct (should be the service account email)
- Verify `JIRA_API_TOKEN` is correct (regenerate if necessary)
- Check that the service account has permission to view projects
- Ensure `JIRA_BASE_URL` doesn't have trailing slashes or paths

### "Failed to fetch issues" error

**Problem**: Issues aren't loading for the selected sprint

**Solutions**:
- Verify the sprint exists and contains issues
- Check that the sprint ID is correct
- Ensure your service account has read permission for issues in the sprint
- Try filtering: exclude sub-tasks are already excluded in the JQL query

### Custom field not found

**Problem**: Story Points field ID is incorrect

**Solutions**:
- Verify the field ID in your Jira instance (see Step 3)
- Check that the field is enabled for your Jira project
- Some Jira instances may use different field IDs

### CORS Error

**Problem**: Frontend can't reach the backend API

**Solutions**:
- Verify the backend is running on port 3000
- Check that `frontend/src/environments/environment.ts` has correct API URL
- Ensure both frontend and backend are on the same machine or network

## Advanced Configuration

### Custom Issue Filter

To modify which issues are fetched, edit the JQL query in `backend/src/services/jira.service.ts`:

```typescript
jql: `sprint = ${sprintId} AND type != Sub-task`
```

Examples:
- Include only Story and Bug: `sprint = ${sprintId} AND type in (Story, Bug)`
- Exclude resolved: `sprint = ${sprintId} AND resolution = EMPTY`
- Assigned to current user: `sprint = ${sprintId} AND assignee = currentUser()`

### Rate Limiting

The Jira API has rate limits. For most use cases (< 15 requests/second), you won't hit them.

### Logging

The backend logs all Jira API calls to the console. Check the logs for debugging:

```bash
[Jira] Fetching projects...
[Jira] Retrieved 5 projects
[Jira] Fetching boards for project: PROJ
[Jira] Retrieved 3 boards for project PROJ
```

## Security Notes

- **Never** commit `.env` to version control (it's in `.gitignore`)
- **Never** share your API token
- Store the API token securely (use a secrets manager in production)
- The service account should have minimal permissions (read projects/sprints/issues, write story points)
- Consider creating a dedicated service account for the Planning Poker application

## Next Steps

Once configured:

1. Start the frontend: `cd frontend && npm start`
2. Open http://localhost:4200
3. Click "Setup" or navigate to the setup page
4. Select your Jira project, board, and sprint
5. Start estimating!

The estimates will be automatically saved to your Jira issues' Story Points field when you click "Save to Jira" in the summary view.
