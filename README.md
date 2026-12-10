# Product Import & Stock Adjustment

Imports products from [DummyJSON](https://dummyjson.com/docs/products) into PostgreSQL, then manages products and their stock adjustments.

- `apps/api`: Fastify, pg-promise and raw SQL
- `apps/web`: Next.js App Router, shadcn/ui (preset `bcizlJUO`), Zustand, TanStack Query and TanStack Table

> [!IMPORTANT]
> **Demo login:** `demo@example.com` / `demo1234`
>
> Run `pnpm install && pnpm dev`, open http://localhost:3000 and log in with the account above. Then click **Import** to load the products.

## Requirements

- Node 24 (see `.nvmrc`)
- pnpm 12 (pinned in `packageManager`)
- Docker, which runs Postgres only

## Run it

```sh
pnpm install
pnpm dev
```

`pnpm dev` does the following:

1. Creates `.env` from `.env.example` if it is missing.
2. Checks that Docker is running, and exits with a clear message if not.
3. Runs `docker compose up -d --wait`, which waits on the Postgres healthcheck (`pg_isready`) and gives up after 60s.
4. Creates the app database and the test database if they don't exist.
5. Runs pending migrations on both databases.
6. Starts the API on http://localhost:4000/api and the web app on http://localhost:3000, with logs prefixed `[api]` and `[web]`.

Ctrl-C stops both servers. If a port is already in use, `pnpm dev` says which one and exits.

Log in at http://localhost:3000 with the demo user that migration `003` seeds: **`demo@example.com` / `demo1234`** (also shown at the top of this README).

The products page starts empty. Click **Import** to load the DummyJSON catalogue.

**Upgrading an existing database:** products imported before migration `002` have no category, and import skips existing SKUs. Run `pnpm db:reset` once, then import again.

## Scripts

| Script            | What it does                                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`        | Postgres, both databases and migrations, then the API and the web app                                            |
| `pnpm test`       | Same database setup, then the API's Vitest suite against the test database                                       |
| `pnpm lint`       | ESLint, Prettier check, and `tsc` for `scripts/`, the API and the web app                                        |
| `pnpm format`     | Prettier write                                                                                                   |
| `pnpm db:migrate` | Applies pending migrations to both databases                                                                     |
| `pnpm db:reset`   | Drops, recreates and migrates both databases. For development only: it refuses to run when `NODE_ENV=production` |

All of these except `lint` and `format` go through `scripts/run.ts`. The migration runner is `scripts/migrate.ts`. It applies each pending `apps/api/migrations/*.sql` file once, in filename order, inside its own transaction, and records it in `schema_migrations`.

## Environment variables

| Variable              | Default (`.env.example`)                                   | Used by           |
| --------------------- | ---------------------------------------------------------- | ----------------- |
| `DATABASE_URL`        | `postgres://postgres:postgres@localhost:5432/jubelio`      | API, migrations   |
| `TEST_DATABASE_URL`   | `postgres://postgres:postgres@localhost:5432/jubelio_test` | Tests, migrations |
| `API_PORT`            | `4000`                                                     | API               |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000/api`                                | Web               |

## Concurrency approach

Stock is never stored. It is always `COALESCE(SUM(qty), 0)` over a product's adjustments, so there is no counter to drift out of sync. The risk is the "check then write" pair: two requests both read stock 5, both decide that `-5` is fine, and both insert, leaving stock at -5.

Every operation that changes stock runs inside one `db.tx(...)` and takes the **product row lock first**:

| Operation | Steps (one transaction)                                                                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Create    | `SELECT price FROM products WHERE sku = $1 FOR UPDATE` (404 if missing) → compute stock → reject if `stock + qty < 0` → insert                                                       |
| Update    | read the adjustment's sku → lock the product `FOR UPDATE` → lock the adjustment `FOR UPDATE` and re-read its qty → reject if `stock - old_qty + new_qty < 0` → update qty and amount |
| Delete    | read the adjustment's sku → lock the product `FOR UPDATE` → lock the adjustment `FOR UPDATE` and re-read its qty → reject if `stock - qty < 0` → delete                              |

Why this works:

- **The product row acts as a mutex for its SKU.** A second transaction on the same SKU blocks at `FOR UPDATE` until the first commits or rolls back. Under READ COMMITTED, the stock it then reads includes the first transaction's change, so the check and the write happen as one step per SKU. Adjustments for different SKUs don't block each other.
- **The lock order is always product, then adjustment,** so two transactions can never each hold a lock the other is waiting for. This prevents deadlocks.
- **Update and delete re-read the adjustment's qty after taking the locks.** Another transaction may have edited it between the first read and the lock.
- **The sku read before locking can't go stale.** An adjustment's sku can't be edited, and if the product is deleted in between, the cascade removes the adjustment and the request returns 404.

`apps/api/test/concurrency.test.ts` proves this against the real database. Starting from stock 5, it fires two requests together with `Promise.all`, each on its own pooled connection, and expects exactly one 2xx, one 422, and a final stock of 0. It does this for create (`-5` and `-5`), update and delete. Removing `FOR UPDATE` makes these tests fail.

## API

Base path `/api`. Every route needs a session cookie (else 401 `UNAUTHORIZED`), except login and logout.

- **Auth:** `POST /auth/login` (`{ email, password }`) returns `{ data: user }` and sets the `session` cookie. `POST /auth/logout` returns 204 and clears it. `GET /auth/me` returns `{ data: user }`.

- **Response shapes:** lists return `{ data, meta: { page, limit, total, hasMore } }` and single items return `{ data }`.
- **Errors:** every error returns `{ error: { code, message, details? } }`.
  - A `VALIDATION_ERROR` lists each invalid field in `details.fields` as `{ code, message, params? }`, e.g. `price: { code: 'TOO_SMALL', message: 'must be >= 0', params: { min: 0 } }`. The web app builds its text from `code` and `params`, never from `message`.
  - Field codes: `REQUIRED`, `NOT_ALLOWED` (unknown field), `NOT_TRIMMED`, `TOO_LONG` (`max`), `TOO_SMALL` (`min`), `TOO_LARGE` (`max`), `INVALID_TYPE` (`type`), `INVALID_FORMAT` (`format`), `TOO_MANY_DECIMALS` (`max`), `MUST_NOT_BE_ZERO`, `AMOUNT_TOO_LARGE`, and `INVALID` as the fallback.
- **Products:** `GET /products?page&limit&q&category&uncategorized`, `GET/PUT/DELETE /products/:sku`, `POST /products`, `POST /products/import`.
  - `q` is split on spaces, and every word must appear somewhere in the SKU or the title (case-insensitive), so `rol 192` finds `WAT-ROL-192`.
- **Sorting:** `sort` and `order` (`asc`, the default, or `desc`) on both lists. Products accept `created_at`, `sku`, `title` (case-insensitive), `price` and `stock`; adjustments accept `sku` and `created_at`. Any other key returns 400. Without `sort`, lists are newest first. Ties fall back to newest first, so pages stay stable.
  - `category` can be repeated (`?category=a&category=b`). `uncategorized=true` matches products with no category. Checked categories combine with OR, and the result combines with `q` using AND.
- **Categories:** `GET /categories` returns `{ data: [{ category, count }] }`, with `null` for uncategorized. It lives outside `/products` so it can't shadow a product whose SKU is "categories".
- **Adjustments:** `GET /adjustments?page&limit`, `GET/PUT/DELETE /adjustments/:id`, `POST /adjustments`.

| Status | `code`                                                                                     |
| ------ | ------------------------------------------------------------------------------------------ |
| 400    | `VALIDATION_ERROR` (field errors in `details.fields`), `BAD_REQUEST` (e.g. malformed JSON) |
| 401    | `UNAUTHORIZED` (no or expired session), `INVALID_CREDENTIALS` (login)                      |
| 404    | `NOT_FOUND`                                                                                |
| 409    | `DUPLICATE_SKU`                                                                            |
| 422    | `INSUFFICIENT_STOCK` (`details: { sku, stock, change }`), `AMOUNT_OUT_OF_RANGE`            |
| 502    | `UPSTREAM_UNAVAILABLE` (DummyJSON unreachable or returned a bad response)                  |
| 500    | `INTERNAL_ERROR` (logged; no stack trace in the response)                                  |

## Tests

Run `pnpm test`. The suite runs against the real `jubelio_test` database, which is truncated before each test. Only the DummyJSON `fetch` is mocked. Test files run one at a time because they share the database.

- `domain.test.ts`: `calculateAmount` (signs, `19.99 × 3`, rounding) and the pagination meta helper
- `products.test.ts`: CRUD, validation and error shapes, the SKU change attempt, the cascade delete, import idempotency and categories, the search and category filters, and the category counts
- `adjustments.test.ts`: create, update and delete, each "would go below 0" rejection, amounts, and `qty = 0`
- `concurrency.test.ts`: the create, update and delete races described above
- `auth.test.ts`: 401 without a valid session, login and `/me`, bad credentials, body validation, logout, and password hash checks

The other suites call the API as the demo user through the `inject` helper in `test/helpers.ts`.

## Decisions and assumptions

Section 9 answers:

1. **Amount is a snapshot.** `price × qty` is stored at write time. Editing an adjustment's qty recomputes the amount at the product's _current_ price. A later price change doesn't touch existing adjustments.
2. **Only `qty` can be edited** on an adjustment. Any other field returns 400.
3. **Import skips existing SKUs** (`ON CONFLICT (sku) DO NOTHING`) in a single `INSERT`. `skipped` = rows fetched − rows inserted. Malformed upstream rows are left out.
4. **Imported products start at stock 0.** DummyJSON's `stock` is ignored.
5. **Insufficient stock returns 422.**
6. **Product URLs use `:sku`.**
7. **Plus points:** (a), editing a product in the UI, and auth (added later, see below). No custom ESLint rule, no frontend tests.
8. **Versions:** Node 24 LTS, pnpm 12.26.0, and `postgres:16`.
9. **Git:** the author commits each phase by hand.

Other decisions:

- **Changes requested after the original brief.** The brief listed search, filters and dark-mode toggles as out of scope; these were added later at the author's request:
  - **Categories:** a nullable `category` column (migration `002`), filled from DummyJSON's `category` on import. It is optional free text in the product form. Products without one show as "Uncategorized".
  - **Products page:** a sidebar layout, search plus category checkboxes (with counts across all products, not the current search), and a grid/table switch. Sortable table headers (SKU, title, price, stock; ascending → descending → off), and the same sort as a sectioned menu on the grid, which also offers oldest first. The adjustments table sorts by SKU and date, and the product picker by its columns. The table view shows 40 per page, and its page, the search and the filters live in Zustand. The view, search, filters and sort are persisted to localStorage (Zustand `persist`), so they survive a refresh; the table page does not. The detail dialog shows the category.
  - **Auth:** session cookies, with one seeded demo user and no sign-up.
    - Migration `003` adds `users` and `sessions`. Passwords use Node's built-in scrypt, and a session row stores the sha256 of its token, never the token itself.
    - The cookie is `httpOnly` and `SameSite=Lax`, lasts 7 days, and is `Secure` in production. JavaScript never sees it.
    - An `onRequest` hook on `/api` checks it. A wrong password and an unknown email return the same error and take about the same time.
    - Web: `/login` (gradient panel and form, stacked on mobile) sits outside the `(app)` route group, so it has no sidebar. `proxy.ts` sends visitors without a cookie to `/login?next=…`, and any API 401 does too. The API still makes the real check.
    - The current user is server state, so it lives in TanStack Query (`useMe`), not Zustand. Logging out clears the query cache.
    - Not built: sign-up, a login rate limit, and cleanup of expired session rows. The proxy reads the API's cookie only because both run on `localhost`; on separate domains the API would need to sit behind the web origin.
  - **Appearance:** a sidebar menu to pick Light, Dark or System (next-themes, default System). This also fixed the toasts, which followed the OS theme while the app was light-only.
- **Product picker.** This goes beyond the spec. Instead of a free-text SKU field, "Add adjustment" opens a searchable, paginated product table (TanStack Query and Table). It is backed by an optional `q` parameter on `GET /products`, which runs a case-insensitive match on SKU or title. The picker and the products table view share one table component.
- **Request validation:**
  - Unknown body fields are rejected with 400. This is also how `PUT /products/:sku` rejects `sku`.
  - SKU, title and category must not be blank or have leading or trailing spaces. SKU and category are at most 64 characters. An unusable upstream category is imported as `null`.
  - `image` must be a URI. `price` is ≥ 0 with at most 2 decimals.
  - `|qty|` is at most 1,000,000. An amount too large for `numeric(14,2)` returns `AMOUNT_OUT_OF_RANGE`.
- **Response fields:**
  - Lists return only the fields the UI shows. Products: `sku, title, image, price, category, stock`. Adjustments: `id, sku, qty, amount, created_at`.
  - Detail endpoints add `description, created_at, updated_at` for products, and `updated_at` for adjustments.
- **Numbers:** pg-promise parses `numeric` and `int8` into JS numbers. Money is calculated in integer cents.
- **Deleting a product that has stock is allowed.** Its adjustments cascade.
- **`pnpm dev` starts the two servers itself** instead of using `pnpm -r --parallel`. pnpm 12 puts each script in its own process group, so Ctrl-C could leave the API running and holding its port.
- **Tooling versions:**
  - TypeScript is pinned to `~6.0.3`, because typescript-eslint and eslint-config-next don't support newer versions yet.
  - TanStack Table is v9.
  - The shadcn preset uses the Base UI primitives (`base-nova`).
  - The dark-mode hotkey that `shadcn init` adds was removed. Theme switching lives in the Appearance menu instead.
  - `hooks/use-mobile.ts` (generated with the sidebar) was rewritten with `useSyncExternalStore`, because shadcn's version fails the React Compiler lint rule.
  - shadcn-generated files (`apps/web/components/ui`) are excluded from Prettier.
- **Product images use a plain `<img>`,** because user-entered URLs can be on any host, which `next/image` would reject.
