
import requests

# URL of the backend endpoint
url = 'http://localhost:8000/ai/extract-deed'

# Path to the mock deed image (update with the correct path if different)
# We need to use the one we just took a screenshot of
image_path = r'C:\Users\Tenet\.gemini\antigravity\brain\ba0142e0-c8a8-460e-8e98-be48845aff4d\mock_lease_deed_v2_1770905863057.png'

try:
    with open(image_path, 'rb') as f:
        files = {'file': ('mock_lease_deed.png', f, 'image/png')}
        print(f"Sending {image_path} to {url}...")
        response = requests.post(url, files=files)
        
    if response.status_code == 200:
        print("Success! Extracted Data:")
        print(response.json())
    else:
        print(f"Error: {response.status_code}")
        print(response.text)
except Exception as e:
    print(f"Failed to test extraction: {e}")
