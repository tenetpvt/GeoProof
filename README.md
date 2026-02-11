# CSIDC Land Monitoring System

An automated system for monitoring industrial land allotments using satellite imagery and drone validation.

## 🚀 Quick Start

### 1. Prerequisites
- **Python 3.10+** (Stable version recommended. **Do not use Python 3.14 alpha**)
- **Node.js 18+**

### 2. Backend Setup
```bash
cd backend
# Create virtual environment (optional but recommended)
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/Mac:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Seed demo data
python seed_data.py

# Run server
uvicorn main:app --reload --port 8000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

### 4. Access
- **Dashboard:** http://localhost:5173
- **API Docs:** http://localhost:8000/docs

---

## 🛠 Troubleshooting

### Python/Pip Issues
If you see `ModuleNotFoundError: No module named 'pip'` or errors with `uvicorn`:
1. **Uninstall Python 3.14** (it's an unstable alpha version).
2. **Install Python 3.11 or 3.12** from [python.org](https://www.python.org/downloads/).
3. Ensure **"Add Python to PATH"** is checked during installation.
4. Try reinstalling pip:
   ```bash
   python -m ensurepip --upgrade
   ```

### "Metadata Generation Failed"
This usually happens with older pip versions or conflicting packages.
```bash
python -m pip install --upgrade pip
pip install -r requirements.txt
```

---

## 👥 Demo Credentials

| Role | Username | Password |
|------|----------|----------|
| **Admin** | `admin` | `admin123` |
| **Analyst** | `analyst` | `analyst123` |
| **Viewer** | `viewer` | `viewer123` |


# run the project

# Backend
cd backend
python -m uvicorn main:app --reload --port 8000
# Frontend
cd frontend
npm run dev
