# Daily Torah 📜

A short dvar Torah to learn every day, plus a library of divrei Torah by topic, and a reminder email at 9:00 AM New York time.

## What's here

| File | What it does |
|---|---|
| `index.html`, `styles.css`, `app.js` | The website (no build step) |
| `data/divrei-torah.json` | All sections and divrei Torah: **add or edit learning here** |
| `scripts/send_reminder.py` | Builds and sends the daily email |
| `.github/workflows/daily-email.yml` | Runs the email every day at 9 AM Eastern |
| `.github/workflows/pages.yml` | Publishes the website to GitHub Pages on every push |

## One-time setup

1. **Turn on the website:** repo **Settings → Pages → Source: GitHub Actions**. The site will be at
   `https://<your-username>.github.io/Torah/`.
2. **Create a Gmail App Password:** Google Account → Security → 2-Step Verification (must be on) → App passwords.
3. **Add secrets:** repo **Settings → Secrets and variables → Actions → New repository secret**:
   - `GMAIL_ADDRESS`: the Gmail address that sends the email
   - `GMAIL_APP_PASSWORD`: the 16-character app password
   - `TO_EMAIL`: where to receive the reminder (optional; defaults to `GMAIL_ADDRESS`)
4. **Test it:** **Actions → Daily Torah reminder email → Run workflow**.

## Adding a dvar Torah

Add an object to `divrei` in `data/divrei-torah.json`:

```json
{
  "id": "unique-id",
  "section": "mussar",
  "title": "Title",
  "source": "Where it's from",
  "minutes": 3,
  "body": ["Paragraph one.", "Paragraph two."],
  "takeaway": "One practical thing to do today."
}
```

The daily pick rotates through all divrei Torah, alternating sections so consecutive days cover different topics.

### Long-form divrei Torah (In-Depth, Life Perspectives)

Sections marked `"long": true` hold longer pieces. They aren't part of the short daily pick. Instead, one is featured each day as "Go deeper today" on the home page and in the email. A long piece adds a `theme` and a list of `parts`:

```json
{
  "id": "unique-id",
  "section": "deep",
  "title": "Title",
  "theme": "The one central idea that ties every part together.",
  "source": "All sources used",
  "minutes": 9,
  "body": ["Introduction paragraph."],
  "parts": [
    { "heading": "1. First source", "source": "Where it's from", "paragraphs": ["..."] },
    { "heading": "The story", "story": true, "paragraphs": ["..."] },
    { "heading": "Bringing it together", "paragraphs": ["..."] }
  ],
  "takeaway": "One practical thing to do today."
}
```

### Weekly parsha

`data/parsha/<sefer>.json` holds a summary and three mussar divrei Torah for each of the 54 parshiyos. `data/parsha-schedule.json` lists the Diaspora parsha for every Shabbos through 2036, so the site and the email show the coming Shabbos's parsha and switch automatically every Sunday (New York time). To extend the calendar later, run `pip install pyluach` and `python3 scripts/make_parsha_schedule.py`.
