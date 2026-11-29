from datetime import date
from hashlib import sha256
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator


class NewsImage(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    url: HttpUrl
    source_url: HttpUrl
    credit: str = Field(min_length=1, max_length=200)
    rights: str = Field(min_length=1, max_length=1000)
    description: str = Field(min_length=1, max_length=500)
    illustrative: bool


class NewsDraft(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1, max_length=240)
    source: str = Field(min_length=1, max_length=160)
    date: date
    url: HttpUrl
    country: str = Field(pattern=r"^[A-Z]{2}$")
    state: str | None = Field(default=None, pattern=r"^[A-Z0-9-]{1,29}$")
    city: str | None = Field(default=None, min_length=1, max_length=160)
    mode: Literal["summary", "full"]
    body: str = Field(min_length=1, max_length=100_000)
    rights: str | None = Field(default=None, min_length=1, max_length=1000)
    image: NewsImage | None = None
    image_candidates: list[NewsImage] = Field(default_factory=list, max_length=20)
    stock_query: str | None = Field(default=None, min_length=1, max_length=100)

    @model_validator(mode="after")
    def normalize(self) -> "NewsDraft":
        if self.mode == "full" and self.rights is None:
            raise ValueError("Informe a autorização para republicar o texto integral.")
        if self.city and not self.state:
            raise ValueError("Informe a subdivisão da cidade.")
        if self.state:
            self.state = self.state.removeprefix(f"{self.country}-")
            if not self.state:
                raise ValueError("Informe uma subdivisão válida.")
        self.body = self.body.replace("\r\n", "\n").replace("\r", "\n")
        return self

    @property
    def slug(self) -> str:
        return sha256(str(self.url).encode()).hexdigest()[:24]
