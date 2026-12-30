// Each input record is keyed by the Metricool field IDs in its response header.
export const fields = {
  IGPO: "01 03 04 05 06 07 08 13 14 15 27 28 29",
  IGRE: "01 03 04 05 06 07 10 11 12 21 23 24 25 26 27 28 30",
  IGST: "01 03 04 05 06 07 09 10 11",
  TKPO: "01 03 04 05 06 07 08 09 10 11 13 14 15 16 17 18 19 20 21 22 23",
  IGEV: "01 05 06 37 43 44",
  TKEV: "01 02 07 09 11 12 16 17 08 13 14 15",
};
const day = (x) => x.replace(/^(....)(..)(..)$/, "$1-$2-$3");
const num = (x) => (x == null || x === "" || !Number.isFinite(+x) ? null : +x);
export function normalize(k, row, observedDay) {
  const tik = k.startsWith("TK"),
    get = (n) => row[k + String(n).padStart(2, "0")],
    n = (i) => num(get(i));
  if (k.endsWith("EV")) {
    const followers = n(tik ? 7 : 1),
      views = n(tik ? 12 : 5),
      reach = n(tik ? 11 : 6);
    // Combined evolution responses sometimes add an all-zero boundary row.
    if (
      followers === 0 &&
      views === 0 &&
      reach === 0 &&
      !n(tik ? 1 : 37) &&
      !n(tik ? 16 : 43) &&
      !n(tik ? 17 : 44)
    )
      return null;
    // TKEV11 sometimes reports fractional reach on multi-post days.
    // Keep the original number without rounding or feeding it into bigint.
    const fractionalReach = reach != null && !Number.isInteger(reach);
    return {
      kind: "account",
      entity: "9167084",
      day: day(row.evdate),
      followers: followers || null,
      likes: tik ? n(13) : null,
      comments: tik ? n(14) : null,
      shares: tik ? n(15) : null,
      views,
      reach: fractionalReach || (tik && !reach) ? null : reach,
      visits: tik ? n(9) : null,
      gained: n(tik ? 16 : 43),
      lost: n(tik ? 17 : 44),
      social: {
        connector: k,
        fields: fields[k],
        ...(fractionalReach ? { reportedReach: reach } : {}),
        otherViews: tik ? n(2) : null,
        netRaw: tik ? n(8) : null,
        accountLikes: tik ? n(13) : null,
        accountComments: tik ? n(14) : null,
        accountShares: tik ? n(15) : null,
        publishedCount: n(tik ? 1 : 37),
      },
    };
  }
  const reel = k === "IGRE",
    story = k === "IGST",
    feed = k === "IGPO";
  const published = day(get(1)),
    url = get(tik ? 3 : 6)?.split("?")[0];
  const entity = tik ? url?.split("/").filter(Boolean).at(-1) : get(4);
  const format = tik
    ? get(22) === "PHOTO"
      ? "Slideshow"
      : get(22) === "VIDEO"
        ? "Video"
        : get(22)
    : reel
      ? "Reel"
      : story
        ? "Story"
        : get(7)?.includes("CAROUSEL")
          ? "Carousel"
          : get(7) === "FEED_IMAGE"
            ? "Photo"
            : get(7);
  const views = story ? null : n(tik ? 7 : reel ? 23 : 28),
    reach = n(tik ? 11 : reel ? 11 : story ? 10 : 14);
  const traffic = [16, 17, 18, 19, 20, 21].map(n);
  const valid =
    tik &&
    traffic.every((x) => x == null || (x >= 0 && x <= 1)) &&
    traffic.reduce((a, b) => a + (b || 0), 0) <= 1.01;
  return {
    kind: "post",
    entity,
    day: observedDay,
    published,
    url,
    format,
    title: get(tik ? 5 : 3)?.slice(0, 240),
    views,
    reach: reach === 0 && views > 0 ? null : reach,
    likes: story ? null : n(tik ? 8 : reel ? 10 : 13),
    comments: story ? null : n(tik ? 9 : reel ? 7 : 8),
    shares: story ? null : n(tik ? 10 : reel ? 21 : 27),
    saves:
      story || (tik && published < "2026-11-19")
        ? null
        : n(tik ? 23 : reel ? 12 : 15),
    follows: feed ? n(29) : null,
    social: {
      connector: k,
      fields: fields[k],
      rawSaves: tik ? n(23) : null,
      caption: get(tik ? 5 : 3),
      rawReach: reach,
      duration: tik ? n(6) : reel ? n(26) : null,
      retentionRaw: reel ? n(27) : null,
      viewRateRaw: reel ? n(28) : null,
      skipRateRaw: reel ? n(30) : null,
      watchTotal: tik ? n(14) : reel ? n(25) : null,
      watch: tik ? n(15) : reel ? n(24) : null,
      completionRaw: tik ? n(13) : null,
      completion: null,
      forYou: valid ? n(16) : null,
      search: valid ? n(21) : null,
      impressions: story ? n(9) : null,
      replies: story ? n(11) : null,
    },
  };
}
