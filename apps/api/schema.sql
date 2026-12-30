PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=3000;
BEGIN;
CREATE TABLE IF NOT EXISTS users(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('customer','runner'))
) STRICT;
CREATE TABLE IF NOT EXISTS runners(
 id TEXT PRIMARY KEY REFERENCES users, vehicle TEXT UNIQUE NOT NULL,
 online INTEGER NOT NULL DEFAULT 0 CHECK(online IN(0,1))
) STRICT;
CREATE TABLE IF NOT EXISTS tasks(
 id INTEGER PRIMARY KEY, customer TEXT NOT NULL REFERENCES users,
 runner TEXT REFERENCES runners, pickup TEXT NOT NULL, pnote TEXT NOT NULL,
 destination TEXT NOT NULL, dnote TEXT NOT NULL, item TEXT NOT NULL, note TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('Searching','Assigned','At pickup','Collected','At drop','Delivered','Cancelled')),
 code TEXT, failures INTEGER NOT NULL DEFAULT 0, retry_after INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL, closed INTEGER,
 CHECK((runner IS NULL)=(status IN ('Searching','Cancelled'))),
 CHECK((code IS NULL)=(status IN ('Delivered','Cancelled'))),
 CHECK((closed IS NOT NULL)=(status IN ('Delivered','Cancelled')))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS active_customer ON tasks(customer) WHERE closed IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS active_runner ON tasks(runner) WHERE closed IS NULL;
CREATE TABLE IF NOT EXISTS offers(
 id INTEGER PRIMARY KEY, task INTEGER NOT NULL REFERENCES tasks,
 runner TEXT NOT NULL REFERENCES runners, status TEXT NOT NULL CHECK(status IN ('pending','accepted','skipped','withdrawn')),
 created INTEGER NOT NULL, answered INTEGER
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS open_offer ON offers(task) WHERE status='pending';
CREATE UNIQUE INDEX IF NOT EXISTS free_runner ON offers(runner) WHERE status='pending';
CREATE TABLE IF NOT EXISTS events(
 seq INTEGER PRIMARY KEY, task INTEGER REFERENCES tasks, actor TEXT NOT NULL REFERENCES users,
 kind TEXT NOT NULL, at INTEGER NOT NULL, request_id TEXT NOT NULL, UNIQUE(actor,request_id)
) STRICT;
CREATE INDEX IF NOT EXISTS timeline ON events(task,seq);
CREATE TABLE IF NOT EXISTS receipts(
 actor TEXT PRIMARY KEY REFERENCES users, task INTEGER NOT NULL REFERENCES tasks
) STRICT;
INSERT OR IGNORE INTO users VALUES ('customer','Ravi','customer'),('runner','Kiran','runner'),('runner2','Anil','runner');
INSERT OR IGNORE INTO runners(id,vehicle) VALUES ('runner','AP 39 HH 1024'),('runner2','AP 39 HH 2086');
CREATE TABLE IF NOT EXISTS reviews(offer INTEGER PRIMARY KEY REFERENCES offers, opened INTEGER NOT NULL) STRICT;PRAGMA user_version=2;
COMMIT;
