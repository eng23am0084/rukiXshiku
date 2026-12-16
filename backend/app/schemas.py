from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


class RecommendationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    prompt: str = Field(min_length=3, max_length=1200)
    category: Literal["All", "Accessories", "Apparel", "Audio", "Home", "Kitchen", "Outdoors"] = "All"
    budget: int | None = Field(default=None, ge=10, le=5000)
    limit: int = Field(default=6, ge=1, le=8)


class ShoppingIntent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: str
    max_price: int | None = Field(ge=0, le=5000)
    priorities: list[str] = Field(max_length=8)
    search_terms: list[str] = Field(max_length=8)
    summary: str = Field(max_length=180)


class ProductRecommendation(BaseModel):
    product: dict
    score: int = Field(ge=0, le=100)
    reason: str = Field(max_length=240)


class RecommendationResponse(BaseModel):
    mode: str
    intent: ShoppingIntent
    summary: str
    recommendations: list[ProductRecommendation]
