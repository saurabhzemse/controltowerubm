-- ══════════════════════════════════════════════════════════════════════════════
-- HSBC JOC Zero-Ops Control Tower — Full 50-Journey Seed
-- Run once: docker cp db/seed-50-journeys.sql controltower-db:/tmp/ &&
--           docker exec controltower-db psql -U controltower -d controltower -f /tmp/seed-50-journeys.sql
-- Idempotent: uses ON CONFLICT DO NOTHING / DO UPDATE
-- ══════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. JOURNEY CATALOGUE (50 journeys) ─────────────────────────────────────
-- target_fte_save = monthly FTE saving target across all engaged markets combined
-- Total target: ~1,400 FTE/month by Q3 2026

INSERT INTO journey_catalogue (journey_id, journey_name, category, description, global_process, target_fte_save)
VALUES
-- ─── Customer Data Ops (Pod-Alpha J001-J010) ─────────────────────────────────
('J001','Change of Address',             'Customer Data','Customer address update across core banking, CRM and KYC systems',                     true, 28.0),
('J002','Change of Name',                'Customer Data','Legal name change with supporting document verification and downstream propagation',    true, 24.0),
('J003','Change of ID Document',         'Customer Data','Replacement / renewal of primary identity document with re-KYC',                       true, 22.0),
('J004','Contact Details Update',        'Customer Data','Update email, phone, preferred channel without full re-KYC',                           true, 18.0),
('J005','Email Address Update',          'Customer Data','Standalone email change with OTP verification and CRM sync',                           true, 14.0),
('J006','Phone Number Update',           'Customer Data','Mobile number change with dual-factor authentication and notification',                 true, 14.0),
('J007','Address Proof Upload',          'Customer Data','Upload and AI-OCR verification of proof-of-address documents',                         true, 16.0),
('J008','Account Freeze / Unfreeze',     'Customer Data','Temporary hold or reactivation by customer or operations for security reasons',        true, 20.0),
('J009','Account Closure',               'Customer Data','Full account closure including balance check, standing-order cancellation, comms',     true, 30.0),
('J010','Account Reactivation',          'Customer Data','Reinstate a lapsed account including fresh identity verification',                     true, 18.0),

-- ─── Account Services (Pod-Beta J011-J020) ───────────────────────────────────
('J011','KYC Refresh',                   'Account Services','Periodic re-KYC triggered by document expiry or risk review',                      true, 32.0),
('J012','Document Expiry Renewal',       'Account Services','Automated expiry alert, collection and re-verification pipeline',                   true, 28.0),
('J013','Beneficiary Add',               'Account Services','Add new payee with duplicate-check, name-screening and limit setting',             true, 22.0),
('J014','Beneficiary Remove',            'Account Services','Remove payee with audit trail and confirmation notification',                       true, 14.0),
('J015','Beneficiary Amendment',         'Account Services','Amend payee details with re-verification and version control',                     true, 18.0),
('J016','Standing Order Setup',          'Account Services','Create recurring payment instruction with validation against source account',       true, 20.0),
('J017','Standing Order Cancellation',   'Account Services','Cancel standing order with confirmation and audit trail',                           true, 14.0),
('J018','Standing Order Amendment',      'Account Services','Amend amount, frequency or beneficiary on existing standing order',                 true, 16.0),
('J019','Card Block / Unblock',          'Account Services','Immediate card suspension or reactivation via Pega Case Management',               true, 24.0),
('J020','Card Replacement',              'Account Services','Order replacement card including fulfilment tracking and PIN setup',                true, 26.0),

-- ─── Payments & Cards (Pod-Gamma J021-J030) ──────────────────────────────────
('J021','Card PIN Reset',                'Payments & Cards','Secure in-app or IVR PIN reset with HSM integration',                              true, 18.0),
('J022','Term Deposit Open',             'Payments & Cards','New FD opening with rate offer, funding check and confirmation',                    true, 22.0),
('J023','Term Deposit Rollover',         'Payments & Cards','Automatic or manual TD renewal at maturity with rate negotiation',                 true, 16.0),
('J024','Term Deposit Early Closure',    'Payments & Cards','Pre-maturity TD break with penalty calculation and T24 update',                    true, 20.0),
('J025','FX Transfer',                   'Payments & Cards','Foreign exchange conversion and transfer with live rate feed',                      true, 30.0),
('J026','International Wire Transfer',   'Payments & Cards','SWIFT outward wire with OFAC/sanctions check and cut-off logic',                  true, 28.0),
('J027','SWIFT Payment',                 'Payments & Cards','Correspondent banking SWIFT MT103 generation and dispatch',                        true, 26.0),
('J028','Chequebook Request',            'Payments & Cards','Order new chequebook with fulfilment tracking and activation',                     true, 14.0),
('J029','Cheque Stop Payment',           'Payments & Cards','Halt presented cheque via CBS instruction within cut-off window',                  true, 12.0),
('J030','Direct Debit Setup',            'Payments & Cards','Register new DD mandate with creditor scheme check',                               true, 16.0),

