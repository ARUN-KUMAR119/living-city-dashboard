# The Living City — Live Operations Dashboard

A real-time city monitoring and control dashboard built with **React + Vite**, **Recharts**, and custom CSS in a **Crimson & Obsidian** operations center theme. Connects to the Living City Express backend to monitor live district metrics, respond to emergencies, and visualize historical trends.

## Screenshots

### Operations Center Overview
![Living City Dashboard](./screenshot/dashboard.png)

### Interactive Map Inspector & Active Alerts
![Active Alerts and Map Inspector](./screenshot/alert-and-map.png)

### Each District's data
![Each District's data](./screenshot/district-and-data.png)
---

## Features Implemented

### Core Requirements
- **Live 2-Second Polling:** Continuously polls `/api/city`, `/api/city/history?limit=20`, and incremental `/api/events?since=<timestamp>` without full page reloads.
- **City Summary KPIs:** Top-level summary displaying Active Incidents, Avg Traffic, Avg Power, Avg Pollution, and Citizen Happiness.
- **Color-Coded District Controls:** All 4 districts display Traffic, Power, and Pollution bars using the `0–39` (Green / Low), `40–69` (Yellow / Medium), and `70–100` (Red / High) thresholds, plus distinct dimmed/grayscale visuals when power is off.
- **District Actions & Feedback:** `Add Bus`, `Plant Trees`, and `Power Off / Power On` actions per district with button loading states, server message toast notifications (both success and 400/500 error messages), and brief success card highlights.
- **Active Event Alerts & Live Timers:** Highlights districts experiencing `TRAFFIC_JAM` or `POWER_OUTAGE` events with live ticking duration timers calculated from `startedAt`.
- **Real-Time Event Log:** Displays `ACTION`, `EVENT`, and `RESOLVED` entries newest-first with timestamps, color-coded badges, and category filter tabs.
- **Error & Connection Resilience:** Handles Chaos Mode 500 responses gracefully without crashing, displays a persistent **Connection lost** banner if the server goes offline, preserves the last known city state on screen, and auto-recovers when the backend returns.
- **Loading State & Responsive Layout:** Clean initialization state on first load and responsive breakpoints across desktop, tablet, and mobile screens.

### Bonus Features
- **Animated Live City Operations Map (`CityMap.jsx`):** Custom interactive SVG map with dual-lane animated traffic flows (speed and color adapt to congestion, stalling with `JAM` badges during traffic jams), energized/cut power grid corridors (`NO PWR`), hatched blackout zones, expanding pollution plumes, and pulsing alert radar rings.
- **Click-to-Inspect Map Panel:** Clicking any district pin opens a floating inspector with live metrics and direct action buttons.
- **Filtering, Sorting, Search & Emergency Mode:** Filter districts by All, Active Events, or Power Off; toggle top-bar **Emergency Mode** focus; search across districts and event logs; and sort districts by highest Traffic, Pollution, or Power.
- **One-Click Quick-Fix Actions & Floating Toasts:** Resolve active incidents directly from the Real-Time Alerts panel (`Dispatch Bus` / `Restore Power`) with non-blocking bottom-right toast notifications.
- **Live Trend Analytics:** Four real-time Recharts visualizations tracking Energy Demand, Traffic Flow, Pollution Index, and Citizen Satisfaction over the last 20 readings.

---

## Tech Stack
- **Frontend:** React, Vite, Recharts, Vanilla CSS, Inline SVG
- **Backend:** Express starter server (`http://localhost:4000`)

---

## How to Run Locally

Open two terminals from the project root:

**1. Start the Backend Server (Port 4000)**
```bash
cd server
npm install
npm start