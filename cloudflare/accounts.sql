CREATE TABLE roster_account (
  actor TEXT PRIMARY KEY, salt TEXT NOT NULL, verifier TEXT NOT NULL CHECK(length(verifier)=64),
  otp_secret TEXT NOT NULL, last_counter INTEGER NOT NULL DEFAULT -1,
  attempts INTEGER NOT NULL DEFAULT 0, window_start INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE session (
  key TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES roster_account(actor), expires INTEGER NOT NULL
);
CREATE INDEX session_expiry ON session(expires);
