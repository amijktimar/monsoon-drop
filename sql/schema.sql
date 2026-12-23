CREATE TABLE IF NOT EXISTS scores (
  id serial PRIMARY KEY,
  name text NOT NULL,
  map text NOT NULL,
  kills integer NOT NULL DEFAULT 0,
  placement integer NOT NULL DEFAULT 30,
  survival_sec integer NOT NULL DEFAULT 0,
  score integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now()
);
