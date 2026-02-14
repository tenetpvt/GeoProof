# 🔄 Complete Website Workflow

This document details the end-to-end workflow of the CSIDC Land Monitoring System, from authentication to actionable insights.

---

## 1. Authentication & Access Control

### 🔐 User Login Flow
1.  **Entry Point**: User accesses `/login`.
2.  **Credential Submission**: User enters Username/Password.
    *   *Demo Credentials*: `admin/admin123`, `analyst/analyst123`.
3.  **Backend Validation**:
    *   API verifies hash against SQLite database (`csidc_monitoring_v3.db`).
    *   Returns **JWT Access Token** + **User Role**.
4.  **Session Establishment**:
    *   Frontend stores Token in LocalStorage.
    *   Redirects to `/dashboard`.
    *   **Role Check**: Admin gets full access; Viewer gets read-only access.

---

## 2. Dashboard Initialization (The "Control Center")

### 🌍 Application Load
1.  **Theme Check**: System detects User Preference (Light/Dark Mode) and applies CSS variables.
2.  **Data Fetching (Parallel)**:
    *   `GET /plots`: Fetches all 60+ plot records.
    *   `GET /analytics/summary`: Fetches aggregate stats (Compliance %, Total Area).

### 🗺️ Map Rendering (OpenLayers)
1.  **Base Layer Initialization**: Loads OpenStreetMap (OSM) tiles.
2.  **Cluster Processing**:
    *   Groups plots by `industrial_area` (Siltara, Urla, Raipur Bypass, etc.).
    *   **Boundary Generation**: Calculates the bounding box for each cluster and draws a **Dashed Gray Boundary** around it.
3.  **Plot Visualization**:
    *   Renders specific polygons for each plot.
    *   **Color Coding**: Green (Compliant), Red (Violation), Yellow (Underutilized).
    *   **Icons**: Adds "Drone" icon for high-risk plots.

---

## 3. Monitoring & Analysis Workflow

### 🔍 Plot Inspection
1.  **Selection**: User clicks a plot marker on the map.
2.  **Focus Transition**: Map pans/zooms to the selected plot.
3.  **Sidebar Activation**: Plot Panel slides in with three tabs: **Overview, Details, AI Analyst**.

### ⚠️ Violation & Encroachment Visualization
*   **Trigger**: If the selected plot has `status: VIOLATION`.
*   **Layer Activation**:
    *   System fetches `encroachment_coordinates` from the plot data.
    *   **Visual Logic**: Renders a **Red Dashed Overlay** (scaled +25%) on top of the original plot boundary.
    *   **User Insight**: Visually confirms "This is the allotted land (Solid)" vs "This is what they occupy (Dashed)".

### 🛰️ Satellite Verification
1.  **Toggle**: User switches "Satellite" mode in the map widget.
2.  **Layer Swap**: Map replaces OSM tiles with **ESRI World Imagery**.
3.  **Visual Confirmation**: User compares the Red Dashed Overlay against the actual satellite image building footprints.

---

## 4. AI Analyst Module

### 🤖 Automated Assessment
1.  **Action**: User clicks the "AI Analyst" tab in the sidebar.
2.  **Risk Scoring**:
    *   Display **Risk Score** (0-100) based on violation type and history.
    *   Show "High Risk" / "Moderate Risk" badge.
3.  **Change Detection**:
    *   Visual comparison slider: **2020 Baseline** vs **2024 Current**.
    *   Highlights changes in vegetation or construction.
4.  **Recommendations**:
    *   AI suggests actions: "Initiate Drone Survey", "Issue Legal Notice".

---

## 5. Operational Workflows

### 🚁 Drone Dispatch Mission
1.  **Trigger**: User clicks "Plan Drone Mission" (from Plot Panel or AI Recommendation).
2.  **Planning Modal**:
    *   **Path Definition**: User clicks waypoints on a mini-map to define flight path.
    *   **Simulation**: System calculates estimated flight time and battery usage.
3.  **Execution**:
    *   User clicks "Confirm Mission".
    *   System logs the dispatch request to the database.
    *   Status updates to "Drone Verification In Progress".

### 📝 Reporting & Compliance
1.  **Navigation**: User goes to the "Reports" page.
2.  **Generation**:
    *   Selects Report Type (e.g., "Monthly Compliance Report").
    *   Clicks "Generate PDF".
3.  **Output**:
    *   Backend generates a PDF summary with charts and lists.
    *   Browser initiates download.

---

## 6. Admin Actions (Maintenance)

### ➕ Add New Plot
1.  **Action**: Admin clicks "Add Plot" button.
2.  **Input**: Enters Plot ID, Coordinates (Draw on Map), Industry Name.
3.  **Processing**: API creates new record in `v3` database. Map refreshes automatically.
