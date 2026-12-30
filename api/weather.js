// Only forward an explicit city search or coordinates rounded to about 10 km.
export default async function weather(req, res) {
  res.setHeader("Cache-Control", "private, max-age=600");
  if (req.method !== "GET") return res.status(405).end();
  const { city, lat, lon } = req.query;
  const search =
    typeof city === "string" && city.trim().length >= 2 && city.length <= 70;
  if (
    !search &&
    (!/^-?\d{1,2}(\.\d)?$/.test(lat) ||
      !/^-?\d{1,3}(\.\d)?$/.test(lon) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180)
  )
    return res.status(400).end();
  const endpoint = search
    ? "https://geocoding-api.open-meteo.com/v1/search?"
    : "https://api.open-meteo.com/v1/forecast?";
  const params = search
    ? { name: city.trim(), count: 5, language: "en" }
    : {
        latitude: lat,
        longitude: lon,
        current: "temperature_2m,weather_code",
        temperature_unit: "fahrenheit",
      };
  try {
    const r = await fetch(endpoint + new URLSearchParams(params), {
      signal: AbortSignal.timeout(6500),
    });
    if (!r.ok) throw Error();
    const data = await r.json();
    if (search)
      return res.json({
        places: (data.results || []).map((x) => ({
          label: [x.name, x.admin1, x.country_code].filter(Boolean).join(", "),
          lat: x.latitude.toFixed(1),
          lon: x.longitude.toFixed(1),
        })),
      });
    const { temperature_2m: temp, weather_code: code } = data.current;
    if (!Number.isFinite(temp) || !Number.isFinite(code)) throw Error();
    return res.json({ temp, code });
  } catch {
    return res.status(502).end();
  }
}
