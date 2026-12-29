CREATE TABLE workspace_head (
  tenant TEXT PRIMARY KEY, revision INTEGER NOT NULL CHECK(revision > 0), digest TEXT NOT NULL
);
CREATE TABLE workspace_version (
  tenant TEXT NOT NULL REFERENCES workspace_head(tenant), revision INTEGER NOT NULL,
  previous TEXT NOT NULL, digest TEXT NOT NULL, event TEXT NOT NULL CHECK(json_valid(event)),
  PRIMARY KEY(tenant,revision)
);
CREATE TABLE state_chunk (
  tenant TEXT NOT NULL, revision INTEGER NOT NULL, part INTEGER NOT NULL, bytes BLOB NOT NULL,
  PRIMARY KEY(tenant,revision,part),
  FOREIGN KEY(tenant,revision) REFERENCES workspace_version(tenant,revision)
);
CREATE TABLE project (
  tenant TEXT NOT NULL REFERENCES workspace_head(tenant), id TEXT NOT NULL,
  record TEXT NOT NULL CHECK(json_valid(record)), PRIMARY KEY(tenant,id)
);
CREATE TABLE operational_matter (
  tenant TEXT NOT NULL REFERENCES workspace_head(tenant), id TEXT NOT NULL,
  project_id TEXT, record TEXT NOT NULL CHECK(json_valid(record)), PRIMARY KEY(tenant,id),
  FOREIGN KEY(tenant,project_id) REFERENCES project(tenant,id)
);
CREATE TABLE document (
  tenant TEXT NOT NULL REFERENCES workspace_head(tenant), digest TEXT NOT NULL, size INTEGER NOT NULL,
  PRIMARY KEY(tenant,digest)
);
CREATE TABLE document_chunk (
  tenant TEXT NOT NULL, digest TEXT NOT NULL, part INTEGER NOT NULL, bytes BLOB NOT NULL,
  PRIMARY KEY(tenant,digest,part), FOREIGN KEY(tenant,digest) REFERENCES document(tenant,digest)
);
