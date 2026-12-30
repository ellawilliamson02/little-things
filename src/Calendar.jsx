import { Sheet } from "./Editors";
import React, { useState } from "react";
import { ChevronLeft, ChevronRight, CloudSun } from "lucide-react";
import { first, fmt, shift, noon, dateKey } from "./model";
function Weather() {
  const [open, show] = useState(false),
    [busy, wait] = useState(false),
    [places, results] = useState([]),
    [error, warn] = useState(""),
    [report, set] = useState("");
  const [place, choose] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("lt.weather.city"));
    } catch {
      return null;
    }
  });
  async function lookup(params) {
    const r = await fetch("/api/weather?" + new URLSearchParams(params), {
      signal: AbortSignal.timeout(9000),
    });
    if (!r.ok) throw Error();
    return r.json();
  }
  async function forecast(p, remember = false) {
    wait(true);
    warn("");
    try {
      const { temp, code: c } = await lookup({ lat: p.lat, lon: p.lon });
      const sky =
        c === 0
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
                      : "Storms";
      set(Math.round(temp) + "°F · " + sky);
      choose(p);
      if (remember)
        try {
          localStorage.setItem("lt.weather.city", JSON.stringify(p));
        } catch {}
      show(false);
    } catch {
      warn("Weather is unavailable. Retry or choose a city.");
    } finally {
      wait(false);
    }
  }
  React.useEffect(() => {
    if (place) forecast(place);
  }, []);
  async function search(e) {
    e.preventDefault();
    const city = new FormData(e.currentTarget).get("city").trim();
    if (city.length < 2) return warn("Type a city name.");
    wait(true);
    warn("");
    results([]);
    try {
      const { places } = await lookup({ city });
      results(places);
      if (!places.length) warn("No matches. Try a nearby city.");
    } catch {
      warn("City search is unavailable. Try again.");
    } finally {
      wait(false);
    }
  }
  function locate() {
    const fail = () => {
      wait(false);
      warn("Location unavailable. Search by city instead.");
    };
    if (!navigator.geolocation) return fail();
    wait(true);
    warn("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        forecast(
          {
            lat: coords.latitude.toFixed(1),
            lon: coords.longitude.toFixed(1),
            label: "Nearby",
          },
          true,
        ),
      fail,
      { timeout: 7000, maximumAge: 600000 },
    );
  }
  return (
    <span>
      <button disabled={busy} onClick={() => show(true)}>
        <CloudSun size={17} /> {busy ? "Checking…" : report || "Weather"}
      </button>
      {open && (
        <Sheet title="Local weather" close={() => show(false)}>
          {place && (
            <p>
              {place.label} · {report || "No current reading"}{" "}
              <button disabled={busy} onClick={() => forecast(place)}>
                Refresh
              </button>
            </p>
          )}
          <form onSubmit={search}>
            <label>
              City
              <input
                name="city"
                autoFocus
                maxLength={70}
                placeholder="Search by city"
              />
            </label>
            <button className="primary" disabled={busy}>
              Search cities
            </button>
          </form>
          {places.map((p) => (
            <button
              key={p.label + p.lat}
              className="place"
              onClick={() => forecast(p, true)}
              disabled={busy}
            >
              {p.label}
            </button>
          ))}
          <button disabled={busy} onClick={locate}>
            Use my approximate location
          </button>
          {error && <p role="alert">{error}</p>}
          <p>
            City or approximate location is saved on this device. Weather by{" "}
            <a href="https://open-meteo.com/" rel="noreferrer" target="_blank">
              Open-Meteo
            </a>
            .
          </p>
          {place && (
            <button
              onClick={() => {
                localStorage.removeItem("lt.weather.city");
                choose(null);
                set("");
                show(false);
              }}
            >
              Forget location
            </button>
          )}
        </Sheet>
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
