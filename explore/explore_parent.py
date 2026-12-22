#!/usr/bin/env python3
"""Read-only explorer for a PARENT account of the E-klase family API.

Logs in once (via ../eklase.py), then sends GET requests only: a guard on the session refuses every other method, every
host but the API's, automatic redirects, and paths whose GET might change something (see `Guard`). Children are switched
only with the x-profile-id / x-class-id headers, never with POST /user/profiles/switch.

Raw responses go to samples/parent/ (c1, c2, ... = children of the current year, in the order the API lists them), a
status summary to samples/parent/_status.json.

    EKLASE_USER=... EKLASE_PASS=... python3 explore_parent.py

EKLASE_TOKEN_CACHE=<file outside the repo> keeps the access token there and reuses it for up to 50 minutes, so a repeated
run needs no new login. Delete the file afterwards.

NOTE: samples/ contains personal data of a family. Do not commit or publish it.
"""
import datetime as dt
import json
import os
import re
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from eklase import API, login  # noqa: E402

OUT = Path(__file__).resolve().parent / "samples" / "parent"
DELAY = 0.7  # seconds between requests

status: dict[str, dict] = {}


class Guard:
    """Replaces `session.request`: only plain GETs to the API get through."""

    HOST = urlparse(API).netloc
    # One letter opened by id could count as reading it; the rest are never needed here.
    REFUSED = re.compile(r"/mail/messages/\d|tokenize|logout|payments/|/sync$|/switch$|/reset$|/RemoteApp", re.I)

    def __init__(self, session: requests.Session):
        self.send = session.request

    def __call__(self, method, url, **kw):
        u = urlparse(url)
        if method.upper() != "GET" or u.scheme != "https" or u.netloc != self.HOST:
            raise RuntimeError(f"refused: {method} {u.netloc}{u.path}")
        if not u.path.startswith("/family/api/") or self.REFUSED.search(u.path):
            raise RuntimeError(f"refused path: {u.path}")
        time.sleep(DELAY)
        return self.send("GET", url, **{**kw, "allow_redirects": False, "timeout": 30})


def open_session() -> requests.Session:
    cache = os.environ.get("EKLASE_TOKEN_CACHE")
    f = Path(cache) if cache else None
    if f and f.exists() and time.time() - f.stat().st_mtime < 50 * 60:
        s = requests.Session()
        s.headers["User-Agent"] = "Mozilla/5.0 (X11; Linux x86_64) eklase-client"
        s.headers["Authorization"] = f"Bearer {f.read_text()}"
    else:
        user, pw = os.environ.get("EKLASE_USER"), os.environ.get("EKLASE_PASS")
        if not user or not pw:
            sys.exit("Set EKLASE_USER and EKLASE_PASS")
        s, tokens = login(user, pw)
        if f:
            f.touch(mode=0o600)
            f.write_text(tokens["access_token"])
    s.request = Guard(s)
    return s


def get(s, name, path, params=None, ident=None):
    """GET and save. `ident` = {profileId, classId} of the child, or None for no profile headers."""
    headers = {"x-profile-id": str(ident["profileId"]), "x-class-id": str(ident["classId"])} if ident else None
    r = s.get(API + path, params=params, headers=headers)
    ctype = r.headers.get("Content-Type", "").split(";")[0]
    try:
        data = r.json() if r.content else None
    except ValueError:
        data = None
    f = OUT / f"{name}.json"
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(data, ensure_ascii=False, indent=2))
    err = {k: data.get(k) for k in ("type", "code", "message")} if not r.ok and isinstance(data, dict) else None
    status[name] = {"path": path, "params": params, "status": r.status_code, "content_type": ctype, "bytes": len(r.content), "error": err}
    size = f"{len(data)} items" if isinstance(data, list) else f"{len(r.content)} B"
    print(f"{r.status_code}  {name:48s} {size}  {err or ''}")
    if r.status_code in (401, 429):
        raise SystemExit(f"Stopping: HTTP {r.status_code}")
    return data if r.ok else None


def week_of(d: dt.date):
    m = d - dt.timedelta(days=d.weekday())
    return {"from": m.isoformat(), "to": (m + dt.timedelta(days=6)).isoformat()}


