import os
from google import genai
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("GEMINI_API_KEY")

if not API_KEY:
    print("No API key found")
    exit()

client = genai.Client(api_key=API_KEY)

try:
    print("Listing models...")
    # The new SDK might have a different way to list models, let's try the standard way or inspect client
    # For google-genai, it is client.models.list()
    for m in client.models.list():
        if "gemini" in m.name:
            print(f"- {m.name} ({m.display_name})")
except Exception as e:
    print(f"Error listing models: {e}")
