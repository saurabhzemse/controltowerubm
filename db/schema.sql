-- Zero-Ops Industrialisation Control Tower schema

CREATE TABLE IF NOT EXISTS journey_master (
    journey_id  VARCHAR(50) PRIMARY KEY,
    market_code VARCHAR(10) NOT NULL,
    cluster     VARCHAR(20) NOT NULL CHECK (cluster IN ('Cluster A', 'Cluster B', 'Cluster C')),
    status      VARCHAR(20) NOT NULL CHECK (status IN ('Planning', 'In Progress', 'Completed')),
    category    VARCHAR(20) NOT NULL CHECK (category IN ('Category 1', 'Category 2', 'Category 3')),
    build_start_date DATE NOT NULL,
    go_live_date     DATE NOT NULL,
    created_at  TIMESTAMP DEFAULT NOW(),
    updated_at  TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS market_deployment (
    journey_id  VARCHAR(50) NOT NULL REFERENCES journey_master(journey_id),
    market_code VARCHAR(10) NOT NULL,
    status      VARCHAR(20) NOT NULL DEFAULT 'Planning',
    go_live_date DATE,
    created_at  TIMESTAMP DEFAULT NOW(),
    updated_at  TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (journey_id, market_code)
);

CREATE TABLE IF NOT EXISTS stp_metrics (
    journey_id                  VARCHAR(50) NOT NULL,
    market                      VARCHAR(10) NOT NULL,
    total                       INTEGER NOT NULL DEFAULT 0,
    straight_through            INTEGER NOT NULL DEFAULT 0,
    replication_weeks           NUMERIC(6,2) NOT NULL DEFAULT 0,
    base_build_weeks            NUMERIC(6,2) NOT NULL DEFAULT 0,
    estimated_impact_weeks      NUMERIC(6,2) NOT NULL DEFAULT 0,
    expected_weekly_fte_release NUMERIC(8,2) NOT NULL DEFAULT 0,
    updated_at                  TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (journey_id, market)
);

CREATE TABLE IF NOT EXISTS automation_coverage (
    journey_id VARCHAR(50) NOT NULL,
    market     VARCHAR(10) NOT NULL,
    automated  INTEGER NOT NULL DEFAULT 0,
    total      INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (journey_id, market)
);

CREATE TABLE IF NOT EXISTS fte_impact (
    journey_id       VARCHAR(50) NOT NULL,
    market_code      VARCHAR(10) NOT NULL,
    validation_month DATE NOT NULL,
    baseline_fte     NUMERIC(10,2),
    realised_fte     NUMERIC(10,2),
    notes            TEXT,
    created_at       TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (journey_id, market_code, validation_month)
);

CREATE TABLE IF NOT EXISTS variation_request (
    request_id   VARCHAR(50) PRIMARY KEY,
    journey_id   VARCHAR(50),
    market_code  VARCHAR(10),
    description  TEXT,
    status       VARCHAR(20) NOT NULL DEFAULT 'Open',
    created_at   TIMESTAMP DEFAULT NOW(),
    updated_at   TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS asset_registry (
    asset_id    SERIAL PRIMARY KEY,
    journey_id  VARCHAR(50),
    asset_type  VARCHAR(50),
    asset_name  VARCHAR(200),
    url         TEXT,
    created_at  TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pod_scorecard (
    scorecard_id SERIAL PRIMARY KEY,
    journey_id   VARCHAR(50),
    period       DATE NOT NULL,
    score        NUMERIC(5,2),
    notes        TEXT,
    created_at   TIMESTAMP DEFAULT NOW()
);

-- ── Journey catalogue: the 50 global process definitions ──────────────────
CREATE TABLE IF NOT EXISTS journey_catalogue (
    journey_id       VARCHAR(50) PRIMARY KEY,
    journey_name     VARCHAR(200) NOT NULL,
    category         VARCHAR(50) NOT NULL,  -- e.g. Customer Data, Account Mgmt
    description      TEXT,
    global_process   BOOLEAN DEFAULT TRUE,  -- TRUE = same process logic globally
    target_fte_save  NUMERIC(8,2) DEFAULT 0, -- total target across all markets
    created_at       TIMESTAMP DEFAULT NOW()
);

-- ── Per-market MVP phase tracking ─────────────────────────────────────────
-- phase: not_started | analysis | mvp1_progress | mvp1_live | mvp2_live | mvp3_live | scaling | scaled
CREATE TABLE IF NOT EXISTS market_journey_phase (
    journey_id       VARCHAR(50) NOT NULL REFERENCES journey_catalogue(journey_id),
    market_code      VARCHAR(10) NOT NULL,  -- SGH, MYH, UK, HK, HASE, MX, FD
    phase            VARCHAR(30) NOT NULL DEFAULT 'not_started',
    pod              VARCHAR(30),           -- which delivery pod owns this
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

-- ── Sub-process (reusable process segments) catalogue ────────────────────
CREATE TABLE IF NOT EXISTS subprocess_catalogue (
    subprocess_id    VARCHAR(50) PRIMARY KEY,
    subprocess_name  VARCHAR(200) NOT NULL,
    description      TEXT,
    built_in_market  VARCHAR(10),          -- market where it was first built
    connector_needed BOOLEAN DEFAULT FALSE,
    market_agnostic  BOOLEAN DEFAULT TRUE, -- TRUE = same connector works in all markets
    build_effort_days NUMERIC(6,1)         -- person-days to build from scratch
);

-- ── Platform configuration (key/value) ────────────────────────────────────
CREATE TABLE IF NOT EXISTS platform_config (
    config_key   VARCHAR(100) PRIMARY KEY,
    config_value TEXT NOT NULL,
    description  TEXT,
    updated_at   TIMESTAMP DEFAULT NOW()
);

-- ── Which journeys use which sub-processes ────────────────────────────────
CREATE TABLE IF NOT EXISTS subprocess_journey_map (
    subprocess_id    VARCHAR(50) NOT NULL REFERENCES subprocess_catalogue(subprocess_id),
    journey_id       VARCHAR(50) NOT NULL REFERENCES journey_catalogue(journey_id),
    PRIMARY KEY (subprocess_id, journey_id)
);

-- ── Connector / API registry ──────────────────────────────────────────────
-- scope: global | market_specific  |  shared_backend
CREATE TABLE IF NOT EXISTS connector_catalogue (
    connector_id     VARCHAR(50) PRIMARY KEY,
    connector_name   VARCHAR(200) NOT NULL,
    system           VARCHAR(100),         -- e.g. T24, Finacle, Murex
    scope            VARCHAR(20) NOT NULL DEFAULT 'market_specific',
    subprocess_id    VARCHAR(50) REFERENCES subprocess_catalogue(subprocess_id),
    created_at       TIMESTAMP DEFAULT NOW()
);

-- ── Which markets have each connector available ────────────────────────────
CREATE TABLE IF NOT EXISTS connector_market (
    connector_id     VARCHAR(50) NOT NULL REFERENCES connector_catalogue(connector_id),
    market_code      VARCHAR(10) NOT NULL,
    status           VARCHAR(20) NOT NULL DEFAULT 'planned', -- built | planned | not_needed
    built_date       DATE,
    PRIMARY KEY (connector_id, market_code)
);

CREATE INDEX IF NOT EXISTS idx_stp_metrics_journey ON stp_metrics(journey_id);
CREATE INDEX IF NOT EXISTS idx_automation_journey ON automation_coverage(journey_id);
CREATE INDEX IF NOT EXISTS idx_fte_impact_journey ON fte_impact(journey_id, market_code);
CREATE INDEX IF NOT EXISTS idx_market_deployment_journey ON market_deployment(journey_id);
CREATE INDEX IF NOT EXISTS idx_mjp_market ON market_journey_phase(market_code);
CREATE INDEX IF NOT EXISTS idx_mjp_phase ON market_journey_phase(phase);

-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║  PROCESS MASTER DATA MODEL                                              ║
-- ║  Custodian: JOCA-3 NEXUS (Nexus Exchange & Unified Store)              ║
-- ║  Stores every as-is and to-be BPMN process with full element detail.   ║
-- ╚══════════════════════════════════════════════════════════════════════════╝

-- ── Master process record (one row per BPMN upload / version) ─────────────
--   process_type:  'as_is'  — uploaded source process
--                 'to_be'   — JOCA-2 FORGE generated output
--   version:       auto-incremented per (process_id, process_type) pair
--   parent_uuid:   to_be processes point back to the as_is they were derived from
CREATE TABLE IF NOT EXISTS bpmn_process (
    process_uuid        UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    process_id          VARCHAR(200) NOT NULL,
    process_name        VARCHAR(500),
    file_name           VARCHAR(500) NOT NULL,
    process_type        VARCHAR(10)  NOT NULL DEFAULT 'as_is'
                            CHECK (process_type IN ('as_is', 'to_be')),
    version             INTEGER      NOT NULL DEFAULT 1,
    parent_uuid         UUID         REFERENCES bpmn_process(process_uuid),
    journey_id          VARCHAR(50),           -- soft-link to journey_catalogue
    loaded_by           VARCHAR(50)  NOT NULL DEFAULT 'JOCA-3 NEXUS',
    loaded_at           TIMESTAMP    NOT NULL DEFAULT NOW(),
    -- metrics snapshot captured at load time (ARIA outputs)
    work_task_count     INTEGER,
    auto_task_count     INTEGER,
    reuse_rate_pct      INTEGER,
    auto_pct            INTEGER,
    potential_auto_pct  INTEGER,
    fte_saving_monthly  NUMERIC(8,3),
    fte_saving_annual   NUMERIC(8,2),
    build_cost_gbp      INTEGER,
    all_market_fte      NUMERIC(8,2),
    stp_lift_pct        INTEGER,
    CONSTRAINT bpmn_process_id_ver_type UNIQUE (process_id, version, process_type)
);

-- ── Every element inside a loaded process ─────────────────────────────────
--   element_type:  userTask | serviceTask | callActivity | subProcess |
--                  exclusiveGateway | parallelGateway | startEvent | endEvent | …
--   automation_action: the ARIA recommendation for this specific element
--     already_auto | automate | call_activity | keep_manual
CREATE TABLE IF NOT EXISTS bpmn_element (
    element_uuid        UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    process_uuid        UUID         NOT NULL
                            REFERENCES bpmn_process(process_uuid) ON DELETE CASCADE,
    element_id          VARCHAR(200) NOT NULL,
    element_name        VARCHAR(500),
    element_type        VARCHAR(50)  NOT NULL,
    lane                VARCHAR(200),
    -- automation state
    is_automated        BOOLEAN      NOT NULL DEFAULT FALSE,
    zeebe_job_type      VARCHAR(200),          -- zeebe:taskDefinition/@type
    called_element      VARCHAR(200),          -- zeebe:calledElement/@processId
    -- catalogue linkage (ARIA reuse analysis output)
    catalogue_sp_id     VARCHAR(50),           -- matched SP ID from subprocess_catalogue
    match_confidence    INTEGER,               -- 0–100
    automation_action   VARCHAR(30),
    -- FTE impact (from ARIA simulation)
    fte_saving_monthly  NUMERIC(6,4),
    monthly_volume      INTEGER,
    minutes_per_instance NUMERIC(6,1),
    created_at          TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- ── Sequence flows between elements ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS bpmn_flow (
    flow_uuid       UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    process_uuid    UUID         NOT NULL
                        REFERENCES bpmn_process(process_uuid) ON DELETE CASCADE,
    flow_id         VARCHAR(200) NOT NULL,
    flow_name       VARCHAR(500),
    source_id       VARCHAR(200) NOT NULL,
    target_id       VARCHAR(200) NOT NULL,
    condition_expr  TEXT
);

-- ── Indexes ───────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_bpmn_element_process  ON bpmn_element(process_uuid);
CREATE INDEX IF NOT EXISTS idx_bpmn_element_sp       ON bpmn_element(catalogue_sp_id);
CREATE INDEX IF NOT EXISTS idx_bpmn_element_type     ON bpmn_element(element_type);
CREATE INDEX IF NOT EXISTS idx_bpmn_element_action   ON bpmn_element(automation_action);
CREATE INDEX IF NOT EXISTS idx_bpmn_flow_process     ON bpmn_flow(process_uuid);
CREATE INDEX IF NOT EXISTS idx_bpmn_process_type     ON bpmn_process(process_type);
CREATE INDEX IF NOT EXISTS idx_bpmn_process_journey  ON bpmn_process(journey_id);
CREATE INDEX IF NOT EXISTS idx_bpmn_process_loaded   ON bpmn_process(loaded_at DESC);

-- ── User Analytics ────────────────────────────────────────────────────────────
-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║  SPRINT COMMITMENT MODEL                                                ║
-- ║  Custodian: JOCA-2 FORGE                                                ║
-- ║  Stores accepted sprint items from the agentic assessment pipeline.     ║
-- ║  Drives SprintRoadmap Gantt, JourneyMatrix phase, and FTE projection.  ║
-- ╚══════════════════════════════════════════════════════════════════════════╝
CREATE TABLE IF NOT EXISTS sprint_commitment (
    commitment_uuid    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    process_uuid       UUID        REFERENCES bpmn_process(process_uuid) ON DELETE SET NULL,
    journey_id         VARCHAR(200),
    journey_name       VARCHAR(500),
    process_name       VARCHAR(500),
    market             VARCHAR(10)  NOT NULL DEFAULT 'SGH',
    pod                VARCHAR(50)  NOT NULL DEFAULT 'Pod-Alpha',
    task_id            VARCHAR(200),
    task_title         VARCHAR(500),
    task_type          VARCHAR(50),
    priority           VARCHAR(5)   CHECK (priority IN ('P1','P2','P3')),
    mvp_phase          INTEGER      NOT NULL DEFAULT 1,
    sprint_start_idx   INTEGER      NOT NULL DEFAULT 0,
    sprint_end_idx     INTEGER      NOT NULL DEFAULT 3,
    fte_saving_monthly NUMERIC(8,3) NOT NULL DEFAULT 0,
    build_cost_gbp     NUMERIC(10,2),
    zeebe_job_type     VARCHAR(200),
    sp_ref             VARCHAR(50),
    status             VARCHAR(20)  NOT NULL DEFAULT 'planned'
                           CHECK (status IN ('planned','in_progress','live','deferred')),
    committed_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    committed_by       VARCHAR(100) NOT NULL DEFAULT 'JOCA-2 FORGE'
);

CREATE INDEX IF NOT EXISTS idx_sprint_journey   ON sprint_commitment(journey_id);
CREATE INDEX IF NOT EXISTS idx_sprint_market    ON sprint_commitment(market);
CREATE INDEX IF NOT EXISTS idx_sprint_status    ON sprint_commitment(status);
CREATE INDEX IF NOT EXISTS idx_sprint_priority  ON sprint_commitment(priority);
CREATE INDEX IF NOT EXISTS idx_sprint_process   ON sprint_commitment(process_uuid);

-- Sessions: one row per browser session (keyed by localStorage UUID)
CREATE TABLE IF NOT EXISTS analytics_sessions (
    session_id    VARCHAR(64)  PRIMARY KEY,
    started_at    TIMESTAMP    DEFAULT NOW(),
    last_seen_at  TIMESTAMP    DEFAULT NOW(),
    user_agent    TEXT,
    page_referrer TEXT
);

-- Events: every meaningful user interaction
-- event_type: session_start | page_view | view_switch | tab_switch
--             feature_click | bpmn_import | journey_click | session_end
CREATE TABLE IF NOT EXISTS analytics_events (
    event_id      BIGSERIAL    PRIMARY KEY,
    session_id    VARCHAR(64)  NOT NULL,
    event_type    VARCHAR(50)  NOT NULL,
    event_target  VARCHAR(150),          -- e.g. 'view/portfolio', 'tab/import', 'journey/J001'
    properties    JSONB,                 -- freeform context payload
    created_at    TIMESTAMP    DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ae_session    ON analytics_events(session_id);
CREATE INDEX IF NOT EXISTS idx_ae_type       ON analytics_events(event_type);
CREATE INDEX IF NOT EXISTS idx_ae_created    ON analytics_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_as_last_seen  ON analytics_sessions(last_seen_at DESC);
