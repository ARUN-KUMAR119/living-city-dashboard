import { useCallback, useEffect, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import CityMap from "./CityMap";

const API = "http://localhost:4000";

function getLevelInfo(value) {
  if (value <= 39) return { label: "Low", color: "#22c55e" };      // Green
  if (value <= 69) return { label: "Medium", color: "#eab308" };   // Yellow
  return { label: "High", color: "#ef4444" };                      // Red
}

function formatEventType(type) {
  if (type === "TRAFFIC_JAM") return "Traffic Jam";
  if (type === "POWER_OUTAGE") return "Power Outage";
  return type;
}

function getEventHint(type) {
  if (type === "TRAFFIC_JAM") return "Fix: Add Bus";
  if (type === "POWER_OUTAGE") return "Fix: Power On";
  return "";
}

function getQuickFix(type) {
  if (type === "TRAFFIC_JAM") {
    return { action: "add_bus", label: "Dispatch Bus" };
  }
  if (type === "POWER_OUTAGE") {
    return { action: "toggle_power", label: "Restore Power" };
  }
  return null;
}

function formatDuration(startedAt, now) {
  const totalSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function formatTimestamp(ts) {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function MetricBar({ name, value }) {
  const { label, color } = getLevelInfo(value);
  return (
    <div className="metric">
      <div className="metric-top">
        <span>{name}</span>
        <span style={{ color, fontWeight: 600 }}>
          {value} ({label})
        </span>
      </div>
      <div className="bar-track">
        <div
          className="bar-fill"
          style={{ width: `${value}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

const CHART_TOOLTIP_STYLE = {
  backgroundColor: "#111317",
  border: "1px solid #323947",
  borderRadius: "8px",
  fontSize: "0.78rem",
  color: "#f1f5f9",
};

export default function App() {
  const [city, setCity] = useState(null);
  const [history, setHistory] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [connectionLost, setConnectionLost] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Navigation, Map & Filter states
  const [activeNav, setActiveNav] = useState("overview");
  const [selectedDistrictId, setSelectedDistrictId] = useState(null);
  const [metricLayer, setMetricLayer] = useState("traffic");
  const [filter, setFilter] = useState("all"); // "all" | "events" | "power_off"
  const [sortBy, setSortBy] = useState("default");
  const [alertTab, setAlertTab] = useState("ALL"); // "ALL" | "EVENT" | "ACTION" | "RESOLVED"
  const [searchQuery, setSearchQuery] = useState("");

  // Action & Toast states
  const [busyDistrict, setBusyDistrict] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [highlightedId, setHighlightedId] = useState(null);

  const toastTimersRef = useRef(new Map());
  const highlightTimerRef = useRef(null);
  const lastEventTsRef = useRef(null);

  const fetchCity = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/city`);
      if (!res.ok) throw new Error("Server error");
      const data = await res.json();
      setCity(data);
      setConnectionLost(false);
    } catch {
      setConnectionLost(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/city/history?limit=20`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) setHistory(data);
    } catch {
      // Connection banner handled by fetchCity
    }
  }, []);

  const fetchEvents = useCallback(async () => {
    try {
      const url = lastEventTsRef.current
        ? `${API}/api/events?since=${lastEventTsRef.current}`
        : `${API}/api/events`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();

      if (Array.isArray(data) && data.length > 0) {
        const newestTs = Math.max(...data.map((e) => e.timestamp));
        if (!lastEventTsRef.current || newestTs > lastEventTsRef.current) {
          lastEventTsRef.current = newestTs;
        }

        setEvents((prev) => {
          const seen = new Set(prev.map((e) => `${e.id}-${e.timestamp}`));
          const fresh = data.filter((e) => !seen.has(`${e.id}-${e.timestamp}`));
          if (fresh.length === 0) return prev;
          return [...fresh, ...prev]
            .sort((a, b) => b.timestamp - a.timestamp || b.id - a.id)
            .slice(0, 100);
        });
      }
    } catch {
      // Connection banner handled by fetchCity
    }
  }, []);

  // Poll every 2 seconds
  useEffect(() => {
    fetchCity();
    fetchHistory();
    fetchEvents();
    const interval = setInterval(() => {
      fetchCity();
      fetchHistory();
      fetchEvents();
    }, 2000);
    return () => clearInterval(interval);
  }, [fetchCity, fetchHistory, fetchEvents]);

  // 1-second tick for live active-event duration timers
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Cleanup toast & highlight timers on unmount
  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      clearTimeout(highlightTimerRef.current);
    };
  }, []);

  function dismissToast(id) {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  function addToast(type, text) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);

    const timer = setTimeout(() => {
      dismissToast(id);
    }, 4000);
    toastTimersRef.current.set(id, timer);
  }

  function flashDistrict(districtId) {
    setHighlightedId(districtId);
    clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightedId(null), 1200);
  }

  function jumpToSection(navId, elementId) {
    setActiveNav(navId);
    const el = document.getElementById(elementId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleAction(districtId, action) {
    setBusyDistrict(districtId);
    try {
      const res = await fetch(`${API}/api/districts/${districtId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      let result = {};
      try {
        result = await res.json();
      } catch {
        result = { error: "Unexpected response from server" };
      }

      if (!res.ok) {
        addToast("error", result.error || `Request failed (${res.status})`);
        return;
      }

      addToast("success", result.message || "Action completed");
      flashDistrict(districtId);
      await Promise.all([fetchCity(), fetchHistory(), fetchEvents()]);
    } catch {
      addToast("error", "Could not reach the server. Check your connection.");
    } finally {
      setBusyDistrict(null);
    }
  }

  if (loading && !city) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          color: "#94a3b8",
        }}
      >
        Initializing Living City Operations Center...
      </div>
    );
  }

  const query = searchQuery.trim().toLowerCase();
  const activeAlerts = city
    ? city.districts.filter((d) => d.activeEvent !== null)
    : [];

  const visibleDistricts = city
    ? [...city.districts]
        .filter((d) => {
          if (filter === "events" && !d.activeEvent) return false;
          if (filter === "power_off" && d.powerOn) return false;
          if (query) {
            const matchName = d.name.toLowerCase().includes(query);
            const matchEvent =
              d.activeEvent &&
              formatEventType(d.activeEvent.type).toLowerCase().includes(query);
            return matchName || matchEvent;
          }
          return true;
        })
        .sort((a, b) => {
          if (sortBy === "traffic") return b.traffic - a.traffic;
          if (sortBy === "pollution") return b.pollution - a.pollution;
          if (sortBy === "power") return b.power - a.power;
          return 0;
        })
    : [];

  const filteredEvents = events.filter((ev) => {
    if (alertTab !== "ALL" && ev.type !== alertTab) return false;
    if (query) {
      return (
        ev.message.toLowerCase().includes(query) ||
        ev.type.toLowerCase().includes(query)
      );
    }
    return true;
  });

  const chartData = history.map((pt) => ({
    ...pt,
    time: formatTimestamp(pt.timestamp),
  }));

  const isEmergencyFilter = filter === "events";

  return (
    <div className="shell">
      {/* Left Icon Rail */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand-mark" title="The Living City">
          LC
        </div>

        <button
          className={`nav-icon-btn ${activeNav === "overview" ? "active" : ""}`}
          onClick={() => jumpToSection("overview", "section-kpi")}
          title="City Overview"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
          </svg>
        </button>

        <button
          className={`nav-icon-btn ${activeNav === "map" ? "active" : ""}`}
          onClick={() => jumpToSection("map", "section-ops")}
          title="Operations Map & Alerts"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
            <line x1="8" y1="2" x2="8" y2="18" />
            <line x1="16" y1="6" x2="16" y2="22" />
          </svg>
        </button>

        <button
          className={`nav-icon-btn ${activeNav === "districts" ? "active" : ""}`}
          onClick={() => jumpToSection("districts", "section-districts")}
          title="District Controls"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 21h18" />
            <path d="M5 21V7l8-4v18" />
            <path d="M19 21V11l-6-4" />
          </svg>
        </button>

        <button
          className={`nav-icon-btn ${activeNav === "analytics" ? "active" : ""}`}
          onClick={() => jumpToSection("analytics", "section-charts")}
          title="City Trends & Analytics"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="20" x2="18" y2="10" />
            <line x1="12" y1="20" x2="12" y2="4" />
            <line x1="6" y1="20" x2="6" y2="14" />
          </svg>
        </button>

        <div className="sidebar-spacer" />
      </aside>

      {/* Main Content Workspace */}
      <div className="main-area">
        {/* Top Command Header */}
        <header className="topbar">
          <div className="breadcrumb">
            <span className="breadcrumb-muted">Main Center</span>
            <span className="breadcrumb-sep">›</span>
            <span className="breadcrumb-current">Living City Overview</span>
          </div>

          <div className="topbar-right">
            <div className="search-box">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search districts, alerts..."
              />
            </div>

            <span className="live-pill">
              <span className={`live-dot ${connectionLost ? "offline" : ""}`} />
              {connectionLost ? "Offline" : "Live • 2s"}
            </span>

            <button
              className={`emergency-btn ${isEmergencyFilter ? "active" : ""}`}
              onClick={() => setFilter(isEmergencyFilter ? "all" : "events")}
            >
              <span>⚠</span>
              <span>
                {isEmergencyFilter
                  ? "Exit Emergency Focus"
                  : `Emergency Mode (${activeAlerts.length})`}
              </span>
            </button>
          </div>
        </header>

        <main className="content">
          {connectionLost && (
            <div className="banner-error">
              Connection lost to {API}. Keeping last known city data on screen and retrying automatically...
            </div>
          )}

          {city ? (
            <>
              {/* Row 1: 5 KPI Summary Cards */}
              <section id="section-kpi" className="kpi-grid">
                <div className="kpi-card">
                  <div className="kpi-top">
                    <span className="kpi-icon" style={{ color: activeAlerts.length > 0 ? "#ef4444" : "#22c55e" }}>
                      ⚠
                    </span>
                    <span className="kpi-tag" style={{ color: activeAlerts.length > 0 ? "#ef4444" : "#22c55e" }}>
                      {activeAlerts.length > 0 ? "Action Needed" : "All Clear"}
                    </span>
                  </div>
                  <div className="kpi-label">Active Incidents</div>
                  <div className="kpi-bottom">
                    <div className="kpi-value">
                      {activeAlerts.length}
                      <span className="kpi-unit">cases</span>
                    </div>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span className="kpi-icon" style={{ color: getLevelInfo(city.summary.avgTraffic).color }}>
                      🚗
                    </span>
                    <span
                      className="kpi-tag"
                      style={{ color: getLevelInfo(city.summary.avgTraffic).color }}
                    >
                      {getLevelInfo(city.summary.avgTraffic).label}
                    </span>
                  </div>
                  <div className="kpi-label">Traffic Flow Index</div>
                  <div className="kpi-bottom">
                    <div className="kpi-value">
                      {city.summary.avgTraffic}
                      <span className="kpi-unit">/100</span>
                    </div>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span className="kpi-icon" style={{ color: getLevelInfo(city.summary.avgPower).color }}>
                      ⚡
                    </span>
                    <span
                      className="kpi-tag"
                      style={{ color: getLevelInfo(city.summary.avgPower).color }}
                    >
                      {getLevelInfo(city.summary.avgPower).label}
                    </span>
                  </div>
                  <div className="kpi-label">Power Grid Demand</div>
                  <div className="kpi-bottom">
                    <div className="kpi-value">
                      {city.summary.avgPower}
                      <span className="kpi-unit">/100</span>
                    </div>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span className="kpi-icon" style={{ color: getLevelInfo(city.summary.avgPollution).color }}>
                      🌿
                    </span>
                    <span
                      className="kpi-tag"
                      style={{ color: getLevelInfo(city.summary.avgPollution).color }}
                    >
                      {getLevelInfo(city.summary.avgPollution).label}
                    </span>
                  </div>
                  <div className="kpi-label">Air Pollution Index</div>
                  <div className="kpi-bottom">
                    <div className="kpi-value">
                      {city.summary.avgPollution}
                      <span className="kpi-unit">AQI</span>
                    </div>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-top">
                    <span className="kpi-icon" style={{ color: "#f43f5e" }}>
                      ★
                    </span>
                    <span className="kpi-tag" style={{ color: "#f43f5e" }}>
                      City Score
                    </span>
                  </div>
                  <div className="kpi-label">Citizen Happiness</div>
                  <div className="kpi-bottom">
                    <div className="kpi-value" style={{ color: "#f43f5e" }}>
                      {city.summary.happiness}
                      <span className="kpi-unit">/100</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Row 2: Live City Operations Map + Real-Time Alerts Table */}
              <section id="section-ops" className="ops-split">
                <CityMap
                  districts={city.districts}
                  selectedId={selectedDistrictId}
                  onSelect={setSelectedDistrictId}
                  filter={filter}
                  onFilterChange={setFilter}
                  metricLayer={metricLayer}
                  onMetricLayerChange={setMetricLayer}
                  now={now}
                  busyDistrict={busyDistrict}
                  onAction={handleAction}
                />

                <div className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title">Real Time Alerts & Log</h2>
                    <div className="tab-group">
                      {[
                        { id: "ALL", label: "View All" },
                        { id: "EVENT", label: "Events" },
                        { id: "ACTION", label: "Actions" },
                        { id: "RESOLVED", label: "Resolved" },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          className={`tab-btn ${alertTab === tab.id ? "active" : ""}`}
                          onClick={() => setAlertTab(tab.id)}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Active Incident Strip with Live Timers & One-Click Quick Fix */}
                  {activeAlerts.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "10px" }}>
                      {activeAlerts.map((d) => {
                        const fix = getQuickFix(d.activeEvent.type);
                        const isBusy = busyDistrict === d.id;

                        return (
                          <div
                            key={d.activeEvent.id}
                            className="district-alert"
                            style={{ marginBottom: 0, cursor: "pointer" }}
                            onClick={() => setSelectedDistrictId(d.id)}
                          >
                            <span>
                              <strong>{d.name}:</strong>{" "}
                              {formatEventType(d.activeEvent.type)}
                            </span>
                            <div className="alert-actions">
                              <span className="district-alert-timer">
                                {formatDuration(d.activeEvent.startedAt, now)}
                              </span>
                              {fix && (
                                <button
                                  className="quick-fix-btn"
                                  disabled={isBusy}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAction(d.id, fix.action);
                                  }}
                                >
                                  {isBusy ? "..." : fix.label}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Event Log Table (Newest First) */}
                  <div className="alerts-table-wrap">
                    {filteredEvents.length === 0 ? (
                      <div className="empty-state">No matching alerts or log entries.</div>
                    ) : (
                      <table className="alerts-table">
                        <thead>
                          <tr>
                            <th>Time</th>
                            <th>Type</th>
                            <th>Description</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredEvents.map((ev) => {
                            const typeClass = `type-${ev.type.toLowerCase()}`;
                            return (
                              <tr key={`${ev.id}-${ev.timestamp}`}>
                                <td className="time-cell">{formatTimestamp(ev.timestamp)}</td>
                                <td>
                                  <span className={`event-badge ${typeClass}`}>
                                    {ev.type}
                                  </span>
                                </td>
                                <td style={{ color: "#e2e8f0" }}>{ev.message}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </section>

              {/* Row 3: 4 District Control Cards */}
              <section id="section-districts">
                <div className="section-bar" style={{ marginBottom: "12px" }}>
                  <div>
                    <h2 className="panel-title">District Control Center</h2>
                    <span className="panel-subtitle">
                      Showing {visibleDistricts.length} of {city.districts.length} districts
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <label htmlFor="sort-select" className="panel-subtitle">
                      Sort:
                    </label>
                    <select
                      id="sort-select"
                      className="sort-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                    >
                      <option value="default">Default Order</option>
                      <option value="traffic">Highest Traffic</option>
                      <option value="pollution">Highest Pollution</option>
                      <option value="power">Highest Power</option>
                    </select>
                  </div>
                </div>

                {visibleDistricts.length === 0 ? (
                  <div className="empty-state">
                    No districts match your current filter or search.
                  </div>
                ) : (
                  <div className="districts-grid">
                    {visibleDistricts.map((district) => {
                      const isBusy = busyDistrict === district.id;
                      const isHighlighted = highlightedId === district.id;
                      const hasEvent = district.activeEvent !== null;
                      const isSelected = selectedDistrictId === district.id;

                      return (
                        <div
                          key={district.id}
                          className={`district-card ${!district.powerOn ? "power-off" : ""} ${
                            hasEvent ? "has-event" : ""
                          } ${isHighlighted ? "highlight" : ""} ${
                            isSelected ? "selected" : ""
                          }`}
                          onClick={() => setSelectedDistrictId(district.id)}
                        >
                          <div className="district-header">
                            <h3>{district.name}</h3>
                            <span
                              className={`power-badge ${district.powerOn ? "on" : "off"}`}
                            >
                              {district.powerOn ? "POWER ON" : "POWER OFF"}
                            </span>
                          </div>

                          {hasEvent && (
                            <div className="district-alert">
                              <div>
                                <strong>⚠ {formatEventType(district.activeEvent.type)}</strong>
                                <div style={{ fontSize: "0.72rem", opacity: 0.85 }}>
                                  {getEventHint(district.activeEvent.type)}
                                </div>
                              </div>
                              <span className="district-alert-timer">
                                {formatDuration(district.activeEvent.startedAt, now)}
                              </span>
                            </div>
                          )}

                          <MetricBar name="Traffic" value={district.traffic} />
                          <MetricBar name="Power" value={district.power} />
                          <MetricBar name="Pollution" value={district.pollution} />

                          <div
                            className="actions-row"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              className="action-btn"
                              disabled={isBusy}
                              onClick={() => handleAction(district.id, "add_bus")}
                            >
                              {isBusy ? "..." : "Add Bus"}
                            </button>
                            <button
                              className="action-btn"
                              disabled={isBusy}
                              onClick={() => handleAction(district.id, "plant_trees")}
                            >
                              {isBusy ? "..." : "Plant Trees"}
                            </button>
                            <button
                              className="action-btn"
                              disabled={isBusy}
                              onClick={() => handleAction(district.id, "toggle_power")}
                            >
                              {isBusy
                                ? "..."
                                : district.powerOn
                                ? "Power Off"
                                : "Power On"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Row 4: 4 Bottom Analytics Charts */}
              <section id="section-charts" className="charts-grid">
                {/* 1. Power Grid Load (Bar Chart) */}
                <div className="mini-chart-card">
                  <div className="mini-chart-title">Energy Demand Trend</div>
                  <div className="mini-chart-stat">
                    <span className="mini-chart-num">{city.summary.avgPower}</span>
                    <span className="kpi-tag" style={{ color: "#f43f5e" }}>
                      Avg Power
                    </span>
                  </div>
                  <div className="mini-chart-box">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <XAxis dataKey="time" hide />
                        <YAxis domain={[0, 100]} hide />
                        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                        <Bar
                          dataKey="avgPower"
                          name="Avg Power"
                          fill="#e11d48"
                          radius={[3, 3, 0, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 2. Traffic Flow Trend (Green Area Chart) */}
                <div className="mini-chart-card">
                  <div className="mini-chart-title">Traffic Flow Trend</div>
                  <div className="mini-chart-stat">
                    <span className="mini-chart-num">{city.summary.avgTraffic}</span>
                    <span className="kpi-tag" style={{ color: "#22c55e" }}>
                      Avg Traffic
                    </span>
                  </div>
                  <div className="mini-chart-box">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <defs>
                          <linearGradient id="gradTraffic" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#22c55e" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="time" hide />
                        <YAxis domain={[0, 100]} hide />
                        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                        <Area
                          type="monotone"
                          dataKey="avgTraffic"
                          name="Avg Traffic"
                          stroke="#22c55e"
                          strokeWidth={2}
                          fill="url(#gradTraffic)"
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 3. Pollution Trend (Amber Area Chart) */}
                <div className="mini-chart-card">
                  <div className="mini-chart-title">Pollution Index Trend</div>
                  <div className="mini-chart-stat">
                    <span className="mini-chart-num">{city.summary.avgPollution}</span>
                    <span className="kpi-tag" style={{ color: "#f97316" }}>
                      Avg AQI
                    </span>
                  </div>
                  <div className="mini-chart-box">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <defs>
                          <linearGradient id="gradPollution" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f97316" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="time" hide />
                        <YAxis domain={[0, 100]} hide />
                        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                        <Area
                          type="monotone"
                          dataKey="avgPollution"
                          name="Avg Pollution"
                          stroke="#f97316"
                          strokeWidth={2}
                          fill="url(#gradPollution)"
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 4. Citizen Happiness (Cyan Area Chart) */}
                <div className="mini-chart-card">
                  <div className="mini-chart-title">Citizen Satisfaction</div>
                  <div className="mini-chart-stat">
                    <span className="mini-chart-num" style={{ color: "#f43f5e" }}>
                      {city.summary.happiness}
                    </span>
                    <span className="kpi-tag" style={{ color: "#f43f5e" }}>
                      Happiness
                    </span>
                  </div>
                  <div className="mini-chart-box">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData}>
                        <defs>
                          <linearGradient id="gradHappiness" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="time" hide />
                        <YAxis domain={[0, 100]} hide />
                        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                        <Area
                          type="monotone"
                          dataKey="happiness"
                          name="Happiness"
                          stroke="#f43f5e"
                          strokeWidth={2}
                          fill="url(#gradHappiness)"
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            </>
          ) : (
            <div className="empty-state">Waiting for server at {API}...</div>
          )}
        </main>
      </div>

      {/* Floating Bottom-Right Toasts */}
      {toasts.length > 0 && (
        <div className="toast-container" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast ${toast.type}`}>
              <div className="toast-body">
                <span>{toast.type === "success" ? "✓" : "✕"}</span>
                <span>{toast.text}</span>
              </div>
              <button
                className="toast-close"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}