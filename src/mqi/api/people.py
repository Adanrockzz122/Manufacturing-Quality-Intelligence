"""Optional sign-in. Off unless MQI_SIGN_IN is set, because the product serves one computer.

With sign-in on, reading needs an account, writing needs an engineer, and accepting a stretch as
normal or closing a case needs an approver. Accounts are made on the command line only:

  python -m mqi.api account --name NAME --role engineer
"""

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from mqi.api import errors
from mqi.api import models as m
from mqi.api.deps import Db, Shared, get_state
from mqi.api.guard import RateLimit
from mqi.db import tables as t

Role = Literal["viewer", "engineer", "approver"]
COOKIE = "mqi-session"
LASTS = timedelta(hours=12)
# Every request that only says whether the product runs, or lets someone in.
OPEN = {"/api/health", "/api/ready", "/api/progress", "/api/me", "/api/sign-in", "/api/sign-out"}
# About 0.1 s and 32 MB for each guess.
COST = {"n": 2**15, "r": 8, "p": 1, "maxmem": 2**26}

router = APIRouter(prefix="/api", tags=["people"])


@dataclass(frozen=True)
class Person:
    name: str
    role: Role

    def must_approve(self, what: str) -> None:
        if self.role != "approver":
            raise errors.problem(403, f"Only an approver can {what}.")


# Without sign-in there is one person, who may do everything, and no name to claim.
ANYONE = Person("", "approver")


class SignIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=80, pattern=m.PLAIN_TEXT)
    password: SecretStr = Field(max_length=200)


class Me(m.Response):
    sign_in: bool = Field(description="Whether this product asks people to sign in")
    name: str | None
    role: Role | None


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, dklen=32, **COST)
    return f"{salt.hex()}:{digest.hex()}"


def password_fits(password: str, stored: str) -> bool:
    salt, _, _ = stored.partition(":")
    return hmac.compare_digest(hash_password(password, bytes.fromhex(salt)), stored)


def add_account(db: Session, name: str, role: Role, password: str) -> None:
    if len(password) < 12:
        raise ValueError("use at least 12 characters")
    row = db.scalar(select(t.Account).where(t.Account.name == name))
    if row is None:
        db.add(t.Account(name=name, role=role, password=hash_password(password)))
    else:
        row.role, row.password = role, hash_password(password)
        # A new password ends every session that was opened with the old one.
        db.execute(delete(t.SignedIn).where(t.SignedIn.account_id == row.id))
    db.commit()


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def who_is(request: Request, db: Session) -> Person | None:
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    row = db.execute(
        select(t.Account.name, t.Account.role)
        .join(t.SignedIn, t.SignedIn.account_id == t.Account.id)
        .where(t.SignedIn.token == _token_hash(token), t.SignedIn.until > datetime.now(UTC))
    ).one_or_none()
    return Person(row.name, row.role) if row else None


def admitted(request: Request) -> Person:
    """Runs before every route. With sign-in off it lets everyone in."""
    state = get_state(request)
    if not state.settings.sign_in or request.url.path in OPEN:
        return ANYONE
    with Session(state.engine) as db:
        person = who_is(request, db)
    if person is None:
        raise errors.problem(401, "Sign in first.")
    if request.method not in ("GET", "HEAD") and person.role == "viewer":
        # Computing changes nothing, so viewers may ask questions that are sent as a POST.
        route = getattr(request.scope.get("route"), "tags", [])
        if "workbench" in route or "policy" in route:
            raise errors.problem(403, "Viewers can look, but not write.")
    return person


Writer = Annotated[Person, Depends(admitted)]
guesses = RateLimit(10)


@router.get("/me")
def me(request: Request, state: Shared, db: Db) -> Me:
    """Whether sign-in is on, and who is signed in."""
    if not state.settings.sign_in:
        return Me(sign_in=False, name=None, role=None)
    person = who_is(request, db)
    return Me(
        sign_in=True, name=person.name if person else None, role=person.role if person else None
    )


@router.post("/sign-in")
def sign_in(request: SignIn, response: Response, state: Shared, db: Db) -> Me:
    """Start a session of twelve hours."""
    guesses()
    if not state.settings.sign_in:
        raise errors.problem(409, "This product does not ask for sign-in.")
    row = db.scalar(select(t.Account).where(t.Account.name == request.name))
    # The same work either way, so that the time taken does not tell which names exist.
    stored = row.password if row else hash_password("nobody")
    if not password_fits(request.password.get_secret_value(), stored) or row is None:
        raise errors.problem(401, "The name or the password is wrong.")
    token = secrets.token_urlsafe(32)
    db.execute(delete(t.SignedIn).where(t.SignedIn.until <= datetime.now(UTC)))
    until = datetime.now(UTC) + LASTS
    db.add(t.SignedIn(account_id=row.id, token=_token_hash(token), until=until))
    db.commit()
    response.set_cookie(
        COOKIE, token, max_age=int(LASTS.total_seconds()), httponly=True, samesite="strict"
    )
    return Me(sign_in=True, name=row.name, role=row.role)  # type: ignore[arg-type]


@router.post("/sign-out", status_code=204)
def sign_out(request: Request, response: Response, db: Db) -> None:
    """End the session on the server as well as in the browser."""
    token = request.cookies.get(COOKIE)
    if token:
        db.execute(delete(t.SignedIn).where(t.SignedIn.token == _token_hash(token)))
        db.commit()
    response.delete_cookie(COOKIE)
