# Vakilis Pro — Smart Legal Document Management System for Advocates

An advocate-only Smart Legal Document Management System supporting both **Desktop** and **Mobile** usage with a unified Node.js + SQLite backend.

## Implemented Features

1. **Advocate Registration & Login (Advocate-Only)**
   - Gmail registration (`@gmail.com` validated)
   - Two password creation modes: **Create Own Password** or **Generate Complex Password**
   - Secure scrypt password hashing + HMAC-SHA256 session tokens
   - Pre-seeded sample account: `arjun.mehta@gmail.com` / `Vakilis@2026!`

2. **Advocate Dashboard**
   - Top profile header with Advocate Name, Profile Picture, and Office Name
   - **Quick Actions**: Add Case, Add Client, Upload Document, Schedule Hearing (strictly no assistant features)
   - **Cases Overview**, **Calendar & Scheduled Activities**, **Reminders & Follow-ups**, **Monthly Reports**, **Advocate To-do List**, **Recent Document Activity**, **Notifications**

3. **Calendar & Hearing Management**
   - Monthly Calendar View (Sunday–Saturday) with Previous/Next Month & Today navigation
   - Highlighted hearing dates + right-side Selected Date panel showing hearing count, list, and **Schedule** button
   - List View with **Today**, **This Week**, **Upcoming**, and **All** filters
   - Add Hearing modal for Hearings, Meetings, and Appointments

4. **Case Management & Case Details**
   - Case Status Statistics (`Active`, `Needs Review`, `Pending`, `Closed`)
   - Search by Case Title, Case Number, or Court; filters by status & client; sorting (`Newest First`, `Oldest First`, `Title A–Z`); **Group by Status**
   - **New Case** side panel with **Essential** and **Details** tabs + inline **+ Add New Client**
   - **Case Details** page with `Edit`, `Upload`, `Case AI`, `Add Hearing` actions and 4 tabs: `Overview` (with Link Client option), `Hearings`, `Documents`, `Notes`

5. **Case-Wise Document Management & Global Custom Categories**
   - Upload Document side panel with drag-and-drop, file browser, and mobile **Camera Scan** / **Mobile Gallery** / **Existing File** inputs
   - 9 default categories (`Contracts`, `Evidence`, `Statements`, `Financial`, `Reports`, `Court Orders`, `Medical`, `Communication`, `Other`)
   - Automatic filename conversion (e.g., `scan001.pdf` + `Court Orders` → `Court_Order.pdf`) while preserving `original_filename` in metadata
   - **`+ New Category`** creates a global custom category on the advocate's account, shared across all existing and future cases

## Running Locally

```bash
cd smart-legal-dms
npm start
```

Then open `http://localhost:4000` on Desktop or Mobile (on the same network).
For development with hot reload:
- Backend: `npm run dev`
- Frontend: `npm run dev:client`
- Tests: `npm test`
