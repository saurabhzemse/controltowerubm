import os
from typing import Any, AsyncGenerator, Dict, List
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/postgres")
API_KEY_INGEST = os.getenv("API_KEY_INGEST", "")
ANALYTICS_INTERNAL_KEY = os.getenv("ANALYTICS_INTERNAL_KEY", "")

engine: AsyncEngine = create_async_engine(DATABASE_URL, future=True)
AsyncSessionLocal = sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

app = FastAPI(title="Control Tower Analytics")

_cors_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session


def require_api_key(api_key_ingest: str = Header(...)) -> None:
    if not API_KEY_INGEST or api_key_ingest != API_KEY_INGEST:
        raise HTTPException(status_code=401, detail="Unauthorized")


def require_internal_key(x_internal_key: str = Header(default="")) -> None:
    if ANALYTICS_INTERNAL_KEY and x_internal_key != ANALYTICS_INTERNAL_KEY:
        raise HTTPException(status_code=403, detail="Forbidden")


class ZeebeIngest(BaseModel):
    journey_id: str
    market: str
    total: int
    straight_through: int
    replication_weeks: float
    base_build_weeks: float
    estimated_impact_weeks: float
    expected_weekly_fte_release: float


class AutomationIngest(BaseModel):
    journey_id: str
    market: str
    automated: int
    total: int


@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok"}


async def compute_fte_latest_month_realised(db: AsyncSession) -> float:
    q = text("""
        SELECT COALESCE(SUM(realised_fte), 0)
        FROM fte_impact
        WHERE DATE_TRUNC('month', validation_month) = (
            SELECT DATE_TRUNC('month', MAX(validation_month)) FROM fte_impact
        )
    """)
    return float((await db.execute(q)).scalar() or 0)


async def compute_replication_velocity_weeks(db: AsyncSession) -> float:
    q = text("SELECT COALESCE(AVG(replication_weeks),0) FROM stp_metrics")
    return float((await db.execute(q)).scalar() or 0)


async def compute_automation_global_percent(db: AsyncSession) -> float:
    q = text("SELECT COALESCE(SUM(automated),0), COALESCE(SUM(total),0) FROM automation_coverage")
    row = (await db.execute(q)).first()
    automated, total = row if row else (0, 0)
    return float(automated) / total * 100 if total else 0.0


async def compute_weighted_stp(db: AsyncSession) -> float:
    q = text("SELECT COALESCE(SUM(straight_through),0), COALESCE(SUM(total),0) FROM stp_metrics")
    row = (await db.execute(q)).first()
    stp, total = row if row else (0, 0)
    return float(stp) / total * 100 if total else 0.0


async def compute_variation_index(db: AsyncSession) -> float:
    q = text("SELECT COALESCE(AVG(replication_weeks / NULLIF(base_build_weeks,0)),0) FROM stp_metrics")
    return float((await db.execute(q)).scalar() or 0)


async def compute_benefit_deferral(db: AsyncSession) -> float:
    q = text(
        "SELECT COALESCE(SUM(estimated_impact_weeks * expected_weekly_fte_release),0) "
        "FROM stp_metrics"
    )
    return float((await db.execute(q)).scalar() or 0)


async def fetch_markets_live(db: AsyncSession) -> int:
    q = text("SELECT COUNT(DISTINCT market) FROM stp_metrics")
    return int((await db.execute(q)).scalar() or 0)


async def fetch_journeys_live(db: AsyncSession) -> int:
    q = text("SELECT COUNT(DISTINCT journey_id) FROM stp_metrics")
    return int((await db.execute(q)).scalar() or 0)


