-- Run once when introducing the searchable workspace projection.
CREATE TABLE meridian.search_document (
 tenant text NOT NULL REFERENCES meridian.head(tenant) ON DELETE CASCADE,
 key text NOT NULL, code text NOT NULL, title text NOT NULL, hit jsonb NOT NULL,
 PRIMARY KEY (tenant,key)
);
CREATE INDEX search_code ON meridian.search_document (tenant,lower(code) text_pattern_ops);
CREATE INDEX search_title ON meridian.search_document USING gin(to_tsvector('simple',title));
ALTER TABLE meridian.search_document ENABLE ROW LEVEL SECURITY;
ALTER TABLE meridian.search_document FORCE ROW LEVEL SECURITY;
CREATE POLICY scoped_search ON meridian.search_document TO meridian_demo_app
 USING(tenant=current_setting('meridian.tenant',true)) WITH CHECK(tenant=current_setting('meridian.tenant',true));
GRANT SELECT, INSERT, UPDATE, DELETE ON meridian.search_document TO meridian_demo_app;
