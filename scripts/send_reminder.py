#!/usr/bin/env python3
"""Send the daily "time to learn" email with a preview of today's dvar Torah.

Configuration comes from environment variables (set as GitHub Actions secrets):
  GMAIL_ADDRESS       the Gmail account that sends the email
  GMAIL_APP_PASSWORD  a Gmail App Password for that account (not your normal password)
  TO_EMAIL            where to send the reminder (defaults to GMAIL_ADDRESS)
  SITE_URL            the website's address, e.g. https://<user>.github.io/Torah/

Flags:
  --dry-run   print the email instead of sending it
"""
import html
import json
import os
import smtplib
import sys
from datetime import date, datetime, timedelta
from email.message import EmailMessage
from pathlib import Path
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/New_York")
EPOCH = date(2026, 1, 1)  # must match EPOCH_UTC in app.js
ROOT = Path(__file__).resolve().parent.parent


def build_rotation(data, long=False):
    """Round-robin across sections, same as buildRotation() in app.js.
    long=False: the short daily pick; long=True: the long-form "Go deeper" pick."""
    buckets = [
        [d for d in data["divrei"] if d["section"] == s["id"]]
        for s in data["sections"]
        if bool(s.get("long")) == long
    ]
    out = []
    for i in range(max(len(b) for b in buckets)):
        for b in buckets:
            if i < len(b):
                out.append(b[i])
    return out


def todays_dvar(data, today, long=False):
    rotation = build_rotation(data, long)
    if not rotation:
        return None
    return rotation[(today - EPOCH).days % len(rotation)]


def this_weeks_parsha(today):
    """Name of the parsha read this coming Shabbos (same logic as thisWeeksParsha() in app.js)."""
    try:
        sched = json.loads((ROOT / "data" / "parsha-schedule.json").read_text(encoding="utf-8"))
    except OSError:
        return None
    shabbos = today + timedelta(days=(5 - today.weekday()) % 7)
    key = shabbos
    for _ in range(4):
        nums = sched["shabbosos"].get(key.isoformat())
        if nums:
            return "-".join(sched["names"][n] for n in nums)
        key += timedelta(days=7)
    return None


def build_email(dvar, section, site_url, today, deep=None, parsha=None):
    url = site_url.rstrip("/") + "/#/"
    nice_date = today.strftime("%A, %B %-d")
    subject = f"📜 Today's Torah: {dvar['title']}"
    teaser = dvar["body"][0]

    text = (
        f"Good morning! Time for your daily Torah ({nice_date}).\n\n"
        f"{section['icon']} {section['name']} · {dvar['minutes']} min\n"
        f"{dvar['title']}\n\n{teaser}\n\n"
        f"Continue learning: {url}\n"
    )
    deep_html = ""
    parsha_url = site_url.rstrip("/") + "/#/parsha"
    if parsha:
        text += f"\nThis week's parsha: {parsha}: {parsha_url}\n"
    if deep:
        deep_url = site_url.rstrip("/") + "/#/dvar/" + deep["id"]
        text += f"\nWant to go deeper? {deep['title']} ({deep['minutes']} min): {deep_url}\n"

    e = html.escape
    parsha_html = ""
    if parsha:
        parsha_html = f"""
    <div style="background:#f6eedc;border-radius:14px;padding:18px 24px;margin-top:16px;">
      <p style="font-family:Arial,sans-serif;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b7862b;margin:0 0 4px;font-weight:bold;">
        This week's parsha
      </p>
      <a href="{e(parsha_url)}" style="font-size:19px;color:#1f2a37;text-decoration:none;font-weight:bold;">Parshas {e(parsha)} →</a>
      <p style="font-size:15px;line-height:1.5;color:#5b6573;margin:6px 0 0;">A summary and mussar divrei Torah from the parsha.</p>
    </div>"""
    if deep:
        deep_html = f"""
    <div style="background:#e8edf9;border-radius:14px;padding:18px 24px;margin-top:16px;">
      <p style="font-family:Arial,sans-serif;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#1e3a8a;margin:0 0 4px;font-weight:bold;">
        Go deeper today · {deep['minutes']} min
      </p>
      <a href="{e(deep_url)}" style="font-size:19px;color:#1f2a37;text-decoration:none;font-weight:bold;">{e(deep['title'])} →</a>
      <p style="font-size:15px;line-height:1.5;color:#5b6573;margin:6px 0 0;">{e(deep.get('theme', ''))}</p>
    </div>"""
    html_body = f"""\
<!DOCTYPE html>
<html><body style="margin:0;background:#faf7f2;font-family:Georgia,serif;color:#1f2a37;">
  <div style="max-width:560px;margin:0 auto;padding:28px 20px;">
    <p style="font-family:Arial,sans-serif;font-size:14px;color:#5b6573;margin:0 0 16px;">
      Good morning! Time for your daily Torah · {e(nice_date)}
    </p>
    <div style="background:#ffffff;border:1px solid #e7e1d6;border-radius:14px;padding:24px;">
      <p style="font-family:Arial,sans-serif;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#b7862b;margin:0 0 6px;font-weight:bold;">
        {e(section['icon'])} {e(section['name'])} · {dvar['minutes']} min
      </p>
      <h1 style="font-size:24px;line-height:1.3;margin:0 0 14px;">{e(dvar['title'])}</h1>
      <p style="font-size:17px;line-height:1.65;margin:0 0 20px;">{e(teaser)}</p>
      <a href="{e(url)}" style="display:inline-block;background:#1e3a8a;color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;padding:12px 22px;border-radius:999px;">
        Continue learning →
      </a>
    </div>{deep_html}{parsha_html}
    <p style="font-family:Arial,sans-serif;font-size:12px;color:#8a919c;margin:18px 0 0;text-align:center;">
      A few minutes a day adds up. "It is not your responsibility to finish the work, but you are not free to stop doing it."
    </p>
  </div>
</body></html>"""
    return subject, text, html_body


def main():
    dry_run = "--dry-run" in sys.argv
    data = json.loads((ROOT / "data" / "divrei-torah.json").read_text(encoding="utf-8"))
    today = datetime.now(TZ).date()
    dvar = todays_dvar(data, today)
    section = next(s for s in data["sections"] if s["id"] == dvar["section"])

    site_url = os.environ.get("SITE_URL", "").strip() or "https://example.com/"
    deep = todays_dvar(data, today, long=True)
    parsha = this_weeks_parsha(today)
    subject, text, html_body = build_email(dvar, section, site_url, today, deep, parsha)

    sender = os.environ.get("GMAIL_ADDRESS", "").strip()
    recipient = os.environ.get("TO_EMAIL", "").strip() or sender

    if dry_run:
        print(f"To: {recipient or '(not set)'}\nSubject: {subject}\n\n{text}")
        return

    password = os.environ.get("GMAIL_APP_PASSWORD", "").replace(" ", "")
    if not sender or not password:
        sys.exit("Missing GMAIL_ADDRESS or GMAIL_APP_PASSWORD secret.")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Daily Torah <{sender}>"
    msg["To"] = recipient
    msg.set_content(text)
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as smtp:
        smtp.login(sender, password)
        smtp.send_message(msg)
    print(f"Sent '{subject}' to {recipient}")


if __name__ == "__main__":
    main()
