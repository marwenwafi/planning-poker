# Planning Poker - Quick Developer Reference

## Project Structure
```
planning-poker/
├── backend/                 # Express.js backend
│   ├── src/
│   │   ├── config.ts       # Jira config (uses .env)
│   │   ├── index.ts        # Server setup
│   │   ├── types/          # TypeScript interfaces
│   │   ├── routes/
│   │   │   ├── jira.routes.ts      # Jira API endpoints
│   │   │   └── session.routes.ts   # Session management
│   │   ├── services/
│   │   │   ├── jira.service.ts     # Jira API client (REAL)
│   │   │   └── session.store.ts    # In-memory session store
│   │   └── sockets/
│   │       └── session.socket.ts   # Real-time updates
│   ├── .env.example        # Config template
│   ├── .env               # Config (ignored by git)
│   ├── .gitignore         # Excludes .env
│   └── JIRA_SETUP.md      # Setup guide
│
├── frontend/               # Angular frontend
│   ├── src/
│   │   ├── app/
│   │   │   ├── core/
│   │   │   │   ├── services/
│   │   │   │   │   ├── jira.service.ts     # Jira API client
│   │   │   │   │   └── session.service.ts  # Session management
│   │   │   │   └── models/
│   │   │   │       └── index.ts            # Shared types
│   │   │   └── features/
│   │   │       ├── setup/           # Project/Board/Sprint selection
│   │   │       ├── lobby/           # Session lobby
│   │   │       ├── voting/          # Voting component
│   │   │       └── summary/         # Results & save to Jira
│   │   └── environments/            # API config
│   └── proxy.conf.json              # Dev proxy (backend on :3000)
│
├── JIRA_INTEGRATION_SUMMARY.md  # Implementation details
└── README.md                     # Project overview
```

## Development Workflow

### 1. Setup (First Time)

```bash
# Backend
cd backend
npm install

# Create .env from .env.example
cp .env.example .env
# Edit .env with your Jira credentials

# Frontend
cd ../frontend
npm install
```

### 2. Running Development Servers

**Terminal 1 - Backend:**
```bash
cd backend
npm start
# Runs on http://localhost:3000
# Uses .env for Jira config
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm start
# Runs on http://localhost:4200
# Proxies API calls to http://localhost:3000
```

### 3. Testing API Endpoints

```bash
# List projects
curl http://localhost:3000/api/jira/projects

# Get boards for project PROJ
curl http://localhost:3000/api/jira/boards?projectKey=PROJ

# Get sprints for board 10
curl http://localhost:3000/api/jira/sprints?boardId=10

# Get issues for sprint 100
curl http://localhost:3000/api/jira/issues?sprintId=100
```

## Key Files to Understand

### Backend

**`src/services/jira.service.ts`**
- Main Jira API integration
- Methods: `getProjects()`, `getBoards()`, `getSprints()`, `getIssues()`, `saveEstimate()`
- Uses axios with HTTP Basic Auth
- Configuration from `config.jira`

**`src/config.ts`**
- Loads environment variables from `.env`
- Exports Jira credentials and settings
- Validates required config on startup

**`src/routes/jira.routes.ts`**
- Express routes for Jira API
- Error handling with helpful messages
- Parameter validation

**`src/routes/session.routes.ts`**
- Creates planning sessions
- Calls `jiraService.getIssues()` to load real issues
- Stores session in memory

### Frontend

**`src/app/core/services/jira.service.ts`**
- Angular HTTP client for Jira API
- Signal-based state management
- Methods: `loadProjects()`, `loadBoards()`, `loadSprints()`, `saveEstimate()`
- Error handling with signals

**`src/app/features/setup/setup.component.ts`**
- Project/Board/Sprint selection UI
- Populates dropdowns from Jira API
- Creates session on setup completion

**`src/app/features/summary/summary.component.ts`**
- Displays voting results
- "Save to Jira" button saves estimates
- CSV export alternative

## Configuration

### Environment Variables (.env)

```env
PORT=3000                           # Backend port
JIRA_BASE_URL=https://...atlassian.net    # Your Jira instance
JIRA_EMAIL=user@company.com         # Service account email
JIRA_API_TOKEN=xxxxx                # API token from Atlassian
JIRA_STORY_POINTS_FIELD_ID=customfield_10016  # (optional)
```

### Frontend API Config

**`src/environments/environment.ts`**
```typescript
export const environment = {
  apiUrl: 'http://localhost:3000/api'
};
```

## Common Tasks

### Add a New Jira API Endpoint

1. Add method to `backend/src/services/jira.service.ts`
2. Add route to `backend/src/routes/jira.routes.ts`
3. Add method to `frontend/src/app/core/services/jira.service.ts`
4. Use in component with async/signals pattern

### Debug Jira API Issues

1. Check backend logs for detailed error messages
2. Verify credentials in `.env`
3. Test endpoint with curl:
   ```bash
   curl -u user@company.com:token http://localhost:3000/api/jira/projects
   ```
4. Check Jira's REST API docs: `https://developer.atlassian.com/cloud/jira/rest/`

### Change Story Points Field ID

1. Find your field ID in Jira Settings → Custom Fields
2. Add to `.env`:
   ```env
   JIRA_STORY_POINTS_FIELD_ID=customfield_10018
   ```
3. Restart backend

## Authentication Flow

```
Frontend HTTP Request
    ↓
Backend route handler
    ↓
jiraService method
    ↓
axios with Basic Auth header
    ↓
Jira REST API (responds with JSON)
    ↓
Backend returns to frontend
    ↓
Frontend updates signals/state
```

## Error Handling

### Backend Errors
- Logged to console with `[Jira]` prefix
- HTTP 500 with error message returned to frontend
- Includes hint for configuration errors

### Frontend Errors
- Caught in try/catch
- Stored in `error` signal
- Displayed in UI

## Real-Time Features

**Socket.IO** enables live updates:
- User joins session → broadcast to other users
- User votes → update voting counts
- Host reveals votes → all clients update
- Host moves to next issue → all sync

See `backend/src/sockets/session.socket.ts`

## Testing the Full Flow

1. Backend running on :3000 with valid Jira credentials
2. Frontend running on :4200
3. Open http://localhost:4200
4. Click "Setup"
5. Select Project → Board → Sprint
6. Join session as Host
7. See real Jira issues load
8. Vote on each issue
9. Click "Save to Jira"
10. Check Jira - story points should be updated!

## Useful Links

- **Jira API Docs**: https://developer.atlassian.com/cloud/jira/rest/
- **API Tokens**: https://id.atlassian.com/manage-profile/security/api-tokens
- **Custom Fields**: In your Jira instance, go to Settings → Custom Fields
- **Angular Signals**: https://angular.io/guide/signals
- **Socket.IO**: https://socket.io/docs/

## Common Issues & Solutions

| Issue | Solution |
|-------|----------|
| "Missing Jira env vars" | Fill in `.env` with credentials |
| "401 Unauthorized" | Check email and API token in `.env` |
| "Fetching projects..." spins forever | Backend not running or API unreachable |
| Issues not loading | Sprint exists and has issues in Jira |
| Save fails silently | Check service account has edit permission |
| Custom fields not found | Verify field ID in your Jira instance |

---

**Happy estimating! 🃏**
