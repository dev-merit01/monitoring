-- Additive: existing workspace, identities, assignments and uploads keep their IDs.
CREATE TABLE IF NOT EXISTS indicator (
 code TEXT PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL, owner TEXT, frequency TEXT,
 direction TEXT NOT NULL CHECK(direction IN ('Higher','Lower')),
 mode TEXT NOT NULL CHECK(mode IN ('Sum','Latest'))
);
CREATE TABLE IF NOT EXISTS indicator_plan (
 code TEXT REFERENCES indicator, year INTEGER NOT NULL, annual TEXT, alv TEXT, quarters TEXT NOT NULL CHECK(json_valid(quarters)),
 source TEXT NOT NULL, PRIMARY KEY(code,year)
);
CREATE TABLE IF NOT EXISTS contract_row (
 version TEXT NOT NULL, ref TEXT NOT NULL, code TEXT NOT NULL REFERENCES indicator,
 section TEXT NOT NULL, name TEXT NOT NULL, weight REAL NOT NULL CHECK(weight>0),
 signed_target TEXT, target_numeric TEXT, source TEXT NOT NULL, PRIMARY KEY(version,ref)
);
CREATE INDEX IF NOT EXISTS contract_indicator ON contract_row(code);
CREATE TABLE IF NOT EXISTS indicator_return (
 code TEXT NOT NULL REFERENCES indicator, year INTEGER NOT NULL, quarter INTEGER NOT NULL CHECK(quarter BETWEEN 1 AND 4),
 actual TEXT, evidence TEXT NOT NULL DEFAULT '[]', submitter TEXT, submitted_at TEXT,
 verifier TEXT, verification TEXT NOT NULL DEFAULT 'Pending', assessment TEXT, source TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(code,year,quarter)
);
CREATE TABLE IF NOT EXISTS contract_rating (
 version TEXT NOT NULL, ref TEXT NOT NULL, period TEXT NOT NULL, history TEXT NOT NULL,
 self INTEGER CHECK(self BETWEEN 1 AND 6), consultant INTEGER CHECK(consultant BETWEEN 1 AND 6),
 agreed INTEGER CHECK(agreed BETWEEN 1 AND 6), rationale TEXT, source TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(version,ref,period,history),
 FOREIGN KEY(version,ref) REFERENCES contract_row
);
CREATE TABLE IF NOT EXISTS contract_rules (
 id INTEGER PRIMARY KEY, above TEXT NOT NULL, exceptional TEXT NOT NULL,
 author TEXT NOT NULL, recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO contract_rules(id,above,exceptional,author) VALUES(1,'1.10','1.30','Workbook proposed defaults');
CREATE TABLE IF NOT EXISTS contract_issue (
 id TEXT PRIMARY KEY, description TEXT NOT NULL, owner TEXT NOT NULL DEFAULT 'M&E',
 status TEXT NOT NULL DEFAULT 'Open', decision TEXT, affected TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS contract_event (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL, role TEXT NOT NULL, action TEXT NOT NULL, entity TEXT NOT NULL,
 prior TEXT, result TEXT NOT NULL, evidence TEXT, at TEXT NOT NULL, zone TEXT NOT NULL DEFAULT 'Africa/Harare'
);
CREATE TABLE IF NOT EXISTS contract_snapshot (
 id TEXT PRIMARY KEY, version TEXT NOT NULL, period TEXT NOT NULL, history TEXT NOT NULL, sequence INTEGER NOT NULL,
 generator TEXT NOT NULL, captured TEXT NOT NULL, payload TEXT NOT NULL,
 UNIQUE(version,period,history,sequence)
);
CREATE TABLE IF NOT EXISTS contract_approval (
 id TEXT PRIMARY KEY REFERENCES contract_snapshot(id), approver TEXT NOT NULL, approved_at TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS snapshot_immutable BEFORE UPDATE ON contract_snapshot BEGIN SELECT RAISE(ABORT,'Immutable snapshot'); END;
CREATE TRIGGER IF NOT EXISTS snapshot_retained BEFORE DELETE ON contract_snapshot BEGIN SELECT RAISE(ABORT,'Immutable snapshot'); END;
CREATE TABLE IF NOT EXISTS contract_cas (ok INTEGER NOT NULL CHECK(ok=1));
CREATE TABLE IF NOT EXISTS contract_generation(id INTEGER PRIMARY KEY CHECK(id=1),generation INTEGER NOT NULL);
INSERT OR IGNORE INTO contract_generation VALUES(1,1);
CREATE TRIGGER IF NOT EXISTS indicator_insert AFTER INSERT ON indicator BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS indicator_update AFTER UPDATE ON indicator BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS indicator_delete AFTER DELETE ON indicator BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS indicator_plan_insert AFTER INSERT ON indicator_plan BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS indicator_plan_update AFTER UPDATE ON indicator_plan BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS indicator_plan_delete AFTER DELETE ON indicator_plan BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_row_insert AFTER INSERT ON contract_row BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_row_update AFTER UPDATE ON contract_row BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_row_delete AFTER DELETE ON contract_row BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS indicator_return_insert AFTER INSERT ON indicator_return BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS indicator_return_update AFTER UPDATE ON indicator_return BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS indicator_return_delete AFTER DELETE ON indicator_return BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_rating_insert AFTER INSERT ON contract_rating BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_rating_update AFTER UPDATE ON contract_rating BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_rating_delete AFTER DELETE ON contract_rating BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_rules_insert AFTER INSERT ON contract_rules BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_rules_update AFTER UPDATE ON contract_rules BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_rules_delete AFTER DELETE ON contract_rules BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_issue_insert AFTER INSERT ON contract_issue BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_issue_update AFTER UPDATE ON contract_issue BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_issue_delete AFTER DELETE ON contract_issue BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_snapshot_insert AFTER INSERT ON contract_snapshot BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_snapshot_update AFTER UPDATE ON contract_snapshot BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_snapshot_delete AFTER DELETE ON contract_snapshot BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_approval_insert AFTER INSERT ON contract_approval BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_approval_update AFTER UPDATE ON contract_approval BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS contract_approval_delete AFTER DELETE ON contract_approval BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TABLE IF NOT EXISTS contract_cycle(year INTEGER PRIMARY KEY, reporting_quarter INTEGER NOT NULL CHECK(reporting_quarter BETWEEN 1 AND 4));
CREATE TRIGGER IF NOT EXISTS cycle_updated AFTER UPDATE ON contract_cycle BEGIN UPDATE contract_generation SET generation=generation+1 WHERE id=1; END;
CREATE TABLE IF NOT EXISTS contract_attachment(id TEXT PRIMARY KEY,code TEXT REFERENCES indicator,year INTEGER NOT NULL,quarter INTEGER NOT NULL,submitter TEXT NOT NULL,name TEXT NOT NULL,digest TEXT NOT NULL,size INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS contract_attachment_chunk(id TEXT REFERENCES contract_attachment,part INTEGER NOT NULL,bytes BLOB NOT NULL,PRIMARY KEY(id,part));
CREATE TABLE IF NOT EXISTS contract_reminder (
 code TEXT NOT NULL REFERENCES indicator, year INTEGER NOT NULL, quarter INTEGER NOT NULL,
 recipient TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL,due TEXT NOT NULL,
 PRIMARY KEY(code,year,quarter,recipient,kind,day)
);
CREATE INDEX IF NOT EXISTS reminder_inbox ON contract_reminder(recipient,day);
CREATE TRIGGER IF NOT EXISTS contract_event_immutable BEFORE UPDATE ON contract_event BEGIN SELECT RAISE(ABORT,'Immutable audit event'); END;
CREATE TRIGGER IF NOT EXISTS contract_event_retained BEFORE DELETE ON contract_event BEGIN SELECT RAISE(ABORT,'Immutable audit event'); END;
CREATE TRIGGER IF NOT EXISTS contract_approval_immutable BEFORE UPDATE ON contract_approval BEGIN SELECT RAISE(ABORT,'Immutable approval'); END;
CREATE TRIGGER IF NOT EXISTS contract_approval_retained BEFORE DELETE ON contract_approval BEGIN SELECT RAISE(ABORT,'Immutable approval'); END;
CREATE TABLE IF NOT EXISTS indicator_framework(code TEXT PRIMARY KEY REFERENCES indicator,level TEXT,programme TEXT);
