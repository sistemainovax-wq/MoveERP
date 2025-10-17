ALTER TABLE report_templates
ADD COLUMN IF NOT EXISTS filters JSONB DEFAULT '{}'::jsonb;

