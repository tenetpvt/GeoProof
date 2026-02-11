
import os
import sys

# Add backend directory to path so we can import utils
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__))))

from utils.gemini import analyze_plot_risk, draft_legal_notice, chat_with_data

# Mock data for testing
mock_plot = {
    'plot_id': 'TEST-PLOT-001',
    'status': 'Violation',
    'utilization_percentage': 45.5,
    'allotted_area_sqm': 1000,
    'used_area_sqm': 455,
    'lease_paid': False,
    'water_charges_paid': True,
    'other_dues_clear': True,
    'last_inspection_date': '2023-10-15',
    'industry_name': 'Test Industries Ltd.'
}

print("--- Testing analyze_plot_risk ---")
try:
    summary = analyze_plot_risk(mock_plot)
    print("Summary Result:", summary)
except Exception as e:
    print("Summary Failed:", e)

print("\n--- Testing chat_with_data ---")
try:
    chat_response = chat_with_data([], "What are the risks?", mock_plot)
    print("Chat Result:", chat_response)
except Exception as e:
    print("Chat Failed:", e)
