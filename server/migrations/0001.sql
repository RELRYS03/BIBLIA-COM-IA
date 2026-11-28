CREATE TABLE accounts (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    recovery_hash TEXT NOT NULL,
    google_subject TEXT UNIQUE,
    display_name TEXT
);

CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
);
CREATE INDEX sessions_account ON sessions(account_id);
CREATE INDEX sessions_expires ON sessions(expires);

CREATE TABLE favorites (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    reference TEXT NOT NULL,
    saved_at INTEGER NOT NULL,
    PRIMARY KEY (account_id, reference)
);

CREATE TABLE limits (
    scope TEXT NOT NULL,
    bucket INTEGER NOT NULL,
    count INTEGER NOT NULL,
    expires INTEGER NOT NULL,
    PRIMARY KEY (scope, bucket)
);
CREATE INDEX limits_expires ON limits(expires);

CREATE TABLE oauth_flows (
    state TEXT PRIMARY KEY,
    verifier TEXT NOT NULL,
    ticket_hash TEXT UNIQUE,
    account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
);
CREATE INDEX oauth_flows_expires ON oauth_flows(expires);

CREATE TABLE memories (
    account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    preferences TEXT NOT NULL
);
