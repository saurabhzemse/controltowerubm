-- ── Migration: create tables not yet in running DB ───────────────────────────

CREATE TABLE IF NOT EXISTS journey_catalogue (
    journey_id       VARCHAR(50) PRIMARY KEY,
    journey_name     VARCHAR(200) NOT NULL,
    category         VARCHAR(50) NOT NULL,
    description      TEXT,
    global_process   BOOLEAN DEFAULT TRUE,
    target_fte_save  NUMERIC(8,2) DEFAULT 0,
    created_at       TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS market_journey_phase (
    journey_id       VARCHAR(50) NOT NULL REFERENCES journey_catalogue(journey_id),
    market_code      VARCHAR(10) NOT NULL,
    phase            VARCHAR(30) NOT NULL DEFAULT 'not_started',
    pod              VARCHAR(30),
    sprint_start     DATE,
    mvp1_target      DATE,
    mvp1_actual      DATE,
    mvp2_target      DATE,
    mvp2_actual      DATE,
    realised_fte     NUMERIC(8,2) DEFAULT 0,
    target_fte       NUMERIC(8,2) DEFAULT 0,
    notes            TEXT,
    updated_at       TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (journey_id, market_code)
);

CREATE TABLE IF NOT EXISTS subprocess_catalogue (
    subprocess_id    VARCHAR(50) PRIMARY KEY,
    subprocess_name  VARCHAR(200) NOT NULL,
    description      TEXT,
    built_in_market  VARCHAR(10),
    connector_needed BOOLEAN DEFAULT FALSE,
    market_agnostic  BOOLEAN DEFAULT TRUE,
    build_effort_days NUMERIC(6,1)
);

-- Add column if table already exists (idempotent)
ALTER TABLE subprocess_catalogue ADD COLUMN IF NOT EXISTS build_effort_days NUMERIC(6,1);

CREATE TABLE IF NOT EXISTS platform_config (
    config_key   VARCHAR(100) PRIMARY KEY,
    config_value TEXT NOT NULL,
    description  TEXT,
    updated_at   TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subprocess_journey_map (
    subprocess_id    VARCHAR(50) NOT NULL REFERENCES subprocess_catalogue(subprocess_id),
    journey_id       VARCHAR(50) NOT NULL REFERENCES journey_catalogue(journey_id),
    PRIMARY KEY (subprocess_id, journey_id)
);

CREATE TABLE IF NOT EXISTS connector_catalogue (
    connector_id     VARCHAR(50) PRIMARY KEY,
    connector_name   VARCHAR(200) NOT NULL,
    system           VARCHAR(100),
    scope            VARCHAR(20) NOT NULL DEFAULT 'market_specific',
    subprocess_id    VARCHAR(50),
    created_at       TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS connector_market (
    connector_id     VARCHAR(50) NOT NULL REFERENCES connector_catalogue(connector_id),
    market_code      VARCHAR(10) NOT NULL,
    status           VARCHAR(20) NOT NULL DEFAULT 'planned',
    built_date       DATE,
    PRIMARY KEY (connector_id, market_code)
);

CREATE TABLE IF NOT EXISTS analytics_sessions (
    session_id    VARCHAR(64)  PRIMARY KEY,
    started_at    TIMESTAMP    DEFAULT NOW(),
    last_seen_at  TIMESTAMP    DEFAULT NOW(),
    user_agent    TEXT,
    page_referrer TEXT
);

CREATE TABLE IF NOT EXISTS analytics_events (
    event_id      BIGSERIAL    PRIMARY KEY,
    session_id    VARCHAR(64)  NOT NULL,
    event_type    VARCHAR(50)  NOT NULL,
    event_target  VARCHAR(150),
    properties    JSONB,
    created_at    TIMESTAMP    DEFAULT NOW()
);

-- ── P1: Classification columns on bpmn_process ───────────────────────────────
ALTER TABLE bpmn_process ADD COLUMN IF NOT EXISTS classification VARCHAR(20) DEFAULT 'global_standard';
ALTER TABLE bpmn_process ADD COLUMN IF NOT EXISTS market_code    VARCHAR(10);

-- ── P4: Screen overlay columns on bpmn_element ───────────────────────────────
ALTER TABLE bpmn_element ADD COLUMN IF NOT EXISTS screen_ref    VARCHAR(200);
ALTER TABLE bpmn_element ADD COLUMN IF NOT EXISTS screen_system VARCHAR(100);

-- ── Seed connector_catalogue ─────────────────────────────────────────────────
INSERT INTO connector_catalogue (connector_id, connector_name, system, scope, subprocess_id) VALUES
  ('API001','KYC Identity Verification','Mitek / Onfido','global',NULL),
  ('API002','Document Extraction & OCR','ABBYY FlexiCapture','global',NULL),
  ('API003','Core Banking Profile','T24 Temenos','global',NULL),
  ('API004','AML Screening','ACOMS / Fircosoft','global',NULL),
  ('API005','Case Management','Pega Platform','global',NULL),
  ('API006','Digital Signature','DocuSign','global',NULL),
  ('API007','Customer Communication','Salesforce Marketing Cloud','global',NULL),
  ('API008','Card Management','FIS CardLink','market_specific',NULL),
  ('API009','Account Servicing','Finacle CBS','market_specific',NULL),
  ('API010','Regulatory Reporting','Axiom / OneStream','market_specific',NULL),
  ('API011','ID Document Scan & Verify','Jumio NetVerify','global',NULL),
  ('API012','Credit Reference','Experian / CTOS','market_specific',NULL)
ON CONFLICT (connector_id) DO NOTHING;

-- ── Seed connector_market ────────────────────────────────────────────────────
INSERT INTO connector_market (connector_id, market_code, status, built_date) VALUES
  ('API001','SGH','built','2024-06-01'),
  ('API001','UK','built','2024-03-01'),
  ('API001','HK','built','2024-08-01'),
  ('API001','MYH','planned',NULL),
  ('API001','HASE','planned',NULL),
  ('API001','MX','not_needed',NULL),
  ('API001','FD','built','2024-09-01'),
  ('API002','SGH','built','2024-09-01'),
  ('API002','UK','built','2024-01-01'),
  ('API002','HK','planned',NULL),
  ('API002','MYH','planned',NULL),
  ('API002','HASE','not_needed',NULL),
  ('API002','MX','planned',NULL),
  ('API002','FD','built','2024-11-01'),
  ('API003','SGH','built','2023-06-01'),
  ('API003','UK','built','2023-01-01'),
  ('API003','HK','built','2023-09-01'),
  ('API003','MYH','built','2023-12-01'),
  ('API003','HASE','planned',NULL),
  ('API003','MX','planned',NULL),
  ('API003','FD','built','2023-06-01'),
  ('API004','SGH','built','2024-01-01'),
  ('API004','UK','built','2023-06-01'),
  ('API004','HK','built','2024-02-01'),
  ('API004','MYH','built','2024-03-01'),
  ('API004','HASE','planned',NULL),
  ('API004','MX','planned',NULL),
  ('API004','FD','built','2024-01-01'),
  ('API005','SGH','built','2024-03-01'),
  ('API005','UK','built','2024-01-01'),
  ('API005','HK','built','2024-06-01'),
  ('API005','MYH','planned',NULL),
  ('API005','HASE','not_needed',NULL),
  ('API005','MX','not_needed',NULL),
  ('API005','FD','built','2024-03-01'),
  ('API006','SGH','built','2025-01-01'),
  ('API006','UK','built','2024-06-01'),
  ('API006','HK','planned',NULL),
  ('API006','MYH','planned',NULL),
  ('API006','HASE','not_needed',NULL),
  ('API006','MX','not_needed',NULL),
  ('API006','FD','planned',NULL),
  ('API007','SGH','built','2023-12-01'),
  ('API007','UK','built','2023-06-01'),
  ('API007','HK','built','2024-01-01'),
  ('API007','MYH','built','2024-01-01'),
  ('API007','HASE','planned',NULL),
  ('API007','MX','planned',NULL),
  ('API007','FD','built','2024-01-01'),
  ('API008','SGH','built','2024-06-01'),
  ('API008','UK','built','2024-03-01'),
  ('API008','HK','built','2024-09-01'),
  ('API008','MYH','planned',NULL),
  ('API008','HASE','not_needed',NULL),
  ('API008','MX','planned',NULL),
  ('API008','FD','built','2024-06-01'),
  ('API009','SGH','planned',NULL),
  ('API009','UK','not_needed',NULL),
  ('API009','HK','planned',NULL),
  ('API009','MYH','planned',NULL),
  ('API009','HASE','built','2024-01-01'),
  ('API009','MX','built','2024-06-01'),
  ('API009','FD','not_needed',NULL),
  ('API010','SGH','built','2024-01-01'),
  ('API010','UK','built','2023-06-01'),
  ('API010','HK','built','2024-01-01'),
  ('API010','MYH','planned',NULL),
  ('API010','HASE','planned',NULL),
  ('API010','MX','planned',NULL),
  ('API010','FD','built','2024-01-01'),
  ('API011','SGH','built','2025-01-01'),
  ('API011','UK','built','2024-09-01'),
  ('API011','HK','planned',NULL),
  ('API011','MYH','planned',NULL),
  ('API011','HASE','not_needed',NULL),
  ('API011','MX','not_needed',NULL),
  ('API011','FD','planned',NULL),
  ('API012','SGH','planned',NULL),
  ('API012','UK','built','2024-01-01'),
  ('API012','HK','not_needed',NULL),
  ('API012','MYH','planned',NULL),
  ('API012','HASE','not_needed',NULL),
  ('API012','MX','planned',NULL),
  ('API012','FD','built','2024-01-01')
ON CONFLICT DO NOTHING;

-- ── Apply classifications to seeded bpmn_process rows ────────────────────────
UPDATE bpmn_process SET classification='global_standard', market_code='GLOBAL'
  WHERE process_id LIKE '%J001%' OR process_id LIKE '%J002%'
  OR process_id LIKE '%J005%' OR process_id LIKE '%J019%'
  OR process_id LIKE '%J027%' OR process_id LIKE '%J031%'
  OR process_id LIKE '%J035%' OR process_id LIKE '%J041%';

UPDATE bpmn_process SET classification='global_variant', market_code='HK'
  WHERE process_id LIKE '%J003%';

UPDATE bpmn_process SET classification='market_unique', market_code='SGH'
  WHERE process_id LIKE '%J009%';

-- ── Seed build_effort_days on subprocess_catalogue ───────────────────────────
UPDATE subprocess_catalogue SET build_effort_days = CASE subprocess_id
  WHEN 'SP001' THEN 18   -- Customer Identity Verification
  WHEN 'SP002' THEN  8   -- Document Scanning & OCR
  WHEN 'SP003' THEN 12   -- Customer Notification Dispatch
  WHEN 'SP004' THEN 15   -- AML/PEP Screening
  WHEN 'SP005' THEN 10   -- Core Banking Profile Update
  WHEN 'SP006' THEN 14   -- Case Management & Routing
  WHEN 'SP007' THEN 10   -- Digital Signature Capture
  WHEN 'SP008' THEN  6   -- Account Balance Check
  WHEN 'SP009' THEN 20   -- Payment Instruction Processing
  WHEN 'SP010' THEN 12   -- Regulatory Reporting Dispatch
  WHEN 'SP011' THEN 10   -- Card Lifecycle Management
  WHEN 'SP012' THEN  8   -- Customer Communication Preference
  WHEN 'SP013' THEN  7   -- Fee Calculation Engine
  WHEN 'SP014' THEN  9   -- Approval Workflow Engine
  WHEN 'SP015' THEN  6   -- Status Update & Audit Trail
  ELSE NULL
END
WHERE build_effort_days IS NULL;

-- ── Seed platform_config with blended daily rate ─────────────────────────────
INSERT INTO platform_config (config_key, config_value, description) VALUES
  ('blended_daily_rate', '1200', 'Blended daily rate (GBP) for build-cost estimation')
ON CONFLICT (config_key) DO NOTHING;
