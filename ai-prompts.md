# AI Prompts & Reasoning Strategy

This document describes the step-by-step prompting and reasoning approach used to build and then refactor the Secure Todo application with Claude as an AI-native engineering assistant.

---

## Phase 1: Initial Build

### Reasoning Strategy

The build followed a **think-then-act** methodology:

1. **Architecture first, code second**: Before writing any code, the full architecture was proposed — folder structure, technology choices, security design, and tradeoffs. This prevents rework and ensures all components fit together.

2. **Layered implementation**: Components were built bottom-up (database -> encryption -> auth -> service -> API -> UI) so each layer could be tested against the layer below it.

3. **Verify at each step**: Type-checking and curl-based API testing happened after each major component was wired up, catching issues early (e.g., BetterAuth's schema naming requirement).

4. **Fix forward, not backward**: When the BetterAuth adapter failed because it expected singular table names (`user` not `users`), the fix was to update the schema to match the library's convention rather than fighting it.

### Step-by-Step Prompts

#### Prompt 1: Architecture Design

> Design the architecture for a Secure Todo SaaS app using Next.js App Router, Drizzle ORM with SQLite, and BetterAuth. Requirements: encrypted todo titles (AES-256-GCM), feature-based folder structure, service layer pattern. Propose the folder structure, explain monolith vs modular choice, API design approach, and state management strategy before writing any code.

**Reasoning**: Start with decisions that affect everything else. The folder structure, encryption approach, and data flow pattern need to be settled before any file is created. This prevents the common AI-coding mistake of writing code first and retro-fitting architecture.

#### Prompt 2: Database Schema

> Create the Drizzle ORM schema for SQLite with tables: user (id, email, name, timestamps), session, account, verification (for BetterAuth), and todos (id, user_id FK, encrypted_title, is_completed, created_at). Add indexes on user_id and created_at for todos. Use BetterAuth's expected column conventions.

**Reasoning**: The schema is the foundation. Getting it wrong means migration pain later. BetterAuth has specific expectations about table/column names — matching them exactly avoids adapter configuration complexity.

#### Prompt 3: Encryption Utilities

> Implement AES-256-GCM encryption utilities in TypeScript using Node.js built-in crypto module. Requirements: encrypt(plaintext) returns iv:authTag:ciphertext in base64, decrypt(packed) reverses it, key from ENCRYPTION_KEY env var (32-byte hex). Use random IV for non-deterministic encryption.

**Reasoning**: Using Node.js built-in `crypto` instead of a third-party library (like `crypto-js`) eliminates a dependency and uses a battle-tested, FIPS-validated implementation. GCM was chosen over CBC because it provides authenticated encryption — the auth tag detects tampering.

#### Prompt 4: Authentication Setup

> Configure BetterAuth with Drizzle adapter for SQLite. Set up: server-side auth config, client-side auth client, API catch-all route handler, session helper functions (getSession, requireSession), and Next.js middleware for route protection (redirect unauthenticated users from /dashboard, redirect authenticated users from /auth).

**Reasoning**: Auth is a cross-cutting concern that touches every layer. Setting it up before the todo feature means the service layer and API routes can be built with real auth from the start, not mocked.

#### Prompt 5: Service Layer

> Build the todo service layer with functions: createTodo(userId, title), listTodos(userId), toggleTodo(userId, todoId, isCompleted), deleteTodo(userId, todoId). Each function must: encrypt/decrypt titles using the crypto utility, enforce user ownership in SQL WHERE clauses, return decrypted Todo objects (never ciphertext). Use Drizzle ORM for queries.

**Reasoning**: The service layer is the core of the security model. By encapsulating encryption and authorization here, we guarantee that no matter how many UI components or API routes call these functions, the security invariants are always enforced.

#### Prompt 6: API Routes

> Create REST API routes: GET/POST /api/todos, PATCH/DELETE /api/todos/[id]. Each route must: check authentication via getSession(), validate input with Zod schemas, call the service layer (never the DB directly), return appropriate HTTP status codes. Use Next.js Route Handlers.

**Reasoning**: API routes are thin — they handle HTTP concerns (parsing, validation, status codes) and delegate to the service layer. This keeps them testable and prevents business logic from leaking into the transport layer.

#### Prompt 7: UI Components

> Build the UI: landing page with sign-in/sign-up links, auth forms (sign-in, sign-up) using BetterAuth client, dashboard page as a Server Component that fetches todos server-side, todo components (AddTodoForm, TodoList, TodoItem) with optimistic updates using useOptimistic. Style with Tailwind CSS, keep it minimal and responsive.

**Reasoning**: The dashboard is a Server Component because it can fetch data without exposing an API call or managing client state. Client components are used only where interactivity is needed (forms, toggles, delete buttons). `useOptimistic` provides instant UI feedback without a state management library.

#### Prompt 8: Testing & Verification

> Test the complete flow: start dev server, curl the sign-up endpoint, curl sign-in to get session cookie, curl POST /api/todos to create encrypted todos, query SQLite directly to verify titles are encrypted, curl GET /api/todos to verify decrypted response, test toggle and delete, test unauthorized access returns 401.

**Reasoning**: End-to-end verification with curl tests the actual HTTP layer, not mocked interfaces. Querying the raw database proves encryption is real, not just claimed. Testing unauthorized access proves the auth guards work.

---

## Phase 2: Production Hardening Refactor

### Reasoning Strategy

The refactor followed an **audit-then-fix** methodology:

1. **Audit before touching code**: Read every source file, categorize issues by severity (security > architecture > DX), identify what's already correct to avoid breaking it.

2. **Minimal, high-impact changes**: Only fix things that represent real risk or measurable inconsistency. Don't refactor working code for aesthetic reasons.

3. **Backward compatibility**: Encryption format changes must still decrypt existing data. API envelope changes must be reflected in client components.

4. **Test the same flows**: After every change, re-run the same curl-based tests to confirm nothing broke.

### Step-by-Step Prompts

#### Prompt R1: Full Codebase Audit

> Read every source file in the project. Identify: where business logic lives, where DB access happens, where encryption is implemented, how auth/session is handled, API response inconsistencies. Produce a categorized issue list (Architecture, Security, DX).

**Reasoning**: You can't improve what you haven't measured. The audit found that the architecture was already solid (service layer exists, auth checks correct, ownership enforced), but there were 5 specific hardening opportunities that didn't require structural changes.

**Findings**:
- Architecture: already clean — service layer owns all DB access and encryption
- Security: encryption lacked versioning for key rotation; key was re-parsed on every call; validation didn't trim whitespace
- DX: API responses were inconsistent shapes; malformed JSON caused 500s instead of 400s

#### Prompt R2: Standardize API Response Envelope

> Create `lib/api-response.ts` with `successResponse(data, status)` and `errorResponse(message, status)` helpers that enforce a consistent `{success, data}` / `{success, error}` shape. Add `safeParseJson(request)` to catch malformed bodies. Refactor all API routes to use these helpers instead of raw `NextResponse.json()`.

**Reasoning**: Inconsistent response shapes force every client to handle multiple formats. A standardized envelope means the frontend can always check `json.success` and either use `json.data` or display `json.error`. The `safeParseJson` wrapper catches malformed JSON at the HTTP boundary rather than letting it throw a 500.

**What changed**:
- New file: `lib/api-response.ts`
- All 4 API handlers refactored to use `successResponse` / `errorResponse`
- `add-todo-form.tsx` updated to read `json.success` / `json.error`

#### Prompt R3: Harden Encryption with Key Versioning

> Refactor `lib/crypto.ts`: change delimiter from `:` to `.`, add `v1.` version prefix to all new encrypted payloads, cache the derived key Buffer instead of re-parsing env on every call. The `decrypt` function must support both the new `v1.iv.authTag.ciphertext` format AND the legacy `iv:authTag:ciphertext` format for backward compatibility.

**Reasoning**:
- **Version prefix**: Without it, rotating the encryption key is a breaking change — you can't tell which key encrypted a given record. The `v1.` prefix makes this a payload-level concern, not a schema-level one (no DB migration needed).
- **Dot delimiter**: Base64 never contains `.`, so it's unambiguous. `:` works in practice but `.` is cleaner.
- **Key caching**: `getKey()` was parsing `process.env.ENCRYPTION_KEY` and allocating a `Buffer.from()` on every single encrypt/decrypt call. For a list of 100 todos, that's 100 redundant hex-to-buffer conversions. Caching eliminates this.
- **Backward compat**: The 1-line `if (packed.includes(":"))` branch means existing data never needs migration.

**What changed**: `lib/crypto.ts` — same file, same API surface, different internal format.

#### Prompt R4: Fix Validation (Trim Whitespace)

> Add `.trim()` to the `createTodoSchema` Zod chain before `.min(1)`, so that whitespace-only titles like `"   "` are rejected.

**Reasoning**: Without `.trim()`, a title of `"   "` passes `min(1)` (length 3) but creates a todo with a blank visual title. The fix is one word (`.trim()`) in the Zod chain. The client already trims before sending, but defense in depth means the server validates independently.

**What changed**: One line in `lib/validations.ts`.

#### Prompt R5: End-to-End Verification

> Re-run all tests: sign-in, GET todos (verify envelope + legacy decrypt), POST todo (verify v1 format in DB), whitespace rejection, malformed JSON handling, unauthorized access, toggle, delete, 404 on missing, dashboard SSR.

**What was verified** (9 tests, all passing):
1. GET returns `{success: true, data: [...]}` envelope
2. New records stored as `v1.iv.authTag.ciphertext` in DB
3. Legacy `:` format records still decrypt correctly
4. Whitespace-only title returns `{success: false, error: "Title is required"}`
5. Malformed JSON returns 400, not 500
6. No-cookie request returns `{success: false, error: "Unauthorized"}`
7. PATCH toggle works with envelope
8. DELETE works, 404 on non-existent ID
9. Dashboard SSR still renders decrypted titles

---

## Key Decision Points

### Why not tRPC?

tRPC couples the API to a TypeScript client. REST endpoints are consumable by any client (mobile, CLI, Postman) without framework-specific tooling. For 4 CRUD endpoints, the type-safety benefit of tRPC doesn't justify the added dependency.

### Why not per-user encryption keys?

Per-user keys would isolate the blast radius of a key compromise, but they add significant complexity: key derivation from user passwords (PBKDF2), key escrow for account recovery, re-encryption on password change. For a todo app, a single application-level key with proper access controls is the right tradeoff.

### Why Server Components for data fetching?

Server Components eliminate the waterfall of: render shell -> fetch data -> render content. The dashboard renders complete HTML with decrypted todos on the first response. No loading spinners for the initial load, no exposed API endpoints for data fetching, and the encryption key never touches the client.

### Why useOptimistic instead of React Query?

React Query adds a dependency and a client-side cache that needs to be synchronized with server state. `useOptimistic` is built into React 19, requires no configuration, and provides the same instant-feedback UX. Combined with `router.refresh()`, it's the minimal approach that still feels responsive.

### Why version prefix in encryption payload instead of a DB column?

A `v1.` prefix in the encrypted string itself means:
- No schema migration needed to start versioning
- No Drizzle migration to run in production
- The version travels with the data — even if you dump/restore the DB, the version is preserved
- Works retroactively: old data without a prefix is implicitly "v0" (legacy format)

A DB column would be more queryable (`SELECT WHERE version = 2`), but for encryption versioning you only need to know the version at decrypt time — and it's right there in the payload.
