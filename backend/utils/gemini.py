import os
import time
import json
from collections import OrderedDict
from datetime import datetime
from google import genai
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("GEMINI_API_KEY")

if API_KEY:
    try:
        client = genai.Client(api_key=API_KEY)
    except Exception as e:
        client = None
        print(f"WARNING: Failed to initialize Gemini client: {e}")
else:
    client = None
    print("WARNING: GEMINI_API_KEY not found in backend/.env")

# Bounded in-memory cache
analysis_cache = OrderedDict()
MAX_ANALYSIS_CACHE = 200
CACHE_DURATION = 3600  # 1 hour
GEMINI_MODELS = ("gemini-2.5-flash", "gemini-flash-latest")


def _generate_with_fallback(contents):
    """Call Gemini using preferred models with automatic fallback if one is deprecated/unavailable."""
    last_exc = None
    for model_name in GEMINI_MODELS:
        try:
            return client.models.generate_content(model=model_name, contents=contents)
        except Exception as exc:
            last_exc = exc
            if "NOT_FOUND" in str(exc) or "404" in str(exc):
                continue
            raise
    raise last_exc

SYSTEM_INSTRUCTION = """You are an AI Compliance Analyst for CSIDC (Chhattisgarh State Industrial Development Corporation).
You monitor industrial land allotments for violations, encroachments, and financial non-compliance.
You have access to real-time plot data, violation records, and inspection history.
Be concise, professional, and data-driven. Use bullet points and bold text for emphasis.
When citing numbers, always include units. Flag critical issues prominently."""


def _build_enriched_context(plot_data, violations=None, verifications=None, satellite_scan=None):
    """Build a rich context string from plot data + related records."""
    ctx = f"""**Plot Data:**
- Plot ID: {plot_data.get('plot_id')}
- Industry: {plot_data.get('industry_name')} ({plot_data.get('industry_type', 'N/A')})
- Area: {plot_data.get('industrial_area', 'N/A')}, Sector: {plot_data.get('sector', 'N/A')}
- Status: {plot_data.get('status')}
- Allotted Area: {plot_data.get('allotted_area_sqm')} sqm
- Used Area: {plot_data.get('used_area_sqm', 0)} sqm
- Utilization: {plot_data.get('utilization_percentage', 0)}%
- Financial: Lease {'✅ Paid' if plot_data.get('lease_paid') else '❌ Pending'}, Water {'✅ Paid' if plot_data.get('water_charges_paid') else '❌ Pending'}, Other Dues {'✅ Clear' if plot_data.get('other_dues_clear') else '❌ Pending'}
- Last Inspection: {plot_data.get('last_inspection_date') or 'Never'}
- Allotment Date: {plot_data.get('allotment_date', 'N/A')}"""

    if satellite_scan:
        ctx += (
            f"\n\n**Live Sentinel-2 Satellite Scan ({satellite_scan.get('acquisition_date', 'Recent')}):**"
            f"\n- Reality Score: {satellite_scan.get('reality_score')}/100 ({satellite_scan.get('verdict')}, {satellite_scan.get('confidence')}% confidence)"
            f"\n- Built-up Cover: {satellite_scan.get('built_up_pct')}% (Baseline {satellite_scan.get('baseline_built_pct')}%)"
            f"\n- Vegetation Cover: {satellite_scan.get('vegetation_pct')}%"
            f"\n- NDVI: {satellite_scan.get('baseline_ndvi')} → {satellite_scan.get('recent_ndvi')}"
            f"\n- NDBI: {satellite_scan.get('baseline_ndbi')} → {satellite_scan.get('recent_ndbi')}"
            f"\n- Perimeter Buffer Built-up Delta: {(satellite_scan.get('perimeter_built_delta') or 0):+}%"
        )

    if violations:
        ctx += f"\n\n**Violation History ({len(violations)} records):**"
        for v in violations[:5]:
            ctx += f"\n- [{v.get('violation_type', 'unknown').upper()}] {v.get('description', 'No description')} | Severity: {v.get('severity', 'N/A')} | Status: {v.get('resolution_status', 'unresolved')} | Affected Area: {v.get('affected_area_sqm', 0)} sqm | Date: {v.get('detected_date', 'N/A')}"
    else:
        ctx += "\n\n**Violation History:** No violations on record."

    if verifications:
        ctx += f"\n\n**Field Verifications ({len(verifications)} records):**"
        for fv in verifications[:3]:
            ctx += f"\n- Verdict: {fv.get('verdict', 'N/A')} | Date: {fv.get('scheduled_date', 'N/A')} | Findings: {fv.get('findings', 'None')}"
    
    return ctx


