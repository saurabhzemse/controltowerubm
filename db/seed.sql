-- ─────────────────────────────────────────────────────────────────────────────
-- Zero-Ops Control Tower – Reference Seed Data
-- 50 journeys · 7 markets (SGH, MYH, UK, HK, HASE, MX, FD)
-- ─────────────────────────────────────────────────────────────────────────────

-- ── Journey Catalogue ────────────────────────────────────────────────────────
INSERT INTO journey_catalogue (journey_id, journey_name, category, description, global_process, target_fte_save) VALUES
-- Customer Data Management
('J001','Change of Address',          'Customer Data','Update customer residential/mailing address across all systems',true,  48.0),
('J002','Change of Name',             'Customer Data','Legal name change with document verification',                  true,  36.0),
('J003','Change of ID Document',      'Customer Data','Passport/NRIC/Driving licence update',                         true,  28.0),
('J004','Next of Kin Update',         'Customer Data','Add or amend next-of-kin details',                             true,  12.0),
('J005','Contact Details Update',     'Customer Data','Email, phone, preferred language',                             true,  18.0),
('J006','Deceased Customer',          'Customer Data','Notification, estate freeze and handover',                     true,  22.0),
('J007','Power of Attorney',          'Customer Data','Register, amend or revoke POA',                                true,  16.0),
('J008','Customer Profile Review',    'Customer Data','Annual CDD/KYC profile refresh',                               true,  30.0),
-- Account Management
('J009','Account Closure',            'Account Mgmt','Full account closure and fund transfer',                        true,  44.0),
('J010','Account Restrictions',       'Account Mgmt','Apply/lift debit/credit restrictions',                          true,  20.0),
('J011','Account Dormancy',           'Account Mgmt','Dormancy flag, reactivation process',                           true,  14.0),
('J012','Account Reactivation',       'Account Mgmt','Reactivate dormant account with fresh KYC check',               true,  16.0),
('J013','Account Statement Request',  'Account Mgmt','Ad-hoc or recurring statement dispatch',                        true,   8.0),
('J014','Overdraft Application',      'Account Mgmt','OD limit application and credit decision routing',              true,  26.0),
('J015','Credit Limit Review',        'Account Mgmt','Increase/decrease credit limit with scoring',                   true,  24.0),
('J016','Account Linking',            'Account Mgmt','Link multiple accounts for sweep/offset',                       true,  10.0),
('J017','Joint Account Management',   'Account Mgmt','Add/remove joint account holder',                               true,  18.0),
('J018','Account Transfer (In)',      'Account Mgmt','Transfer from other bank – account porting',                    true,  20.0),
-- Product Management
('J019','Term Deposit Open',          'Product Mgmt','New TD placement with rate lock',                                true,  32.0),
('J020','Term Deposit Renewal',       'Product Mgmt','Auto or manual TD renewal at maturity',                         true,  20.0),
('J021','Term Deposit Early Break',   'Product Mgmt','Early closure with penalty calc',                                true,  16.0),
('J022','TD Partial Withdrawal',      'Product Mgmt','Partial redemption from TD',                                    true,  12.0),
('J023','Fixed Deposit Amendment',    'Product Mgmt','Instruction changes mid-term',                                   true,  10.0),
('J024','Mortgage Statement',         'Product Mgmt','Issue/re-issue mortgage statement',                              true,   8.0),
('J025','Insurance Endorsement',      'Product Mgmt','Policy update or beneficiary change',                            true,  14.0),
('J026','Savings Goal Setup',         'Product Mgmt','Digital savings plan configuration',                             true,   6.0),
-- Payments & Collections
('J027','Standing Order Setup',       'Payments','Create recurring payment instruction',                               true,  22.0),
('J028','Standing Order Amendment',   'Payments','Modify or cancel standing order',                                    true,  14.0),
('J029','Direct Debit Setup',         'Payments','Authorise new direct debit mandate',                                 true,  18.0),
('J030','Direct Debit Amendment',     'Payments','Change mandate instructions',                                        true,  12.0),
('J031','Beneficiary Add',            'Payments','Add new payee with verification',                                    true,  20.0),
('J032','Beneficiary Amendment',      'Payments','Update existing payee details',                                      true,  10.0),
('J033','Payment Dispute',            'Payments','Investigate and resolve disputed transaction',                       true,  38.0),
('J034','FX Transaction',             'Payments','Manual FX deal capture and settlement',                              true,  30.0),
-- Card Services
('J035','Card Block / Unblock',       'Card Services','Immediate card block and unblock',                              true,  16.0),
('J036','Card PIN Reset',             'Card Services','PIN reset via secure channel',                                  true,  12.0),
('J037','Card Replacement',           'Card Services','Lost/stolen/damaged card replacement',                          true,  20.0),
('J038','Card Limit Update',          'Card Services','Daily spend/ATM limit change',                                  true,  10.0),
('J039','Contactless Enable/Disable', 'Card Services','Toggle contactless on debit/credit card',                       true,   6.0),
('J040','Add to Digital Wallet',      'Card Services','Apple Pay / Google Pay provisioning',                           true,   8.0),
-- KYC & Compliance
('J041','KYC Refresh',                'KYC & Compliance','Periodic KYC update with document capture',                 true,  40.0),
('J042','AML Alert Review',           'KYC & Compliance','Case review and disposition for AML hits',                  true,  50.0),
('J043','PEP/Sanction Review',        'KYC & Compliance','PEP screening result review and escalation',                true,  24.0),
('J044','Document Verification',      'KYC & Compliance','Reusable sub-process: doc compare + probability score',     true,  60.0),
('J045','Adverse Media Review',       'KYC & Compliance','Automated news screening disposition',                       true,  18.0),
-- Business / SME
('J046','Business Address Update',    'Business/SME','Company registered address change',                              true,  14.0),
('J047','Authorised Signatory Change','Business/SME','Add/remove authorised signatories',                              true,  22.0),
('J048','Business Account Closure',  'Business/SME','Corporate account closure workflow',                              true,  18.0),
('J049','Business Overdraft',         'Business/SME','SME overdraft facility application',                             true,  20.0),
('J050','Company Document Update',    'Business/SME','Certificate of incorporation or M&A update',                    true,  12.0)
ON CONFLICT (journey_id) DO NOTHING;

