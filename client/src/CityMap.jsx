const DISTRICT_COORDS = {
  residential: { x: 375, y: 118, rx: 108, ry: 68, zone: "North-West Sector" },
  commercial: { x: 565, y: 185, rx: 104, ry: 72, zone: "Central Downtown" },
  green: { x: 395, y: 318, rx: 112, ry: 68, zone: "South Parklands" },
  industrial: { x: 675, y: 315, rx: 104, ry: 68, zone: "East Industrial Belt" },
};

const CORRIDORS = [
  { id: "res-com", from: "residential", to: "commercial" },
  { id: "com-ind", from: "commercial", to: "industrial" },
  { id: "res-grn", from: "residential", to: "green" },
  { id: "grn-ind", from: "green", to: "industrial" },
  { id: "com-grn", from: "commercial", to: "green" },
];

function getLevelColor(value) {
  if (value <= 39) return "#22c55e";
  if (value <= 69) return "#eab308";
  return "#ef4444";
}

function getTrafficSpeed(value) {
  if (value <= 39) return "1.1s"; // Free flowing
  if (value <= 69) return "2.1s"; // Moderate
  return "3.6s";                  // Congested / slow
}

function getPowerSpeed(value) {
  if (value >= 70) return "0.95s";
  if (value >= 40) return "1.6s";
  return "2.5s";
}

function offsetLine(x1, y1, x2, y2, offset) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ox = (-dy / len) * offset;
  const oy = (dx / len) * offset;
  return { x1: x1 + ox, y1: y1 + oy, x2: x2 + ox, y2: y2 + oy };
}

function formatEventType(type) {
  if (type === "TRAFFIC_JAM") return "Traffic Jam";
  if (type === "POWER_OUTAGE") return "Power Outage";
  return type;
}

