CREATE TABLE users (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  name          text NOT NULL,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- token_hash: sha256 of the cookie's token, so a leaked table can't be replayed as cookies.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);

-- Demo login (see README): demo@example.com / demo1234. Hash format: scrypt$<salt hex>$<key hex>.
INSERT INTO users (email, name, password_hash) VALUES (
  'demo@example.com',
  'Demo User',
  'scrypt$4b3516897cc26574ba2df34b8f1a8669$443517c5b14695063e7b7d14cb1ed098fa1e8fe387005818f161eb0cf9f559929f37f2a02e06258957772ecfb7d2412be4e0df708cae0e16a7c80a9c6dcca7c2'
);