-- ── Market × Journey Phase Matrix ─────────────────────────────────────────────
-- Markets: SGH (Singapore), MYH (Malaysia), UK, HK (Hong Kong), HASE, MX (Mexico), FD (France/Depot)
-- Phases:  not_started | analysis | mvp1_progress | mvp1_live | mvp2_live | mvp3_live | scaling | scaled

INSERT INTO market_journey_phase (journey_id, market_code, phase, pod, sprint_start, mvp1_target, mvp1_actual, mvp2_target, realised_fte, target_fte) VALUES
-- ── SGH (origin market – most advanced) ──────────────────────────────────────
('J001','SGH','mvp2_live',   'Pod-Alpha','2025-10-01','2025-11-15','2025-11-12','2026-02-01', 8.5, 8.0),
('J002','SGH','mvp1_live',   'Pod-Alpha','2025-11-01','2025-12-15','2025-12-18','2026-03-01', 4.2, 6.0),
('J003','SGH','mvp1_progress','Pod-Alpha','2026-01-05','2026-02-28', NULL,       '2026-04-15', 0.0, 4.0),
('J004','SGH','analysis',    'Pod-Beta', '2026-02-01','2026-03-28', NULL,       NULL,          0.0, 2.0),
('J005','SGH','mvp1_live',   'Pod-Beta', '2025-12-01','2026-01-15','2026-01-14','2026-03-15', 2.8, 3.0),
('J006','SGH','analysis',    'Pod-Beta', '2026-02-15','2026-04-01', NULL,       NULL,          0.0, 4.0),
('J007','SGH','mvp1_progress','Pod-Gamma','2026-01-19','2026-03-01', NULL,       '2026-05-01', 0.0, 3.0),
('J008','SGH','analysis',    'Pod-Gamma','2026-02-01','2026-04-15', NULL,       NULL,          0.0, 5.0),
('J009','SGH','mvp1_live',   'Pod-Beta', '2025-11-15','2026-01-01','2025-12-30','2026-03-01', 5.5, 7.0),
('J010','SGH','mvp1_progress','Pod-Alpha','2026-01-19','2026-03-01', NULL,       '2026-05-01', 0.0, 3.5),
('J011','SGH','analysis',    'Pod-Beta', '2026-02-01','2026-04-01', NULL,       NULL,          0.0, 2.0),
('J019','SGH','mvp1_live',   'Pod-Gamma','2025-12-01','2026-01-15','2026-01-22','2026-04-01', 3.8, 5.0),
('J027','SGH','mvp1_live',   'Pod-Delta','2025-12-15','2026-02-01','2026-02-03','2026-04-15', 2.5, 3.5),
('J031','SGH','mvp1_progress','Pod-Delta','2026-01-19','2026-03-15', NULL,       '2026-05-15', 0.0, 3.0),
('J033','SGH','analysis',    'Pod-Delta','2026-02-01','2026-04-15', NULL,       NULL,          0.0, 6.0),
('J035','SGH','mvp1_live',   'Pod-Alpha','2025-11-01','2026-01-01','2025-12-28','2026-03-01', 2.2, 2.5),
('J041','SGH','mvp1_progress','Pod-Gamma','2026-01-05','2026-03-01', NULL,       '2026-05-15', 0.0, 6.0),
('J044','SGH','mvp1_live',   'Pod-Gamma','2025-10-15','2025-12-01','2025-11-28','2026-02-15', 9.2,10.0),
-- ── HK (13 journeys in analysis) ─────────────────────────────────────────────
('J001','HK', 'scaling',     'Pod-Scale','2026-02-15','2026-03-15', NULL,       '2026-05-01', 0.0, 7.0),
('J002','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-04-01', NULL,       NULL,          0.0, 5.0),
('J003','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-04-15', NULL,       NULL,          0.0, 3.5),
('J005','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-04-01', NULL,       NULL,          0.0, 2.5),
('J007','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-05-01', NULL,       NULL,          0.0, 2.0),
('J009','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-04-15', NULL,       NULL,          0.0, 6.0),
('J010','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-05-01', NULL,       NULL,          0.0, 2.5),
('J019','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-05-01', NULL,       NULL,          0.0, 4.5),
('J027','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-05-15', NULL,       NULL,          0.0, 3.0),
('J033','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-06-01', NULL,       NULL,          0.0, 5.5),
('J035','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-04-01', NULL,       NULL,          0.0, 2.0),
('J041','HK', 'analysis',    'Pod-HK',   '2026-01-20','2026-06-01', NULL,       NULL,          0.0, 5.0),
('J044','HK', 'scaling',     'Pod-Scale','2026-02-15','2026-03-15', NULL,       '2026-05-01', 0.0, 8.0),
-- ── MYH ──────────────────────────────────────────────────────────────────────
('J001','MYH','mvp1_progress','Pod-Scale','2026-02-01','2026-03-01', NULL,       '2026-05-01', 0.0, 6.0),
('J002','MYH','analysis',    'Pod-Scale','2026-02-15','2026-04-01', NULL,       NULL,          0.0, 4.5),
('J005','MYH','mvp1_live',   'Pod-MYH',  '2025-12-01','2026-01-15','2026-01-20','2026-03-15', 2.0, 2.5),
('J009','MYH','analysis',    'Pod-Scale','2026-02-15','2026-04-15', NULL,       NULL,          0.0, 5.0),
('J019','MYH','analysis',    'Pod-MYH',  '2026-02-01','2026-05-01', NULL,       NULL,          0.0, 4.0),
('J035','MYH','mvp1_progress','Pod-MYH', '2026-01-19','2026-03-15', NULL,       '2026-05-15', 0.0, 2.0),
('J044','MYH','scaling',     'Pod-Scale','2026-02-15','2026-03-15', NULL,       '2026-05-01', 0.0, 7.5),
-- ── UK ───────────────────────────────────────────────────────────────────────
('J001','UK', 'analysis',    'Pod-UK',   '2026-02-01','2026-04-01', NULL,       NULL,          0.0, 8.0),
('J002','UK', 'not_started', NULL,        NULL,        '2026-06-01', NULL,       NULL,          0.0, 6.0),
('J005','UK', 'analysis',    'Pod-UK',   '2026-02-01','2026-04-15', NULL,       NULL,          0.0, 3.0),
('J009','UK', 'not_started', NULL,        NULL,        '2026-06-15', NULL,       NULL,          0.0, 7.0),
('J033','UK', 'not_started', NULL,        NULL,        '2026-07-01', NULL,       NULL,          0.0, 8.0),
('J044','UK', 'analysis',    'Pod-UK',   '2026-02-15','2026-05-01', NULL,       NULL,          0.0, 9.0),
-- ── HASE ─────────────────────────────────────────────────────────────────────
('J001','HASE','analysis',   'Pod-HASE', '2026-02-15','2026-04-15', NULL,       NULL,          0.0, 6.5),
('J005','HASE','not_started',NULL,        NULL,        '2026-06-01', NULL,       NULL,          0.0, 2.5),
('J009','HASE','not_started',NULL,        NULL,        '2026-07-01', NULL,       NULL,          0.0, 5.0),
('J044','HASE','analysis',   'Pod-HASE', '2026-02-15','2026-05-15', NULL,       NULL,          0.0, 7.0),
-- ── MX ───────────────────────────────────────────────────────────────────────
('J001','MX', 'not_started', NULL,        NULL,        '2026-07-01', NULL,       NULL,          0.0, 5.0),
('J005','MX', 'not_started', NULL,        NULL,        '2026-07-15', NULL,       NULL,          0.0, 2.0),
('J044','MX', 'not_started', NULL,        NULL,        '2026-08-01', NULL,       NULL,          0.0, 5.5),
-- ── FD ───────────────────────────────────────────────────────────────────────
('J001','FD', 'not_started', NULL,        NULL,        '2026-07-15', NULL,       NULL,          0.0, 4.0),
('J005','FD', 'not_started', NULL,        NULL,        '2026-08-01', NULL,       NULL,          0.0, 1.5),
('J044','FD', 'not_started', NULL,        NULL,        '2026-08-15', NULL,       NULL,          0.0, 4.5)
ON CONFLICT (journey_id, market_code) DO NOTHING;

