-- One row per (user, setting). `user_id` is an HMAC of the E-klase account id, never a name or password.
CREATE TABLE IF NOT EXISTS prefs (
  user_id    TEXT    NOT NULL,
  key        TEXT    NOT NULL,
  value      TEXT    NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, key)
) WITHOUT ROWID;