def analyze_plot_risk(plot_data, violations=None, verifications=None, satellite_scan=None):
    """
    Generates a concise executive summary of the plot's risk status
    with enriched context from violations and verifications.
    """
    plot_id = plot_data.get('plot_id')
    
    # Build cache key that includes violation count & satellite scan id for freshness
    v_count = len(violations) if violations else 0
    s_id = satellite_scan.get('id', 0) if satellite_scan else 0
    cache_key = f"{plot_id}_v{v_count}_s{s_id}"
    
    if cache_key in analysis_cache:
        cached_item = analysis_cache[cache_key]
        if time.time() - cached_item['timestamp'] < CACHE_DURATION:
            return cached_item['summary']

    if not client:
        # Mock Response
        risk_level = "High" if str(plot_data.get('status', '')).lower() == 'violation' else "Low"
        return f"**AI Executive Summary (DEMO MODE)**\n\nThis plot is currently flagged as **{risk_level} Risk**. Utilization is at {plot_data.get('utilization_percentage')}% of allotted area. " + \
               ("Immediate action is recommended due to detected violations." if risk_level == "High" else "No significant anomalies detected in recent satellite imagery.")

    
    context = _build_enriched_context(plot_data, violations, verifications, satellite_scan)
    
    prompt = f"""{SYSTEM_INSTRUCTION}

Analyze the following plot and provide a 2-3 sentence executive summary.
Highlight the most critical risk or confirm compliance. If violations exist, mention them.

{context}

Executive Summary:"""
    
    try:
        response = _generate_with_fallback(prompt)
        summary = response.text
        analysis_cache[cache_key] = {"summary": summary, "timestamp": time.time()}
        analysis_cache.move_to_end(cache_key)
        while len(analysis_cache) > MAX_ANALYSIS_CACHE:
            analysis_cache.popitem(last=False)
        return summary
    except Exception as e:
        return f"AI Analysis Failed: {str(e)}"


def detect_anomalies(plot_data, violations=None, area_stats=None, satellite_scan=None):
    """
    AI-powered anomaly detection: flags unusual patterns in plot data.
    Returns structured JSON with anomaly findings.
    """
    if not client:
        # Mock Response
        anomalies = []
        if plot_data.get('status') == 'VIOLATION':
             anomalies.append({
                 "type": "encroachment",
                 "severity": "critical",
                 "title": "Encroachment Detected",
                 "description": "Satellite imagery shows unauthorized construction extending 15% beyond plot boundary."
             })
        if plot_data.get('utilization_percentage', 0) < 50:
             anomalies.append({
                 "type": "utilization",
                 "severity": "high",
                 "title": "Underutilization",
                 "description": f"Plot utilization ({plot_data.get('utilization_percentage')}%) is significantly below the mandatory 50% threshold."
             })
        
        return {
            "anomalies": anomalies, 
            "risk_score": 85 if anomalies else 15, 
            "overall_assessment": "Mock analysis based on plot status."
        }

    context = _build_enriched_context(plot_data, violations, satellite_scan=satellite_scan)
    
    area_context = ""
    if area_stats:
        area_context = f"""
**Area-Wide Statistics:**
- Average utilization in this area: {area_stats.get('avg_utilization', 0):.1f}%
- Total plots in area: {area_stats.get('total_plots', 0)}
- Violation rate in area: {area_stats.get('violation_rate', 0):.1f}%
- Average days since last inspection (area): {area_stats.get('avg_days_since_inspection', 0)}"""

    prompt = f"""{SYSTEM_INSTRUCTION}

Analyze the following plot data and detect anomalies or suspicious patterns.

{context}
{area_context}

Return your analysis as valid JSON with this exact structure:
{{
    "anomalies": [
        {{
            "type": "area_mismatch|financial|inspection_overdue|encroachment|utilization",
            "severity": "critical|high|medium|low",
            "title": "Short title",
            "description": "1-2 sentence explanation"
        }}
    ],
    "risk_score": 1-10,
    "overall_assessment": "1 sentence summary"
}}

Rules:
- Flag area utilization significantly above/below area average
- Flag if no inspection in >90 days
- Flag if financial dues are unpaid
- Flag any boundary violations or encroachments
- Be specific with numbers
- Return ONLY valid JSON, no markdown code blocks"""

    try:
        response = _generate_with_fallback(prompt)
        text = (response.text or "").strip()
        # Clean potential markdown wrapper
        if text.startswith("```"):
            text = text.split("\n", 1)[1] if "\n" in text else text
            text = text.rsplit("```", 1)[0]
        return json.loads(text)
    except json.JSONDecodeError:
        return {"anomalies": [{"type": "error", "severity": "low", "title": "Parse Error", "description": "Could not parse AI response"}], "risk_score": 5, "overall_assessment": response.text[:200] if response else "No response"}
    except Exception as e:
        return {"anomalies": [], "error": str(e)}


