#!/usr/bin/env python3
"""Minimal E-klase (family.e-klase.lv) API client.

Login flow (reverse-engineered from the "Skolēns/Vecāks" web app):
  1. GET  auth.e-klase.lv/connect/authorize (OIDC, client_id=web, PKCE)  -> sets session cookies
  2. GET  auth.e-klase.lv/connect/login/token                           -> CSRF token
  3. POST auth.e-klase.lv/connect/login  {username,password}  X-CSRF-TOKEN
  4. GET  authorize again -> 302 to https://family.e-klase.lv/?code=...
  5. POST auth.e-klase.lv/connect/token (authorization_code + code_verifier)
  6. Call https://my.e-klase.lv/family/api/... with "Authorization: Bearer <access_token>"

Usage:  EKLASE_USER=... EKLASE_PASS=... python3 eklase.py
"""
import base64, hashlib, json, os, secrets, sys
from urllib.parse import urlencode, urlparse, parse_qs

import requests

AUTH = "https://auth.e-klase.lv"
API = "https://my.e-klase.lv/family/api"
CLIENT_ID = "web"
REDIRECT_URI = "https://family.e-klase.lv/"


def login(username: str, password: str) -> tuple[requests.Session, dict]:
    s = requests.Session()
    s.headers["User-Agent"] = "Mozilla/5.0 (X11; Linux x86_64) eklase-client"

    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    authorize_url = f"{AUTH}/connect/authorize?" + urlencode({
        "client_id": CLIENT_ID,
        "redirect_uri": REDIRECT_URI,
        "response_type": "code",
        "scope": "openid offline_access",
        "state": secrets.token_hex(16),
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "ui_locales": "lv",
    })

    s.get(authorize_url)  # establishes auth session cookies
    csrf = s.get(f"{AUTH}/connect/login/token").json()["token"]
    r = s.post(f"{AUTH}/connect/login", json={"username": username, "password": password},
               headers={"X-CSRF-TOKEN": csrf})
    if r.status_code != 200:
        raise SystemExit(f"Login failed ({r.status_code}): {r.text[:300]}")

    # Follow redirects manually until we land on the redirect_uri with ?code=
    url = authorize_url
    for _ in range(10):
        r = s.get(url, allow_redirects=False)
        loc = r.headers.get("Location")
        if not loc:
            raise SystemExit(f"No redirect from authorize ({r.status_code}): {r.text[:300]}")
        if loc.startswith(REDIRECT_URI):
            code = parse_qs(urlparse(loc).query).get("code", [None])[0]
            if not code:
                raise SystemExit(f"No code in redirect: {loc}")
            break
        url = requests.compat.urljoin(url, loc)
    else:
        raise SystemExit("Too many redirects")

    tok = s.post(f"{AUTH}/connect/token", data={
        "grant_type": "authorization_code",
        "client_id": CLIENT_ID,
        "code": code,
        "redirect_uri": REDIRECT_URI,
        "code_verifier": verifier,
    })
    tok.raise_for_status()
    tokens = tok.json()
    s.headers["Authorization"] = f"Bearer {tokens['access_token']}"
    return s, tokens


def api(s: requests.Session, path: str, **params):
    r = s.get(API + path, params=params or None)
    r.raise_for_status()
    return r.json() if r.content else None


def main():
    user, pw = os.environ.get("EKLASE_USER"), os.environ.get("EKLASE_PASS")
    if not user or not pw:
        sys.exit("Set EKLASE_USER and EKLASE_PASS")
    s, _ = login(user, pw)
    print("Logged in.\n")
    import datetime as dt
    today = dt.date.today()
    monday = today - dt.timedelta(days=today.weekday())
    calls = [
        ("/user", {}),
        ("/evaluations/summary", {}),
        ("/diary", {"from": monday.isoformat(), "to": (monday + dt.timedelta(days=6)).isoformat()}),
    ]
    for path, params in calls:
        print(f"== GET {path} {params or ''}")
        print(json.dumps(api(s, path, **params), ensure_ascii=False, indent=2)[:1500], "\n")


if __name__ == "__main__":
    main()