-- ── Sub-process Catalogue ────────────────────────────────────────────────────
INSERT INTO subprocess_catalogue (subprocess_id, subprocess_name, description, built_in_market, connector_needed, market_agnostic, build_effort_days) VALUES
('SP001','Document Verification',     'Compare uploaded doc vs system record, return probability score', 'SGH', true,  true, 18),
('SP002','Address Validation',        'Validate address format and geocode via postal authority API',    'SGH', true,  false, 8),
('SP003','Identity Lookup',           'Retrieve identity record from national registry',                 'SGH', true,  false, 12),
('SP004','Customer 360 Fetch',        'Pull full customer profile from CRM',                             'SGH', true,  true, 15),
('SP005','Notification Dispatch',     'Send email/SMS/push notification via messaging gateway',          'SGH', true,  true, 10),
('SP006','Workflow Approval Routing', 'Route task to approver based on rules engine',                    'SGH', false, true, 14),
('SP007','Duplicate Check',           'Check for duplicate records before create/update',                'SGH', false, true, 10),
('SP008','Audit Trail Write',         'Persist audit event to compliance log',                           'SGH', false, true,  6),
('SP009','AML Screening',             'Submit data to AML engine and wait for result',                   'SGH', true,  true, 20),
('SP010','Credit Bureau Query',       'Query credit bureau for score/report',                            'SGH', true,  false, 12),
('SP011','Digital Signature Capture', 'Collect and verify e-signature',                                  'SGH', true,  true, 10),
('SP012','Document Storage',          'Upload and index document to DMS',                                'SGH', true,  true,  8),
('SP013','Fee Calculation',           'Calculate applicable fees from product engine',                   'SGH', true,  false,  7),
('SP014','Interest Calculation',      'Calculate accrued/penalty interest',                              'SGH', true,  false,  9),
('SP015','Case Creation',             'Open case in CRM for ops tracking',                               'SGH', true,  true,  6)
ON CONFLICT (subprocess_id) DO NOTHING;

