# SkillSwap — Peer Skill Exchange & Time-Credit Platform

> **"Teach What You Know. Learn What You Love."**  
> **Student Roll Number:** `2601070045`

## Project Overview

**SkillSwap** is a peer-to-peer student skill exchange web application powered by a ledger-verified time-credit economy. Every demo member starts with **10 initial credits**. Learners spend credits to book 1-on-1 sessions with peer mentors, and mentors earn credits only after a scheduled session is marked **Completed**.

The application is built as a zero-backend, static ES6+ web app using browser `LocalStorage` for persistent state, making it ready for instant local execution and one-click static deployment on Vercel.

---

## Features

- **Dashboard & Upcoming Calendar:** Personalized overview displaying credit balance, upcoming learning & mentoring sessions, completed stats, recent ledger transactions, and category-based skill recommendations.
- **Module A — Skill Marketplace:** 12+ sample skill offers across 6 categories (`Technology`, `Design`, `Music`, `Languages`, `Academics`, `Communication`) and 3 levels (`Beginner`, `Intermediate`, `Advanced`). Supports combined search (skill/mentor), category & level filtering, cost/rating sorting, live slot counts, `Fully Booked` badges, and offer detail modals.
- **Module B — Credit Wallet (Ledger-Driven):** Every balance is strictly computed as `Initial Credits (10) + Sum of All Ledger Transactions`. Displays earned, spent, and refunded totals, complete transaction history (`Booking`, `Refund`, `Earning`), and CSV export.
- **Module C — Session Booking:** Generates unique booking IDs (`SS-2026-XXXX`) and enforces all 7 mandatory validations:
  1. Sufficient credits (no negative balances)
  2. Slot availability (no double booking)
  3. Future slot check (no past bookings)
  4. Max 3 active `Booked` sessions per learner
  5. No overlapping session times (checked by actual start/end intervals)
  6. Cannot book own offer
  7. Cannot book `Fully Booked` offers
- **Module D — My Sessions:** Filterable tabs (`All`, `Upcoming`, `Completed`, `Cancelled`). Time-aware cancellation refunds (`>= 2 hours` before start = 100% refund; `< 2 hours` = `floor(cost * 0.5)`), slot restoration on cancellation, and 1–5 star ratings (once per completed session) that dynamically update the offer's average rating and review count.
- **Module E — Mentor Desk:** Create new skill offers with validated future time slots, add slots to existing offers, view learner bookings sorted by start time, and mark sessions `Completed` (only at or after start time) to award credits to the mentor.
- **Optional Enhancements:** Mentor Leaderboard, CSV Wallet Export, Dark Mode toggle, Notification Bell, and Reset Demo Data with confirmation dialog.

---

## Technology Stack

- **HTML5** (Semantic layout & accessible modals)
- **CSS3** (Custom properties, responsive Grid/Flexbox, Dark Mode)
- **Vanilla JavaScript (ES6+ Modules)** (`data.js`, `storage.js`, `wallet.js`, `marketplace.js`, `booking.js`, `mentor.js`, `utils.js`, `app.js`)
- **Browser LocalStorage** for persistent client-side storage
- **Lucide Icons** (`unpkg.com/lucide@latest`)

---

## Project Structure

```text
SkillSwap/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── app.js
│   ├── data.js
│   ├── storage.js
│   ├── wallet.js
│   ├── booking.js
│   ├── marketplace.js
│   ├── mentor.js
│   └── utils.js
├── assets/
│   └── images/
│       └── logo.svg
└── README.md
```

---

## Demo Members

| Member ID | Name   | Initial Credits | Specialty |
| :--- | :--- | :---: | :--- |
| `M001` | Ankush | 10 | Full-Stack & Media Mentor |
| `M002` | Rahul  | 10 | JS, Math & Speaking Coach |
| `M003` | Priya  | 10 | Python, Design & English Tutor |
| `M004` | Aditi  | 10 | Product & UI/UX Designer |
| `M005` | Arjun  | 10 | Physics & Acoustic Guitar |

---

## How to Run Locally

Because the app uses native ES6 modules (`<script type="module">`), serve the folder over a local HTTP server:

1. **Using Node.js:**
   ```bash
   cd SkillSwap
   npx serve .
   ```
2. **Using Python:**
   ```bash
   cd SkillSwap
   python3 -m http.server 8080
   ```
   Then open `http://localhost:8080` in your browser.
3. **Using VS Code:**
   Open the `SkillSwap` folder in VS Code and click **Go Live** with the *Live Server* extension.

---

## How to Deploy on Vercel

1. Push the `SkillSwap` folder to a GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Keep the Framework Preset as **Other** (static site), Root Directory as `./` (or `SkillSwap` if nested), and Build Command empty.
4. Click **Deploy**. `index.html` is served automatically as the entry point.

---

## Known Limitations

- **Browser-Local Persistence:** Data is stored in `window.localStorage` (`skillswap_app_state_v1`), so state is specific to the current browser and device and is not synced across different browsers or users.
- **No Real Authentication:** Member switching is simulated via a demo selector dropdown for evaluation purposes.
- **Client Clock Dependency:** Time-based rules (2-hour cancellation refund threshold and session completion start-time check) rely on the user's local system clock.

---

## Submission Note

- **Completed Modules:** Dashboard, Module A (Skill Marketplace), Module B (Credit Wallet + Ledger Integrity), Module C (Session Booking + All 7 Validations), Module D (My Sessions + Cancellation Refunds + Ratings), Module E (Mentor Desk + Offer Creation + Completion), and Optional Features (Leaderboard, CSV Export, Dark Mode, Notifications, Reset Demo).
- **AI Tool Used:** Antigravity and ChatGPT.
- **Known Limitations:** Frontend-only `LocalStorage` persistence (single-browser, no backend/multi-device sync).
