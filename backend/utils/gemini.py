import os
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

# Simple in-memory cache: { "plot_id": { "summary": "...", "timestamp": time.time() } }
import time
analysis_cache = {}
CACHE_DURATION = 3600  # 1 hour

def analyze_plot_risk(plot_data):
    """
    Generates a 2-sentence executive summary of the plot's risk status.
    Implements caching to prevent 429 quota exhaustion.
    """
    plot_id = plot_data.get('plot_id')
    
    # Check cache
    if plot_id in analysis_cache:
        cached_item = analysis_cache[plot_id]
        if time.time() - cached_item['timestamp'] < CACHE_DURATION:
            print(f"DEBUG: Returning cached AI summary for {plot_id}")
            return cached_item['summary']

    if not client:
        return "AI Analysis Unavailable: API Key missing or invalid."
    
    prompt = f"""
    Act as a senior industrial land auditor. Analyze the following plot data and provide a strictly 2-sentence executive summary highlighting the key risks or confirming compliance.
    
    Data:
    - Plot ID: {plot_id}
    - Status: {plot_data.get('status')}
    - Utilization: {plot_data.get('utilization_percentage')}% (Allotted: {plot_data.get('allotted_area_sqm')} sqm, Used: {plot_data.get('used_area_sqm')} sqm)
    - Dues: Lease Paid: {plot_data.get('lease_paid')}, Water: {plot_data.get('water_charges_paid')}, Other: {plot_data.get('other_dues_clear')}
    - Last Inspection: {plot_data.get('last_inspection_date')}
    
    Summary:
    """
    
    try:
        response = client.models.generate_content(
            model='gemini-2.5-flash', 
            contents=prompt
        )
        summary = response.text
        
        # Save to cache
        analysis_cache[plot_id] = {
            "summary": summary,
            "timestamp": time.time()
        }
        return summary
    except Exception as e:
        return f"AI Analysis Failed: {str(e)}"

def draft_legal_notice(plot_data):
    """
    Generates a formal legal notice based on violations.
    """
    if not client:
        return "AI Draft Unavailable: API Key missing or invalid."

    prompt = f"""
    Act as a legal officer for CSIDC (Chhattisgarh State Industrial Development Corporation). 
    Draft a formal "Show Cause Notice" for the following industrial plot.
    
    Plot Details:
    - ID: {plot_data.get('plot_id')}
    - Industry: {plot_data.get('industry_name')}
    - Violation Type: {plot_data.get('status')}
    - Utilization: {plot_data.get('utilization_percentage')}%
    - Outstanding Dues: { 'Yes' if not plot_data.get('lease_paid') or not plot_data.get('water_charges_paid') else 'None' }
    
    Requirements:
    - Professional, legal tone.
    - Cite "Clause 14 of Industrial Land Allotment Act".
    - Demand explanation within 15 days.
    - Format with placeholders for Date and Ref No.
    """
    
    try:
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt
        )
        return response.text
    except Exception as e:
        return f"AI Draft Failed: {str(e)}"

def chat_with_data(history, query, plot_context):
    """
    Handles conversational queries about the plot.
    """
    if not client:
        return "AI Chat Unavailable: API Key missing or invalid."
        
    context_str = str(plot_context)
    
    prompt = f"""
    You are an AI Analyst for an Industrial Land Monitoring Dashboard. You have access to the following plot data:
    {context_str}
    
    User Query: {query}
    
    Answer concisely and professionally based ONLY on the data provided. If the answer isn't in the data, say so.
    """
    
    try:
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt
        )
        return response.text
    except Exception as e:
        return f"AI Chat Failed: {str(e)}"

def extract_deed_data(file_bytes, mime_type):
    """
    Extracts structured data from a lease deed image/PDF using Gemini Vision.
    """
    if not client:
        return {"error": "AI API Key missing"}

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
        # Create the content part for the file
        # The new SDK supports bytes directly in some methods or requires wrapping.
        # Let's check the google-genai SDK usage. 
        # Usually it is types.Part.from_bytes(data, mime_type) if using the low level or just a list of parts.
        # For simplicity with the client.models.generate_content, we can pass the bytes object if it's an image.
        
        # We need to construct the content properly for multimedia
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=[
                genai.types.Part.from_bytes(data=file_bytes, mime_type=mime_type),
                prompt
            ]
        )
        return response.text
    except Exception as e:
        print(f"Extraction Error: {e}")
        return {"error": f"Extraction Failed: {str(e)}"}
