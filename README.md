# Secure Todo

A production-quality Todo SaaS application with encrypted task storage, built with Next.js, Drizzle ORM, and BetterAuth.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables
cp .env.local.example .env.local
# Edit .env.local — generate keys with:
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. Push database schema
npx drizzle-kit push

# 4. Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account, and start adding todos.

## Environment Variables

| Variable | Description | Example |
|---|---|---|
| `ENCRYPTION_KEY` | 32-byte hex key for AES-256-GCM | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `BETTER_AUTH_SECRET` | Session signing secret | Same generation as above |
| `BETTER_AUTH_URL` | App base URL | `http://localhost:3000` |

## Architecture

### Why a monolith with modular internals?

This is a single-product app with one database. Splitting into microservices would add network overhead, deployment complexity, and operational cost with zero benefit at this scale. The internal structure (feature-based folders, service layer) means we can extract services later if needed.

### Folder Structure

```
app/                    # Next.js 16 App Router — routing + UI only
  api/                  # REST API route handlers
  auth/                 # Auth pages (sign-in, sign-up)
  dashboard/            # Main todo dashboard (Server Component)
features/todos/
  components/           # Todo UI (TodoDashboard owns optimistic state)
  types.ts
server/
  services/
    todo.service.ts     # CRUD + encryption
    audit.service.ts    # Append-only audit writes
  auth.ts
lib/
  crypto.ts             # AES-256-GCM + HKDF per-user DEKs + AAD
  rate-limit.ts         # SQLite fixed-window counter
  logger.ts             # pino with redaction
  request-context.ts    # ip/user-agent/request-id from headers
  toast.tsx, theme.tsx  # Client providers
  validations.ts        # Zod schemas
  api-response.ts
db/
  schema.ts             # users, sessions, todos, audit_log, rate_limit
  migrations/
proxy.ts                # Next 16 proxy — CSP, HSTS, auth redirects, request id
tests/
  unit/                 # vitest (crypto, validations)
  e2e/                  # playwright (full signup→CRUD + headers)
```

### Design Principles

1. **Feature-based architecture**: Todo logic lives in `features/todos/` and `server/services/todo.service.ts`, not scattered across file-type folders.

2. **Service layer abstraction**: UI components never call the database directly. The service layer (`todo.service.ts`) handles encryption, authorization, and data mapping.

3. **Server Components first**: The dashboard page is a React Server Component that fetches todos on the server — no client-side state cache to synchronize. Mutations use `fetch` + `router.refresh()`.

4. **Strong typing**: Drizzle provides type-safe queries. Zod validates all API inputs. The `Todo` interface represents the decrypted view — UI never sees ciphertext.

### API Design

REST endpoints chosen over tRPC for simplicity and client-agnosticism:

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/todos` | List user's todos |
| `POST` | `/api/todos` | Create a todo |
| `PATCH` | `/api/todos/:id` | Edit title and/or toggle completion |
| `DELETE` | `/api/todos/:id` | Delete a todo |

Every endpoint: validates input (Zod), checks authentication (BetterAuth session), enforces ownership (WHERE user_id = ?).

All responses follow a standardized envelope:

```json
// Success
{ "success": true, "data": { ... } }

// Error
{ "success": false, "error": "Human-readable message" }
```

Status codes: 200 (success), 201 (created), 400 (validation), 401 (unauthenticated), 404 (not found).

### State Management

No client state library (Redux, Zustand, React Query). Server Components fetch data on the server. Client mutations call the API and use `router.refresh()` to revalidate. `useOptimistic` provides instant UI feedback during mutations.

## Encryption Design

### Why AES-256-GCM?

- **AES-256**: Industry-standard symmetric encryption with 256-bit key. Approved by NIST, no known practical attacks.
- **GCM mode**: Provides both confidentiality (encryption) and integrity (authentication). The auth tag detects tampering — if anyone modifies the ciphertext in the database, decryption fails rather than producing garbage.
- **Non-deterministic**: Each encryption generates a random 96-bit IV, so identical todo titles produce different ciphertexts. This prevents frequency analysis (an attacker can't tell which encrypted values are the same).

### Storage Format

```
base64(iv).base64(authTag).base64(ciphertext)
```

- **Per-user DEK via HKDF-SHA256.** The master key never encrypts data directly. For each row we derive a per-user 256-bit DEK with `HKDF(master, salt=userId, info="todos-dek")`. Leaking one user's DEK cannot decrypt another user's rows.
- **AAD binds identity and row.** The GCM additional-authenticated-data is `userId|rowId`. A ciphertext cannot be moved to a different user or different row without the auth tag failing. This defends against ciphertext-swap attacks that AES-GCM alone does not prevent.
- **Random 96-bit IV.** Identical plaintexts produce distinct ciphertexts, so frequency analysis of the database reveals nothing.

### Tradeoffs

| Aspect | Decision | Tradeoff |
|---|---|---|
| HKDF per-user DEK | Extra 1× HKDF per read/write | Negligible CPU cost for isolation of blast radius |
| Application-level encryption | Encrypt in Node.js before DB write | Can't search/filter by title in SQL |
| Master key in env var | Simple for a take-home | Production should use KMS (AWS/GCP) or Vault |
| GCM auth tag + AAD | Tamper + swap detection | 16-byte overhead per row |

## Security Measures

- **Encryption at rest**: AES-256-GCM with per-user HKDF-derived keys and AAD-bound identity
- **Authentication**: BetterAuth, `httpOnly` + `SameSite=Lax` cookies, `secure` in production, 12-char minimum password
- **Authorization**: every API route checks session and filters by `user_id`; missing/foreign rows return **404, not 403**, to avoid id enumeration
- **Rate limiting**: SQLite-backed token bucket on `/api/auth/sign-in`, `/sign-up`, and all todo writes — returns 429 with `Retry-After`
- **Security headers**: strict CSP with per-request nonce, HSTS, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP/CORP
- **Audit log**: append-only `audit_log` table records sign-in, sign-out, todo CRUD, rate-limit blocks, and decrypt failures, with request id + IP + user-agent
- **Structured logging**: pino with redaction for passwords, tokens, cookies, ciphertext
- **Input hardening**: Zod validates all bodies; rejects control characters and null bytes in titles; max 500 chars
- **Per-user encryption keys**: HKDF-derived DEK per user isolates blast radius of key compromise
- **SQL injection prevention**: Drizzle parameterized queries throughout
- **No client trust**: `userId` always comes from the server session, never request body

## Running Tests

```bash
npm test            # vitest unit tests (crypto, validations)
npm run test:e2e    # Playwright e2e (requires a built app)
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
```

CI runs lint + typecheck + drizzle schema check + vitest + build on every push (see `.github/workflows/ci.yml`).

## Tech Stack

- **Next.js 16** (App Router, React Server Components, Turbopack)
- **TypeScript** (strict mode)
- **Tailwind CSS v4**
- **Drizzle ORM** (type-safe SQL, SQLite dialect)
- **BetterAuth** (email/password auth, Drizzle adapter)
- **Zod** (runtime validation)
- **Node.js crypto** (AES-256-GCM, zero additional dependencies)
