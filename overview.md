# CSIDC Land Monitoring System - Project Overview

## 🎯 What We've Built

A comprehensive **web-based monitoring system** for CSIDC (Chhattisgarh State Industrial Development Corporation) to automate compliance monitoring of industrial land allotments.

---

## ✅ Completed Features

### Backend (FastAPI + SQLAlchemy)

| Feature | Status |
|---------|--------|
| User Authentication (JWT) | ✅ Complete |
| Role-based Access Control (Admin/Analyst/Viewer) | ✅ Complete |
| Plot Management API | ✅ Complete |
| Violation Detection & Tracking API | ✅ Complete |
| Alerts & Notifications API | ✅ Complete |
| Analytics Summary API | ✅ Complete |
| PDF Report Generation | ✅ Complete |
| SQLite Database with Mock Data | ✅ Complete |

### Frontend (React + Vite + OpenLayers)

| Feature | Status |
|---------|--------|
| Login Page with Demo Credentials | ✅ Complete |
| Interactive Map with OSM/Satellite Toggle | ✅ Complete |
| Color-coded Plot Markers (Compliant/Violation/Underutilized) | ✅ Complete |
| Dashboard with Real-time Statistics | ✅ Complete |
| Plot Details Panel (Click to View) | ✅ Complete |
| Alerts Notification Dropdown | ✅ Complete |
| Analytics Page with Cost Savings | ✅ Complete |
| Reports Page with PDF Export | ✅ Complete |
| Responsive Dark Theme UI | ✅ Complete |

---

## 📁 Project Structure

```
IITR_HACKATHON_PROTOTYPE/
├── backend/
│   ├── main.py              # FastAPI app entry
│   ├── models.py            # SQLAlchemy models
│   ├── schemas.py           # Pydantic schemas
│   ├── auth.py              # JWT authentication
│   ├── database.py          # DB connection
│   ├── seed_data.py         # Mock data generator
│   └── routers/             # API endpoints
│       ├── auth.py
│       ├── plots.py
│       ├── violations.py
│       ├── alerts.py
│       ├── analytics.py
│       └── reports.py
│
├── frontend/
│   ├── src/
│   │   ├── pages/           # Dashboard, Analytics, Reports
│   │   ├── components/      # Map, Sidebar, PlotPanel, Alerts
│   │   ├── context/         # AuthContext
│   │   ├── api/             # Axios configuration
│   │   └── index.css        # Design system
│   └── package.json
│
└── README.md
```

---

## 🔧 Tech Stack

- **Backend**: Python 3.10+, FastAPI, SQLAlchemy, SQLite, JWT
- **Frontend**: React 18, Vite, OpenLayers, Axios
- **Styling**: Custom CSS with dark theme design tokens
- **Maps**: OpenLayers with OpenStreetMap + ESRI Satellite tiles (FREE, no API key)

---

## 📊 Current Data

| Metric | Value |
|--------|-------|
| Total Industrial Plots | 161 |
| Compliant Plots | 104 (64.6%) |
| Violation Plots | 35 |
| Underutilized Plots | 22 |
| Drone Verification Required | 47 |
| Industrial Areas Covered | 10 (Chhattisgarh) |

---

## 👥 Demo Users

| Role | Username | Password |
|------|----------|----------|
| Admin | admin | admin123 |
| Analyst | analyst | analyst123 |
| Viewer | viewer | viewer123 |
