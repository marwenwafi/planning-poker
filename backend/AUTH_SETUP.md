# Planning Poker - Authentication System

## Overview

The Planning Poker application now includes a complete authentication system that validates users using their **Jira credentials**. Users login with their Jira email and API token, and receive a JWT token for subsequent requests.

## Authentication Flow

```
User Login Page
    ↓
Enter Jira Email + API Token
    ↓
POST /api/auth/login
    ↓
Backend validates credentials against Jira API
    ↓
If valid: Generate JWT token → Return to frontend
If invalid: Return 401 Unauthorized
    ↓
Frontend stores JWT in localStorage
    ↓
JWT automatically added to all API requests (Authorization header)
    ↓
Protected endpoints verify JWT before processing
    ↓
Access granted to Jira setup and sessions
```

## Key Features

✅ **Jira Credential Validation**
- Validates email and API token against actual Jira instance
- Uses HTTP Basic Auth to test credentials
- Fails fast with clear error messages

✅ **JWT Token Generation**
- Creates secure tokens signed with a secret key
- Includes user email in token payload
- Configurable expiration time (default: 7 days)

✅ **HTTP Interceptor**
- Automatically adds `Authorization: Bearer <token>` header to all API requests
- Extracts token from localStorage

✅ **Route Guards**
- All protected routes require valid JWT
- Unauthenticated users redirected to login
- Token validation on every navigation

✅ **Session Persistence**
- Token stored in localStorage
- Session restored on page reload
- Automatic logout on token expiration

## Backend Implementation

### Authentication Service (`backend/src/services/auth.service.ts`)

```typescript
// Validate Jira credentials
await authService.validateCredentials(email, apiToken);

// Generate JWT token
const token = authService.generateToken(email);

// Verify JWT token
const payload = authService.verifyToken(token);

// Extract token from Authorization header
const token = authService.extractToken(authHeader);
```

### Authentication Routes (`backend/src/routes/auth.routes.ts`)

**POST /api/auth/login**
- Request body: `{ email: string, apiToken: string }`
- Response on success:
  ```json
  {
    "token": "eyJhbGc...",
    "user": { "email": "user@company.com" },
    "expiresIn": "7d",
    "message": "Login successful"
  }
  ```
- Response on failure: `401 Unauthorized`

**POST /api/auth/validate**
- Request header: `Authorization: Bearer <token>`
- Response on success:
  ```json
  {
    "valid": true,
    "user": { "email": "user@company.com" },
    "expiresAt": "2026-10-07T20:53:00.000Z"
  }
  ```
- Response on failure: `401 Unauthorized`

### Authentication Middleware (`backend/src/middleware/auth.middleware.ts`)

```typescript
// Required authentication - fails if no valid token
app.use('/api/jira', authMiddleware, jiraRouter);
app.use('/api/sessions', authMiddleware, sessionRouter);

// Optional authentication - continues if token missing
app.use('/api/public', optionalAuthMiddleware, publicRouter);
```

The middleware extracts and verifies JWT, then attaches `userEmail` to the request object.

### Configuration (`backend/src/config.ts`)

```typescript
jwt: {
  secret: process.env['JWT_SECRET'],          // Secret key for signing
  expiresIn: process.env['JWT_EXPIRES_IN'],   // Token expiration
}
```

## Frontend Implementation

### Authentication Service (`frontend/src/app/core/services/auth.service.ts`)

```typescript
// Login with Jira credentials
await auth.login(email, apiToken);

// Logout
auth.logout();

// Check if authenticated
if (auth.isAuthenticated()) { ... }

// Get current user
auth.currentUser();

// Get stored token
const token = auth.getToken();

// Validate stored token
await auth.validateToken(token);
```

### HTTP Interceptor (`frontend/src/app/core/interceptors/auth.interceptor.ts`)

Automatically adds JWT token to all requests to `/api/*` endpoints:

```
GET /api/jira/projects
Authorization: Bearer eyJhbGc...
```

### Auth Guard (`frontend/src/app/core/guards/auth.guard.ts`)

Functional route guard that protects routes:

```typescript
export const routes: Routes = [
  {
    path: 'setup',
    canActivate: [authGuard],
    loadComponent: () => SetupComponent,
  }
];
```

### Login Component (`frontend/src/app/features/login/login.component.ts`)

- Beautiful login UI
- Validates input before submission
- Shows loading state during login
- Displays error messages
- Links to Atlassian API token generator
- Redirects to setup on successful login

