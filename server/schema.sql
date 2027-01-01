CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, google TEXT NOT NULL UNIQUE, name TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL, until INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user);
-- One counter per person or group. Each write takes the next number, so "what changed since" is one query.
CREATE TABLE IF NOT EXISTS clock (scope TEXT PRIMARY KEY, n INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mine (user TEXT NOT NULL, store TEXT NOT NULL, id TEXT NOT NULL, data TEXT, v INTEGER NOT NULL, PRIMARY KEY (user, store, id)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS mine_v ON mine (user, v);
CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, data TEXT NOT NULL, v INTEGER NOT NULL, invite TEXT UNIQUE, approve INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS members (gid TEXT NOT NULL, user TEXT NOT NULL, pid TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('manager', 'member', 'waiting')), at INTEGER NOT NULL, PRIMARY KEY (gid, user), UNIQUE (gid, pid)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS members_user ON members (user);
CREATE TABLE IF NOT EXISTS lines (gid TEXT NOT NULL, id TEXT NOT NULL, data TEXT, author TEXT, v INTEGER NOT NULL, PRIMARY KEY (gid, id)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS lines_v ON lines (gid, v);
CREATE TABLE IF NOT EXISTS history (n INTEGER PRIMARY KEY, gid TEXT NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, line TEXT, before TEXT, after TEXT);
CREATE INDEX IF NOT EXISTS history_gid ON history (gid, n);

-- Phones that want reminders. nudge: the hour to ask, or NULL. billed and nudged: the last day each was done, on that phone's calendar.
CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, user TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, lang TEXT NOT NULL, tz TEXT NOT NULL, bills INTEGER NOT NULL, groups INTEGER NOT NULL, nudge INTEGER, billed TEXT, nudged TEXT, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS push_user ON push (user);

-- Deleted groups, for 30 days. Only who was in them is moved here: with no members, nobody can open the group.
CREATE TABLE IF NOT EXISTS trash (gid TEXT PRIMARY KEY, at INTEGER NOT NULL, name TEXT NOT NULL, members TEXT NOT NULL);