@app.get("/metrics/exec")
async def metrics_exec(db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    replication_velocity = await compute_replication_velocity_weeks(db)
    automation_global = await compute_automation_global_percent(db)
    weighted_stp = await compute_weighted_stp(db)
    fte_latest = await compute_fte_latest_month_realised(db)
    return {
        "hero": {
            "fteImpactLatestMonthTotalRealised": fte_latest,
            "replicationVelocityWeeks": replication_velocity,
            "automationCoverageGlobalPercent": automation_global,
            "journeysLiveCount": await fetch_journeys_live(db),
            "marketsLiveCount": await fetch_markets_live(db),
        },
        "panels": {
            "deliveryCadence": {"weightedSTP": weighted_stp},
            "industrialisation": {},
            "operationalImpact": {"benefitDeferral": await compute_benefit_deferral(db)},
            "automationMaturity": {"automationGlobalPercent": automation_global},
        },
    }


@app.get("/metrics/central")
async def metrics_central(db: AsyncSession = Depends(get_db), _: None = Depends(require_internal_key)) -> Dict[str, Any]:
    return {
        "variationTracker": {"variationIndex": await compute_variation_index(db)},
        "versionDistribution": [],
        "replicationDiagnostics": {},
        "podScorecard": {},
        "automationBreakdown": {},
    }


@app.get("/journeys/{journey_id}/detail")
async def journey_detail(journey_id: str, db: AsyncSession = Depends(get_db), _: None = Depends(require_internal_key)) -> Dict[str, Any]:
    q = text(
        "SELECT market, total, straight_through, automated, replication_weeks, base_build_weeks "
        "FROM stp_metrics LEFT JOIN automation_coverage USING (journey_id, market) "
        "WHERE journey_id = :journey_id"
    )
    rows = (await db.execute(q, {"journey_id": journey_id})).all()
    stp_by_market = []
    automation_by_market = []
    variations = []
    for r in rows:
        market, total, stp, automated, replication_weeks, base_build_weeks = r
        stp_pct = (stp / total * 100) if total else 0
        auto_pct = (automated / total * 100) if total else 0
        variation = (replication_weeks / base_build_weeks) if base_build_weeks else 0
        stp_by_market.append({"market": market, "stpPercent": stp_pct})
        automation_by_market.append({"market": market, "automationPercent": auto_pct})
        variations.append({"market": market, "variationIndex": variation})

    rollout_q = text("""
        SELECT market_code, phase, sprint_start, mvp1_target, mvp1_actual
        FROM market_journey_phase
        WHERE journey_id = :journey_id
        ORDER BY market_code
    """)
    rollout_rows = (await db.execute(rollout_q, {"journey_id": journey_id})).all()
    rollout_timeline = [
        {
            "market": r.market_code,
            "phase": r.phase,
            "sprintStart": str(r.sprint_start) if r.sprint_start else None,
            "mvp1Target": str(r.mvp1_target) if r.mvp1_target else None,
            "mvp1Actual": str(r.mvp1_actual) if r.mvp1_actual else None,
        }
        for r in rollout_rows
    ]
    return {
        "rolloutTimeline": rollout_timeline,
        "stpByMarket": stp_by_market,
        "automationByMarket": automation_by_market,
        "variations": variations,
        "benefitDeferralEstimate": await compute_benefit_deferral(db),
        "demoNarrative": f"Journey {journey_id} metrics summary.",
    }


@app.post("/ingest/zeebe")
async def ingest_zeebe(payload: ZeebeIngest, db: AsyncSession = Depends(get_db), _: None = Depends(require_api_key)) -> Dict[str, str]:
    q = text(
        "INSERT INTO stp_metrics (journey_id, market, total, straight_through, replication_weeks, "
        "base_build_weeks, estimated_impact_weeks, expected_weekly_fte_release) "
        "VALUES (:journey_id, :market, :total, :straight_through, :replication_weeks, "
        ":base_build_weeks, :estimated_impact_weeks, :expected_weekly_fte_release) "
        "ON CONFLICT (journey_id, market) DO UPDATE SET "
        "total=EXCLUDED.total, straight_through=EXCLUDED.straight_through, "
        "replication_weeks=EXCLUDED.replication_weeks, base_build_weeks=EXCLUDED.base_build_weeks, "
        "estimated_impact_weeks=EXCLUDED.estimated_impact_weeks, "
        "expected_weekly_fte_release=EXCLUDED.expected_weekly_fte_release"
    )
    await db.execute(q, payload.model_dump())
    await db.commit()
    return {"status": "ok"}


@app.post("/ingest/automation")
async def ingest_automation(payload: AutomationIngest, db: AsyncSession = Depends(get_db), _: None = Depends(require_api_key)) -> Dict[str, str]:
    q = text(
        "INSERT INTO automation_coverage (journey_id, market, automated, total) "
        "VALUES (:journey_id, :market, :automated, :total) "
        "ON CONFLICT (journey_id, market) DO UPDATE SET "
        "automated=EXCLUDED.automated, total=EXCLUDED.total"
    )
    await db.execute(q, payload.model_dump())
    await db.commit()
    return {"status": "ok"}


# ── Portfolio endpoints ────────────────────────────────────────────────────

@app.get("/portfolio/matrix")
async def portfolio_matrix(db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    """Journey × Market phase matrix with FTE sums per market."""
    q = text("""
        SELECT
            jc.journey_id,
            jc.journey_name,
            jc.category,
            jc.target_fte_save,
            mjp.market_code,
            mjp.phase,
            mjp.pod,
            mjp.mvp1_target,
            mjp.mvp1_actual,
            mjp.realised_fte,
            mjp.target_fte
        FROM journey_catalogue jc
        LEFT JOIN market_journey_phase mjp USING (journey_id)
        ORDER BY jc.category, jc.journey_id, mjp.market_code
    """)
    rows = (await db.execute(q)).all()

    journeys: Dict[str, Any] = {}
    for r in rows:
        jid = r.journey_id
        if jid not in journeys:
            journeys[jid] = {
                "journey_id": jid,
                "journey_name": r.journey_name,
                "category": r.category,
                "target_fte_save": float(r.target_fte_save or 0),
                "markets": {},
            }
        if r.market_code:
            journeys[jid]["markets"][r.market_code] = {
                "phase": r.phase,
                "pod": r.pod,
                "mvp1_target": str(r.mvp1_target) if r.mvp1_target else None,
                "mvp1_actual": str(r.mvp1_actual) if r.mvp1_actual else None,
                "realised_fte": float(r.realised_fte or 0),
                "target_fte": float(r.target_fte or 0),
            }

    # Market-level summaries
    market_summary_q = text("""
        SELECT market_code,
               COUNT(*) FILTER (WHERE phase NOT IN ('not_started')) AS active,
               COUNT(*) FILTER (WHERE phase IN ('mvp1_live','mvp2_live','mvp3_live','scaled')) AS live,
               SUM(realised_fte) AS realised_fte,
               SUM(target_fte) AS target_fte
        FROM market_journey_phase
        GROUP BY market_code
    """)
    mkt_rows = (await db.execute(market_summary_q)).all()
    market_summary = {
        r.market_code: {
            "active": r.active,
            "live": r.live,
            "realised_fte": float(r.realised_fte or 0),
            "target_fte": float(r.target_fte or 0),
        }
        for r in mkt_rows
    }

    return {"journeys": list(journeys.values()), "market_summary": market_summary}


@app.get("/portfolio/subprocesses")
async def portfolio_subprocesses(db: AsyncSession = Depends(get_db)) -> List[Dict[str, Any]]:
    """Sub-process catalogue with journey usage counts."""
    q = text("""
        SELECT
            sc.subprocess_id,
            sc.subprocess_name,
            sc.description,
            sc.built_in_market,
            sc.connector_needed,
            sc.market_agnostic,
            COUNT(sjm.journey_id) AS journey_count
        FROM subprocess_catalogue sc
        LEFT JOIN subprocess_journey_map sjm USING (subprocess_id)
        GROUP BY sc.subprocess_id
        ORDER BY journey_count DESC
    """)
    rows = (await db.execute(q)).all()
    return [
        {
            "subprocess_id": r.subprocess_id,
            "subprocess_name": r.subprocess_name,
            "description": r.description,
            "built_in_market": r.built_in_market,
            "connector_needed": r.connector_needed,
            "market_agnostic": r.market_agnostic,
            "journey_count": r.journey_count,
        }
        for r in rows
    ]


@app.get("/portfolio/connectors")
async def portfolio_connectors(db: AsyncSession = Depends(get_db)) -> List[Dict[str, Any]]:
    """Connector registry with market availability matrix."""
    q = text("""
        SELECT
            cc.connector_id,
            cc.connector_name,
            cc.system,
            cc.scope,
            cc.subprocess_id,
            cm.market_code,
            cm.status,
            cm.built_date
        FROM connector_catalogue cc
        LEFT JOIN connector_market cm USING (connector_id)
        ORDER BY cc.scope DESC, cc.connector_id, cm.market_code
    """)
    rows = (await db.execute(q)).all()
    connectors: Dict[str, Any] = {}
    for r in rows:
        cid = r.connector_id
        if cid not in connectors:
            connectors[cid] = {
                "connector_id": cid,
                "connector_name": r.connector_name,
                "system": r.system,
                "scope": r.scope,
                "subprocess_id": r.subprocess_id,
                "markets": {},
            }
        if r.market_code:
            connectors[cid]["markets"][r.market_code] = {
                "status": r.status,
                "built_date": str(r.built_date) if r.built_date else None,
            }
    return list(connectors.values())


@app.get("/portfolio/fte-summary")
async def portfolio_fte_summary(db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    """Global FTE saves: realised vs target breakdown."""
    q = text("""
        SELECT
            SUM(realised_fte) AS global_realised,
            SUM(target_fte)   AS global_target,
            COUNT(*) FILTER (WHERE phase IN ('mvp1_live','mvp2_live','mvp3_live','scaled')) AS journeys_live,
            COUNT(*) FILTER (WHERE phase IN ('mvp1_progress','scaling'))                   AS journeys_inflight,
            COUNT(DISTINCT market_code) FILTER (WHERE phase != 'not_started')              AS markets_active
        FROM market_journey_phase
    """)
    row = (await db.execute(q)).first()
    catalogue_target_q = text("SELECT COALESCE(SUM(target_fte_save), 1400) FROM journey_catalogue")
    catalogue_target = float((await db.execute(catalogue_target_q)).scalar() or 1400)
    return {
        "globalRealised": float(row.global_realised or 0),
        "globalTarget":   float(row.global_target or 0),
        "hardcodedTarget": catalogue_target,
        "journeysLive":    row.journeys_live or 0,
        "journeysInflight":row.journeys_inflight or 0,
        "marketsActive":   row.markets_active or 0,
    }