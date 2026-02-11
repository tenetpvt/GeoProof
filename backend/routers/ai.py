from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from utils.gemini import analyze_plot_risk, draft_legal_notice, chat_with_data

router = APIRouter(
    prefix="/ai",
    tags=["ai"],
    responses={404: {"description": "Not found"}},
)

class PlotData(BaseModel):
    plot_id: str
    status: str
    industry_name: str
    allotted_area_sqm: float
    used_area_sqm: float
    utilization_percentage: float
    lease_paid: bool
    water_charges_paid: bool
    other_dues_clear: bool
    last_inspection_date: Optional[str] = None

class ChatRequest(BaseModel):
    query: str
    context: Dict[str, Any]
    history: List[Dict[str, str]] = []

@router.post("/analyze")
async def analyze_plot(data: PlotData):
    """
    Get a 2-sentence risk summary from Gemini.
    """
    result = analyze_plot_risk(data.dict())
    return {"summary": result}

@router.post("/draft-notice")
async def draft_notice(data: PlotData):
    """
    Draft a formal legal notice.
    """
    result = draft_legal_notice(data.dict())
    return {"notice": result}

@router.post("/chat")
async def chat(request: ChatRequest):
    """
    Chat with the plot data.
    """
    result = chat_with_data(request.history, request.query, request.context)
    return {"response": result}