def generate_recommendations(plot_data, violations=None, verifications=None, satellite_scan=None):
    """
    AI generates prioritized action recommendations for a plot.
    """
    if not client:
        # Mock Response
        recs = []
        if str(plot_data.get('status', '')).lower() == 'violation':
            recs.append({
                "priority": 1,
                "action": "Issue Show Cause Notice",
                "description": "Initiate legal proceedings for encroachment violation.",
                "category": "enforcement",
                "urgency": "immediate"
            })
            recs.append({
                "priority": 2,
                "action": "Schedule Drone Survey",
                "description": "Verify extent of encroachment with high-res drone imagery.",
                "category": "inspection",
                "urgency": "this_week"
            })
        else:
            recs.append({
                "priority": 1,
                "action": "Routine Monitoring",
                "description": "Continue quarterly satellite surveillance.",
                "category": "monitoring",
                "urgency": "routine"
            })
        return {"recommendations": recs}

    context = _build_enriched_context(plot_data, violations, verifications, satellite_scan)

    prompt = f"""{SYSTEM_INSTRUCTION}

Based on the following plot data, generate 3-5 prioritized action recommendations.

{context}

Return valid JSON with this exact structure:
{{
    "recommendations": [
        {{
            "priority": 1,
            "action": "Short action title",
            "description": "1-2 sentence explanation",
            "category": "enforcement|inspection|financial|monitoring",
            "urgency": "immediate|this_week|this_month|routine"
        }}
    ]
}}

Rules:
- Order by priority (1 = highest)
- Be specific and actionable
- Reference actual data values
- Return ONLY valid JSON, no markdown code blocks"""

    try:
        response = _generate_with_fallback(prompt)
        text = (response.text or "").strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[1] if "\n" in text else text
            text = text.rsplit("```", 1)[0]
        return json.loads(text)
    except json.JSONDecodeError:
        return {"recommendations": [{"priority": 1, "action": "Review Manually", "description": response.text[:200] if response else "AI response could not be parsed", "category": "monitoring", "urgency": "routine"}]}
    except Exception as e:
        return {"recommendations": [], "error": str(e)}


