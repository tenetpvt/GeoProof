# CSIDC Land Monitoring System - Project Overview

## 🎯 What We've Built

A comprehensive **web-based monitoring system** for CSIDC (Chhattisgarh State Industrial Development Corporation) that automates compliance monitoring of industrial land allotments using Satellite Imagery, AI Analysis, and Drone Verification.

---

## 🚀 Key Modules

### 1. Interactive Geospatial Dashboard
*   **Dynamic Map**: OpenLayers integration with dual-layer support (Standard Map / Satellite Imagery).
*   **Smart Clustering**: Visualizes industrial areas like Siltara, Urla, and the newly added **Raipur Bypass** cluster.
*   **Boundary Visualization**: Auto-generated dashed gray boundaries for industrial zones.
*   **Encroachment Detection**: AI-powered **Red Dashed Overlays** highlighting unauthorized land usage on violation plots (25% scale simulation).

### 2. AI Analyst Integration
*   **Automated Insights**: Generates compliance reports and risk assessments for selected plots.
*   **Satellite Analysis**: Compares historical vs current imagery to detect changes (simulated).

### 3. Drone Dispatch System
*   **Mission Planning**: Interactive modal to plan drone flights for verification.
*   **Flight Path Simulation**: Visualizes drone coverage area and waypoints.

### 4. Advanced UI/UX
*   **Theme System**: Fully integrated Light/Dark mode toggle with persistent preferences.
*   **Responsive Design**: Modern dashboard layout with sidebar navigation and real-time statistics.

---

## ✅ Completed Features

### Backend (FastAPI + SQLAlchemy)

| Feature | Status |
|---------|--------|
| User Authentication (JWT + Role Based) | ✅ Complete |
| Plot Management API (CRUD) | ✅ Complete |
| Violation Detection Logic | ✅ Complete |
| Alerts & Notifications System | ✅ Complete |
| Analytics Aggregation | ✅ Complete |
| PDF Report Generation | ✅ Complete |
| Database Seeding (Mock Data v3) | ✅ Complete |

### Frontend (React + Vite + OpenLayers)

| Feature | Status |
|---------|--------|
| **Authentication Flow (Login/Protect Routes)** | ✅ Complete |
| **Interactive Map with Custom Overlays** | ✅ Complete |
| **Encroachment Visualization (AI Layer)** | ✅ Complete |
| **Industrial Area Boundary Layer** | ✅ Complete |
| **Drone Dispatch Interface** | ✅ Complete |
| **AI Analyst Side Panel** | ✅ Complete |
| **Light/Dark Mode Theme Toggle** | ✅ Complete |
| **Analytics & Reports Pages** | ✅ Complete |

---

## 📁 Project Structure

```
IITR_HACKATHON_PROTOTYPE/
├── backend/
│   ├── main.py              # FastAPI app entry
│   ├── models.py            # SQLAlchemy models (Plot, User, Violation)
│   ├── schemas.py           # Pydantic schemas (Requests/Responses)
│   ├── seed_data.py         # Advanced mock data generator
│   └── routers/             # API endpoints
│
├── frontend/
│   ├── src/
│   │   ├── components/      
│   │   │   ├── Map/         # MapComponent (OpenLayers logic)
│   │   │   ├── AIAnalyst/   # AI Analysis Interface
│   │   │   ├── DroneDispatch/ # Drone Mission Modal
│   │   │   └── Sidebar/     # Navigation & Theme Toggle
│   │   ├── pages/           # Dashboard, Analytics, Reports
│   │   ├── context/         # AuthContext, ThemeContext
│   │   └── index.css        # Global Styles & Theme Variables
│   └── package.json
```

---



## 📊 Current Data (Mock)

| Metric | Value |
|--------|-------|
| Total Industrial Plots | ~60-70 |
| Violation Plots | ~15 (With Encroachment Data) |
| Industrial Areas | Siltara, Urla, Borai, Rawabhata, **Raipur Bypass** |
| Database Version | `csidc_monitoring_v3.db` |

---

## 👥 Demo Users

| Role | Username | Password | Access Level |
|------|----------|----------|--------------|
| **Admin** | `admin` | `admin123` | Full Access (Create/Delete) |
| **Analyst** | `analyst` | `analyst123` | View + Flag Violations |
| **Viewer** | `viewer` | `viewer123` | Read Only |
