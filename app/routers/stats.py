from fastapi import APIRouter, Depends

from app.database import SessionDep
from app.dependencies import require_admin
from app.schemas.stats import OverviewStats
from app.services import stats_service

router = APIRouter(prefix="/stats", tags=["Statistics (admin)"], dependencies=[Depends(require_admin)])


@router.get("/overview", response_model=OverviewStats)
def get_overview(db: SessionDep):
    """Totals, revenue, orders by status and the top restaurants."""
    return stats_service.overview(db)
