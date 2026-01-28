# StudyBuddy (SPA) - Web-1 Final Project

A medium-level Single Page Application (SPA) that helps students:
- Organize tasks/assignments
- Track weekly habits
- Save learning resources
- View a dashboard summary

## Features
### SPA Navigation
- Single `index.html`
- Navigation is handled by JavaScript using `location.hash`
- No page reload

### Tasks (CRUD)
- Create / Read / Update / Delete tasks
- Complete/Uncomplete
- Filter: All / Active / Completed + Category filter
- Sort: Due Date / Priority
- Validation with clear error messages
- Saved in `localStorage`

### Habits (Weekly Tracker)
- Add habit with weekly goal (1–7)
- Toggle Sat–Fri daily progress
- Weekly summary: achieved goals
- Saved in `localStorage`
- Auto reset progress when a new week starts (week starts on Saturday)

### Resources (Fetch + Favorites)
- Load resources from `resources.json` using `fetch()`
- Loading & Error states
- Search + Category filter
- Favorites stored in `localStorage`

### Settings / About
- Light/Dark theme toggle saved in `localStorage`
- Reset all data with confirmation
- About section includes student name

## How to Run
Because the project uses `fetch("./resources.json")`, you should run it using a local server.

### Option A: VS Code Live Server
1. Install "Live Server" extension
2. Right-click `index.html` -> "Open with Live Server"

### Option B: Python server
Open terminal in the project folder and run:
- `python -m http.server 5500`
Then open:
- http://localhost:5500

## Screenshots
Add screenshots here before submission.