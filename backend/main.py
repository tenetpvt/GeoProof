import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import engine
import models

load_dotenv()

# Import routers
from routers import auth, plots, violations, alerts, analytics, reports, notifications, drone_dispatch, ai, inspections, satellite

# Create database tables
models.Base.metadata.create_all(bind=engine)

# Initialize FastAPI app
app = FastAPI(
    title="CSIDC Land Monitoring API",
    description="API for Automated Monitoring and Compliance of Industrial Land Allotments",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS configuration
default_origins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
extra_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
allow_origins = list(dict.fromkeys(default_origins + extra_origins))
allow_origin_regex = os.getenv("ALLOWED_ORIGIN_REGEX") or r"https://.*\.(vercel\.app|onrender\.com)"

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_origin_regex=allow_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "Content-Type", "Content-Length"],
)

# Include routers
app.include_router(auth.router)
app.include_router(plots.router)
app.include_router(violations.router)
app.include_router(alerts.router)
app.include_router(analytics.router)
app.include_router(reports.router)
app.include_router(notifications.router)
app.include_router(drone_dispatch.router)
app.include_router(ai.router)
app.include_router(inspections.router)
app.include_router(satellite.router)

@app.get("/")
async def root():
    return {
        "message": "CSIDC Land Monitoring API",
        "version": "1.0.0",
        "docs": "/docs"
    }

@app.get("/health")
async def health_check():
    return {"status": "healthy"}