def scan_child(s, c: str, ident: dict, today: dt.date):
    g = lambda name, path, params=None: get(s, f"{c}/{name}", path, params, ident)  # noqa: E731
    u = g("user", "/user") or {}
    periods = g("study_year_periods", "/study-year-periods") or []
    term = next((p["datePeriod"] for p in periods if p["typeCode"] == "ptid_Semester"
                 and p["datePeriod"]["from"][:10] <= today.isoformat() <= p["datePeriod"]["to"][:10]), None) \
        or (u.get("studyYear") or {}).get("datePeriod") or {}
    dp = {"datePeriodModel.from": term.get("from", "")[:10], "datePeriodModel.to": term.get("to", "")[:10]}

    g("diary_this_week", "/diary", week_of(today))
    recent = g("diary_recent_week", "/diary", week_of(today - dt.timedelta(days=14))) or []
    g("evaluations_summary", "/evaluations/summary")
    g("journals", "/journals")
    g("evaluation_ratings", "/evaluation-ratings", {"includeSameLevelClasses": "false", **dp})
    g("classes_same_level", "/classes/same-level")
    g("lesson_types", "/lesson-types/current-student", dp)
    g("lesson_times", "/lesson-times")
    g("test_schedules", "/test-schedules")
    tasks = g("home_tasks", "/home-tasks") or []
    tasks = tasks + [h for d in recent for l in d.get("lessons") or [] for h in l.get("homeTasks") or []]
    task = next((h for h in tasks if h.get("areAnswersEnabled")), None) or next(iter(tasks), None)
    if task:
        g("home_task_detail", f"/home-tasks/{task['id']}")
    g("third_party_events", "/third-party-events")

    g("non_attendances_statistics", "/non-attendances/statistics", dp)
    g("absence_excuses", "/absence-excuses", dp)
    g("applications_properties", "/non-attendance-applications/properties")
    apps = g("applications", "/non-attendance-applications") or []
    # One application of every kind (cancelled or not, with or without catering), not all of them.
    seen = set()
    for a in apps:
        cat = a.get("cateringRequest") or {}
        kind = (a.get("isCanceled"), a.get("isExpired"), bool(cat), cat.get("statusType"), cat.get("isCateringCanceled"))
        if kind not in seen and len(seen) < 6:
            seen.add(kind)
            g(f"application_detail_{len(seen)}", f"/non-attendance-applications/{a['id']}")

    g("teacher_messages", "/teacher-messages")
    g("news", "/news")
    g("surveys", "/surveys")
    g("video_meetings", "/video-meetings")
    g("dashboard_advertisement_messages", "/dashboard-advertisement-messages")
    ids = {f: g(f"mail_ids_{f}", "/mail/message-ids", {"request.folderType": f"standardType_fmft_{f}"}) or []
           for f in ("inbox", "unread", "sent")}
    # Bodies come with the list, so ask only for letters already read.
    known = [i for i in ids["inbox"] if i not in set(ids["unread"])][:5] + ids["sent"][:3]
    if known:
        g("mail_messages_read", "/mail/messages", {"commaSeparatedIds": ",".join(map(str, known))})
    g("mail_recipient_groups", "/mail/recipient-groups", {"studyYearId": u.get("studyYearId")})

    g("family_settings", "/family-members/current-student/settings")
    if u.get("userPublicId"):
        g("notification_settings", f"/user-settings/notifications/{u['userPublicId']}")
    g("student_join_offers", "/student-join-offers")
    g("payment_options", "/payment-options")
    g("links", "/links")
    g("preschool_education_plans", "/preschool-education-plans")
    g("preschool_special_needs_evaluations", "/preschool-special-needs-evaluations")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    s = open_session()
    today = dt.date.today()
    try:
        get(s, "noheaders_user", "/user")
        by_year = get(s, "profiles_by_year", "/user/profiles/by-year") or {}
        years = by_year.get("studyYears") or []
        cur = next((y for y in years if y.get("isCurrent")), {})
        for i, p in enumerate(cur.get("profiles") or [], 1):
            scan_child(s, f"c{i}", p["identity"], today)
        for i, p in enumerate(cur.get("inactiveProfiles") or [], 1):
            get(s, f"inactive{i}/user", "/user", None, p["identity"])
            get(s, f"inactive{i}/applications", "/non-attendance-applications", None, p["identity"])

        # Each child's newest past year (matched by name: the profile id may differ).
        done = set()
        for y in years:
            if y.get("isCurrent") or y.get("isNext"):
                continue
            for p in y.get("profiles") or []:
                who = (p["user"]["firstName"], p["user"]["lastName"])
                if who in done:
                    continue
                done.add(who)
                k = f"past{len(done)}"
                for name, path in (("user", "/user"), ("study_year_periods", "/study-year-periods"),
                                   ("applications", "/non-attendance-applications"),
                                   ("applications_properties", "/non-attendance-applications/properties"),
                                   ("evaluations_summary", "/evaluations/summary")):
                    get(s, f"{k}/{name}", path, None, p["identity"])

        # Without the headers, last: shows that the reads above did not move the server's own selection.
        get(s, "noheaders_user_after", "/user")
        get(s, "noheaders_diary_recent_week", "/diary", week_of(today - dt.timedelta(days=14)))
        get(s, "noheaders_applications", "/non-attendance-applications")
        get(s, "noheaders_mail_ids_inbox", "/mail/message-ids", {"request.folderType": "standardType_fmft_inbox"})
    finally:
        (OUT / "_status.json").write_text(json.dumps(status, ensure_ascii=False, indent=2))
    print(f"\n{sum(v['status'] < 300 for v in status.values())}/{len(status)} requests returned 2xx")


if __name__ == "__main__":
    main()
