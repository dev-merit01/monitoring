-- Run once when introducing the operational matter and project registers.
CREATE TABLE meridian.project (
 tenant text NOT NULL REFERENCES meridian.head(tenant) ON DELETE CASCADE,
 id text NOT NULL, record jsonb NOT NULL, PRIMARY KEY (tenant,id)
);
CREATE TABLE meridian.operational_matter (
 tenant text NOT NULL REFERENCES meridian.head(tenant) ON DELETE CASCADE,
 id text NOT NULL, project_id text, record jsonb NOT NULL, PRIMARY KEY (tenant,id),
 FOREIGN KEY (tenant,project_id) REFERENCES meridian.project(tenant,id)
);
ALTER TABLE meridian.project ENABLE ROW LEVEL SECURITY;
ALTER TABLE meridian.project FORCE ROW LEVEL SECURITY;
ALTER TABLE meridian.operational_matter ENABLE ROW LEVEL SECURITY;
ALTER TABLE meridian.operational_matter FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped_projects ON meridian.project TO meridian_demo_app
 USING (tenant=current_setting('meridian.tenant',true))
 WITH CHECK (tenant=current_setting('meridian.tenant',true));
CREATE POLICY scoped_matters ON meridian.operational_matter TO meridian_demo_app
 USING (tenant=current_setting('meridian.tenant',true))
 WITH CHECK (tenant=current_setting('meridian.tenant',true));
GRANT SELECT,INSERT,UPDATE(record) ON meridian.project TO meridian_demo_app;
GRANT SELECT,INSERT,UPDATE(record,project_id) ON meridian.operational_matter TO meridian_demo_app;
