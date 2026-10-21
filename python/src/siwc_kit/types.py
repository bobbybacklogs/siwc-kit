from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class Session:
    status: str
    sharing: bool
    profile_id: str | None = None
    profile_label: str | None = None
    identity: dict[str, str] | None = None
    error: dict[str, Any] | None = None

    @classmethod
    def from_wire(cls, value: dict[str, Any]) -> "Session":
        return cls(value["status"], value["sharing"], value.get("profileId"), value.get("profileLabel"), value.get("identity"), value.get("error"))


@dataclass(frozen=True)
class Model:
    slug: str
    display_name: str


@dataclass(frozen=True)
class Profile:
    id: str
    label: str
    status: str
    sharing: bool
    identity: dict[str, str] | None = None
    pending: bool = False
    requires_new_registration: bool = False


@dataclass(frozen=True)
class Response:
    text: str
