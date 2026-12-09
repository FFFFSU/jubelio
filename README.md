# Product Import & Stock Adjustment

Imports products from [DummyJSON](https://dummyjson.com/docs/products) into PostgreSQL, then manages products and their stock adjustments.

- `apps/api`: Fastify, pg-promise and raw SQL
- `apps/web`: Next.js App Router, shadcn/ui (preset `bcizlJUO`), Zustand, TanStack Query and TanStack Table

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

The products page starts empty. Click **Import** to load the DummyJSON catalogue.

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

Base path `/api`.

- **Response shapes:** lists return `{ data, meta: { page, limit, total, hasMore } }` and single items return `{ data }`.
- **Errors:** every error returns `{ error: { code, message, details? } }`.
- **Products:** `GET /products?page&limit&q`, `GET/PUT/DELETE /products/:sku`, `POST /products`, `POST /products/import`.
- **Adjustments:** `GET /adjustments?page&limit`, `GET/PUT/DELETE /adjustments/:id`, `POST /adjustments`.

| Status | `code`                                                                                     |
| ------ | ------------------------------------------------------------------------------------------ |
| 400    | `VALIDATION_ERROR` (field errors in `details.fields`), `BAD_REQUEST` (e.g. malformed JSON) |
| 404    | `NOT_FOUND`                                                                                |
| 409    | `DUPLICATE_SKU`                                                                            |
| 422    | `INSUFFICIENT_STOCK` (`details: { sku, stock, change }`), `AMOUNT_OUT_OF_RANGE`            |
| 502    | `UPSTREAM_UNAVAILABLE` (DummyJSON unreachable or returned a bad response)                  |
| 500    | `INTERNAL_ERROR` (logged; no stack trace in the response)                                  |

## Tests

Run `pnpm test`. The suite runs against the real `jubelio_test` database, which is truncated before each test. Only the DummyJSON `fetch` is mocked. Test files run one at a time because they share the database.

- `domain.test.ts`: `calculateAmount` (signs, `19.99 × 3`, rounding) and the pagination meta helper
- `products.test.ts`: CRUD, validation and error shapes, the SKU change attempt, the cascade delete, and that import is idempotent
- `adjustments.test.ts`: create, update and delete, each "would go below 0" rejection, amounts, and `qty = 0`
- `concurrency.test.ts`: the create, update and delete races described above

## Decisions and assumptions

Section 9 answers:

1. **Amount is a snapshot.** `price × qty` is stored at write time. Editing an adjustment's qty recomputes the amount at the product's _current_ price. A later price change doesn't touch existing adjustments.
2. **Only `qty` can be edited** on an adjustment. Any other field returns 400.
3. **Import skips existing SKUs** (`ON CONFLICT (sku) DO NOTHING`) in a single `INSERT`. `skipped` = rows fetched − rows inserted. Malformed upstream rows are left out.
4. **Imported products start at stock 0.** DummyJSON's `stock` is ignored.
5. **Insufficient stock returns 422.**
6. **Product URLs use `:sku`.**
7. **Plus points:** only (a), editing a product in the UI. No auth, no custom ESLint rule, no frontend tests.
8. **Versions:** Node 24 LTS, pnpm 12.26.0, and `postgres:16`.
9. **Git:** the author commits each phase by hand.

Other decisions:

- **Product picker.** This goes beyond the spec. Instead of a free-text SKU field, "Add adjustment" opens a searchable, paginated product table (TanStack Query and Table). It is backed by an optional `q` parameter on `GET /products`, which runs a case-insensitive match on SKU or title.
- **Request validation:**
  - Unknown body fields are rejected with 400. This is also how `PUT /products/:sku` rejects `sku`.
  - SKU and title must not be blank or have leading or trailing spaces. SKU is at most 64 characters.
  - `image` must be a URI. `price` is ≥ 0 with at most 2 decimals.
  - `|qty|` is at most 1,000,000. An amount too large for `numeric(14,2)` returns `AMOUNT_OUT_OF_RANGE`.
- **Response fields:**
  - Lists return only the fields the UI shows. Products: `sku, title, image, price, stock`. Adjustments: `id, sku, qty, amount, created_at`.
  - Detail endpoints add `description, created_at, updated_at` for products, and `updated_at` for adjustments.
- **Numbers:** pg-promise parses `numeric` and `int8` into JS numbers. Money is calculated in integer cents.
- **Deleting a product that has stock is allowed.** Its adjustments cascade.
- **`pnpm dev` starts the two servers itself** instead of using `pnpm -r --parallel`. pnpm 12 puts each script in its own process group, so Ctrl-C could leave the API running and holding its port.
- **Tooling versions:**
  - TypeScript is pinned to `~6.0.3`, because typescript-eslint and eslint-config-next don't support newer versions yet.
  - TanStack Table is v9.
  - The shadcn preset uses the Base UI primitives (`base-nova`).
  - The dark-mode hotkey that `shadcn init` adds was removed, because dark-mode toggles are out of scope.
  - shadcn-generated files (`apps/web/components/ui`) are excluded from Prettier.
- **Product images use a plain `<img>`,** because user-entered URLs can be on any host, which `next/image` would reject.
