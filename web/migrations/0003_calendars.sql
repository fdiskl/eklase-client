-- Calendar subscriptions (functions/api/calendar.ts): tests and lessons, per account and, for a parent, per child. Exists only while the
-- user has syncing on. `token` is the secret in the feed's address; whoever has it can read `events` (upcoming and
-- earlier ones: subject, topic, room, time). No names. `user_id` is the same HMAC as in `prefs`; `scope` is E-klase's
-- public id of the child, "" for a student; for lessons with "lessons_" before it.
CREATE TABLE IF NOT EXISTS calendars (
  user_id    TEXT    NOT NULL,
  scope      TEXT    NOT NULL,
  token      TEXT    NOT NULL UNIQUE,
  events     TEXT    NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, scope)
) WITHOUT ROWID;
