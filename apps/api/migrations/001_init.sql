CREATE TABLE products (
  id          bigserial PRIMARY KEY,
  sku         text NOT NULL UNIQUE,
  title       text NOT NULL,
  image       text NOT NULL,
  price       numeric(12, 2) NOT NULL CHECK (price >= 0),
  description text NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE adjustment_transactions (
  id         bigserial PRIMARY KEY,
  sku        text NOT NULL REFERENCES products (sku) ON DELETE CASCADE,
  qty        integer NOT NULL CHECK (qty <> 0),
  amount     numeric(14, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX adjustment_transactions_sku_idx ON adjustment_transactions (sku);
