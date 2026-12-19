CREATE TABLE orchestrator_runs (id INTEGER PRIMARY KEY, job INTEGER NOT NULL) STRICT;
CREATE INDEX orchestrator_runs_job ON orchestrator_runs (job);