## Environment Configuration

### Backend (.env)

```env
# JWT Configuration
JWT_SECRET=your-secret-key-change-in-production
JWT_EXPIRES_IN=7d
```

**Important:** In production, use a strong random secret:
```bash
openssl rand -base64 32
```

Store this securely (use secrets manager, environment variables, etc.)

### Frontend

No additional configuration needed. Token is handled transparently by the service and interceptor.

## Security Considerations

### ✅ What's Protected

- **Authentication**: Credentials validated against real Jira
- **Tokens**: Signed with secret key, can't be forged
- **Transport**: Should use HTTPS in production (not just HTTP)
- **Storage**: Token in localStorage (accessible to JavaScript)
- **Headers**: Automatically added to all API requests

### ⚠️ Security Notes

1. **Never commit `.env` file** - contains JWT_SECRET
2. **Use strong JWT_SECRET** - random 32+ character string
3. **Rotate tokens regularly** - update JWT_EXPIRES_IN
4. **Use HTTPS in production** - encrypt token in transit
5. **Consider token refresh** - implement refresh tokens for long sessions
6. **Limit API token scope** - service account should have minimal permissions
7. **Monitor failed logins** - log authentication failures
8. **Invalidate on logout** - consider token blacklist for security

## User Flow

### First Time User

1. Navigate to http://localhost:4200
2. Redirected to `/login` (no authentication)
3. Enter Jira email and API token
4. Click "Login"
5. Credentials validated against Jira
6. JWT token generated and stored
7. Redirected to `/setup`
8. Can now access all Jira/session features

### Returning User

1. Navigate to http://localhost:4200
2. Token found in localStorage
3. Token validated silently
4. Redirected to `/setup`
5. User stays logged in

### Logout

1. Click "Logout" button (in setup page header)
2. Token deleted from localStorage
3. User info cleared from signals
4. Redirected to `/login`
5. Session ended

## Testing Authentication

### Manual Testing

```bash
# 1. Get token
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "your-email@company.com",
    "apiToken": "your-api-token"
  }'

# Response:
# {
#   "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
#   "user": { "email": "your-email@company.com" },
#   "expiresIn": "7d"
# }

# 2. Use token in protected endpoint
curl -X GET http://localhost:3000/api/jira/projects \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

# 3. Validate token
curl -X POST http://localhost:3000/api/auth/validate \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

## Troubleshooting

### "Invalid credentials" Error

**Problem**: Login fails with 401 error

**Solutions**:
1. Verify email is correct
2. Verify API token is correct
3. Ensure API token is active (check Atlassian)
4. Ensure service account has permissions
5. Check Jira instance URL in backend config

### "Unauthorized" on API Calls

**Problem**: Request to `/api/jira/*` returns 401

**Solutions**:
1. Check that token is stored in localStorage
2. Verify token hasn't expired
3. Check Authorization header in request (should be `Bearer <token>`)
4. Restart browser/app and login again

### Token Expired

**Problem**: "Invalid token" error after some time

**Solution**: Login again to get new token
- Current implementation doesn't auto-refresh tokens
- Consider implementing refresh token flow for production

### Lost Token

**Problem**: User was logged in, then token disappeared

**Solutions**:
1. Browser localStorage cleared
2. Token expired (check JWT_EXPIRES_IN)
3. Multiple browser tabs/windows can cause conflicts
4. User can login again

## Advanced Topics

### Implementing Token Refresh

Add refresh token flow for better UX:

```typescript
// Refresh expired token
POST /api/auth/refresh
Authorization: Bearer <expired-token>
Body: { refreshToken: "..." }

Response: { token: "..." }
```

### Token Blacklist

For logout security, implement token blacklist:

```typescript
// On logout, add token to blacklist
// Check blacklist before validating token
// Clean up expired tokens periodically
```

### Multi-Session Support

Allow user to be logged in on multiple devices:

```typescript
// Each login creates new JWT
// Tokens independent of each other
// Logout only affects current device
```

## Summary

The Planning Poker authentication system:
- ✅ Validates users with Jira credentials
- ✅ Issues secure JWT tokens
- ✅ Automatically adds tokens to API requests
- ✅ Protects routes with guards
- ✅ Persists sessions across page reloads
- ✅ Provides logout functionality

Users can now safely authenticate and access the application with their Jira credentials!