def draft_legal_notice(plot_data):
    """Generates a formal legal notice based on violations."""
    if not client:
        # Mock Response
        return f"""
**SHOW CAUSE NOTICE**
**Ref:** CSIDC/LEGAL/{plot_data.get('plot_id')}/2024
**Date:** {datetime.now().strftime('%d %B, %Y')}

To,
The Allottee,
M/s {plot_data.get('industry_name')}
Plot No: {plot_data.get('plot_id')}
{plot_data.get('industrial_area')}

**SUB: REMOVAL OF ENCROACHMENT / EXPLANATION REGARDING VIOLATION**

Whereas, it has been observed during satellite monitoring that you have encroached upon adjacent land/green belt area, which is in violation of Clause 14 of the Industrial Land Allotment Act.

You are hereby directed to remove the said encroachment within 15 days of receipt of this notice OR submit a written explanation to the undersigned.

Failure to comply may result in cancellation of lease and forfeiture of deposit.

Authorized Signatory,
CSIDC Regional Office
"""

    prompt = f"""{SYSTEM_INSTRUCTION}

Draft a formal "Show Cause Notice" for the following industrial plot.

Plot Details:
- ID: {plot_data.get('plot_id')}
- Industry: {plot_data.get('industry_name')}
- Violation Type: {plot_data.get('status')}
- Utilization: {plot_data.get('utilization_percentage')}%
- Outstanding Dues: { 'Yes' if not plot_data.get('lease_paid') or not plot_data.get('water_charges_paid') else 'None' }

Requirements:
- Professional, legal tone
- Cite "Clause 14 of Industrial Land Allotment Act"
- Demand explanation within 15 days
- Format with placeholders for Date and Ref No."""
    
    try:
        response = _generate_with_fallback(prompt)
        return response.text
    except Exception as e:
        return f"AI Draft Failed: {str(e)}"


def chat_with_data(history, query, plot_context, violations=None, satellite_scan=None):
    """
    Multi-turn chat with enriched plot context.
    Uses conversation history for continuity.
    """
    if not client:
        return f"**AI Assistant (Demo):** I can answer questions about **{plot_context.get('industry_name') if isinstance(plot_context, dict) else 'this plot'}**. Try asking about violations, utilization, or compliance history."
    
    # Build enriched context
    if isinstance(plot_context, dict):
        context_str = _build_enriched_context(plot_context, violations, satellite_scan=satellite_scan)
    else:
        context_str = str(plot_context)
    
    # Build multi-turn contents
    contents = []
    
    # System context as first message
    contents.append(f"""{SYSTEM_INSTRUCTION}

You have access to the following data:

{context_str}

Answer questions based on this data. Be concise, use bullet points for lists, and **bold** key values.
If asked about something not in the data, say so clearly. Suggest relevant follow-up questions when appropriate.""")
    
    # Add conversation history
    for msg in history[-6:]:  # Keep last 6 messages for context window
        role = msg.get('role', 'user')
        content = msg.get('content', '')
        if role == 'ai':
            contents.append(f"Assistant: {content}")
        else:
            contents.append(f"User: {content}")
    
    # Add current query
    contents.append(f"User: {query}")
    
    try:
        response = _generate_with_fallback("\n\n".join(contents))
        return response.text
    except Exception as e:
        return f"AI Chat Failed: {str(e)}"


def extract_deed_data(file_bytes, mime_type):
    """Extracts structured data from a lease deed image/PDF using Gemini Vision."""
    if not client:
        return {
            "allottee_name": "Demo Industry Pvt Ltd", 
            "plot_no": "A-123", 
            "industry_name": "Demo Steel Works", 
            "industry_type": "Steel", 
            "sector": "Heavy", 
            "allotted_area_sqm": 5000, 
            "allotment_date": "2015-01-01", 
            "lease_paid": True
        }

    prompt = """
    Extract the following details from this Lease Deed document and return them in strict JSON format:
    - allottee_name (string)
    - plot_no (string)
    - industry_name (string)
    - industry_type (string, e.g. "Steel", "Food Processing")
    - sector (string)
    - allotted_area_sqm (number)
    - used_area_sqm (number, if mentioned, else null)
    - allotment_date (YYYY-MM-DD string)
    - lease_paid (boolean, true if mentioned as paid/clear)
    - water_charges_paid (boolean, true if mentioned as paid/clear)
    - other_dues_clear (boolean, true if mentioned as paid/clear)
    
    If a field is missing, return null. Do not include markdown formatting like ```json or ```.
    """
    
    try:
        response = _generate_with_fallback([
            genai.types.Part.from_bytes(data=file_bytes, mime_type=mime_type),
            prompt
        ])
        text = (response.text or "").strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[1] if "\n" in text else text
            text = text.rsplit("```", 1)[0].strip()
        return json.loads(text)
    except Exception as e:
        print(f"Extraction Error: {e}")
        return {"error": f"Extraction Failed: {str(e)}"}
