# 🛠️ Tech Stack & Architecture

## 🚀 Overview

This project is built using a modern, scalable stack designed for rapid prototyping and robust backend management. The architecture separates concerns between a Python/FastAPI backend and a React/Vite frontend.

---

## 🖥️ Frontend (Client Side)

*   **Framework**: [React 18](https://react.dev/)
*   **Build Tool**: [Vite](https://vitejs.dev/) (Fast HMR & Optimized Builds)
*   **Language**: JavaScript (ES6+)
*   **State Management**: React Context API (`AuthContext`, `ThemeContext`)
*   **Routing**: `react-router-dom` (v6)
*   **HTTP Client**: [Axios](https://axios-http.com/) (with Interceptors for JWT)

### 🎨 UI & Styling
*   **Styling**: CSS Modules + Global CSS Variables (Theming)
*   **Icons**: [Lucide React](https://lucide.dev/) (Modern SVG Icons)
*   **Charts**: [Recharts](https://recharts.org/) (Responsive D3-based charting)
*   **Notifications**: `react-hot-toast`

### 🗺️ Geospatial / Maps
*   **Map Engine**: [OpenLayers](https://openlayers.org/) (v7+)
*   **Data Formats**: GeoJSON (Plots, Polygons)
*   **Tile Layers**:
    *   OpenStreetMap (Standard)
    *   ESRI World Imagery (Satellite)

---

## ⚙️ Backend (Server Side)

*   **Framework**: [FastAPI](https://fastapi.tiangolo.com/) (Python 3.10+)
*   **Server**: Uvicorn (ASGI)
*   **Authentication**: OAuth2 with JWT (JSON Web Tokens)
*   **Data Validation**: Pydantic (Type Hints & Schema Validation)

### 🗄️ Database & ORM
*   **Database**: SQLite (File-based: `csidc_monitoring_v3.db`)
    *   *Chosen for prototype portability. Can be easily migrated to PostgreSQL.*
*   **ORM**: [SQLAlchemy](https://www.sqlalchemy.org/) (v1.4+)
*   **Migrations**: Alembic (Setup initiated)

### 🤖 AI & Logic
*   **Image Processing**: Simulated AI Analysis (Mock Logic for Demo)
*   **Geometry Calculation**: `Shapely` / Custom scaling logic (for Encroachment/Area calcs)
*   **Password Hashing**: `Passlib` (Bcrypt)

---

## 🛠️ Tools & DevOps

*   **Version Control**: Git
*   **Package Manager**: `npm` (Frontend) / `pip` (Backend)
*   **Environment**: Virtual Environment (`venv`)
*   **API Testing**: Swagger UI (`/docs`), Postman

---

## 📂 Key Libraries

### Python (requirements.txt)
*   `fastapi`
*   `uvicorn`
*   `sqlalchemy`
*   `python-jose[cryptography]`
*   `passlib[bcrypt]`
*   `pydantic`
*   `python-multipart`

### JavaScript (package.json)
*   `ol` (OpenLayers)
*   `recharts`
*   `lucide-react`
*   `axios`
*   `react-router-dom`
