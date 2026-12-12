-- Run once on a dedicated demo database. Never provide a production DSN.
DO $$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='meridian_demo_app') THEN
   CREATE ROLE meridian_demo_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
 END IF;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='meridian_demo_app' AND
      (rolcanlogin OR rolsuper OR rolbypassrls)) THEN
   RAISE EXCEPTION 'Unsafe demo database role';
 END IF;
END $$;
CREATE SCHEMA meridian;
REVOKE ALL ON SCHEMA meridian FROM PUBLIC;
GRANT USAGE ON SCHEMA meridian TO meridian_demo_app;
CREATE TABLE meridian.head (
 tenant text PRIMARY KEY,
 revision int NOT NULL CHECK (revision >= 0),
 digest text NOT NULL
);
CREATE TABLE meridian.version (
 tenant text NOT NULL REFERENCES meridian.head(tenant) ON DELETE CASCADE,
 revision int NOT NULL CHECK (revision > 0),
 previous text NOT NULL,
 digest text NOT NULL,
 event jsonb NOT NULL,
 data jsonb NOT NULL,
 PRIMARY KEY (tenant, revision)
);
ALTER TABLE meridian.head ENABLE ROW LEVEL SECURITY;
ALTER TABLE meridian.version ENABLE ROW LEVEL SECURITY;
ALTER TABLE meridian.head FORCE ROW LEVEL SECURITY;
ALTER TABLE meridian.version FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_head ON meridian.head TO meridian_demo_app
 USING (tenant = NULLIF(current_setting('meridian.tenant',TRUE),''))
 WITH CHECK (tenant = NULLIF(current_setting('meridian.tenant',TRUE),''));
CREATE POLICY tenant_versions ON meridian.version TO meridian_demo_app
 USING (tenant = NULLIF(current_setting('meridian.tenant',TRUE),''))
 WITH CHECK (tenant = NULLIF(current_setting('meridian.tenant',TRUE),''));
GRANT SELECT, INSERT, UPDATE(revision,digest) ON meridian.head TO meridian_demo_app;
GRANT SELECT, INSERT ON meridian.version TO meridian_demo_app;
