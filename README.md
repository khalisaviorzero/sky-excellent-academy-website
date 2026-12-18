# Sky Excellent Academy – Website (HTML + CSS + JavaScript + SQLite)

The same school site and staff portal as the Django version – same look, same menus, same rules –
but now it is a plain website: no Python, no Django, no server software.

* **Pages:** `index.html` (public site), `login.html`, `dashboard.html`, `results.html`, `students.html`, `subjects.html`,
  `staff.html`, `history.html`, `promotion.html` (promotion and repeat decisions), `print.html` (report sheets), and the add/edit pages.
* **Database:** a real SQLite database (sql.js = SQLite in WebAssembly) kept inside the browser and saved after every change.

## How to open it

The browser must load the site from a web address (opening the file by double-click will not work, because browsers
block SQLite's engine from a `file://` page). Any one of these:

1. **Easiest on a laptop:** install Python once, open a terminal in this folder and run `python -m http.server 8000`,
   then visit `http://localhost:8000`.
2. **VS Code:** install the "Live Server" extension, right-click `index.html` -> *Open with Live Server*.
3. **Put it online:** upload this folder to any static host (GitHub Pages, Netlify, Cloudflare Pages, cPanel hosting).
   Use https.

The first time, the page downloads the SQLite engine from the internet (cdnjs). To work **fully offline**, download
`sql-wasm.js` and `sql-wasm.wasm` (sql.js version 1.8.0) and put both in the `vendor` folder – the site uses them first.

Default login: **admin / 00000** – you are forced to choose a new password at first sign-in.

## What is the same
Login rules, forced password change, 8+ character password rules, 5-wrong-tries lockout (15 minutes), 2-hour
auto-logout, admin vs teacher permissions, teachers only see their own classes and subjects, students/staff/subjects
management, CSV student upload, marks entry (CA1 15, CA2 15, CA3 10, Exam 60), stale-page protection, change history,
printable report sheets with positions, the school badge loading screen (3 seconds for teachers), the refresh badge,
the Back button and the mobile menu.

## What is different (important – read this)
A website with no server has no place to keep data that all computers share. So:

1. **The data lives in the browser it was entered on.** Another computer or phone starts with an empty school.
   Use **Backup & Restore** (admin menu): *Download backup* gives you one `.sqlite` file; *Restore* loads it on another computer.
   Make a backup regularly. Clearing the browser's site data deletes the school records.
2. **Sign-in is a door, not a vault.** Passwords are hashed (PBKDF2) and teachers are kept out of admin pages, but all of it runs
   in the browser, so someone who can open this browser's developer tools on this computer could get around it.
   Do not rely on it to protect records from people who can use the computer. Use it on a computer only staff can access.
3. **No shared marks entry.** Two teachers on two different computers cannot save into the same database. Either teachers
   enter marks on the one school computer, or send backups to the admin to combine (not automatic).
4. **Locked out?** The lockout ends after 15 minutes. If the only admin password is lost, clearing the site data for this site
   resets to `admin / 00000` (and erases records – restore a backup afterwards).

If you later need the shared version (many teachers, one database, real security), that is the Django web app – this
site's pages and look carry over to it.


## Promotion & Repeats

Admins can open **Promotion & Repeats** from the staff portal. The page evaluates results for a selected term, session, and class. Students with incomplete subject results are marked as awaiting complete results. Students failing at least half of their offered subjects are recommended to repeat; students with fewer failures or borderline passes (40–44) are recommended for promotion with a warning; students with comfortable passes are recommended for promotion. Admins can override the recommendation, record a reason, restore the automatic recommendation, and optionally move a student to a selected class. An explicit destination class changes the student's current class record.
