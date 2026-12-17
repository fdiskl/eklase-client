-- Class-level grade statistics, copied by the proxy from E-klase answers that accounts with the Ģimenes komplekts
-- receive, so classmates without it can see where they stand. Anonymous by construction: class averages and the list
-- of classmates' averages only. Nothing says whose answer it came from or which value was theirs.
--   kind = 'ratings'                                  -> /evaluation-ratings for the class (class_id = the class)
--   kind = 'j:<disciplineId>:<groupIndex>:<joinedGroupId>' -> /journal-reports charts (class_id = journalId.classId)
CREATE TABLE IF NOT EXISTS class_stats (
  class_id    INTEGER NOT NULL,
  kind        TEXT    NOT NULL,
  period_from TEXT    NOT NULL,
  period_to   TEXT    NOT NULL,
  data        TEXT    NOT NULL,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (class_id, kind, period_from, period_to)
) WITHOUT ROWID;