-- ─── Lending & Investments (Pod-Delta J031-J040) ─────────────────────────────
('J031','Direct Debit Cancellation',     'Lending & Investments','Cancel mandate with confirmation to creditor and audit trail',                true, 14.0),
('J032','Personal Loan Application',     'Lending & Investments','STP lending origination with credit score, affordability and T&C',           true, 34.0),
('J033','Mortgage Enquiry',              'Lending & Investments','Eligibility pre-check for home loan with DIP generation',                    true, 28.0),
('J034','Overdraft Request',             'Lending & Investments','Current account overdraft increase/setup with bureau check',                  true, 22.0),
('J035','Investment Portfolio Review',   'Lending & Investments','Periodic portfolio rebalancing report generation and adviser alert',          true, 24.0),
('J036','Trade Order Execution',         'Lending & Investments','Equity/fund trade order via connected broker API',                           true, 30.0),
('J037','Insurance Enquiry',             'Lending & Investments','Product eligibility check and quote generation for insurance products',      true, 18.0),
('J038','Safe Custody Request',          'Lending & Investments','Register or retrieve safe-custody item with chain of custody logging',       true, 16.0),
('J039','Statement Request',             'Lending & Investments','Ad-hoc or scheduled statement generation and secure delivery',               true, 12.0),
('J040','Tax Certificate Request',       'Lending & Investments','Annual tax certificate generation from interest/income records',             true, 14.0),

-- ─── Compliance & Risk (Pod-Epsilon J041-J050) ───────────────────────────────
('J041','Transaction Dispute',           'Compliance & Risk','Customer-initiated transaction dispute with chargeback workflow',                 true, 28.0),
('J042','Fraud Claim',                   'Compliance & Risk','Suspected fraud intake with case creation, card block and investigation',        true, 32.0),
('J043','PEP / Sanctions Screening',     'Compliance & Risk','Periodic or event-triggered Politically Exposed Person and sanctions review',    true, 20.0),
('J044','Restriction Management',        'Compliance & Risk','Apply and lift account restrictions with compliance approval workflow',           true, 26.0),
('J045','Power of Attorney',             'Compliance & Risk','Register third-party authority with document verification and limits',           true, 22.0),
('J046','Third Party Mandate',           'Compliance & Risk','Setup and manage third-party access mandates with audit controls',               true, 20.0),
('J047','Deceased Account Management',   'Compliance & Risk','Manage estate settlement, account freeze and asset distribution',               true, 28.0),
('J048','Dormant Account Reactivation',  'Compliance & Risk','Reactivate dormant account with fresh verification and AML review',             true, 18.0),
('J049','Complaint Registration',        'Compliance & Risk','Ingest, triage and route customer complaint with SLA tracking',                 true, 16.0),
('J050','Account Statement Dispute',     'Compliance & Risk','Dispute specific line items on account statement with resolution tracking',     true, 14.0)
ON CONFLICT (journey_id) DO UPDATE
  SET journey_name   = EXCLUDED.journey_name,
      category       = EXCLUDED.category,
      description    = EXCLUDED.description,
      global_process = EXCLUDED.global_process,
      target_fte_save = EXCLUDED.target_fte_save;

-- ── 2. MARKET JOURNEY PHASE ───────────────────────────────────────────────────
-- SGH (Singapore) — all 50 journeys, various phases
-- J001 = live (delivered Apr 2025), J002 = live (May 2025), J044 = analysis
-- J003,J011,J013,J019,J020 = build phase, J005,J025,J032,J041 = design phase
-- J004,J006,J007,J012,J014,J015 = planned for this quarter
-- Remaining = backlog / not_started

