import os
from typing import Any, AsyncGenerator, Dict, List
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker

# COPILOT PROMPT:
# Build FastAPI analytics service for Control Tower.
#
# Requirements:
# - Connect to Postgres via DATABASE_URL
# - Use SQLAlchemy (async) or psycopg
# - Enable CORS for http://localhost:3000
#
# Endpoints:
# GET /health -> {"status":"ok"}
#
# GET /metrics/exec
#   Returns:
#   {
#     hero: {
#       fteImpactLatestMonthTotalRealised,
#       replicationVelocityWeeks,
#       automationCoverageGlobalPercent,
#       journeysLiveCount,
#       marketsLiveCount
#     },
#     panels: {
#       deliveryCadence,
#       industrialisation,
#       operationalImpact,
#       automationMaturity
#     }
#   }
#
# GET /metrics/central
#   Returns:
#     variationTracker,
#     versionDistribution,
#     replicationDiagnostics,
#     podScorecard,
#     automationBreakdown
#
# GET /journeys/{journeyId}/detail
#   Returns:
#     rollout timeline,
#     STP by market,
#     automation by market,
#     variations,
#     benefit deferral estimate,
#     demo narrative string
#
# POST /ingest/zeebe (protected by API_KEY_INGEST header)
#   Upsert into stp_metrics
#
# POST /ingest/automation (protected)
#   Upsert into automation_coverage
#
# Calculations:
# - Replication velocity = avg weeks for REPLICATION deployments
# - Automation global = SUM(automated)/SUM(total)
# - Weighted STP = SUM(straight_through)/SUM(total)
# - Variation index = actualReplicationWeeks / base_build_weeks
# - Benefit deferral = estimated_impact_weeks * expected_weekly_fte_release
#
# Keep code modular with functions for each metric block.
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@localhost:5432/postgres")
API_KEY_INGEST = os.getenv("API_KEY_INGEST", "")

engine: AsyncEngine = create_async_engine(DATABASE_URL, future=True)
AsyncSessionLocal = sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

app = FastAPI(title="Control Tower Analytics")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session


def require_api_key(api_key_ingest: str = Header(...)) -> None:
    if not API_KEY_INGEST or api_key_ingest != API_KEY_INGEST:
        raise HTTPException(status_code=401, detail="Unauthorized")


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
    return {
        "hero": {
            "fteImpactLatestMonthTotalRealised": 0,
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
async def metrics_central(db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    return {
        "variationTracker": {"variationIndex": await compute_variation_index(db)},
        "versionDistribution": [],
        "replicationDiagnostics": {},
        "podScorecard": {},
        "automationBreakdown": {},
    }


@app.get("/journeys/{journey_id}/detail")
async def journey_detail(journey_id: str, db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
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
    return {
        "rolloutTimeline": [],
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
    await db.execute(q, payload.dict())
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
    await db.execute(q, payload.dict())
    await db.commit()
    return {"status": "ok"}