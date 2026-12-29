import React, { useState } from "react";
import { ChevronLeft, ChevronRight, CloudSun } from "lucide-react";
import { first, fmt, shift, noon, dateKey } from "./model";
function Weather() {
  const [report, set] = useState("Weather");
  function locate() {
    if (!navigator.geolocation) return set("Location unavailable");
    set("Checking…");
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const params = new URLSearchParams({
            latitude: coords.latitude.toFixed(1),
            longitude: coords.longitude.toFixed(1),
            current: "temperature_2m,weather_code",
            temperature_unit: "fahrenheit",
          });
          const r = await fetch(
            "https://api.open-meteo.com/v1/forecast?" + params,
            { credentials: "omit", referrerPolicy: "no-referrer" },
          );
          const {
            current: { temperature_2m: t, weather_code: c },
          } = await r.json();
          set(
            Math.round(t) +
              "°F · " +
              (c === 0
                ? "Clear"
                : c < 4
                  ? "Cloudy"
                  : c < 50
                    ? "Fog"
                    : c < 70
                      ? "Rain"
                      : c < 80
                        ? "Snow"
                        : c < 85
                          ? "Showers"
                          : c < 90
                            ? "Snow"
                            : "Storms"),
          );
        } catch {
          set("Weather unavailable");
        }
      },
      () => set("Location unavailable"),
      { timeout: 8000, maximumAge: 600000 },
    );
  }
  return (
    <span>
      <button
        onClick={locate}
        title="Show local weather using approximate location"
      >
        <CloudSun size={17} /> {report}
      </button>
      {report.includes("°") && (
        <a href="https://open-meteo.com" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>
      )}
    </span>
  );
}
export default function Calendar({ day, today, monday, pick, live }) {
  const [compact, toggle] = useState(false);
  const month = day.slice(0, 7) + "-01";
  const start = first(compact ? day : month, monday);
  function next(n) {
    const d = noon(month);
    d.setMonth(d.getMonth() + n);
    return dateKey(d);
  }
  const count = compact
    ? 7
    : Math.ceil(Math.round((noon(next(1)) - noon(start)) / 86400000) / 7) * 7;
  const marked = new Set(
    live.filter((t) => !t.done).flatMap((t) => [t.plan, t.due]),
  );
  return (
    <div className="almanac">
      <div className="calendarTools">
        <button
          aria-label="Previous period"
          onClick={() => pick(compact ? shift(day, -7) : next(-1))}
        >
          <ChevronLeft size={18} />
        </button>
        <strong>{fmt(day, { month: "long", year: "numeric" })}</strong>
        <button
          aria-label="Next period"
          onClick={() => pick(compact ? shift(day, 7) : next(1))}
        >
          <ChevronRight size={18} />
        </button>
        <button aria-label="Jump to today" onClick={() => pick(today)}>
          Today
        </button>
        <button onClick={() => toggle(!compact)}>
          {compact ? "Month" : "Week"}
        </button>
        <Weather />
      </div>
      <div className="days">
        {Array.from({ length: 7 }, (_, i) => (
          <small key={i}>{fmt(shift(start, i), { weekday: "short" })}</small>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const d = shift(start, i);
          return (
            <button
              key={d}
              aria-label={fmt(d)}
              aria-current={d === today ? "date" : undefined}
              aria-pressed={d === day}
              className={d.slice(0, 7) !== month.slice(0, 7) ? "adjacent" : ""}
              data-date={d}
              onClick={() => pick(d)}
            >
              <span>{Number(d.slice(-2))}</span>
              {marked.has(d) && <i />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
