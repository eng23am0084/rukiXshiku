from contextlib import asynccontextmanager
import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from openai import AsyncOpenAI, OpenAIError
from fastapi.staticfiles import StaticFiles
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from .agent import parse_local_intent, parse_openai_intent, rank_products
from .catalog import list_categories, search_products
from .schemas import RecommendationRequest, RecommendationResponse

load_dotenv()


@lru_cache
def get_settings() -> dict:
    environment = os.getenv("ENVIRONMENT", "development").strip().lower()
    cors_origins = os.getenv("CORS_ORIGINS")
    if cors_origins is None:
        cors_origins = "" if environment == "production" else "http://localhost:5173"
    allowed_hosts = os.getenv("ALLOWED_HOSTS")
    if allowed_hosts is None:
        allowed_hosts = "" if environment == "production" else "localhost,127.0.0.1,testserver"
    trusted_hosts = [host.strip() for host in allowed_hosts.split(",") if host.strip()]
    render_hostname = os.getenv("RENDER_EXTERNAL_HOSTNAME", "").strip()
    if render_hostname and render_hostname not in trusted_hosts:
        trusted_hosts.append(render_hostname)

    return {
        "openai_api_key": os.getenv("OPENAI_API_KEY", "").strip(),
        "openai_model": os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini",
        "cors_origins": [
            origin.strip()
            for origin in cors_origins.split(",")
            if origin.strip()
        ],
        "allowed_hosts": trusted_hosts,
        "rate_limit": max(1, min(int(os.getenv("RATE_LIMIT_PER_MINUTE", "20")), 120)),
        "environment": environment,
    }


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = app.state.settings
    app.state.openai_client = (
        AsyncOpenAI(api_key=settings["openai_api_key"], timeout=12.0, max_retries=1)
        if settings["openai_api_key"]
        else None
    )
    yield
    if app.state.openai_client:
        await app.state.openai_client.close()


def create_app(settings: dict | None = None) -> FastAPI:
    configuration = settings or get_settings()
    limiter = Limiter(key_func=get_remote_address)
    application = FastAPI(
        title="rukiXshiku API",
        version="1.0.0",
        docs_url="/api/docs" if configuration["environment"] != "production" else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if configuration["environment"] != "production" else None,
        lifespan=lifespan,
    )
    application.state.settings = configuration
    application.state.limiter = limiter
    application.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=configuration["cors_origins"],
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
        max_age=600,
    )
    application.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=configuration["allowed_hosts"],
    )

    @application.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Cache-Control"] = "no-store"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; img-src 'self' https://images.unsplash.com data:; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; connect-src 'self'; "
            "object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
        )
        if configuration["environment"] == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response

    @application.get("/api/health")
    async def health(request: Request):
        return {
            "status": "ok",
            "ai_mode": "openai" if request.app.state.openai_client else "demo",
        }

    @application.get("/api/products")
    async def products(request: Request, q: str = "", category: str = "All"):
        if len(q) > 100:
            raise HTTPException(status_code=422, detail="Search text must be 100 characters or fewer.")
        if category not in list_categories():
            raise HTTPException(status_code=422, detail="Choose a supported product category.")
        return {
            "categories": list_categories(),
            "products": search_products(q, category),
            "ai_mode": "openai" if request.app.state.openai_client else "demo",
        }

    @application.post("/api/recommendations", response_model=RecommendationResponse)
    @limiter.limit(f"{configuration['rate_limit']}/minute")
    async def recommendations(payload: RecommendationRequest, request: Request):
        client = request.app.state.openai_client
        if client:
            try:
                intent = await parse_openai_intent(
                    payload,
                    client,
                    configuration["openai_model"],
                )
                mode = "openai"
            except OpenAIError as error:
                raise HTTPException(
                    status_code=502,
                    detail="The AI recommendation service is temporarily unavailable. Please try again.",
                ) from error
            except (ValueError, TypeError):
                raise HTTPException(
                    status_code=502,
                    detail="The AI planner returned an invalid response. Please try again.",
                ) from None
        else:
            intent = parse_local_intent(payload)
            mode = "demo"

        ranked = rank_products(intent, payload.limit)
        summary = intent.summary
        if not ranked:
            summary = "No products match all selected constraints. Try a higher budget or broader category."
        return RecommendationResponse(
            mode=mode,
            intent=intent,
            summary=summary,
            recommendations=ranked,
        )

    client_dist = Path(__file__).resolve().parents[2] / "client" / "dist"
    if client_dist.is_dir():
        application.mount("/", StaticFiles(directory=client_dist, html=True), name="storefront")
    return application


app = create_app()
