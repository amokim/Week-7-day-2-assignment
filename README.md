# JWT Authentication API

An Express.js REST API with JSON Web Token (JWT) authentication. Users register and log in with a bcrypt-hashed password and receive an access token and a refresh token. A middleware guards protected routes, and logging out revokes both tokens.

Built for the **Week 7, Day 2** assignment.

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Setup](#setup)
- [Usage](#usage)
- [API reference](#api-reference)
- [Testing with curl](#testing-with-curl)
- [Screenshots](#screenshots)
- [Project structure](#project-structure)
- [Security notes](#security-notes)
- [Limitations](#limitations)

## Features

- **Token generation and verification.** `generateToken()` signs a JWT with `userId`, `email` and `role`, valid for 24 hours. A test route shows a valid token, an expired token and a tampered token.
- **Authentication middleware.** `authenticateToken` reads a `Bearer` token from the `Authorization` header. It rejects missing, expired, invalid and revoked tokens with `401`.
- **Auth endpoints.** Register, log in, and view a protected profile.
- **Refresh tokens (bonus).** A short-lived access token (15 minutes) comes with a long-lived refresh token (7 days). The refresh token can be exchanged for a new access token.
- **Logout and revocation (bonus).** Logout adds the access token to an in-memory blacklist and revokes the user's refresh tokens.

## Tech stack

| Package | Purpose |
|---|---|
| [express](https://expressjs.com/) 5 | HTTP server and routing |
| [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) | Signing and verifying JWTs |
| [bcryptjs](https://github.com/dcodeIO/bcrypt.js) | Password hashing |
| [dotenv](https://github.com/motdotla/dotenv) | Loading environment variables from `.env` |

## Prerequisites

- [Node.js](https://nodejs.org/) 18 or later (Express 5 requires it). Developed on Node 22.
- npm
- `curl` or an API client such as Postman for testing

## Setup

1. **Clone the repository and install dependencies**

   ```bash
   git clone https://github.com/amokim/Week-7-day-2-assignment.git
   cd week-7-day-2-assignment
   npm install
   ```

2. **Create a `.env` file** in the project root:

   ```bash
   JWT_SECRET=replace-with-a-long-random-string
   JWT_REFRESH_SECRET=replace-with-a-different-long-random-string
   PORT=3000
   ```

   | Variable | Required | Description |
   |---|---|---|
   | `JWT_SECRET` | Yes | Signs access tokens. Use at least 32 random characters. |
   | `JWT_REFRESH_SECRET` | Yes | Signs refresh tokens. Must be different from `JWT_SECRET`. |
   | `PORT` | No | Port the server listens on. Defaults to `3000`. |

   Generate strong secrets with:

   ```bash
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```

   The server will not start if either secret is missing.

3. **Check that `.env` is git-ignored.** `.gitignore` already excludes `node_modules/` and `.env`. Never commit real secrets.

## Usage

Start the server:

```bash
npm start
```

You should see:

```text
Server is running on port http://localhost:3000
```

Users are stored **in memory**, so restarting the server clears every user and token. Register again after each restart.

## API reference

Base URL: `http://localhost:3000`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/test-token` | None | Runs the three token tests and prints the results to the server console |
| `POST` | `/api/auth/register` | None | Registers a user. Returns tokens and user data (`201`) |
| `POST` | `/api/auth/login` | None | Checks credentials. Returns tokens and user data (`200`) |
| `GET` | `/api/profile` | Bearer token | Returns the logged-in user's profile |
| `POST` | `/api/auth/refresh` | None | Exchanges a refresh token for a new access token |
| `POST` | `/api/auth/logout` | Bearer token | Revokes the access token and the user's refresh tokens |

### Token lifetimes

| Token | Expires in | Signed with |
|---|---|---|
| `generateToken()` (Task 1 demo) | 24 hours | `JWT_SECRET` |
| Access token (login/register/refresh) | 15 minutes | `JWT_SECRET` |
| Refresh token | 7 days | `JWT_REFRESH_SECRET` |

### Error responses

The authentication middleware returns `401` with one of these bodies:

| Situation | Response |
|---|---|
| Header missing or not `Bearer <token>` | `{ "error": "Access denied. No token provided." }` |
| Token expired | `{ "error": "Token has expired. Please log in again." }` |
| Token tampered with or malformed | `{ "error": "Invalid token." }` |
| Token revoked by logout | `{ "error": "Token has been revoked." }` |

Other errors:

| Endpoint | Status | Situation |
|---|---|---|
| Register | `400` | Missing `email`, `password` or `name`, or the email is already registered |
| Login | `400` / `401` | Missing fields / wrong email or password |
| Refresh | `400` / `401` | Missing `refreshToken` / invalid, expired or revoked refresh token |

## Testing with curl

### 1. Token tests (Task 1)

```bash
curl http://localhost:3000/api/test-token
```

The results are printed in the **server terminal**:

```text
--- Test 1: Valid Token ---
Token: eyJhbGciOiJIUzI1NiIs...
Decoded: { userId: 1, email: 'sampleuser@mail.com', role: 'user', iat: ..., exp: ... }

--- Test 2: Expired Token ---
Error: TokenExpiredError - jwt expired

--- Test 3: Tampered Token ---
Error: JsonWebTokenError - invalid signature
```

Test 2 waits 2 seconds for the token to expire, so the request takes about 2 seconds.

### 2. Register, log in and access the profile (Tasks 2 and 3)

```bash
# Register
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email": "wanjiku@mail.com", "password": "Secure123", "name": "Wanjiku"}'

# Log in
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "wanjiku@mail.com", "password": "Secure123"}'
```

Both endpoints return the same shape:

```json
{
  "message": "Login successful.",
  "token": "eyJ...",
  "refreshToken": "eyJ...",
  "user": { "id": 1, "email": "wanjiku@mail.com", "name": "Wanjiku" }
}
```

Copy the tokens from the login response:

```bash
ACCESS="paste-token-here"
REFRESH="paste-refreshToken-here"
```

```bash
# Profile with a valid token -> 200
curl http://localhost:3000/api/profile -H "Authorization: Bearer $ACCESS"

# No token -> 401 "Access denied. No token provided."
curl http://localhost:3000/api/profile

# Invalid token -> 401 "Invalid token."
curl http://localhost:3000/api/profile -H "Authorization: Bearer this-is-not-a-real-token"
```

### 3. Refresh and logout (bonus)

```bash
# Get a new access token -> 200 { "accessToken": "eyJ..." }
curl -X POST http://localhost:3000/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\": \"$REFRESH\"}"

# Log out -> 200 { "message": "Logged out successfully." }
curl -X POST http://localhost:3000/api/auth/logout -H "Authorization: Bearer $ACCESS"

# Old access token after logout -> 401 "Token has been revoked."
curl http://localhost:3000/api/profile -H "Authorization: Bearer $ACCESS"

# Old refresh token after logout -> 401 "Token has been revoked."
curl -X POST http://localhost:3000/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\": \"$REFRESH\"}"
```

Access tokens expire after 15 minutes. If you see `Token has expired. Please log in again.`, log in again and update `$ACCESS`.

## Screenshots

### Task 1: Generate and verify JWT tokens

Valid, expired and tampered token tests printed by `GET /api/test-token`.

![Task 1 token tests](screenshots/Task%201-Generate%20and%20verify%20JWT%20Tokens.png)

### Task 2: Authentication middleware

| Case | Screenshot |
|---|---|
| No token → `401` | ![No token](screenshots/Task%202%20-%20No%20token.png) |
| Invalid token → `401` | ![Invalid token](screenshots/Task%202%20-%20Invalid%20Token.png) |
| Valid token → `200` | ![Valid token](screenshots/Task%202%20-%20Valid%20Token.png) |

### Task 3: Auth endpoints and protected route

**Register** → `201`

![Register endpoint](screenshots/Task%203%20-%20Register%20endpoint.png)

**Login** → `200`

![Login endpoint](screenshots/Task%203%20-%20Login%20endpoint.png)

**Profile with token** → `200`

![Profile with token](screenshots/Task%203%20-%20Access%20profile%20with%20token.png)

**Profile without token** → `401`

![Profile without token](screenshots/Task%203%20-%20Access%20profile%20without%20token.png)

### Bonus: Refresh and logout

**Refresh**: a valid refresh token returns a new access token. An invalid token and a missing token are rejected.

![Refresh endpoint](screenshots/Bonus%20-%20Refresh%20endpoint.png)

**Logout**: after logout, the same access token is rejected with `Token has been revoked.`

![Logout endpoint](screenshots/Bonus%20-%20Logout%20endpoint.png)

## Project structure

```text
week-7-day-2-assignment/
├── middleware/
│   └── auth.js          # authenticateToken middleware and token blacklist
├── screenshots/         # Test evidence for each task
├── server.js            # Express app, token helpers and routes
├── package.json
├── .env                 # Secrets (not committed)
├── .gitignore
└── README.md
```

## Security notes

- **Secrets come from the environment.** They are never hardcoded, and `.env` is git-ignored.
- **Access and refresh tokens use separate secrets**, so an access token cannot be used as a refresh token.
- **Passwords are hashed** with bcrypt (10 salt rounds) and never returned in responses.
- **Login errors are generic.** `Invalid email or password.` does not reveal whether the email exists.
- **Emails are normalised** (trimmed and lowercased) on both register and login.
- **Access tokens are short-lived (15 minutes)**, which limits the damage if one leaks.

## Limitations

This project is for learning. It is not ready for production:

- **In-memory storage.** Users, the token blacklist and refresh tokens are lost on restart and are not shared between server instances. A real app would use a database and something like Redis for revoked tokens.
- **Logout ends every session for the user.** Refresh tokens are stored per user, so logging out on one device also logs out the others.
- **The blacklist never shrinks.** Revoked access tokens stay in memory even after they expire.
- **No rate limiting or input validation** beyond required-field checks, such as password strength or email format.
- **Tokens are sent in the response body.** Browser clients should consider `httpOnly` cookies instead, to reduce exposure to XSS.
