import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { fields } from "./metricool.mjs";
import { shift, today, zone } from "../src/social.js";
export const resource = "https://ai.metricool.com/mcp";
const brandId = "9167084";
function localTime(day, end) {
  const offset = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    timeZoneName: "longOffset",
  })
    .formatToParts(new Date(day + (end ? "T23:00Z" : "T08:00Z")))
    .find((x) => x.type === "timeZoneName")
    .value.slice(3);
  return day + (end ? "T23:59:59" : "T00:00:00") + offset;
}
export async function importMetrics(call, tools) {
  const brand = (await call("getBrandSettings", {})).data.find(
    (b) => String(b.id) === brandId,
  );
  if (
    brand?.timezone !== zone ||
    !["instagramData", "tiktokData"].every(
      (k) => brand.networksData[k] === "fromellamargaret",
    )
  )
    throw Error("Wrong brand");
  const periodEnd = today(),
    periodStart = shift(periodEnd, -59);
  const from = localTime(periodStart, false),
    to = localTime(periodEnd, true);
  const updated = [];
  for (const [network, keys] of [
    ["instagram", ["IGEV", "IGPO", "IGRE", "IGST"]],
    ["tiktok", ["TKEV", "TKPO"]],
  ]) {
    try {
      const connectors = {};
      for (const k of keys) {
        const metrics = fields[k].split(" ").map((s) => k + s);
        const packet = await call("getAnalyticsDataByMetrics", {
          brandId,
          from,
          to,
          metrics,
        });
        if (
          !Array.isArray(packet.rows) ||
          packet.rows.some((row) =>
            row.some(
              (v) =>
                typeof v === "string" &&
                /https?:\/\/\S+\?(?:[^\s]*&)?(?:signature|token|x-amz-signature)=/i.test(
                  v,
                ),
            ),
          )
        )
          throw Error("Unsafe or incomplete data");
        connectors[k] = {
          ...packet,
          periodStart,
          periodEnd,
          definition:
            "Metricool " + k + " · Pacific local dates · " + metrics.join(", "),
        };
      }
      const stamp = new Date().toISOString();
      await tools.record_social({ brand: brandId, stamp, network, connectors });
      const { status } = await tools.read_social({ since: periodEnd });
      if (
        status.some(
          (x) =>
            x.source === network &&
            Date.parse(x.succeeded) >= Date.parse(stamp),
        )
      )
        updated.push(network);
    } catch (error) {
      // Never log the response, account data or credentials.
      console.warn(
        "Social import failed",
        network,
        /^[A-Z0-9]{5}$/.test(error.code)
          ? error.code
          : "provider or packet error",
      );
    }
  }
  return { updated };
}
export async function refreshMetrics(access, tools) {
  const client = new Client({ name: "Little Things", version: "1.0.0" });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(resource), {
        requestInit: {
          headers: { Authorization: "Bearer " + access },
          redirect: "error",
        },
      }),
    );
    const { tools: catalog } = await client.listTools();
    return await importMetrics(async (name, args) => {
      const tool = catalog.find(
        (t) => t.name.toLowerCase().replaceAll("_", "") === name.toLowerCase(),
      );
      if (!tool) throw Error("Tool unavailable");
      const r = await client.callTool({ name: tool.name, arguments: args });
      if (r.isError) throw Error("Metricool unavailable");
      return r.structuredContent?.headers || r.structuredContent?.data
        ? r.structuredContent
        : JSON.parse(r.content[0].text);
    }, tools);
  } finally {
    await client.close();
  }
}