-- ── Sub-process to Journey Mapping (shows reuse) ──────────────────────────────
INSERT INTO subprocess_journey_map (subprocess_id, journey_id) VALUES
-- Document Verification used by many journeys
('SP001','J001'),('SP001','J002'),('SP001','J003'),('SP001','J006'),('SP001','J007'),
('SP001','J008'),('SP001','J009'),('SP001','J017'),('SP001','J041'),('SP001','J043'),
('SP001','J044'),('SP001','J046'),('SP001','J047'),('SP001','J050'),
-- Address Validation
('SP002','J001'),('SP002','J046'),
-- Identity Lookup
('SP003','J002'),('SP003','J003'),('SP003','J008'),('SP003','J041'),('SP003','J043'),
-- Customer 360 Fetch
('SP004','J001'),('SP004','J002'),('SP004','J003'),('SP004','J004'),('SP004','J005'),
('SP004','J006'),('SP004','J007'),('SP004','J008'),('SP004','J009'),('SP004','J014'),
-- Notification Dispatch
('SP005','J001'),('SP005','J002'),('SP005','J005'),('SP005','J009'),('SP005','J019'),
('SP005','J020'),('SP005','J027'),('SP005','J029'),('SP005','J033'),('SP005','J037'),
-- Workflow Approval Routing
('SP006','J006'),('SP006','J007'),('SP006','J014'),('SP006','J015'),('SP006','J017'),
('SP006','J033'),('SP006','J042'),('SP006','J043'),('SP006','J047'),('SP006','J049'),
-- Audit Trail Write
('SP008','J001'),('SP008','J002'),('SP008','J003'),('SP008','J009'),('SP008','J010'),
('SP008','J041'),('SP008','J042'),('SP008','J043'),('SP008','J044'),
-- AML Screening
('SP009','J002'),('SP009','J003'),('SP009','J008'),('SP009','J041'),('SP009','J042'),('SP009','J043'),
-- Document Storage
('SP012','J001'),('SP012','J002'),('SP012','J003'),('SP012','J006'),('SP012','J007'),
('SP012','J008'),('SP012','J041'),('SP012','J044'),('SP012','J047'),('SP012','J050'),
-- Case Creation
('SP015','J001'),('SP015','J002'),('SP015','J003'),('SP015','J006'),('SP015','J009'),
('SP015','J033'),('SP015','J034'),('SP015','J042'),('SP015','J043')
ON CONFLICT (subprocess_id, journey_id) DO NOTHING;