function formatDuration(startedAt, now) {
  const secs = Math.max(0, Math.floor((now - startedAt) / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function CityMap({
  districts,
  selectedId,
  onSelect,
  filter,
  onFilterChange,
  metricLayer,
  onMetricLayerChange,
  now,
  busyDistrict,
  onAction,
}) {
  const byId = Object.fromEntries(districts.map((d) => [d.id, d]));
  const selected = byId[selectedId] || null;

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Live City Operations Map</h2>
          <span className="panel-subtitle">
            Animated flows react to live traffic, power grid &amp; outage status
          </span>
        </div>
        <span className="panel-subtitle">
          Layer:{" "}
          <strong style={{ color: "#f1f5f9" }}>
            {metricLayer.toUpperCase()}
          </strong>
        </span>
      </div>

      <div className="map-stage">
        {/* Left Floating Filter & Layer Panel */}
        <div className="map-overlay-layers">
          <div className="overlay-heading">District Filter</div>
          <button
            className={`layer-btn ${filter === "all" ? "active" : ""}`}
            onClick={() => onFilterChange("all")}
          >
            <span className="layer-dot" style={{ background: "#f43f5e" }} />
            Show All ({districts.length})
          </button>
          <button
            className={`layer-btn ${filter === "events" ? "active" : ""}`}
            onClick={() => onFilterChange("events")}
          >
            <span className="layer-dot" style={{ background: "#ef4444" }} />
            Active Events ({districts.filter((d) => d.activeEvent).length})
          </button>
          <button
            className={`layer-btn ${filter === "power_off" ? "active" : ""}`}
            onClick={() => onFilterChange("power_off")}
          >
            <span className="layer-dot" style={{ background: "#94a3b8" }} />
            Power Out ({districts.filter((d) => !d.powerOn).length})
          </button>

          <div className="overlay-heading">Map Heat Layer</div>
          <button
            className={`layer-btn ${metricLayer === "traffic" ? "active" : ""}`}
            onClick={() => onMetricLayerChange("traffic")}
          >
            <span className="layer-dot" style={{ background: "#eab308" }} />
            Traffic Flow
          </button>
          <button
            className={`layer-btn ${metricLayer === "pollution" ? "active" : ""}`}
            onClick={() => onMetricLayerChange("pollution")}
          >
            <span className="layer-dot" style={{ background: "#f97316" }} />
            Pollution Plumes
          </button>
          <button
            className={`layer-btn ${metricLayer === "power" ? "active" : ""}`}
            onClick={() => onMetricLayerChange("power")}
          >
            <span className="layer-dot" style={{ background: "#f43f5e" }} />
            Power Grid
          </button>

          <div className="map-legend">
            {metricLayer === "power" ? (
              <>
                <div className="legend-item">
                  <span className="legend-line" style={{ background: "#f43f5e" }} />
                  <span>Energized line</span>
                </div>
                <div className="legend-item">
                  <span className="legend-line" style={{ background: "#475569" }} />
                  <span>Grid cut / offline</span>
                </div>
              </>
            ) : (
              <>
                <div className="legend-item">
                  <span className="legend-line" style={{ background: "#22c55e" }} />
                  <span>Fast / low load</span>
                </div>
                <div className="legend-item">
                  <span className="legend-line" style={{ background: "#eab308" }} />
                  <span>Moderate flow</span>
                </div>
                <div className="legend-item">
                  <span className="legend-line" style={{ background: "#ef4444" }} />
                  <span>Slow / stalled jam</span>
                </div>
              </>
            )}
            <div className="legend-item">
              <span className="legend-zone" />
              <span>Blackout zone</span>
            </div>
          </div>
        </div>

        {/* Stylized Dark City SVG Map */}
        <svg
          viewBox="0 0 800 420"
          className="city-svg"
          role="img"
          aria-label="Living City Operations Map"
        >
          <defs>
            <pattern
              id="cityGrid"
              width="36"
              height="36"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 36 0 L 0 0 0 36"
                fill="none"
                stroke="#1c2430"
                strokeWidth="1"
              />
            </pattern>

            <radialGradient id="mapGlow" cx="62%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#26151f" />
              <stop offset="100%" stopColor="#0e131a" />
            </radialGradient>

            <radialGradient id="blackoutGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#020305" stopOpacity="0.92" />
              <stop offset="68%" stopColor="#05070b" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#05070b" stopOpacity="0" />
            </radialGradient>

            <pattern
              id="blackoutHatch"
              width="10"
              height="10"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="10"
                stroke="#ef4444"
                strokeOpacity="0.14"
                strokeWidth="1.5"
              />
            </pattern>
          </defs>

          {/* Base terrain + grid */}
          <rect width="800" height="420" fill="url(#mapGlow)" />
          <rect width="800" height="420" fill="url(#cityGrid)" />

          {/* Green belt / park region */}
          <path
            d="M 270 265 Q 360 245 450 285 Q 485 345 430 390 Q 320 400 265 340 Z"
            fill="rgba(34, 197, 94, 0.08)"
            stroke="rgba(34, 197, 94, 0.2)"
            strokeWidth="1.5"
          />

          {/* Winding river */}
          <path
            d="M 210 0 C 260 110, 450 130, 505 245 C 540 315, 515 380, 545 420"
            fill="none"
            stroke="#16324f"
            strokeWidth="22"
            strokeLinecap="round"
          />
          <path
            d="M 210 0 C 260 110, 450 130, 505 245 C 540 315, 515 380, 545 420"
            fill="none"
            stroke="#1e4976"
            strokeWidth="2"
            strokeDasharray="6 8"
          />

          {/* Secondary ambient city roads */}
          <g stroke="#222d3b" strokeWidth="2" opacity="0.55">
            <line x1="250" y1="60" x2="770" y2="145" />
            <line x1="240" y1="220" x2="780" y2="235" />
          </g>

          {/* Dark Blackout Zones (fade smoothly when power is toggled) */}
          {districts.map((d) => {
            const pos = DISTRICT_COORDS[d.id];
            if (!pos) return null;
            const hasOutage = d.activeEvent?.type === "POWER_OUTAGE";
            return (
              <g
                key={`blackout-${d.id}`}
                className="blackout-zone"
                opacity={d.powerOn ? 0 : 1}
                style={{ pointerEvents: "none" }}
              >
                <ellipse
                  cx={pos.x}
                  cy={pos.y}
                  rx={pos.rx}
                  ry={pos.ry}
                  fill="url(#blackoutGrad)"
                />
                <ellipse
                  cx={pos.x}
                  cy={pos.y}
                  rx={pos.rx * 0.72}
                  ry={pos.ry * 0.72}
                  fill="url(#blackoutHatch)"
                  stroke={hasOutage ? "#ef4444" : "#475569"}
                  strokeOpacity={hasOutage ? 0.65 : 0.45}
                  strokeWidth="1.5"
                  strokeDasharray="6 5"
                  className={hasOutage ? "outage-ring" : ""}
                />
              </g>
            );
          })}

          {/* Expanding Pollution Plumes on Pollution Layer (or high pollution) */}
          {districts.map((d) => {
            const pos = DISTRICT_COORDS[d.id];
            if (!pos || !d.powerOn) return null;
            const showPlume = metricLayer === "pollution" || d.pollution >= 70;
            if (!showPlume) return null;
            const plumeColor = getLevelColor(d.pollution);
            const dur = d.pollution >= 70 ? "2.4s" : "3.8s";

            return (
              <circle
                key={`plume-${d.id}`}
                cx={pos.x}
                cy={pos.y}
                r={metricLayer === "pollution" ? 42 : 30}
                fill={plumeColor}
                fillOpacity={metricLayer === "pollution" ? 0.16 : 0.1}
                className="pollution-plume"
                style={{ animationDuration: dur, pointerEvents: "none" }}
              />
            );
          })}

          {/* Animated Corridors Between Districts */}
          {CORRIDORS.map((corridor) => {
            const d1 = byId[corridor.from];
            const d2 = byId[corridor.to];
            const p1 = DISTRICT_COORDS[corridor.from];
            const p2 = DISTRICT_COORDS[corridor.to];
            if (!d1 || !d2 || !p1 || !p2) return null;

            const avgTraffic = Math.round((d1.traffic + d2.traffic) / 2);
            const avgPower = Math.round((d1.power + d2.power) / 2);
            const avgPollution = Math.round((d1.pollution + d2.pollution) / 2);

            const hasTrafficJam =
              d1.activeEvent?.type === "TRAFFIC_JAM" ||
              d2.activeEvent?.type === "TRAFFIC_JAM";
            const hasOutage =
              d1.activeEvent?.type === "POWER_OUTAGE" ||
              d2.activeEvent?.type === "POWER_OUTAGE";
            const bothPowered = d1.powerOn && d2.powerOn;

            const isPowerLayer = metricLayer === "power";
            const isPollutionLayer = metricLayer === "pollution";

            let flowColor = getLevelColor(avgTraffic);
            let duration = getTrafficSpeed(avgTraffic);
            let isPaused = hasTrafficJam;
            let isCut = false;
            let dashPattern = "6 14";

            if (isPowerLayer) {
              dashPattern = "8 12";
              isPaused = false;
              if (!bothPowered) {
                isCut = true;
                flowColor = hasOutage ? "#ef4444" : "#475569";
              } else {
                flowColor = avgPower >= 75 ? "#f97316" : "#f43f5e";
                duration = getPowerSpeed(avgPower);
              }
            } else if (isPollutionLayer) {
              flowColor = getLevelColor(avgPollution);
              duration = "2.8s";
              isPaused = !bothPowered;
            } else if (hasTrafficJam) {
              flowColor = "#ef4444";
            }

            const fwd = offsetLine(p1.x, p1.y, p2.x, p2.y, 2.8);
            const rev = offsetLine(p1.x, p1.y, p2.x, p2.y, -2.8);
            const midX = (p1.x + p2.x) / 2;
            const midY = (p1.y + p2.y) / 2;

            return (
              <g key={corridor.id} style={{ pointerEvents: "none" }}>
                {/* Road casing */}
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#1f2835"
                  strokeWidth={isPowerLayer ? 5 : 8}
                  strokeLinecap="round"
                />

                {/* Soft glow track for jammed or energized corridors */}
                {!isCut && (hasTrafficJam || isPowerLayer) && (
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={flowColor}
                    strokeOpacity={hasTrafficJam ? 0.35 : 0.16}
                    strokeWidth={hasTrafficJam ? 10 : 7}
                  />
                )}

                {isCut ? (
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={flowColor}
                    strokeWidth="2"
                    strokeDasharray="4 6"
                    opacity="0.65"
                  />
                ) : (
                  <>
                    {/* Forward moving pulses */}
                    <line
                      x1={fwd.x1}
                      y1={fwd.y1}
                      x2={fwd.x2}
                      y2={fwd.y2}
                      stroke={flowColor}
                      strokeWidth={isPowerLayer ? 2.6 : 2.2}
                      strokeLinecap="round"
                      strokeDasharray={dashPattern}
                      className="flow-lane-fwd"
                      style={{
                        animationDuration: duration,
                        animationPlayState: isPaused ? "paused" : "running",
                      }}
                    />

                    {/* Reverse moving pulses (dual-lane traffic feel) */}
                    <line
                      x1={rev.x1}
                      y1={rev.y1}
                      x2={rev.x2}
                      y2={rev.y2}
                      stroke={flowColor}
                      strokeWidth={isPowerLayer ? 2.0 : 1.8}
                      strokeLinecap="round"
                      strokeDasharray={isPowerLayer ? "8 12" : "4 16"}
                      opacity={isPowerLayer ? 0.55 : 0.72}
                      className="flow-lane-rev"
                      style={{
                        animationDuration: duration,
                        animationPlayState: isPaused ? "paused" : "running",
                      }}
                    />
                  </>
                )}

                {/* Midpoint alert pills */}
                {!isPowerLayer && hasTrafficJam && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x="-18"
                      y="-8"
                      width="36"
                      height="16"
                      rx="5"
                      fill="#7f1d1d"
                      stroke="#ef4444"
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      fill="#fecaca"
                      fontSize="8.5"
                      fontWeight="700"
                    >
                      JAM
                    </text>
                  </g>
                )}

                {isPowerLayer && isCut && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x="-22"
                      y="-8"
                      width="44"
                      height="16"
                      rx="5"
                      fill={hasOutage ? "#7f1d1d" : "#1e293b"}
                      stroke={hasOutage ? "#ef4444" : "#475569"}
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      fill={hasOutage ? "#fecaca" : "#94a3b8"}
                      fontSize="8"
                      fontWeight="700"
                    >
                      NO PWR
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Subtle district sector labels (positioned clear of corridors) */}
          <g
            fill="#475569"
            fontSize="10.5"
            fontWeight="600"
            letterSpacing="1.2"
            style={{ pointerEvents: "none" }}
          >
            <text x="375" y="48" textAnchor="middle">
              RESIDENTIAL ZONE
            </text>
            <text x="565" y="120" textAnchor="middle">
              COMMERCIAL CORE
            </text>
            <text x="395" y="388" textAnchor="middle">
              GREEN BELT
            </text>
            <text x="675" y="388" textAnchor="middle">
              INDUSTRIAL SECTOR
            </text>
          </g>

          {/* Interactive District Pins */}
          {districts.map((d) => {
            const pos = DISTRICT_COORDS[d.id] || { x: 500, y: 200 };
            const metricVal = d[metricLayer];
            const color = !d.powerOn ? "#64748b" : getLevelColor(metricVal);
            const hasEvent = d.activeEvent !== null;
            const hasOutage = d.activeEvent?.type === "POWER_OUTAGE";
            const isSelected = selectedId === d.id;

            const dimmedByFilter =
              (filter === "events" && !hasEvent) ||
              (filter === "power_off" && d.powerOn);

            return (
              <g
                key={d.id}
                className="map-node"
                opacity={dimmedByFilter ? 0.25 : 1}
                onClick={() => onSelect(isSelected ? null : d.id)}
              >
                {/* Pulsing radar ring for active events */}
                {hasEvent && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="24"
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="2.5"
                    className="radar-ring"
                  />
                )}

                {/* Soft ambient glow */}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isSelected ? 34 : 26}
                  fill={hasEvent ? "#ef4444" : color}
                  opacity={d.powerOn ? 0.18 : 0.05}
                />

                {/* Blackout / Outage pill above node */}
                {!d.powerOn && (
                  <g transform={`translate(${pos.x}, ${pos.y - 31})`}>
                    <rect
                      x="-32"
                      y="-8"
                      width="64"
                      height="15"
                      rx="5"
                      fill={hasOutage ? "#7f1d1d" : "#111827"}
                      stroke={hasOutage ? "#ef4444" : "#475569"}
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="2.5"
                      textAnchor="middle"
                      fill={hasOutage ? "#fecaca" : "#94a3b8"}
                      fontSize="8"
                      fontWeight="700"
                      letterSpacing="0.5"
                    >
                      {hasOutage ? "OUTAGE" : "BLACKOUT"}
                    </text>
                  </g>
                )}

                {/* Outer ring */}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r="18"
                  fill="#0f141c"
                  stroke={isSelected ? "#f43f5e" : hasEvent ? "#ef4444" : color}
                  strokeWidth={isSelected ? 3 : 2.2}
                  strokeDasharray={d.powerOn ? "none" : "4 3"}
                />

                {/* Metric value inside pin */}
                <text
                  x={pos.x}
                  y={pos.y + 4}
                  textAnchor="middle"
                  fill={d.powerOn ? "#f8fafc" : "#94a3b8"}
                  fontSize="11"
                  fontWeight="700"
                >
                  {d.powerOn ? metricVal : "OFF"}
                </text>

                {/* Alert indicator dot */}
                {hasEvent && (
                  <circle
                    cx={pos.x + 14}
                    cy={pos.y - 14}
                    r="6"
                    fill="#ef4444"
                    stroke="#0b0d10"
                    strokeWidth="2"
                  />
                )}

                {/* District name tag */}
                <g transform={`translate(${pos.x}, ${pos.y + 33})`}>
                  <rect
                    x="-46"
                    y="-11"
                    width="92"
                    height="20"
                    rx="6"
                    fill="rgba(15, 20, 28, 0.92)"
                    stroke={isSelected ? "#f43f5e" : "#2b3340"}
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#e2e8f0"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {d.name}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>

        {/* Click-to-Inspect Floating Detail Panel */}
        {selected && (
          <div className="map-inspector">
            <div className="inspector-top">
              <div>
                <strong style={{ fontSize: "0.95rem" }}>{selected.name}</strong>
                <div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>
                  {DISTRICT_COORDS[selected.id]?.zone || "City Sector"} •{" "}
                  {selected.powerOn ? "Power On" : "Power Off"}
                </div>
              </div>
              <button
                className="inspector-close"
                onClick={() => onSelect(null)}
                aria-label="Close inspector"
              >
                ×
              </button>
            </div>

            {selected.activeEvent && (
              <div className="district-alert">
                <span>⚠ {formatEventType(selected.activeEvent.type)}</span>
                <span className="district-alert-timer">
                  {formatDuration(selected.activeEvent.startedAt, now)}
                </span>
              </div>
            )}

            <div
              style={{
                fontSize: "0.78rem",
                color: "#cbd5e1",
                display: "grid",
                gap: "4px",
              }}
            >
              <div>
                Traffic:{" "}
                <strong style={{ color: getLevelColor(selected.traffic) }}>
                  {selected.traffic}
                </strong>
              </div>
              <div>
                Power:{" "}
                <strong style={{ color: getLevelColor(selected.power) }}>
                  {selected.power}
                </strong>
              </div>
              <div>
                Pollution:{" "}
                <strong style={{ color: getLevelColor(selected.pollution) }}>
                  {selected.pollution}
                </strong>
              </div>
            </div>

            <div className="actions-row">
              <button
                className="action-btn"
                disabled={busyDistrict === selected.id}
                onClick={() => onAction(selected.id, "add_bus")}
              >
                Add Bus
              </button>
              <button
                className="action-btn"
                disabled={busyDistrict === selected.id}
                onClick={() => onAction(selected.id, "plant_trees")}
              >
                Trees
              </button>
              <button
                className="action-btn"
                disabled={busyDistrict === selected.id}
                onClick={() => onAction(selected.id, "toggle_power")}
              >
                {selected.powerOn ? "Power Off" : "Power On"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}