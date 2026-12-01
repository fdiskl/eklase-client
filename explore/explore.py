#!/usr/bin/env python3
"""Read-only explorer for the E-klase family API (https://my.e-klase.lv/family/api).

Logs in (via ../eklase.py), then issues GET requests only against every read
endpoint found in the family web-app bundle. Each raw response is saved to
samples/<name>.json (binary responses to samples/<name>.<ext>), and a status
summary is written to samples/_status.json.

    EKLASE_USER=... EKLASE_PASS=... python3 explore.py

NOTE: samples/ contains the student's personal data. Do not commit or publish it.
"""
import datetime as dt
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from eklase import API, login  # noqa: E402

OUT = Path(__file__).resolve().parent / "samples"
DELAY = 0.6  # seconds between requests (be polite)

status: dict[str, dict] = {}


def save(name: str, r):
    ctype = r.headers.get("Content-Type", "")
    entry = {"url": r.url.replace(API, ""), "status": r.status_code, "content_type": ctype,
             "bytes": len(r.content)}
    if "json" in ctype:
        try:
            data = r.json()
        except ValueError:
            data = r.text
        (OUT / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, indent=2))
    elif r.content:
        ext = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png",
               "image/webp": "webp", "text/html": "html", "text/plain": "txt"}.get(ctype.split(";")[0], "bin")
        (OUT / f"{name}.{ext}").write_bytes(r.content)
        if ext in ("html", "txt", "bin") and len(r.content) < 4000:
            entry["body"] = r.text[:500]
    status[name] = entry
    print(f"{r.status_code}  {name:45s} {entry['url'][:90]}  ({ctype.split(';')[0]}, {len(r.content)} B)")
    return r


def get(s, name, path, params=None, headers=None, base=API):
    time.sleep(DELAY)
    r = s.get(base + path, params=params, headers=headers, timeout=30)
    save(name, r)
    if r.ok and "json" in r.headers.get("Content-Type", ""):
        try:
            return r.json()
        except ValueError:
            return None
    return None


def first(lst, pred=lambda x: True):
    for x in lst or []:
        if pred(x):
            return x
    return None