-- ── Connector Catalogue ──────────────────────────────────────────────────────
INSERT INTO connector_catalogue (connector_id, connector_name, system, scope, subprocess_id) VALUES
('C001','T24 Customer API',            'T24 Temenos',    'market_specific', 'SP004'),
('C002','Finacle Customer API',        'Infosys Finacle', 'market_specific','SP004'),
('C003','National Postal API - SGH',   'SingPost',       'market_specific', 'SP002'),
('C004','National Postal API - MYH',   'Pos Malaysia',   'market_specific', 'SP002'),
('C005','National Postal API - UK',    'Royal Mail',     'market_specific', 'SP002'),
('C006','NRIC Registry - SGH',         'ICA Singapore',  'market_specific', 'SP003'),
('C007','HKID Registry - HK',          'HK Gov',         'market_specific', 'SP003'),
('C008','MyKad Registry - MYH',        'JPN Malaysia',   'market_specific', 'SP003'),
('C009','AI-OCR Document Compare',     'Internal AI',    'global',          'SP001'),
('C010','Twilio SMS/Email Gateway',    'Twilio',         'global',          'SP005'),
('C011','Adobe Sign e-Signature',      'Adobe',          'global',          'SP011'),
('C012','OpenText DMS Connector',      'OpenText',       'global',          'SP012'),
('C013','Compliance Audit Logger',     'Internal',       'global',          'SP008'),
('C014','NICE Actimize AML Engine',    'NICE Actimize',  'global',          'SP009'),
('C015','T24 Account API - SGH',       'T24 Temenos',    'market_specific', 'SP013'),
('C016','Finacle Account API - HK',    'Infosys Finacle', 'market_specific','SP013'),
('C017','HRMS FTE Tracker',            'Workday',        'global',          NULL)
ON CONFLICT (connector_id) DO NOTHING;

-- ── Connector × Market availability ──────────────────────────────────────────
INSERT INTO connector_market (connector_id, market_code, status, built_date) VALUES
('C009','SGH','built','2025-11-01'),
('C009','HK', 'planned',NULL),
('C009','MYH','planned',NULL),
('C009','UK', 'planned',NULL),
('C009','HASE','planned',NULL),
('C010','SGH','built','2025-10-15'),
('C010','HK', 'built','2026-01-10'),
('C010','MYH','built','2025-12-20'),
('C010','UK', 'planned',NULL),
('C013','SGH','built','2025-10-01'),
('C013','HK', 'planned',NULL),
('C013','MYH','planned',NULL),
('C014','SGH','built','2025-11-15'),
('C014','HK', 'planned',NULL),
('C003','SGH','built','2025-10-15'),
('C004','MYH','planned',NULL),
('C005','UK', 'planned',NULL),
('C001','SGH','built','2025-10-01'),
('C001','MYH','planned',NULL),
('C002','HK', 'planned',NULL),
('C006','SGH','built','2025-10-01'),
('C007','HK', 'planned',NULL),
('C008','MYH','planned',NULL),
('C015','SGH','built','2025-10-01'),
('C016','HK', 'planned',NULL)
ON CONFLICT (connector_id, market_code) DO NOTHING;

-- ── Platform Config ──────────────────────────────────────────────────────────
INSERT INTO platform_config (config_key, config_value, description) VALUES
  ('blended_daily_rate', '1200', 'Blended daily rate (GBP) for build-cost estimation')
ON CONFLICT (config_key) DO NOTHING;
