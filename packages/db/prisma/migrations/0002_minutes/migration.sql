-- Run once when introducing original meeting documents.
CREATE TABLE meridian.minutes_file (
 tenant text NOT NULL REFERENCES meridian.head(tenant) ON DELETE CASCADE,
 digest text NOT NULL, contents bytea NOT NULL,
 PRIMARY KEY (tenant, digest)
);
ALTER TABLE meridian.minutes_file ENABLE ROW LEVEL SECURITY;
ALTER TABLE meridian.minutes_file FORCE ROW LEVEL SECURITY;
CREATE POLICY minutes_tenant ON meridian.minutes_file TO meridian_demo_app
 USING (tenant = NULLIF(current_setting('meridian.tenant',TRUE),''))
 WITH CHECK (tenant = NULLIF(current_setting('meridian.tenant',TRUE),''));
GRANT SELECT, INSERT ON meridian.minutes_file TO meridian_demo_app;
