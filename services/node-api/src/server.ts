import express from "express";
import cors from "cors";

const app = express();

app.get("/health", (_req, res) => res.json({ status: "ok" }));

const port = Number(process.env.NODE_API_PORT || 8080);


import jwt = require("jsonwebtoken");
import dotenv = require("dotenv");
import pg = require("pg");
import fetch from "node-fetch";

type Request = import("express").Request;
type Response = import("express").Response;
type NextFunction = import("express").NextFunction;

const { Pool } = pg;


dotenv.config();

const EXEC_ALLOWLIST = (process.env.EXEC_ALLOWLIST || "").split(",").map(s => s.trim()).filter(Boolean);
const CENTRAL_LT_ALLOWLIST = (process.env.CENTRAL_LT_ALLOWLIST || "").split(",").map(s => s.trim()).filter(Boolean);
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const ANALYTICS_BASE_URL = process.env.ANALYTICS_BASE_URL || "";
const ANALYTICS_INTERNAL_KEY = process.env.ANALYTICS_INTERNAL_KEY || "";

const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

const frontendOrigin = process.env.FRONTEND_ORIGIN || "http://localhost:3000";
app.use(cors({ origin: frontendOrigin }));
app.use(express.json());

type Role = "EXEC" | "CENTRAL_LT";

interface AuthPayload {
    email: string;
    roles: Role[];
}

const parseCsv = (csvText: string) => {
    const lines = csvText.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const headerLine = lines[0];
    if (!headerLine) return [];
    const headers = headerLine.split(",").map(h => h.trim());
    return lines.slice(1).map(line => {
        const values = line.split(",").map(v => v.trim());
        return headers.reduce<Record<string, string>>((acc, header, idx) => {
            acc[header] = values[idx] ?? "";
            return acc;
        }, {});
    });
};

const issueToken = (payload: AuthPayload) =>
    jwt.sign(payload, JWT_SECRET, { expiresIn: "8h" });

const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    const auth = req.headers.authorization || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token) return res.status(401).json({ error: "unauthorized" });
    try {
        const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
        (req as any).user = decoded;
        next();
    } catch {
        res.status(401).json({ error: "unauthorized" });
    }
};

const requireRole = (role: Role) => (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user as AuthPayload | undefined;
    if (!user?.roles?.includes(role)) {
        return res.status(403).json({ error: "forbidden" });
    }
    next();
};


app.post("/auth/login", (req, res) => {
    const email = String(req.body?.email || "").toLowerCase();
    if (!email) return res.status(400).json({ error: "email required" });

    const roles: Role[] = [];
    if (EXEC_ALLOWLIST.includes(email)) roles.push("EXEC");
    if (CENTRAL_LT_ALLOWLIST.includes(email)) roles.push("CENTRAL_LT");
    if (roles.length === 0) return res.status(403).json({ error: "not allowed" });

    res.json({ token: issueToken({ email, roles }) });
});

const analyticsHeaders = () => ({ "x-internal-key": ANALYTICS_INTERNAL_KEY });

app.get("/api/metrics/exec", requireAuth, async (_req, res) => {
    try {
        const url = `${ANALYTICS_BASE_URL}/metrics/exec`;
        const resp = await fetch(url, { headers: analyticsHeaders() });
        const data = await resp.json();
        res.status(resp.status).json(data);
    } catch {
        res.status(502).json({ error: "upstream error" });
    }
});

app.get("/api/metrics/central", requireAuth, requireRole("CENTRAL_LT"), async (_req, res) => {
    try {
        const url = `${ANALYTICS_BASE_URL}/metrics/central`;
        const resp = await fetch(url, { headers: analyticsHeaders() });
        const data = await resp.json();
        res.status(resp.status).json(data);
    } catch {
        res.status(502).json({ error: "upstream error" });
    }
});

app.get("/api/journeys/:journeyId/detail", requireAuth, requireRole("CENTRAL_LT"), async (req, res) => {
    try {
        const journeyId = Array.isArray(req.params.journeyId) ? req.params.journeyId[0] : req.params.journeyId;
        const url = `${ANALYTICS_BASE_URL}/journeys/${encodeURIComponent(journeyId || "")}/detail`;
        const resp = await fetch(url, { headers: analyticsHeaders() });
        const data = await resp.json();
        res.status(resp.status).json(data);
    } catch {
        res.status(502).json({ error: "upstream error" });
    }
});

app.post("/api/fte/upload", requireAuth, requireRole("CENTRAL_LT"), express.text({ type: "*/*" }), async (req, res) => {
    const csvText = req.body as string;
    try {
        const records = parseCsv(csvText);
        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            for (const row of records) {
                const {
                    journey_id,
                    market_code,
                    validation_month,
                    baseline_fte,
                    realised_fte,
                    notes
                } = row;
                await client.query(
                    `INSERT INTO fte_impact (journey_id, market_code, validation_month, baseline_fte, realised_fte, notes)
                     VALUES ($1, $2, $3, $4, $5, $6)
                     ON CONFLICT (journey_id, market_code, validation_month)
                     DO UPDATE SET baseline_fte = EXCLUDED.baseline_fte,
                                                 realised_fte = EXCLUDED.realised_fte,
                                                 notes = EXCLUDED.notes`,
                    [journey_id, market_code, validation_month, baseline_fte, realised_fte, notes]
                );
            }
            await client.query("COMMIT");
            res.json({ ok: true, count: records.length });
        } catch (err) {
            await client.query("ROLLBACK");
            res.status(500).json({ error: "db error" });
        } finally {
            client.release();
        }
    } catch {
        res.status(400).json({ error: "invalid csv" });
    }
});

// ── Portfolio direct-DB routes (no auth — same policy as sprint/analytics) ──

