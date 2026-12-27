# The Living City - Frontend Recruitment Task

Build a dashboard to monitor and manage a simulated city. The server in this repo runs the simulation. Your job is to display it and let the user manage it.

---

## Setup

1. Click **"Use this template"** on GitHub to create your own copy of this repository, then clone it.
2. Start the API server (requires [Node.js](https://nodejs.org) 18 or newer):
   ```bash
   cd server
   npm install
   npm start
   ```
   The API runs at **http://localhost:4000**. Keep this terminal open while you work.
3. Build your frontend inside the **`client/`** folder.
4. **Do not modify anything inside `server/`.**

### Rules

- React or Next.js is preferred, but you may use plain HTML, CSS, and JavaScript or any other framework. Chart libraries (Chart.js, Recharts, etc.) are allowed.
- Tip: keep the API URL in one variable, e.g. `const API = "http://localhost:4000"`.
- To test connection loss, stop the server (Ctrl+C) while your app is running, then start it again.
- To test how your app handles errors, run `npm run start:chaos` instead of `npm start`. About 10% of requests will then fail with a `500` error.

### Submission

Submit one link to your own public GitHub repository containing the following.

- **Source code:** Your complete project, with your frontend inside the `client` folder.
- **README.md:** Setup instructions, your features, and screenshots. You can replace this README.
- **AI_USE.md:** If you used AI tools, describe where and how you used them.

## API Reference

Base URL: `http://localhost:4000`. All responses are JSON. Errors always look like `{ "error": "message" }`.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/city` | All districts and the city summary |
| GET | `/api/city/history?limit=20` | Last N summary readings, oldest first (max 100) |
| POST | `/api/districts/:id/action` | Act on one district |
| GET | `/api/events?since=<timestamp>` | Log entries after the given time, oldest first |

### GET `/api/city`

```json
{
  "timestamp": 1730962000000,
  "districts": [
    {
      "id": "industrial",
      "name": "Industrial",
      "traffic": 55,
      "power": 80,
      "pollution": 78,
      "powerOn": true,
      "activeEvent": null
    }
  ],
  "summary": { "avgTraffic": 48, "avgPower": 61, "avgPollution": 44, "happiness": 54 }
}
```

- District ids: `residential`, `commercial`, `industrial` and `green`.
- All values are whole numbers from 0 to 100.
- `activeEvent` is `null` or `{ "id": "ev3", "type": "TRAFFIC_JAM", "startedAt": 1730961990000 }`. Its `type` is `TRAFFIC_JAM` or `POWER_OUTAGE`.

### GET `/api/city/history?limit=20`

An array of `{ timestamp, avgTraffic, avgPower, avgPollution, happiness }`, oldest first.

### POST `/api/districts/:id/action`

Example: `POST /api/districts/commercial/action` with body (send header `Content-Type: application/json`):

```json
{ "action": "add_bus" }
```

| Action | Effect |
|---|---|
| `add_bus` | Traffic −20 (wears off over time). Fixes a `TRAFFIC_JAM`. |
| `plant_trees` | Pollution −15 (wears off over time). Not allowed when the district has no power. |
| `toggle_power` | Turns the district's power off or on. Turning it on fixes a `POWER_OUTAGE`. |

- Success: `200` with `{ "ok": true, "message": "Bus route added to Commercial" }`
- Failure: `400` with `{ "error": "..." }`. An unknown district returns `404`.

### GET `/api/events?since=<timestamp>`

```json
[
  { "id": 12, "timestamp": 1730962001000, "type": "ACTION", "message": "Bus route added to Commercial" }
]
```

- `type` is `ACTION`, `EVENT` or `RESOLVED`.
- Without `since`, it returns the latest 50 events.
- To get only new events, pass the `timestamp` of the newest event you already have.

### Example

```js
const API = "http://localhost:4000";

const city = await fetch(`${API}/api/city`).then((r) => r.json());

const res = await fetch(`${API}/api/districts/commercial/action`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ action: "add_bus" }),
});
const result = await res.json(); // { ok, message } or { error }
```

---

## Core Requirements

1. **City view:** show the 4 districts as cards or a simple grid map, polling `/api/city` every 2 seconds. Each district shows its traffic, power and pollution.
2. **Level colors:** 0–39 is low (green), 40–69 is medium (yellow) and 70–100 is high (red).
3. **Power off:** a district with `powerOn: false` should look clearly dark or disabled.
4. **City summary:** show the averages and the happiness score clearly.
5. **Actions:** each district has buttons for the 3 actions. After an action succeeds, briefly highlight that district.
6. **Event alerts:** when a district has an `activeEvent`, mark it clearly on that district's card and show an alert. Show how long the event has been active, using `startedAt`.
7. **Event log:** newest first, with timestamps, styled differently by type.
8. **Request handling:** show a loading state on first load, disable buttons while a request is in progress, and show the server's success or error messages.
9. **Connection handling:** if the server is unreachable, show a "Connection lost" banner, keep the last known data on screen and retry automatically. Remove the banner once the connection is back.

## Bonus

- Line chart of happiness or pollution over time, using `/api/city/history`
- Filter or sort districts, e.g. to show only districts with active events
- Click a district to see a detail panel
- An illustrated or animated map instead of plain cards
- A responsive or mobile layout

Good luck! 🏙️
