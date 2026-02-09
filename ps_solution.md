# Problem Statement Solution

## 🎯 Problem Statement (CSIDC Hackathon)

**Automated Monitoring and Compliance of Industrial Land Allotments**

CSIDC manages 10,000+ industrial plots across Chhattisgarh. Manual monitoring is:
- Time-consuming and expensive
- Prone to human error
- Unable to detect violations in real-time
- Lacks historical tracking

---

## 💡 Our Solution

A **web-based satellite monitoring platform** that automates compliance verification using image comparison technology.

---

## 🔄 Complete System Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    DATA INGESTION LAYER                         │
├─────────────────────────────────────────────────────────────────┤
│  Satellite Imagery    →    Plot Boundaries    →    GIS Data     │
│  (Sentinel-2/Landsat)      (Shapefiles)           (Coordinates) │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                   ANALYSIS ENGINE (Phase 2-4)                   │
├─────────────────────────────────────────────────────────────────┤
│  1. Image Preprocessing     →  Cloud removal, normalization     │
│  2. Change Detection        →  Compare before/after images      │
│  3. Violation Detection     →  Encroachment, unauthorized build │
│  4. Area Calculation        →  Actual vs. allotted land usage   │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                   WEB APPLICATION (Current Phase)               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐    ┌─────────────────┐                    │
│  │   LOGIN PAGE    │───▶│   DASHBOARD     │                    │
│  │  (JWT Auth)     │    │  - Stats Cards  │                    │
│  └─────────────────┘    │  - Interactive  │                    │
│                         │    Map (OL)     │                    │
│                         │  - Alerts Bell  │                    │
│                         └───────┬─────────┘                    │
│                                 │                               │
│         ┌───────────────────────┼───────────────────────┐      │
│         ▼                       ▼                       ▼      │
│  ┌─────────────┐    ┌─────────────────┐    ┌─────────────┐    │
│  │  ANALYTICS  │    │   PLOT PANEL    │    │   REPORTS   │    │
│  │  - Summary  │    │  - Plot Details │    │  - PDF Gen  │    │
│  │  - Drone $  │    │  - Violations   │    │  - History  │    │
│  │  - Area-wise│    │  - Actions      │    │  - Filters  │    │
│  └─────────────┘    └─────────────────┘    └─────────────┘    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🗺️ Dashboard User Flow

### 1. Login
```
User → Enter Credentials → JWT Token → Redirect to Dashboard
```

### 2. View Dashboard
```
Dashboard loads → Fetch API data → Display:
  ├── Stats (Total, Compliant, Violations, Drone Required)
  ├── Map (OpenLayers with plot markers)
  └── Alerts notification bell
```

### 3. Interact with Map
```
User clicks plot marker → Popup shows plot ID
                       → Side panel opens with:
                          ├── Industry details
                          ├── Land area (allotted vs actual)
                          ├── Financial status
                          ├── Violation history
                          └── Action buttons (Admin only)
```

### 4. Filter & Analyze
```
Filter buttons → Show only Compliant/Violation/Underutilized
Analytics page → View area-wise breakdown
             → See drone cost savings calculation
```

### 5. Generate Reports
```
Reports page → Select report type → Generate PDF
           → Download compliance certificates
           → View report history
```

---

## 🎨 Color-Coding System

| Status | Color | Meaning |
|--------|-------|---------|
| 🟢 Compliant | Green (#10b981) | Land usage within allotted bounds |
| 🔴 Violation | Red (#ef4444) | Encroachment or unauthorized construction |
| 🟡 Underutilized | Yellow (#f59e0b) | <50% of allotted land being used |
| 🚁 Drone Required | Badge | High-risk plot needs physical verification |

---

## 💰 Value Proposition

### Without Our System
- Manual inspection cost: ₹5,000-10,000 per plot
- Time per plot: 2-3 days
- 10,000 plots = ₹5-10 Crore + 2-3 years

### With Our System
- Satellite monitoring: ₹500 per plot
- Time per plot: Instant (automated)
- 10,000 plots = ₹50 Lakh + 1 month

**Savings: ~₹4.5 Crore + 95% time reduction**

---

## 🔐 Role-Based Access

| Role | Permissions |
|------|------------|
| **Admin** | Full CRUD, user management, report generation |
| **Analyst** | View plots, update violations, generate reports |
| **Viewer** | View-only access to dashboard and analytics |