def walk(obj):
    """Yield every dict nested anywhere in obj."""
    if isinstance(obj, dict):
        yield obj
        for v in obj.values():
            yield from walk(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from walk(v)


def main():
    user, pw = os.environ.get("EKLASE_USER"), os.environ.get("EKLASE_PASS")
    if not user or not pw:
        sys.exit("Set EKLASE_USER and EKLASE_PASS")
    OUT.mkdir(exist_ok=True)
    s, _tokens = login(user, pw)

    today = dt.date.today()
    monday = today - dt.timedelta(days=today.weekday())
    week = {"from": monday.isoformat(), "to": (monday + dt.timedelta(days=6)).isoformat()}

    # ---- unauthenticated config -------------------------------------------------
    time.sleep(DELAY)
    import requests
    save("auth_config", requests.get(API + "/auth-config", timeout=30))

    # ---- user / profile ---------------------------------------------------------
    u = get(s, "user", "/user") or {}
    profiles = get(s, "user_profiles_by_year", "/user/profiles/by-year") or {}
    cur = first(profiles.get("studyYears"), lambda y: y.get("isCurrent")) or {}
    ident = (first(cur.get("profiles")) or {}).get("identity", {})
    # The web app sends these two headers on (almost) every request.
    s.headers["x-profile-id"] = str(ident.get("profileId", ""))
    s.headers["x-class-id"] = str(ident.get("classId", ""))
    print("profile headers:", ident)

    get(s, "student_join_offers", "/student-join-offers")
    get(s, "family_members_current_student_settings", "/family-members/current-student/settings")
    get(s, "family_members", "/family-members")  # POST-only (405) - documents behaviour
    if u.get("userPublicId"):
        get(s, "user_settings_notifications", f"/user-settings/notifications/{u['userPublicId']}")
    get(s, "user_settings_notifications_noid", "/user-settings/notifications")

    # ---- study year / timetable ---------------------------------------------------
    periods = get(s, "study_year_periods", "/study-year-periods") or []
    sem = first(periods, lambda p: p.get("typeCode") == "ptid_Semester"
                and p["datePeriod"]["from"][:10] <= today.isoformat() <= p["datePeriod"]["to"][:10]) \
        or first(periods, lambda p: p.get("typeCode") == "ptid_Year") or {}
    term = {"from": sem.get("datePeriod", {}).get("from", "")[:10] or week["from"],
            "to": sem.get("datePeriod", {}).get("to", "")[:10] or week["to"]}
    dp = {"datePeriodModel.from": term["from"], "datePeriodModel.to": term["to"]}

    get(s, "lesson_times", "/lesson-times")
    diary = get(s, "diary", "/diary", week) or []
    get(s, "diary_no_params", "/diary")
    get(s, "lesson_types_current_student", "/lesson-types/current-student", dp)
    get(s, "classes_same_level", "/classes/same-level")

    # ---- grades -------------------------------------------------------------------
    summ = get(s, "evaluations_summary", "/evaluations/summary") or {}
    ev = first(summ.get("evaluations"))
    ev_id = ev and (ev.get("id") or ev.get("evaluationId"))
    if not ev_id:  # fall back to any evaluation id found in the diary
        for d in walk(diary):
            if "evaluations" in d and d["evaluations"]:
                ev_id = d["evaluations"][0].get("id")
                break
    test_id = None
    if ev_id:
        det = get(s, "evaluation_detail", f"/evaluations/{ev_id}") or {}
        test_id = (det.get("lesson") or {}).get("testId")
    if ev:  # diary week containing a graded lesson -> shows how evaluations appear in /diary
        d0 = dt.date.fromisoformat(ev["lesson"]["date"][:10])
        m0 = d0 - dt.timedelta(days=d0.weekday())
        get(s, "diary_graded_week", "/diary", {"from": m0.isoformat(), "to": (m0 + dt.timedelta(days=6)).isoformat()})
    get(s, "evaluation_ratings", "/evaluation-ratings", {"includeSameLevelClasses": "false", **dp})
    get(s, "evaluation_reports_pdf", "/evaluation-reports", term)  # PDF blob
    journals = get(s, "journals", "/journals") or []
    j = first(journals)
    if j:
        # journalId = {classId, disciplineId, groupIndex, joinedGroupId}; spread into the query.
        get(s, "journal_reports", "/journal-reports", {**term, **j["journalId"]})

    # ---- homework & tests -----------------------------------------------------------
    tasks = get(s, "home_tasks", "/home-tasks") or []
    # /home-tasks is often empty; take a home task (and an attachment) from the diary instead.
    ht = first(tasks)
    att_id = None
    for d in walk(diary):
        for h in d.get("homeTasks") or []:
            ht = ht or h
            for a in (h.get("task") or {}).get("attachments") or []:
                att_id = att_id or a.get("id")
    if ht:
        get(s, "home_task_detail", f"/home-tasks/{ht.get('id')}")
    if att_id:
        get(s, "attachment_blob", f"/attachments/{att_id}")
    get(s, "test_schedules", "/test-schedules")
    # The test-report id is evaluation.lesson.testId from /evaluations/{id}.
    if test_id:
        get(s, "test_report_detail", f"/test-reports/{test_id}")
    get(s, "third_party_events", "/third-party-events")

    # ---- attendance -------------------------------------------------------------------
    get(s, "non_attendances_statistics", "/non-attendances/statistics", dp)
    get(s, "absence_excuses", "/absence-excuses", dp)
    apps = get(s, "non_attendance_applications", "/non-attendance-applications") or []
    a = first(apps if isinstance(apps, list) else apps.get("items", []))
    if a:
        get(s, "non_attendance_application_detail", f"/non-attendance-applications/{a.get('id')}")
    get(s, "non_attendance_applications_properties", "/non-attendance-applications/properties")

    # ---- messages / mail -----------------------------------------------------------------
    get(s, "teacher_messages", "/teacher-messages")
    get(s, "mail_folders", "/mail/folders")
    ids = get(s, "mail_message_ids_inbox", "/mail/message-ids",
              {"request.folderType": "standardType_fmft_inbox"}) or []
    get(s, "mail_message_ids_sent", "/mail/message-ids", {"request.folderType": "standardType_fmft_sent"})
    msgs = []
    if ids:
        msgs = get(s, "mail_messages_page1", "/mail/messages",
                   {"commaSeparatedIds": ",".join(map(str, ids[:20]))}) or []
    # Detail of an already-read message only (avoid any chance of changing read state).
    m = first(msgs, lambda m: m.get("isRead") is True
              or str(m.get("status", "")).lower() in ("read", "replied", "forwarded"))
    if m:
        get(s, "mail_message_detail", f"/mail/messages/{m['id']}")
        get(s, "mail_message_recipients", f"/mail/messages/{m['id']}/recipients")
        att = first(m.get("attachments") or [])
        if att and att.get("id"):
            get(s, "mail_attachment_blob", f"/attachments/{att['id']}")
    sy = u.get("studyYear", {}).get("id") or u.get("studyYearId")
    groups = get(s, "mail_recipient_groups", "/mail/recipient-groups", {"studyYearId": sy}) or []
    g = first(groups)
    if g:
        get(s, "mail_recipient_group_members", f"/mail/recipient-groups/{g.get('id')}/members", {"studyYearId": sy})

    # ---- news / galleries / notices ----------------------------------------------------------
    news = get(s, "news", "/news") or []
    gal_id = None
    for d in walk(news):
        if d.get("galleryId"):
            gal_id = d["galleryId"]
            break
    if gal_id:
        gal = get(s, "gallery_detail", f"/galleries/{gal_id}") or {}
        img = first(gal.get("images"))
        if img:
            get(s, "gallery_image_thumbnail", f"/gallery-images/{img.get('id')}/thumbnail", {"size": 300})
    get(s, "dashboard_advertisement_messages", "/dashboard-advertisement-messages")

    # ---- surveys / video meetings ----------------------------------------------------------------
    surveys = get(s, "surveys", "/surveys") or []
    sv = first(surveys)
    if sv:
        sd = get(s, "survey_detail", f"/surveys/{sv.get('id')}") or {}
        get(s, "survey_results", f"/surveys/{sv.get('id')}/results")
        q = first(sd.get("questionIds") or sd.get("questions") or [])
        qid = q.get("id") if isinstance(q, dict) else q
        if qid:
            get(s, "survey_question", f"/survey-questions/{qid}")
    vms = get(s, "video_meetings", "/video-meetings") or []
    vm = first(vms if isinstance(vms, list) else [])
    if vm:
        get(s, "video_meeting_detail", f"/video-meetings/{vm.get('id')}")

    # ---- links / payments / misc -----------------------------------------------------------------
    get(s, "links", "/links")
    get(s, "payment_options", "/payment-options")
    get(s, "preschool_education_plans", "/preschool-education-plans")
    get(s, "preschool_special_needs_evaluations", "/preschool-special-needs-evaluations")

    # Frontend routes that are NOT API paths (expect 404) - checked to document that.
    for p in ("/faq", "/terms-and-conditions", "/partners", "/subscription", "/school-links",
              "/overview", "/home", "/mail", "/other"):
        get(s, "route_check" + p.replace("/", "_").replace("-", "_"), p)

    # Previous study year: select another profile purely via the x-profile-id / x-class-id headers.
    prev = first(profiles.get("studyYears"), lambda y: not y.get("isCurrent") and y.get("profiles"))
    if prev:
        pid = prev["profiles"][0]["identity"]
        hdr = {"x-profile-id": str(pid["profileId"]), "x-class-id": str(pid["classId"])}
        get(s, "prev_year_user", "/user", headers=hdr)
        get(s, "prev_year_evaluations_summary", "/evaluations/summary", headers=hdr)
        get(s, "prev_year_study_year_periods", "/study-year-periods", headers=hdr)

    # Behaviour without the profile headers.
    s.headers.pop("x-profile-id", None)
    s.headers.pop("x-class-id", None)
    get(s, "diary_without_profile_headers", "/diary", week)

    # Behaviour without a token.
    time.sleep(DELAY)
    save("user_without_token", requests.get(API + "/user", timeout=30))

    (OUT / "_status.json").write_text(json.dumps(status, ensure_ascii=False, indent=2))
    ok = sum(1 for v in status.values() if v["status"] < 300)
    print(f"\n{ok}/{len(status)} requests returned 2xx; summary in samples/_status.json")


if __name__ == "__main__":
    main()
