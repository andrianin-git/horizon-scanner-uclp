"""One shared password, one signed cookie. Every /api route except /health, /branding and
/login depends on `require_session`. Wrong passwords are counted per client address: the
scanner has buttons that spend money, so guessing must be slow."""
from __future__ import annotations

import hmac
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from pydantic import BaseModel

from scanner.config import settings

COOKIE = "scanner_session"
router = APIRouter()


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(settings.secret_key, salt="scanner-session")


def require_session(request: Request) -> str:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(status_code=401, detail="not signed in")
    try:
        return _serializer().loads(token, max_age=settings.session_max_age_seconds)
    except (BadSignature, SignatureExpired) as exc:
        raise HTTPException(status_code=401, detail="session invalid") from exc


class LoginBody(BaseModel):
    password: str


# In memory on purpose: one process, one shared password. A restart clears the counters.
_failures: dict[str, deque[float]] = defaultdict(deque)


def _client(request: Request) -> str:
    # Behind a platform proxy the peer address is the proxy; the first forwarded hop is the client.
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return forwarded or (request.client.host if request.client else "unknown")


def _recent_failures(client: str, now: float) -> deque[float]:
    attempts = _failures[client]
    while attempts and now - attempts[0] > settings.login_window_seconds:
        attempts.popleft()
    return attempts


@router.post("/login")
def login(body: LoginBody, request: Request, response: Response) -> dict:
    client, now = _client(request), time.monotonic()
    attempts = _recent_failures(client, now)
    if len(attempts) >= settings.login_max_attempts:
        raise HTTPException(status_code=429, detail="too many attempts; try again later")
    if not hmac.compare_digest(body.password.encode(), settings.app_password.encode()):
        attempts.append(now)
        raise HTTPException(status_code=401, detail="wrong password")
    _failures.pop(client, None)
    token = _serializer().dumps("reader")
    response.set_cookie(
        COOKIE, token, max_age=settings.session_max_age_seconds, httponly=True, samesite="lax",
        secure=settings.environment == "production",
    )
    return {"ok": True}


@router.post("/logout")
def logout(response: Response) -> dict:
    response.delete_cookie(COOKIE)
    return {"ok": True}


@router.get("/session")
def session(_: str = Depends(require_session)) -> dict:
    return {"ok": True}


AuthDep = Depends(require_session)