INSERT INTO market_journey_phase (journey_id, market_code, phase, pod, sprint_start, mvp1_target, mvp1_actual, realised_fte, target_fte, notes)
VALUES
-- SGH live deliveries
('J001','SGH','live',       'Pod-Alpha','2025-01-06','2025-03-31','2025-04-02', 4.2, 4.0,  'Change of Address live in SGH — 98% STP achieved'),
('J002','SGH','live',       'Pod-Alpha','2025-01-06','2025-04-30','2025-05-01', 3.7, 3.4,  'Change of Name live in SGH — Mitek OCR + T24 integrated'),
-- SGH analysis
('J044','SGH','analysis',   'Pod-Epsilon','2025-06-02',NULL,NULL,               0.0, 3.7,  'Restriction Mgmt in analysis — compliance sign-off pending'),
-- SGH in build / test
('J003','SGH','build',      'Pod-Alpha','2025-04-07','2025-07-31',NULL,         0.0, 3.1,  'Change of ID — ABBYY OCR integration in dev sprint 4'),
('J011','SGH','build',      'Pod-Beta', '2025-04-07','2025-08-29',NULL,         0.0, 4.6,  'KYC Refresh — Mitek biometric + Fircosoft AML in progress'),
('J013','SGH','build',      'Pod-Beta', '2025-04-21','2025-08-15',NULL,         0.0, 3.1,  'Beneficiary Add — duplicate-check worker + sanctions'),
('J019','SGH','build',      'Pod-Gamma','2025-04-14','2025-07-31',NULL,         0.0, 3.4,  'Card Block/Unblock — FIS Card API integrated, in QA'),
('J020','SGH','build',      'Pod-Gamma','2025-05-05','2025-08-29',NULL,         0.0, 3.7,  'Card Replacement — fulfilment API integration sprint'),
-- SGH in design
('J005','SGH','design',     'Pod-Alpha','2025-05-26',NULL,NULL,                 0.0, 2.0,  'Email Update — design complete, build sprint planning'),
('J009','SGH','design',     'Pod-Alpha','2025-05-26',NULL,NULL,                 0.0, 4.3,  'Account Closure — BPMN to-be design in progress'),
('J025','SGH','design',     'Pod-Gamma','2025-06-02',NULL,NULL,                 0.0, 4.3,  'FX Transfer — live rate API design with dealing desk'),
('J032','SGH','design',     'Pod-Delta','2025-06-09',NULL,NULL,                 0.0, 4.9,  'Personal Loan — STP scorecard design with risk team'),
('J041','SGH','design',     'Pod-Epsilon','2025-06-02',NULL,NULL,               0.0, 4.0,  'Transaction Dispute — Pega chargeback flow design'),
('J042','SGH','design',     'Pod-Epsilon','2025-06-09',NULL,NULL,               0.0, 4.6,  'Fraud Claim — case management design with fraud ops'),
-- SGH planned (this half)
('J004','SGH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.6,  NULL),
('J006','SGH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.0,  NULL),
('J007','SGH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.3,  NULL),
('J008','SGH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.9,  NULL),
('J010','SGH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.6,  NULL),
('J012','SGH','planned',    'Pod-Beta', NULL,NULL,NULL,  0.0, 4.0,  NULL),
('J014','SGH','planned',    'Pod-Beta', NULL,NULL,NULL,  0.0, 2.0,  NULL),
('J015','SGH','planned',    'Pod-Beta', NULL,NULL,NULL,  0.0, 2.6,  NULL),
('J016','SGH','planned',    'Pod-Beta', NULL,NULL,NULL,  0.0, 2.9,  NULL),
('J017','SGH','planned',    'Pod-Beta', NULL,NULL,NULL,  0.0, 2.0,  NULL),
('J018','SGH','planned',    'Pod-Beta', NULL,NULL,NULL,  0.0, 2.3,  NULL),
('J021','SGH','planned',    'Pod-Gamma',NULL,NULL,NULL,  0.0, 2.6,  NULL),
('J022','SGH','planned',    'Pod-Gamma',NULL,NULL,NULL,  0.0, 3.1,  NULL),
('J023','SGH','planned',    'Pod-Gamma',NULL,NULL,NULL,  0.0, 2.3,  NULL),
('J024','SGH','planned',    'Pod-Gamma',NULL,NULL,NULL,  0.0, 2.9,  NULL),
('J026','SGH','planned',    'Pod-Gamma',NULL,NULL,NULL,  0.0, 4.0,  NULL),
('J027','SGH','planned',    'Pod-Gamma',NULL,NULL,NULL,  0.0, 3.7,  NULL),
('J028','SGH','planned',    'Pod-Gamma',NULL,NULL,NULL,  0.0, 2.0,  NULL),
('J029','SGH','planned',    'Pod-Gamma',NULL,NULL,NULL,  0.0, 1.7,  NULL),
('J030','SGH','planned',    'Pod-Gamma',NULL,NULL,NULL,  0.0, 2.3,  NULL),
('J031','SGH','planned',    'Pod-Delta',NULL,NULL,NULL,  0.0, 2.0,  NULL),
('J033','SGH','planned',    'Pod-Delta',NULL,NULL,NULL,  0.0, 4.0,  NULL),
('J034','SGH','planned',    'Pod-Delta',NULL,NULL,NULL,  0.0, 3.1,  NULL),
('J035','SGH','planned',    'Pod-Delta',NULL,NULL,NULL,  0.0, 3.4,  NULL),
('J036','SGH','planned',    'Pod-Delta',NULL,NULL,NULL,  0.0, 4.3,  NULL),
('J037','SGH','planned',    'Pod-Delta',NULL,NULL,NULL,  0.0, 2.6,  NULL),
('J038','SGH','planned',    'Pod-Delta',NULL,NULL,NULL,  0.0, 2.3,  NULL),
('J039','SGH','planned',    'Pod-Delta',NULL,NULL,NULL,  0.0, 1.7,  NULL),
('J040','SGH','planned',    'Pod-Delta',NULL,NULL,NULL,  0.0, 2.0,  NULL),
('J043','SGH','planned',    'Pod-Epsilon',NULL,NULL,NULL,0.0, 2.9,  NULL),
('J045','SGH','planned',    'Pod-Epsilon',NULL,NULL,NULL,0.0, 3.1,  NULL),
('J046','SGH','planned',    'Pod-Epsilon',NULL,NULL,NULL,0.0, 2.9,  NULL),
('J047','SGH','planned',    'Pod-Epsilon',NULL,NULL,NULL,0.0, 4.0,  NULL),
('J048','SGH','planned',    'Pod-Epsilon',NULL,NULL,NULL,0.0, 2.6,  NULL),
('J049','SGH','planned',    'Pod-Epsilon',NULL,NULL,NULL,0.0, 2.3,  NULL),
('J050','SGH','planned',    'Pod-Epsilon',NULL,NULL,NULL,0.0, 2.0,  NULL),

-- ─── HK — 13 journeys: J001-J010 (all 10) + J041, J042, J044 ────────────────
-- J001,J002: scaling SG-live journeys → active planning
-- J003-J010: planned
-- J041,J042,J044: compliance-required → planning
('J001','HK','planned',     'Pod-Alpha','2025-07-07',NULL,NULL,  0.0, 3.7,  'SGH-live → scaling to HK, tech reuse 85%'),
('J002','HK','planned',     'Pod-Alpha','2025-07-07',NULL,NULL,  0.0, 3.1,  'SGH-live → scaling to HK, tech reuse 80%'),
('J003','HK','planned',     'Pod-Alpha',NULL,NULL,NULL,           0.0, 2.9,  'Awaiting SGH J003 build completion'),
('J004','HK','planned',     'Pod-Alpha',NULL,NULL,NULL,           0.0, 2.3,  NULL),
('J005','HK','planned',     'Pod-Alpha',NULL,NULL,NULL,           0.0, 1.7,  NULL),
('J006','HK','planned',     'Pod-Alpha',NULL,NULL,NULL,           0.0, 1.7,  NULL),
('J007','HK','planned',     'Pod-Alpha',NULL,NULL,NULL,           0.0, 2.0,  NULL),
('J008','HK','planned',     'Pod-Alpha',NULL,NULL,NULL,           0.0, 2.6,  NULL),
('J009','HK','planned',     'Pod-Alpha',NULL,NULL,NULL,           0.0, 4.0,  NULL),
('J010','HK','planned',     'Pod-Alpha',NULL,NULL,NULL,           0.0, 2.3,  NULL),
('J041','HK','planned',     'Pod-Epsilon',NULL,NULL,NULL,         0.0, 3.7,  'MAS & HKMA aligned — same core flow'),
('J042','HK','planned',     'Pod-Epsilon',NULL,NULL,NULL,         0.0, 4.3,  'Fraud controls to be adapted for HKMA'),
('J044','HK','planned',     'Pod-Epsilon',NULL,NULL,NULL,         0.0, 3.4,  'Restriction mgmt — compliance config per HKMA'),

-- ─── MYH (Malaysia) — J001-J005 scaling from SGH ─────────────────────────────
('J001','MYH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 3.4, 'SGH reuse, BNM config changes required'),
('J002','MYH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.9, NULL),
('J003','MYH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.6, NULL),
('J004','MYH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.0, NULL),
('J005','MYH','planned',    'Pod-Alpha',NULL,NULL,NULL,  0.0, 1.4, NULL),

-- ─── UK — J001-J003 ───────────────────────────────────────────────────────────
('J001','UK','planned',     'Pod-Alpha',NULL,NULL,NULL,  0.0, 3.1, 'FCA notification required for go-live'),
('J002','UK','planned',     'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.6, NULL),
('J003','UK','planned',     'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.3, NULL),

-- ─── HASE (Hang Seng) — J001-J002 ────────────────────────────────────────────
('J001','HASE','planned',   'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.6, 'HASE CBS different — T24 config variant'),
('J002','HASE','planned',   'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.3, NULL),

-- ─── MX (Mexico) — J001 ──────────────────────────────────────────────────────
('J001','MX','not_started', 'Pod-Alpha',NULL,NULL,NULL,  0.0, 2.0, 'CNBV regulatory review Q4 2025'),

-- ─── FD (First Direct) — J001 ────────────────────────────────────────────────
('J001','FD','not_started', 'Pod-Alpha',NULL,NULL,NULL,  0.0, 1.7, 'Awaiting FD tech stack alignment')
ON CONFLICT (journey_id, market_code) DO UPDATE
  SET phase        = EXCLUDED.phase,
      pod          = EXCLUDED.pod,
      sprint_start = EXCLUDED.sprint_start,
      mvp1_target  = EXCLUDED.mvp1_target,
      mvp1_actual  = EXCLUDED.mvp1_actual,
      realised_fte = EXCLUDED.realised_fte,
      target_fte   = EXCLUDED.target_fte,
      notes        = EXCLUDED.notes,
      updated_at   = now();

-- ── 3. UPDATE EXISTING BPMN_PROCESS RECORDS WITH JOURNEY_ID ─────────────────
-- Match on process_id prefix pattern → journey_id
UPDATE bpmn_process SET journey_id='J001', market_code='SGH'  WHERE process_id LIKE 'J001%' AND journey_id IS NULL;
UPDATE bpmn_process SET journey_id='J002', market_code='SGH'  WHERE process_id LIKE 'J002%' AND journey_id IS NULL;
UPDATE bpmn_process SET journey_id='J003', market_code='SGH'  WHERE process_id LIKE 'J003%' AND journey_id IS NULL;
UPDATE bpmn_process SET journey_id='J005', market_code='SGH'  WHERE process_id LIKE 'J005%' AND journey_id IS NULL;
UPDATE bpmn_process SET journey_id='J009', market_code='SGH'  WHERE process_id LIKE 'J009%' AND journey_id IS NULL;
UPDATE bpmn_process SET journey_id='J019', market_code='SGH'  WHERE process_id LIKE 'J019%' AND journey_id IS NULL;
UPDATE bpmn_process SET journey_id='J027', market_code='SGH'  WHERE process_id LIKE 'J027%' AND journey_id IS NULL;
UPDATE bpmn_process SET journey_id='J031', market_code='SGH'  WHERE process_id LIKE 'J031%' AND journey_id IS NULL;
UPDATE bpmn_process SET journey_id='J035', market_code='SGH'  WHERE process_id LIKE 'J035%' AND journey_id IS NULL;
UPDATE bpmn_process SET journey_id='J041', market_code='SGH'  WHERE process_id LIKE 'J041%' AND journey_id IS NULL;
-- Generic J001/J002 records (uppercase short ID)
UPDATE bpmn_process SET journey_id='J001', market_code='SGH'  WHERE process_id IN ('J001','J002') AND journey_id IS NULL;

-- ── 4. SPRINT COMMITMENTS — J001 SGH (Change of Address) ────────────────────
-- 8 automation tasks committed across 2 MVPs
INSERT INTO sprint_commitment
  (journey_id, journey_name, process_name, market, pod,
   task_id, task_title, task_type, priority, mvp_phase,
   sprint_start_idx, sprint_end_idx,
   fte_saving_monthly, build_cost_gbp, zeebe_job_type, sp_ref, status, committed_by)
VALUES
('J001','Change of Address','Change of Address — As-Is','SGH','Pod-Alpha',
 'T_OCR_AddressDoc','OCR Document Verification',     'automate','P1',1, 0,2, 1.2,8500,  'document-ocr-worker',    'SP003','live','JOCA-2 FORGE'),
('J001','Change of Address','Change of Address — As-Is','SGH','Pod-Alpha',
 'T_AML_Screen',    'AML Sanctions Screening',       'automate','P1',1, 0,2, 0.8,6200,  'aml-screening-worker',   'SP004','live','JOCA-2 FORGE'),
('J001','Change of Address','Change of Address — As-Is','SGH','Pod-Alpha',
 'T_CBS_Update',    'T24 Customer Record Update',    'automate','P1',1, 0,2, 0.9,7800,  't24-customer-update',    'SP006','live','JOCA-2 FORGE'),
('J001','Change of Address','Change of Address — As-Is','SGH','Pod-Alpha',
 'T_Notify',        'SMS/Email Notification Dispatch','automate','P2',1, 1,3, 0.5,4200,  'notification-dispatch',  'SP009','live','JOCA-2 FORGE'),
('J001','Change of Address','Change of Address — As-Is','SGH','Pod-Alpha',
 'T_Audit',         'Audit Trail Write',             'automate','P2',1, 1,3, 0.4,3100,  'audit-trail-writer',     'SP010','live','JOCA-2 FORGE'),
('J001','Change of Address','Change of Address — As-Is','SGH','Pod-Alpha',
 'SP_DupCheck',     'Duplicate Record Check',        'call_activity','P1',2, 3,5, 0.4,3800,'duplicate-check-worker','SP011','planned','JOCA-2 FORGE'),
('J001','Change of Address','Change of Address — As-Is','SGH','Pod-Alpha',
 'SP_PostalVerify', 'Postal Address Validation API', 'call_activity','P1',2, 3,5, 0.6,5200,'address-validation-worker','SP012','planned','JOCA-2 FORGE'),
('J001','Change of Address','Change of Address — As-Is','SGH','Pod-Alpha',
 'SP_RegulatoryFlag','Regulatory Change Flag Check', 'automate','P3',2, 4,6, 0.4,2800,  'regulatory-check-worker','SP013','planned','JOCA-2 FORGE'),

-- ── 5. SPRINT COMMITMENTS — J002 SGH (Change of Name) ───────────────────────
('J002','Change of Name','Change of Name — As-Is','SGH','Pod-Alpha',
 'T_Mitek_ID',      'Mitek Identity Document Verify','automate','P1',1, 0,2, 1.1,9200,  'mitek-id-verify-worker', 'SP001','live','JOCA-2 FORGE'),
('J002','Change of Name','Change of Name — As-Is','SGH','Pod-Alpha',
 'T_LegalName',     'Legal Name AI-OCR Extraction',  'automate','P1',1, 0,2, 0.8,6800,  'document-ocr-worker',    'SP003','live','JOCA-2 FORGE'),
('J002','Change of Name','Change of Name — As-Is','SGH','Pod-Alpha',
 'T_AML_Name',      'Name-Match AML Screening',      'automate','P1',1, 0,2, 0.7,5900,  'aml-screening-worker',   'SP004','live','JOCA-2 FORGE'),
('J002','Change of Name','Change of Name — As-Is','SGH','Pod-Alpha',
 'T_CBS_Name',      'T24 Name Field Update',         'automate','P1',1, 0,2, 0.8,7200,  't24-customer-update',    'SP006','live','JOCA-2 FORGE'),
('J002','Change of Name','Change of Name — As-Is','SGH','Pod-Alpha',
 'T_CRM_Sync',      'Salesforce CRM Name Sync',      'automate','P2',1, 1,3, 0.5,4800,  'salesforce-sync-worker', 'SP007','live','JOCA-2 FORGE'),
('J002','Change of Name','Change of Name — As-Is','SGH','Pod-Alpha',
 'T_Notify_Name',   'Confirma Name Change Notification','automate','P2',1,1,3, 0.4,3200,'notification-dispatch',  'SP009','live','JOCA-2 FORGE'),
('J002','Change of Name','Change of Name — As-Is','SGH','Pod-Alpha',
 'SP_Gazette',      'Gazette / Court Order Fetch',   'call_activity','P2',2, 3,5, 0.5,4500,'gazette-fetch-worker', NULL,  'planned','JOCA-2 FORGE'),
('J002','Change of Name','Change of Name — As-Is','SGH','Pod-Alpha',
 'SP_MarketingSupp','Marketing Suppression Update',  'automate','P3',2, 4,6, 0.3,2600,  'marketing-supp-worker',  NULL,  'planned','JOCA-2 FORGE'),

-- ── 6. SPRINT COMMITMENTS — J044 SGH (Restriction Management — Analysis) ────
('J044','Restriction Management','Restriction Management — As-Is','SGH','Pod-Epsilon',
 'T_Analysis_1',    'Process Discovery Workshop',    'automate','P1',1, 0,1, 0.0,2000,  NULL, NULL,'planned','JOCA-2 FORGE'),
('J044','Restriction Management','Restriction Management — As-Is','SGH','Pod-Epsilon',
 'T_Analysis_2',    'BPMN As-Is Mapping',            'automate','P1',1, 0,1, 0.0,1500,  NULL, NULL,'planned','JOCA-2 FORGE'),
('J044','Restriction Management','Restriction Management — As-Is','SGH','Pod-Epsilon',
 'T_Analysis_3',    'Compliance Review & Sign-Off',  'automate','P1',1, 1,2, 0.0,1000,  NULL, NULL,'planned','JOCA-2 FORGE'),

-- ── 7. SPRINT COMMITMENTS — J003 SGH (Change of ID — In Build) ──────────────
('J003','Change of ID Document','Change of ID Document — As-Is','SGH','Pod-Alpha',
 'T_ABBYY_OCR',     'ABBYY FlexiCapture ID Extraction','automate','P1',1, 0,2, 1.0,10500,'abbyy-ocr-worker',      'SP002','planned','JOCA-2 FORGE'),
('J003','Change of ID Document','Change of ID Document — As-Is','SGH','Pod-Alpha',
 'T_Biometric',     'Biometric Liveness Check',      'automate','P1',1, 0,2, 0.7,7200,'biometric-check-worker', 'SP001','planned','JOCA-2 FORGE'),
('J003','Change of ID Document','Change of ID Document — As-Is','SGH','Pod-Alpha',
 'T_AML_ID',        'AML Re-screening on ID Change', 'automate','P1',1, 1,3, 0.6,5400,'aml-screening-worker',   'SP004','planned','JOCA-2 FORGE'),
('J003','Change of ID Document','Change of ID Document — As-Is','SGH','Pod-Alpha',
 'T_CBS_ID',        'T24 ID Document Field Update',  'automate','P2',1, 1,3, 0.6,6100,'t24-customer-update',    'SP006','planned','JOCA-2 FORGE'),

-- ── 8. SPRINT COMMITMENTS — J011 SGH (KYC Refresh — In Build) ───────────────
('J011','KYC Refresh','KYC Refresh — As-Is','SGH','Pod-Beta',
 'T_KYC_Trigger',   'Expiry Alert Trigger (Scheduler)','automate','P1',1,0,2,  0.8,4800,'kyc-trigger-worker',     'SP005','planned','JOCA-2 FORGE'),
('J011','KYC Refresh','KYC Refresh — As-Is','SGH','Pod-Beta',
 'T_Doc_Collect',   'Document Collection Portal',    'automate','P1',1, 0,2, 0.6,6200,'doc-collection-worker',  'SP003','planned','JOCA-2 FORGE'),
('J011','KYC Refresh','KYC Refresh — As-Is','SGH','Pod-Beta',
 'T_Firco_AML',     'Fircosoft AML Re-screening',    'automate','P1',1, 1,3, 1.2,8900,'aml-screening-worker',   'SP004','planned','JOCA-2 FORGE'),
('J011','KYC Refresh','KYC Refresh — As-Is','SGH','Pod-Beta',
 'T_Risk_Score',    'Risk Score Refresh in Pega',    'automate','P2',1, 1,3, 0.8,7400,'pega-risk-score-worker', 'SP005','planned','JOCA-2 FORGE'),
('J011','KYC Refresh','KYC Refresh — As-Is','SGH','Pod-Beta',
 'T_CBS_KYC',       'T24 KYC Status Flag Update',   'automate','P2',1, 2,4, 0.7,5600,'t24-kyc-update',         'SP006','planned','JOCA-2 FORGE')
ON CONFLICT DO NOTHING;

-- ── 9. POD SCORECARD — current sprint scores for live/active journeys ────────
-- Columns: journey_id, period, score, notes
INSERT INTO pod_scorecard (journey_id, period, score, notes)
SELECT journey_id, period, score, notes
FROM (VALUES
  ('J001','2025-06-01'::date, 94.0, 'Pod-Alpha Sprint 12 — COA live, 94% STP'),
  ('J002','2025-06-01'::date, 91.0, 'Pod-Alpha Sprint 12 — CON live, 91% STP'),
  ('J003','2025-06-01'::date, 62.0, 'Pod-Alpha Sprint 12 — Change ID in build'),
  ('J011','2025-06-01'::date, 58.0, 'Pod-Beta Sprint 12 — KYC Refresh in build'),
  ('J013','2025-06-01'::date, 54.0, 'Pod-Beta Sprint 12 — Beneficiary Add in build'),
  ('J019','2025-06-01'::date, 66.0, 'Pod-Gamma Sprint 12 — Card Block in QA'),
  ('J041','2025-06-01'::date, 42.0, 'Pod-Epsilon Sprint 12 — Txn Dispute in design'),
  ('J044','2025-06-01'::date, 28.0, 'Pod-Epsilon Sprint 12 — Restriction Mgmt analysis')
) AS v(journey_id, period, score, notes)
WHERE NOT EXISTS (
  SELECT 1 FROM pod_scorecard p WHERE p.journey_id = v.journey_id AND p.period = v.period
);

-- ── 10. FTE IMPACT ROWS — realised savings for live journeys ─────────────────
-- Columns: journey_id, market_code, validation_month, baseline_fte, realised_fte, notes
INSERT INTO fte_impact (journey_id, market_code, validation_month, baseline_fte, realised_fte, notes)
VALUES
('J001','SGH','2025-04-01', 4.0, 3.8, 'First month live — ramp-up period'),
('J001','SGH','2025-05-01', 4.0, 4.2, 'Full throughput reached'),
('J001','SGH','2025-06-01', 4.0, 4.2, NULL),
('J002','SGH','2025-05-01', 3.4, 3.2, 'First month live'),
('J002','SGH','2025-06-01', 3.4, 3.7, 'Volume uptick in June')
ON CONFLICT DO NOTHING;

-- ── 11. AUTOMATION COVERAGE — update for SGH live journeys ───────────────────
-- Columns: journey_id, market, automated, total
INSERT INTO automation_coverage (journey_id, market, automated, total, updated_at)
VALUES
('J001','SGH', 5, 6, now()),
('J002','SGH', 6, 7, now()),
('J003','SGH', 2, 7, now()),
('J011','SGH', 3, 9, now()),
('J013','SGH', 2, 6, now()),
('J019','SGH', 4, 5, now()),
('J041','SGH', 0, 8, now()),
('J044','SGH', 0, 7, now())
ON CONFLICT (journey_id, market) DO UPDATE
  SET automated  = EXCLUDED.automated,
      total      = EXCLUDED.total,
      updated_at = now();

COMMIT;

-- ── Verify ────────────────────────────────────────────────────────────────────
SELECT 'journey_catalogue' AS tbl, COUNT(*) AS rows FROM journey_catalogue
UNION ALL
SELECT 'market_journey_phase',         COUNT(*) FROM market_journey_phase
UNION ALL
SELECT 'sprint_commitment',            COUNT(*) FROM sprint_commitment
UNION ALL
SELECT 'pod_scorecard',                COUNT(*) FROM pod_scorecard
UNION ALL
SELECT 'fte_impact',                   COUNT(*) FROM fte_impact
UNION ALL
SELECT 'automation_coverage',          COUNT(*) FROM automation_coverage;
