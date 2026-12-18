#!/usr/bin/env python3
"""Regenerate data/parsha-schedule.json (Diaspora parsha for every Shabbos).

Run once every few years to extend the calendar:
    pip install pyluach
    python3 scripts/make_parsha_schedule.py
"""
import json
from datetime import date, timedelta
from pathlib import Path
from pyluach import dates, parshios

START, END = date(2025, 9, 1), date(2036, 12, 31)
ROOT = Path(__file__).resolve().parent.parent

d = START + timedelta(days=(5 - START.weekday()) % 7)  # first Shabbos
schedule = {}
while d <= END:
    p = parshios.getparsha(dates.GregorianDate(d.year, d.month, d.day), israel=False)
    schedule[d.isoformat()] = p  # list of parsha numbers (0 = Bereishis), or None on Yom Tov
    d += timedelta(days=7)

out = {"names": list(parshios.PARSHIOS), "shabbosos": schedule}
(ROOT / "data" / "parsha-schedule.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
print(f"Wrote {len(schedule)} Shabbosos")
