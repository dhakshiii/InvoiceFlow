CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  workspace TEXT NOT NULL,
  client TEXT NOT NULL,
  description TEXT NOT NULL,
  paise INTEGER NOT NULL CHECK (paise BETWEEN 1 AND 10000000000),
  due TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Paid','Unpaid')),
  source TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS workspace_time ON invoices(workspace, created DESC);