// Phase normaliser — maps legacy DB phase values to the frontend's Phase enum
function normalisePhase(p: string): string {
    const MAP: Record<string, string> = {
        'live':             'mvp1_live',
        'mvp1_live':        'mvp1_live',
        'mvp2_live':        'mvp2_live',
        'mvp3_live':        'mvp3_live',
        'build':            'mvp1_progress',
        'mvp1_progress':    'mvp1_progress',
        'design':           'analysis',
        'planned':          'analysis',
        'analysis':         'analysis',
        'scaling':          'scaling',
        'scale':            'scaling',
        'scaled':           'scaled',
        'not_started':      'not_started',
    };
    return MAP[p] ?? p;
}

// GET /api/portfolio/matrix
// Returns all journeys with their market × phase grid from journey_catalogue + market_journey_phase
app.get('/api/portfolio/matrix', async (_req, res) => {
    try {
        const [journeysR, phasesR, spCountsR] = await Promise.all([
            pool.query(`
                SELECT journey_id, journey_name, category, target_fte_save
                FROM journey_catalogue
                ORDER BY journey_id
            `),
            pool.query(`
                SELECT journey_id, market_code, phase, pod, realised_fte, target_fte
                FROM market_journey_phase
            `),
            pool.query(`
                SELECT journey_id, COUNT(DISTINCT subprocess_id)::int AS sp_count
                FROM subprocess_journey_map
                GROUP BY journey_id
            `),
        ]);

        const phaseMap: Record<string, Record<string, string>> = {};
        for (const r of phasesR.rows) {
            if (!phaseMap[r.journey_id]) phaseMap[r.journey_id] = {};
            phaseMap[r.journey_id][r.market_code] = normalisePhase(r.phase);
        }
        const spMap: Record<string, number> = {};
        for (const r of spCountsR.rows) spMap[r.journey_id] = r.sp_count;

        const result = journeysR.rows.map(j => ({
            journey_id:      j.journey_id,
            journey_name:    j.journey_name,
            category:        j.category,
            subProcessCount: spMap[j.journey_id] ?? 0,
            markets:         phaseMap[j.journey_id] ?? {},
        }));
        res.json(result);
    } catch (err) {
        console.error('portfolio/matrix error', err);
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/portfolio/stats?market=SGH
// Returns summary stats for the Portfolio header KPI chips
// Optional ?market= filter scopes all counts to a single market
app.get('/api/portfolio/stats', async (req, res) => {
    try {
        const market = typeof req.query.market === 'string' && req.query.market ? req.query.market : null;
        const mjpWhere     = market ? `AND mjp.market_code = $1` : '';
        const fteWhere     = market ? `AND f.market_code = $1` : '';
        const connWhere    = market ? `AND cm.market_code = $1` : '';
        const params       = market ? [market] : [];

        const [totalsR, marketsR, inFlightR, liveR, spR, connR, fteR, realisedR] = await Promise.all([
            // total journeys: if market filter, count only journeys that have a phase row for that market
            market
              ? pool.query(`SELECT COUNT(DISTINCT mjp.journey_id)::int AS total_journeys FROM market_journey_phase mjp WHERE mjp.market_code = $1`, params)
              : pool.query(`SELECT COUNT(*)::int AS total_journeys FROM journey_catalogue`),
            pool.query(`SELECT COUNT(DISTINCT mjp.market_code)::int AS markets_active FROM market_journey_phase mjp WHERE phase != 'not_started' ${mjpWhere}`, params),
            pool.query(`SELECT COUNT(DISTINCT mjp.journey_id)::int AS in_flight
                        FROM market_journey_phase mjp
                        WHERE mjp.phase NOT IN ('not_started') ${mjpWhere}`, params),
            pool.query(`SELECT COUNT(DISTINCT mjp.journey_id)::int AS journeys_live
                        FROM market_journey_phase mjp
                        WHERE mjp.phase IN ('mvp1_live','mvp2_live','mvp3_live','scaled') ${mjpWhere}`, params),
            pool.query(`SELECT COUNT(*)::int AS sp_count FROM subprocess_catalogue`),
            pool.query(`SELECT COUNT(DISTINCT cm.connector_id)::int AS conn_count FROM connector_market cm WHERE cm.status = 'built' ${connWhere}`, params),
            // fte target: if market filter, sum target_fte from market_journey_phase for that market
            market
              ? pool.query(`SELECT COALESCE(SUM(mjp.target_fte),0)::numeric(8,0) AS fte_target FROM market_journey_phase mjp WHERE mjp.market_code = $1`, params)
              : pool.query(`SELECT COALESCE(SUM(target_fte_save),0)::numeric(8,0) AS fte_target FROM journey_catalogue`),
            pool.query(`SELECT COALESCE(SUM(f.realised_fte),0)::numeric(8,2) AS total_realised FROM fte_impact f WHERE 1=1 ${fteWhere}`, params),
        ]);
        res.json({
            totalJourneys:    totalsR.rows[0].total_journeys,
            marketsActive:    marketsR.rows[0].markets_active,
            journeysInFlight: inFlightR.rows[0].in_flight,
            journeysLive:     liveR.rows[0].journeys_live,
            subProcessCount:  spR.rows[0].sp_count,
            connectorsBuilt:  connR.rows[0].conn_count,
            fteTarget:        parseFloat(fteR.rows[0].fte_target),
            totalRealisedFte: parseFloat(realisedR.rows[0].total_realised),
        });
    } catch (err) {
        console.error('portfolio/stats error', err);
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/portfolio/fte-projection?market=SGH
// Returns monthly FTE actuals from fte_impact + targets from market_journey_phase
// Covers the 7-month window Mar → Sep 2026
// Optional ?market= filter scopes to a single market
app.get('/api/portfolio/fte-projection', async (req, res) => {
    try {
        const market = typeof req.query.market === 'string' && req.query.market ? req.query.market : null;
        const fteWhere = market ? `AND f.market_code = $1` : '';
        const mjpWhere = market ? `AND mjp.market_code = $1` : '';
        const params   = market ? [market] : [];

        const [actualsR, targetsR] = await Promise.all([
            pool.query(`
                SELECT
                    TO_CHAR(DATE_TRUNC('month', f.validation_month), 'Mon') AS sprint,
                    SUM(f.realised_fte)::numeric(8,2) AS actual
                FROM fte_impact f
                WHERE f.validation_month >= '2026-03-01' AND f.validation_month < '2026-10-01'
                  ${fteWhere}
                GROUP BY DATE_TRUNC('month', f.validation_month)
                ORDER BY DATE_TRUNC('month', f.validation_month)
            `, params),
            pool.query(`
                SELECT
                    TO_CHAR(DATE_TRUNC('month', mjp.mvp1_target), 'Mon') AS sprint,
                    SUM(mjp.target_fte)::numeric(8,2) AS projected
                FROM market_journey_phase mjp
                WHERE mjp.mvp1_target IS NOT NULL
                  AND mjp.mvp1_target >= '2026-03-01' AND mjp.mvp1_target < '2026-10-01'
                  ${mjpWhere}
                GROUP BY DATE_TRUNC('month', mjp.mvp1_target)
                ORDER BY DATE_TRUNC('month', mjp.mvp1_target)
            `, params),
        ]);

        const labels = ['Mar','Apr','May','Jun','Jul','Aug','Sep'];
        const actualMap: Record<string, number> = {};
        for (const r of actualsR.rows) actualMap[r.sprint] = parseFloat(r.actual);
        const projMap: Record<string, number> = {};
        for (const r of targetsR.rows) projMap[r.sprint] = parseFloat(r.projected);

        let cumActual = 0; let cumTarget = 0;
        const result = labels.map(label => {
            const actual    = actualMap[label] ?? 0;
            const projected = projMap[label]   ?? 0;
            cumActual  += actual;
            cumTarget  += projected;
            return { sprint: label, actual, projected, cumActual, cumTarget };
        });
        res.json(result);
    } catch (err) {
        console.error('portfolio/fte-projection error', err);
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/portfolio/subprocesses
// Returns subprocess catalogue with journey usage counts
app.get('/api/portfolio/subprocesses', async (_req, res) => {
    try {
        const r = await pool.query(`
            SELECT
                sc.subprocess_id, sc.subprocess_name, sc.description,
                sc.built_in_market, sc.connector_needed, sc.market_agnostic,
                sc.build_effort_days,
                COUNT(DISTINCT sjm.journey_id)::int AS journey_count
            FROM subprocess_catalogue sc
            LEFT JOIN subprocess_journey_map sjm ON sjm.subprocess_id = sc.subprocess_id
            GROUP BY sc.subprocess_id
            ORDER BY journey_count DESC, sc.subprocess_id
        `);
        res.json(r.rows);
    } catch (err) {
        console.error('portfolio/subprocesses error', err);
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/config/:key — read a platform config value
app.get('/api/config/:key', async (req, res) => {
    try {
        const r = await pool.query(`SELECT config_value, description FROM platform_config WHERE config_key = $1`, [req.params.key]);
        if (r.rows.length === 0) return res.status(404).json({ error: 'config key not found' });
        res.json(r.rows[0]);
    } catch (err) {
        console.error('config read error', err);
        res.status(500).json({ error: 'db error' });
    }
});

// PUT /api/config/:key — update a platform config value
app.put('/api/config/:key', async (req, res) => {
    try {
        const { value } = req.body;
        if (value == null) return res.status(400).json({ error: 'value required' });
        const r = await pool.query(
            `UPDATE platform_config SET config_value = $1, updated_at = NOW() WHERE config_key = $2 RETURNING *`,
            [String(value), req.params.key]
        );
        if (r.rows.length === 0) return res.status(404).json({ error: 'config key not found' });
        res.json(r.rows[0]);
    } catch (err) {
        console.error('config update error', err);
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/portfolio/connectors
// Returns connector catalogue with per-market build status
app.get('/api/portfolio/connectors', async (_req, res) => {
    try {
        const [connectors, markets] = await Promise.all([
            pool.query(`SELECT connector_id, connector_name, system, scope, subprocess_id FROM connector_catalogue ORDER BY connector_id`),
            pool.query(`SELECT connector_id, market_code, status, built_date FROM connector_market ORDER BY connector_id, market_code`),
        ]);
        const marketMap: Record<string, Record<string, { status: string; built_date: string | null }>> = {};
        for (const r of markets.rows) {
            if (!marketMap[r.connector_id]) marketMap[r.connector_id] = {};
            marketMap[r.connector_id][r.market_code] = { status: r.status, built_date: r.built_date };
        }
        const result = connectors.rows.map(c => ({
            connector_id:   c.connector_id,
            connector_name: c.connector_name,
            system:         c.system,
            scope:          c.scope,
            subprocess_id:  c.subprocess_id ?? null,
            markets: Object.fromEntries(
                Object.entries(marketMap[c.connector_id] ?? {}).map(([m, v]) => [m, (v as { status: string }).status])
            ),
        }));
        res.json(result);
    } catch (err) {
        console.error('portfolio/connectors error', err);
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/governance/market-scaling
// Returns per-market phase distribution from market_journey_phase
app.get('/api/governance/market-scaling', async (_req, res) => {
    try {
        const [scaling, total] = await Promise.all([
            pool.query(`
                SELECT
                    market_code,
                    COUNT(*) FILTER (WHERE phase IN ('mvp1_live','mvp2_live','mvp3_live','scaled')) AS live_count,
                    COUNT(*) FILTER (WHERE phase IN ('mvp1_progress','scaling'))                    AS in_flight_count,
                    COUNT(*) FILTER (WHERE phase = 'analysis')                                      AS analysis_count,
                    COUNT(*) FILTER (WHERE phase = 'not_started')                                   AS not_started_count,
                    COUNT(*)                                                                         AS assigned_count
                FROM market_journey_phase
                GROUP BY market_code
                ORDER BY live_count DESC, market_code
            `),
            pool.query(`SELECT COUNT(*)::int AS total FROM journey_catalogue`),
        ]);
        const totalJourneys: number = total.rows[0].total;
        const rows = scaling.rows.map(r => ({
            market_code:       r.market_code,
            live_count:        parseInt(r.live_count ?? 0),
            in_flight_count:   parseInt(r.in_flight_count ?? 0),
            analysis_count:    parseInt(r.analysis_count ?? 0),
            not_started_count: parseInt(r.not_started_count ?? 0),
            assigned_count:    parseInt(r.assigned_count ?? 0),
            total_journeys:    totalJourneys,
        }));
        res.json(rows);
    } catch (err) {
        console.error('governance/market-scaling error', err);
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/governance/market-journeys?market=SGH&status=live|inflight|analysis
// Returns journey-level detail for a market filtered by phase group, with linked sub-processes
app.get('/api/governance/market-journeys', async (req, res) => {
    try {
        const market = String(req.query.market ?? '');
        const status = String(req.query.status ?? '');
        if (!market || !status) return res.status(400).json({ error: 'market and status required' });

        let phaseFilter: string;
        if (status === 'live')      phaseFilter = `phase IN ('mvp1_live','mvp2_live','mvp3_live','scaled')`;
        else if (status === 'inflight') phaseFilter = `phase IN ('mvp1_progress','scaling')`;
        else if (status === 'analysis') phaseFilter = `phase = 'analysis'`;
        else return res.status(400).json({ error: 'status must be live, inflight, or analysis' });

        const journeys = await pool.query(`
            SELECT
                mjp.journey_id, jc.journey_name, jc.category, mjp.phase, mjp.pod,
                mjp.sprint_start, mjp.mvp1_target, mjp.mvp1_actual, mjp.mvp2_target,
                mjp.realised_fte, mjp.target_fte
            FROM market_journey_phase mjp
            JOIN journey_catalogue jc ON jc.journey_id = mjp.journey_id
            WHERE mjp.market_code = $1 AND ${phaseFilter}
            ORDER BY jc.category, mjp.journey_id
        `, [market]);

        // Fetch sub-processes linked to these journeys
        const journeyIds = journeys.rows.map((j: { journey_id: string }) => j.journey_id);
        let spMap: Record<string, { subprocess_id: string; subprocess_name: string }[]> = {};
        if (journeyIds.length > 0) {
            const placeholders = journeyIds.map((_: string, i: number) => `$${i + 1}`).join(',');
            const spRows = await pool.query(`
                SELECT sjm.journey_id, sc.subprocess_id, sc.subprocess_name
                FROM subprocess_journey_map sjm
                JOIN subprocess_catalogue sc ON sc.subprocess_id = sjm.subprocess_id
                WHERE sjm.journey_id IN (${placeholders})
                ORDER BY sjm.journey_id, sc.subprocess_id
            `, journeyIds);
            for (const r of spRows.rows) {
                if (!spMap[r.journey_id]) spMap[r.journey_id] = [];
                spMap[r.journey_id].push({ subprocess_id: r.subprocess_id, subprocess_name: r.subprocess_name });
            }
        }

        const result = journeys.rows.map((j: Record<string, unknown>) => ({
            ...j,
            sub_processes: spMap[j.journey_id as string] ?? [],
        }));

        res.json(result);
    } catch (err) {
        console.error('governance/market-journeys error', err);
        res.status(500).json({ error: 'db error' });
    }
});

app.post("/api/ingest/jira", requireAuth, requireRole("CENTRAL_LT"), async (req, res) => {
    const { journey_master = [], market_deployment = [], variation_request = [] } = req.body || {};
    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        for (const row of journey_master) {
            const keys = Object.keys(row);
            const cols = keys.join(", ");
            const vals = keys.map((_, i) => `$${i + 1}`).join(", ");
            const updates = keys.map(k => `${k} = EXCLUDED.${k}`).join(", ");
            await client.query(
                `INSERT INTO journey_master (${cols}) VALUES (${vals})
                 ON CONFLICT (journey_id) DO UPDATE SET ${updates}`,
                keys.map(k => row[k])
            );
        }

        for (const row of market_deployment) {
            const keys = Object.keys(row);
            const cols = keys.join(", ");
            const vals = keys.map((_, i) => `$${i + 1}`).join(", ");
            const updates = keys.map(k => `${k} = EXCLUDED.${k}`).join(", ");
            await client.query(
                `INSERT INTO market_deployment (${cols}) VALUES (${vals})
                 ON CONFLICT (journey_id, market_code) DO UPDATE SET ${updates}`,
                keys.map(k => row[k])
            );
        }

        for (const row of variation_request) {
            const keys = Object.keys(row);
            const cols = keys.join(", ");
            const vals = keys.map((_, i) => `$${i + 1}`).join(", ");
            const updates = keys.map(k => `${k} = EXCLUDED.${k}`).join(", ");
            await client.query(
                `INSERT INTO variation_request (${cols}) VALUES (${vals})
                 ON CONFLICT (request_id) DO UPDATE SET ${updates}`,
                keys.map(k => row[k])
            );
        }

        await client.query("COMMIT");
        res.json({ ok: true });
    } catch {
        await client.query("ROLLBACK");
        res.status(500).json({ error: "db error" });
    } finally {
        client.release();
    }
});

// ── Analytics routes ────────────────────────────────────────────────────────
// No auth required — front-end fires these anonymously using a localStorage sessionId

// POST /api/analytics/heartbeat  { sessionId, userAgent?, referrer? }
// Upserts the session row so "online" = last_seen within 5 minutes
app.post('/api/analytics/heartbeat', async (req, res) => {
    const { sessionId, userAgent, referrer } = req.body || {};
    if (!sessionId) return res.status(400).json({ error: 'sessionId required' });
    try {
        await pool.query(
            `INSERT INTO analytics_sessions (session_id, user_agent, page_referrer)
             VALUES ($1, $2, $3)
             ON CONFLICT (session_id) DO UPDATE
               SET last_seen_at = NOW(),
                   user_agent    = COALESCE(EXCLUDED.user_agent, analytics_sessions.user_agent)`,
            [sessionId, userAgent ?? null, referrer ?? null]
        );
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// POST /api/analytics/event  { sessionId, eventType, eventTarget?, properties? }
app.post('/api/analytics/event', async (req, res) => {
    const { sessionId, eventType, eventTarget, properties } = req.body || {};
    if (!sessionId || !eventType) return res.status(400).json({ error: 'sessionId + eventType required' });
    try {
        await pool.query(
            `INSERT INTO analytics_events (session_id, event_type, event_target, properties)
             VALUES ($1, $2, $3, $4)`,
            [sessionId, eventType, eventTarget ?? null, properties ? JSON.stringify(properties) : null]
        );
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/analytics/online  — count of sessions heartbeated within last 5 minutes
app.get('/api/analytics/online', async (_req, res) => {
    try {
        const r = await pool.query(
            `SELECT COUNT(*)::int AS count FROM analytics_sessions
             WHERE last_seen_at > NOW() - INTERVAL '5 minutes'`
        );
        res.json({ online: r.rows[0].count });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/analytics/summary  — aggregate dashboard data
app.get('/api/analytics/summary', async (_req, res) => {
    try {
        const [totalSessions, todaySessions, onlineNow, topTargets, topTypes, hourlyActivity, recentEvents] = await Promise.all([
            pool.query(`SELECT COUNT(*)::int AS count FROM analytics_sessions`),
            pool.query(`SELECT COUNT(*)::int AS count FROM analytics_sessions WHERE started_at > NOW() - INTERVAL '24 hours'`),
            pool.query(`SELECT COUNT(*)::int AS count FROM analytics_sessions WHERE last_seen_at > NOW() - INTERVAL '5 minutes'`),
            pool.query(`
                SELECT event_target, COUNT(*)::int AS count
                FROM analytics_events
                WHERE event_target IS NOT NULL
                  AND event_type NOT IN ('session_start', 'heartbeat')
                GROUP BY event_target
                ORDER BY count DESC
                LIMIT 10
            `),
            pool.query(`
                SELECT event_type, COUNT(*)::int AS count
                FROM analytics_events
                GROUP BY event_type
                ORDER BY count DESC
            `),
            pool.query(`
                SELECT DATE_TRUNC('hour', created_at) AS hour,
                       COUNT(DISTINCT session_id)::int AS sessions
                FROM analytics_events
                WHERE created_at > NOW() - INTERVAL '24 hours'
                GROUP BY 1
                ORDER BY 1
            `),
            pool.query(`
                SELECT e.event_type, e.event_target, e.created_at,
                       EXTRACT(EPOCH FROM (NOW() - e.created_at))::int AS seconds_ago
                FROM analytics_events e
                ORDER BY e.created_at DESC
                LIMIT 20
            `),
        ]);

        res.json({
            totalSessions:   totalSessions.rows[0].count,
            todaySessions:   todaySessions.rows[0].count,
            onlineNow:       onlineNow.rows[0].count,
            topTargets:      topTargets.rows,
            topEventTypes:   topTypes.rows,
            hourlyActivity:  hourlyActivity.rows,
            recentEvents:    recentEvents.rows,
        });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// ── Process Master Data API (JOCA-3 NEXUS custodian) ────────────────────────
// No auth required — internal toolkit, same policy as /api/analytics/*

// POST /api/process-data/process
// Body: { process, elements, flows }
// Upserts a full process record + all its elements + flows in one transaction.
// Increments version automatically if same (process_id, process_type) already exists.
app.post('/api/process-data/process', async (req, res) => {
    const { process: proc, elements = [], flows = [] } = req.body || {};
    if (!proc?.process_id || !proc?.file_name) {
        return res.status(400).json({ error: 'process_id and file_name required' });
    }
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Determine next version for this (process_id, process_type)
        const vr = await client.query(
            `SELECT COALESCE(MAX(version), 0) + 1 AS next_ver
             FROM bpmn_process
             WHERE process_id = $1 AND process_type = $2`,
            [proc.process_id, proc.process_type ?? 'as_is']
        );
        const nextVer = vr.rows[0].next_ver;

        const pr = await client.query(
            `INSERT INTO bpmn_process (
                process_id, process_name, file_name, process_type, version,
                parent_uuid, journey_id, loaded_by,
                work_task_count, auto_task_count, reuse_rate_pct, auto_pct,
                potential_auto_pct, fte_saving_monthly, fte_saving_annual,
                build_cost_gbp, all_market_fte, stp_lift_pct, market_code
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
             RETURNING process_uuid`,
            [
                proc.process_id, proc.process_name ?? null, proc.file_name,
                proc.process_type ?? 'as_is', nextVer,
                proc.parent_uuid ?? null, proc.journey_id ?? null,
                proc.loaded_by ?? 'JOCA-3 NEXUS',
                proc.work_task_count ?? null, proc.auto_task_count ?? null,
                proc.reuse_rate_pct ?? null, proc.auto_pct ?? null,
                proc.potential_auto_pct ?? null, proc.fte_saving_monthly ?? null,
                proc.fte_saving_annual ?? null, proc.build_cost_gbp ?? null,
                proc.all_market_fte ?? null, proc.stp_lift_pct ?? null,
                proc.market_code ?? null,
            ]
        );
        const processUuid = pr.rows[0].process_uuid;

        for (const el of elements) {
            await client.query(
                `INSERT INTO bpmn_element (
                    process_uuid, element_id, element_name, element_type, lane,
                    is_automated, zeebe_job_type, called_element,
                    catalogue_sp_id, match_confidence, automation_action,
                    fte_saving_monthly, monthly_volume, minutes_per_instance
                 ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
                [
                    processUuid, el.element_id, el.element_name ?? null,
                    el.element_type, el.lane ?? null,
                    el.is_automated ?? false, el.zeebe_job_type ?? null,
                    el.called_element ?? null, el.catalogue_sp_id ?? null,
                    el.match_confidence ?? null, el.automation_action ?? null,
                    el.fte_saving_monthly ?? null, el.monthly_volume ?? null,
                    el.minutes_per_instance ?? null,
                ]
            );
        }

        for (const fl of flows) {
            await client.query(
                `INSERT INTO bpmn_flow (process_uuid, flow_id, flow_name, source_id, target_id, condition_expr)
                 VALUES ($1,$2,$3,$4,$5,$6)`,
                [processUuid, fl.flow_id, fl.flow_name ?? null, fl.source_id, fl.target_id, fl.condition_expr ?? null]
            );
        }

        await client.query('COMMIT');
        res.json({ ok: true, process_uuid: processUuid, version: nextVer, element_count: elements.length });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('process-data upsert error', err);
        res.status(500).json({ error: 'db error' });
    } finally {
        client.release();
    }
});

// GET /api/process-data/processes
// Returns all process records ordered by loaded_at desc, with element count
app.get('/api/process-data/processes', async (_req, res) => {
    try {
        const r = await pool.query(`
            SELECT p.*,
                   COUNT(e.element_uuid)::int AS element_count,
                   COUNT(f.flow_uuid)::int    AS flow_count
            FROM bpmn_process p
            LEFT JOIN bpmn_element e ON e.process_uuid = p.process_uuid
            LEFT JOIN bpmn_flow    f ON f.process_uuid = p.process_uuid
            GROUP BY p.process_uuid
            ORDER BY p.loaded_at DESC
        `);
        res.json(r.rows);
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/process-data/processes/:uuid
// Returns one process with all its elements and flows
app.get('/api/process-data/processes/:uuid', async (req, res) => {
    const { uuid } = req.params;
    try {
        const [proc, elems, flows] = await Promise.all([
            pool.query('SELECT * FROM bpmn_process WHERE process_uuid = $1', [uuid]),
            pool.query('SELECT * FROM bpmn_element WHERE process_uuid = $1 ORDER BY created_at', [uuid]),
            pool.query('SELECT * FROM bpmn_flow WHERE process_uuid = $1', [uuid]),
        ]);
        if (!proc.rows.length) return res.status(404).json({ error: 'not found' });
        res.json({ process: proc.rows[0], elements: elems.rows, flows: flows.rows });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/process-data/shared-components
// Returns catalogue SPs referenced by more than one process (cross-process reuse map)
app.get('/api/process-data/shared-components', async (_req, res) => {
    try {
        const r = await pool.query(`
            SELECT
                e.catalogue_sp_id,
                COUNT(DISTINCT e.process_uuid)::int               AS process_count,
                COUNT(e.element_uuid)::int                        AS element_count,
                ARRAY_AGG(DISTINCT p.process_name) FILTER (WHERE p.process_name IS NOT NULL) AS process_names,
                ARRAY_AGG(DISTINCT e.automation_action)           AS actions,
                ROUND(AVG(e.match_confidence))::int               AS avg_confidence
            FROM bpmn_element e
            JOIN bpmn_process p ON p.process_uuid = e.process_uuid
            WHERE e.catalogue_sp_id IS NOT NULL
            GROUP BY e.catalogue_sp_id
            ORDER BY process_count DESC, element_count DESC
        `);
        res.json(r.rows);
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// DELETE /api/process-data/process/:uuid
// Removes a process and all its elements/flows (cascaded)
app.delete('/api/process-data/process/:uuid', async (req, res) => {
    const { uuid } = req.params;
    try {
        const r = await pool.query('DELETE FROM bpmn_process WHERE process_uuid = $1 RETURNING process_uuid', [uuid]);
        if (!r.rowCount) return res.status(404).json({ error: 'not found' });
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// ── Sprint Commitment API (JOCA-2 FORGE custodian) ───────────────────────────

// POST /api/sprint/commit
// Body: { process_uuid?, journey_id, journey_name, process_name, market, pod, items[] }
// Inserts all sprint items for a committed plan.
app.post('/api/sprint/commit', async (req, res) => {
    const { process_uuid, journey_id, journey_name, process_name,
            market = 'SGH', pod = 'Pod-Alpha', items = [] } = req.body || {};
    if (!journey_id || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'journey_id and items[] required' });
    }
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const inserted: string[] = [];
        for (const item of items) {
            const r = await client.query(
                `INSERT INTO sprint_commitment
                    (process_uuid, journey_id, journey_name, process_name,
                     market, pod, task_id, task_title, task_type, priority,
                     mvp_phase, sprint_start_idx, sprint_end_idx,
                     fte_saving_monthly, build_cost_gbp, zeebe_job_type, sp_ref)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
                 RETURNING commitment_uuid`,
                [
                    process_uuid ?? null,
                    journey_id, journey_name ?? null, process_name ?? null,
                    market, pod,
                    item.task_id ?? null, item.task_title ?? null,
                    item.task_type ?? null, item.priority ?? null,
                    item.mvp_phase ?? 1,
                    item.sprint_start_idx ?? 0, item.sprint_end_idx ?? 3,
                    item.fte_saving_monthly ?? 0,
                    item.build_cost_gbp ?? null,
                    item.zeebe_job_type ?? null, item.sp_ref ?? null,
                ]
            );
            inserted.push(r.rows[0].commitment_uuid);
        }
        await client.query('COMMIT');
        res.status(201).json({ ok: true, committed: inserted.length, uuids: inserted });
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: String(err.message) });
    } finally {
        client.release();
    }
});

// GET /api/sprint/commitments
// Returns all committed sprint items aggregated by journey + market (for SprintRoadmap)
app.get('/api/sprint/commitments', async (_req, res) => {
    try {
        const r = await pool.query(`
            SELECT
                journey_id, journey_name, process_name, market, pod,
                MIN(sprint_start_idx)::int            AS sprint_start,
                MAX(sprint_end_idx)::int              AS sprint_end,
                COUNT(*)::int                         AS item_count,
                SUM(fte_saving_monthly)::numeric(8,2) AS fte_saving_total,
                MIN(mvp_phase)::int                   AS mvp_phase,
                STRING_AGG(DISTINCT status, ',')      AS statuses,
                MIN(committed_at)                     AS first_committed
            FROM sprint_commitment
            GROUP BY journey_id, journey_name, process_name, market, pod
            ORDER BY fte_saving_total DESC
        `);
        res.json(r.rows);
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/sprint/phases
// Returns derived journey × market phase from sprint_commitment status
// Used by JourneyMatrix to overlay live assessment results onto the phase grid
app.get('/api/sprint/phases', async (_req, res) => {
    try {
        const r = await pool.query(`
            SELECT
                journey_id,
                market,
                CASE
                    WHEN bool_or(status = 'live')        THEN 'mvp1_live'
                    WHEN bool_or(status = 'in_progress') THEN 'mvp1_progress'
                    WHEN bool_or(status = 'planned')     THEN 'analysis'
                    ELSE 'not_started'
                END AS phase,
                SUM(fte_saving_monthly)::numeric(8,2) AS fte_monthly,
                STRING_AGG(DISTINCT pod, ',')          AS pod
            FROM sprint_commitment
            WHERE status != 'deferred'
            GROUP BY journey_id, market
        `);
        res.json(r.rows);
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// PATCH /api/sprint/commitment/:uuid/status
// Update a single commitment item status (planned → in_progress → live → deferred)
app.patch('/api/sprint/commitment/:uuid/status', async (req, res) => {
    const { uuid } = req.params;
    const { status } = req.body || {};
    const VALID = ['planned','in_progress','live','deferred'];
    if (!VALID.includes(status)) return res.status(400).json({ error: 'invalid status' });
    try {
        const r = await pool.query(
            'UPDATE sprint_commitment SET status=$1 WHERE commitment_uuid=$2 RETURNING commitment_uuid',
            [status, uuid]
        );
        if (!r.rowCount) return res.status(404).json({ error: 'not found' });
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/reuse/sub-processes
// Queries bpmn_element to build live SP reuse map across all stored processes
app.get('/api/reuse/sub-processes', async (_req, res) => {
    try {
        const r = await pool.query(`
            SELECT
                e.catalogue_sp_id                                           AS sp_id,
                COUNT(DISTINCT e.process_uuid)::int                        AS process_count,
                COUNT(e.element_uuid)::int                                 AS element_count,
                ARRAY_AGG(DISTINCT p.journey_id) FILTER (WHERE p.journey_id IS NOT NULL)
                                                                           AS journey_ids,
                ARRAY_AGG(DISTINCT p.process_name) FILTER (WHERE p.process_name IS NOT NULL)
                                                                           AS process_names,
                ROUND(AVG(e.match_confidence))::int                        AS avg_confidence,
                bool_or(p.process_type = 'to_be')                         AS in_to_be
            FROM bpmn_element e
            JOIN bpmn_process p ON p.process_uuid = e.process_uuid
            WHERE e.catalogue_sp_id IS NOT NULL
            GROUP BY e.catalogue_sp_id
            ORDER BY process_count DESC, element_count DESC
        `);
        res.json(r.rows);
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// ── Journey Classification API (P1) ──────────────────────────────────────────

// GET /api/journey-catalogue/classified
// Returns all as-is processes with classification + element breakdown
app.get('/api/journey-catalogue/classified', async (_req, res) => {
    try {
        const r = await pool.query(`
            SELECT
                p.process_uuid, p.process_id, p.process_name, p.file_name,
                p.process_type, p.version, p.journey_id,
                COALESCE(p.classification, 'global_standard') AS classification,
                COALESCE(p.market_code, 'GLOBAL') AS market_code,
                p.work_task_count, p.auto_task_count, p.reuse_rate_pct,
                p.auto_pct, p.potential_auto_pct,
                p.fte_saving_monthly, p.build_cost_gbp, p.loaded_at,
                COUNT(e.element_uuid)::int                                           AS element_count,
                COUNT(e.element_uuid) FILTER (WHERE e.is_automated)::int             AS already_auto,
                COUNT(e.element_uuid) FILTER (WHERE e.automation_action='automate')::int      AS can_automate,
                COUNT(e.element_uuid) FILTER (WHERE e.automation_action='keep_manual')::int   AS keep_manual,
                COUNT(e.element_uuid) FILTER (WHERE e.automation_action='call_activity')::int AS call_activity
            FROM bpmn_process p
            LEFT JOIN bpmn_element e ON e.process_uuid = p.process_uuid
            WHERE p.process_type = 'as_is'
            GROUP BY p.process_uuid
            ORDER BY p.classification, p.process_id
        `);
        res.json(r.rows);
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// GET /api/journey/:journeyId/summary
// Returns full detail for a single journey: catalogue + phases + DB processes + sprint tasks
app.get('/api/journey/:journeyId/summary', async (req, res) => {
    const { journeyId } = req.params;
    try {
        const [catR, phasesR, processesR, sprintR] = await Promise.all([
            pool.query('SELECT * FROM journey_catalogue WHERE journey_id = $1', [journeyId]),
            pool.query('SELECT * FROM market_journey_phase WHERE journey_id = $1 ORDER BY market_code', [journeyId]),
            pool.query(`
                SELECT process_uuid, process_name, process_type, version, market_code,
                       loaded_at, fte_saving_monthly, build_cost_gbp,
                       work_task_count, auto_task_count, reuse_rate_pct, potential_auto_pct
                FROM bpmn_process WHERE journey_id = $1
                ORDER BY process_type, version DESC`, [journeyId]),
            pool.query(`
                SELECT task_id, task_title, task_type, priority, status, market, pod,
                       fte_saving_monthly, build_cost_gbp, sprint_start_idx, sprint_end_idx, mvp_phase
                FROM sprint_commitment WHERE journey_id = $1
                ORDER BY mvp_phase, sprint_start_idx`, [journeyId]),
        ]);
        res.json({
            journey:      catR.rows[0] ?? null,
            phases:       phasesR.rows,
            processes:    processesR.rows,
            sprint_items: sprintR.rows,
        });
    } catch (err) {
        console.error('journey summary error', err);
        res.status(500).json({ error: 'db error' });
    }
});

// PATCH /api/process-data/process/:uuid/meta
// Update classification and market_code for a single process
app.patch('/api/process-data/process/:uuid/meta', async (req, res) => {
    const { uuid } = req.params;
    const { classification, market_code } = req.body || {};
    const VALID = ['global_standard', 'global_variant', 'market_unique'];
    if (classification && !VALID.includes(classification)) {
        return res.status(400).json({ error: 'invalid classification' });
    }
    try {
        const r = await pool.query(
            `UPDATE bpmn_process
             SET classification = COALESCE($1, classification),
                 market_code    = COALESCE($2, market_code)
             WHERE process_uuid = $3 RETURNING process_uuid`,
            [classification ?? null, market_code ?? null, uuid]
        );
        if (!r.rowCount) return res.status(404).json({ error: 'not found' });
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// ── Systems & API Coverage (P2) ───────────────────────────────────────────────

// GET /api/systems/coverage
// Returns connector catalogue with per-market build status + journey element breakdown
app.get('/api/systems/coverage', async (_req, res) => {
    try {
        const [connectors, journeys] = await Promise.all([
            pool.query(`
                SELECT
                    c.connector_id, c.connector_name, c.system, c.scope,
                    COALESCE(
                        JSON_AGG(
                            JSON_BUILD_OBJECT(
                                'market', cm.market_code,
                                'status', cm.status,
                                'built_date', cm.built_date
                            ) ORDER BY cm.market_code
                        ) FILTER (WHERE cm.market_code IS NOT NULL),
                        '[]'::json
                    ) AS market_coverage
                FROM connector_catalogue c
                LEFT JOIN connector_market cm ON cm.connector_id = c.connector_id
                GROUP BY c.connector_id, c.connector_name, c.system, c.scope
                ORDER BY c.connector_id
            `),
            pool.query(`
                SELECT
                    p.process_uuid, p.process_id, p.process_name,
                    COALESCE(p.classification, 'global_standard') AS classification,
                    COALESCE(p.market_code, 'GLOBAL') AS market_code,
                    p.fte_saving_monthly, p.build_cost_gbp, p.potential_auto_pct,
                    COUNT(e.element_uuid)::int                                        AS total_elements,
                    COUNT(e.element_uuid) FILTER (WHERE e.is_automated)::int          AS already_auto,
                    COUNT(e.element_uuid) FILTER (WHERE e.automation_action='automate')::int     AS can_automate,
                    COUNT(e.element_uuid) FILTER (WHERE e.automation_action='keep_manual')::int  AS keep_manual,
                    COUNT(e.element_uuid) FILTER (WHERE e.automation_action='call_activity')::int AS call_activity
                FROM bpmn_process p
                LEFT JOIN bpmn_element e ON e.process_uuid = p.process_uuid
                WHERE p.process_type = 'as_is'
                GROUP BY p.process_uuid
                ORDER BY p.classification, p.process_id
            `)
        ]);
        res.json({ connectors: connectors.rows, journeys: journeys.rows });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

// ── FTE Trajectory (P5) ───────────────────────────────────────────────────────

// GET /api/fte/trajectory
// Returns sprint_commitment rows for trajectory calculation + uncommitted potential
app.get('/api/fte/trajectory', async (_req, res) => {
    try {
        const [commitments, potential] = await Promise.all([
            pool.query(`
                SELECT journey_id, journey_name, market, mvp_phase,
                       sprint_start_idx, sprint_end_idx,
                       fte_saving_monthly, build_cost_gbp, status
                FROM sprint_commitment
                WHERE status != 'deferred'
                ORDER BY sprint_end_idx
            `),
            pool.query(`
                SELECT COALESCE(SUM(fte_saving_monthly), 0)::numeric(8,3) AS total
                FROM bpmn_process
                WHERE process_type = 'as_is'
                  AND (process_uuid NOT IN (
                      SELECT DISTINCT process_uuid FROM sprint_commitment
                      WHERE process_uuid IS NOT NULL AND status != 'deferred'
                  ) OR true)
            `)
        ]);
        res.json({
            commitments: commitments.rows,
            total_fte_monthly: parseFloat(potential.rows[0].total)
        });
    } catch {
        res.status(500).json({ error: 'db error' });
    }
});

app.listen(port, () => {
    console.log(`node-api listening on ${port}`);
});
