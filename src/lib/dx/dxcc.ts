/**
 * Callsign → DXCC entity resolver.
 *
 * Entity list: docs/DXCC_340_Master_List.xlsx (ARRL DXCC, 340 current entities),
 * exported to src/data/dxcc-entities.json. Prefixes are read straight from the
 * spreadsheet's ARRL notation ("K,W,N,AA-AK#", "UA-UI1-7,RA-RZ", "FT/G,TO(17)",
 * "3B6,7", "4U_ITU"…). Footnote marks (#, ^, (n)) are ignored.
 *
 * A callsign prefix cannot always tell entities apart (VK9 is five islands, CE0
 * is three). PREFIX_OVERRIDES adds the widely used sub-prefixes; anything still
 * shared is returned with `alternatives` so the UI can say "possibly …".
 *
 * No "@/" imports: this file is also run directly by the node tests.
 */
import entitiesJson from "@/data/dxcc-entities.json";

export type DxccEntity = {
  code: string; // ARRL DXCC entity code, 3 digits
  name: string;
  prefix: string; // as written in the master list
  capital: string | null;
  itu: string;
  cq: string;
  continent: string; // AF AN AS EU NA OC SA (some "EU,AS")
  /**
   * Reference point for the entity from AD1C cty.dat (VER20250115) — usually
   * near its centre, not necessarily the capital. Good for approximate beam
   * headings when a station's own grid is unknown.
   */
  grid: string;
  lat: number;
  lon: number;
};

export const DXCC_ENTITIES = entitiesJson as DxccEntity[];
const byCode = new Map(DXCC_ENTITIES.map((e) => [e.code, e]));

export function dxccByCode(code: string) {
  return byCode.get(code) ?? null;
}

/**
 * Corrections and sub-prefixes (by DXCC code), following the ARRL DXCC list
 * and common DX-cluster practice. `replace: true` drops the spreadsheet's own
 * prefix for that entity (used where the sheet's value looks mistranscribed).
 */
export const PREFIX_OVERRIDES: Record<string, { add: string[]; replace?: boolean; note: string }> = {
  "035": { add: ["VK9X"], replace: true, note: "Christmas I. — VK9X" },
  "038": { add: ["VK9C"], replace: true, note: "Cocos (Keeling) Is. — VK9C" },
  "189": { add: ["VK9N"], replace: true, note: "Norfolk I. — VK9N" },
  "147": { add: ["VK9L"], replace: true, note: "Lord Howe I. — ARRL VK9 (sheet: VK); VK9L" },
  "303": { add: ["VK9W"], replace: true, note: "Willis I. — VK9W" },
  "171": { add: ["VK9M"], replace: true, note: "Mellish Reef — VK9M" },
  "111": { add: ["VK0"], replace: true, note: "Heard I. — ARRL VK0 (sheet: VK)" },
  "153": { add: ["VK0"], replace: true, note: "Macquarie I. — ARRL VK0 (sheet: VK7)" },
  "047": { add: ["CE0Y"], replace: true, note: "Easter I. — CE0Y" },
  "125": { add: ["CE0Z"], replace: true, note: "Juan Fernandez Is. — CE0Z" },
  "217": { add: ["CE0X"], replace: true, note: "San Felix & San Ambrosio — CE0X" },
  "515": { add: ["KH8S"], replace: true, note: "Swains I. — KH8/S" },
  "235": { add: ["VP8"], replace: true, note: "South Georgia I. — ARRL VP8 (sheet: VP0)" },
  "238": { add: ["VP8"], replace: true, note: "South Orkney Is. — ARRL VP8 (sheet: VP0)" },
  "240": { add: ["VP8"], replace: true, note: "South Sandwich Is. — ARRL VP8 (sheet: VP0)" },
  "241": { add: ["VP8"], replace: true, note: "South Shetland Is. — ARRL VP8 (sheet: VP0)" },
};

/**
 * Standard ITU/ARRL prefix allocations that the master list abbreviates
 * (e.g. it gives England only "G", but M0ABC and 2E0ABC are English calls too).
 * Same notation as the sheet. These outrank range-expanded sheet prefixes.
 */
export const SUPPLEMENTARY_PREFIXES: Record<string, string> = {
  "223": "M,2E", // England (sheet: United Kingdom of Great Britain)
  "279": "MM,MS,2M", // Scotland
  "294": "MW,MC,2W", // Wales
  "265": "MI,MN,2I", // Northern Ireland
  "114": "MD,MT,2D", // Isle of Man
  "122": "MJ,MH,2J", // Jersey
  "106": "MU,MP,2U", // Guernsey
  "054": "R1,R3-R7", // European Russia, single-letter R prefixes
  "015": "R8,R9,R0", // Asiatic Russia
  "126": "R2,RA2-RZ2,UA2-UI2", // Kaliningrad: all Russian call-area 2
  "339": "8J-8N", // Japan
  "324": "AT-AW,8T-8Y", // India
  "001": "CF-CK,CY,CZ,VX,XJ-XO", // Canada
  "050": "4A-4C,6D-6J", // Mexico
  "390": "YM", // Türkiye
  "269": "3Z,HF", // Poland
  "281": "AM-AO", // Spain
  "378": "7Z,8Z", // Saudi Arabia
  "478": "6A,6B", // Egypt
  "100": "AY,AZ,L2-L9", // Argentina
  "112": "XQ,XR,3G", // Chile
  "327": "7A-7I,8A-8I,PK-PO", // Indonesia
  "137": "DS,DT,D7-D9", // Korea (Republic of)
  "330": "9B-9D", // Iran
  "287": "HE", // Switzerland
  "221": "5P,5Q", // Denmark
  "450": "5O", // Nigeria
  "227": "TM", // France
  "150": "AX", // Australia
  "256": "CQ3,CQ9,CR3,CR9,CS3,CS9,CT9", // Madeira (sheet: CT3)
  "149": "CQ2,CQ8,CR2,CR8,CS2,CS8,CT2,CT8", // Azores (sheet: CU)
  // Found missing when matching against cty.dat:
  "372": "6P-6S", // Pakistan
  "318": "3H-3U", // China
  "434": "5L-5M,6Z,A8,D5", // Liberia
  "053": "9E-9F", // Ethiopia
  "078": "4V", // Haiti
  "088": "3E-3F,H3,H8-H9", // Panama
  "136": "4T", // Peru
  "466": "6T-6U", // Sudan
  "333": "HN", // Iraq
  "384": "6C", // Syria
};

/** Entity to prefer when a prefix is shared and nothing more specific matches. */
const PRIMARY_FOR_SHARED: Record<string, string> = {
  "3D2": "176", // Fiji
  "3Y": "024", // Bouvet
  E5: "234", // South Cook
  FK: "162", // New Caledonia
  FO: "175", // French Polynesia
  HK0: "216", // San Andres & Providencia
  JD1: "192", // Ogasawara
  VP6: "172", // Pitcairn
  VP8: "141", // Falkland Is.
  VK0: "111", // Heard I.
  TX: "162",
  TO: "079", // Guadeloupe (TO is used by several French entities)
};

/* --------------------------------------------------------------------- */
/* Parsing the ARRL prefix notation                                       */
/* --------------------------------------------------------------------- */

type Rule = { code: string; prefix: string; literal: boolean };
type SlashRule = { code: string; stem: string; letter: string };

const ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Inclusive char range; digit ranges wrap ("8-0" = 8,9,0). */
function charRange(a: string, b: string): string[] {
  const isDigit = (c: string) => /\d/.test(c);
  if (isDigit(a) && isDigit(b)) {
    const out: string[] = [];
    let d = Number(a);
    for (let i = 0; i < 10; i++) {
      out.push(String(d));
      if (d === Number(b)) break;
      d = (d + 1) % 10;
    }
    return out;
  }
  const i = ALNUM.indexOf(a);
  const j = ALNUM.indexOf(b);
  if (i < 0 || j < 0 || j < i) return [a];
  return ALNUM.slice(i, j + 1).split("");
}

/** "AA-AK" → AA…AK, "EA6-EH6" → EA6…EH6, "H6-7" → H6,H7, "PP0-PY0F" → PP0F…PY0F. */
function expandRange(from: string, to: string): string[] {
  if (to.length === 1 && from.length > 1) return charRange(from.slice(-1), to).map((c) => from.slice(0, -1) + c);
  if (from.length !== to.length) return [from, to];
  const diff = [...from].map((c, i) => (c === to[i] ? -1 : i)).filter((i) => i >= 0);
  if (diff.length !== 1) return [from, to];
  const k = diff[0];
  return charRange(from[k], to[k]).map((c) => from.slice(0, k) + c + from.slice(k + 1));
}

function cleanNotation(raw: string) {
  return raw
    .toUpperCase()
    .replace(/\(\d+\)/g, "") // footnotes (17)
    .replace(/[#^]/g, "")
    .replace(/\s+/g, "");
}

/** Parses one entity's prefix field into literal-prefix and slash rules. */
export function parsePrefixField(code: string, raw: string): { rules: Rule[]; slash: SlashRule[] } {
  const rules: Rule[] = [];
  const slash: SlashRule[] = [];
  const s = cleanNotation(raw);
  if (!s) return { rules, slash };

  // Special forms used by the master list.
  if (s === "4U_ITU") return { rules: [{ code, prefix: "4U1I", literal: true }], slash };
  if (s === "4U_UN") return { rules: [{ code, prefix: "4U1U", literal: true }], slash };

  const tokens = s.split(",").filter(Boolean);
  // Russia-style "UA-UI1-7,RA-RZ": the digit qualifier applies to every range in the field.
  const digitQual = tokens.map((t) => t.match(/^[A-Z0-9]+-[A-Z0-9]+?(\d)-(\d)$/)).find(Boolean);
  const digits = digitQual ? charRange(digitQual[1], digitQual[2]) : null;

  let prev = "";
  let prevSlashStem: string | null = null;
  for (const tok of tokens) {
    // "FT/G", "SV/A", "R1/F" — stem, (digit,) letter. "CE9/KC4" — two prefixes.
    if (tok.includes("/")) {
      const [a, b] = tok.split("/");
      if (/^[A-Z]$/.test(b)) {
        if (/\d$/.test(a)) rules.push({ code, prefix: a + b, literal: true }); // R1/F → R1F
        else slash.push({ code, stem: a, letter: b });
        prevSlashStem = a;
      } else {
        rules.push({ code, prefix: a, literal: true }, { code, prefix: b, literal: true });
        prevSlashStem = null;
      }
      prev = b;
      continue;
    }
    // Continuation of a slash form: "FT/J,E" → FT/E
    if (prevSlashStem && /^[A-Z]$/.test(tok)) {
      slash.push({ code, stem: prevSlashStem, letter: tok });
      continue;
    }
    prevSlashStem = null;
    // Bare digit(s) continue the previous prefix: "3B6,7" → 3B7, "9M2,4" → 9M4
    if (/^\d$/.test(tok) && prev) {
      const p = prev.slice(0, -1) + tok;
      rules.push({ code, prefix: p, literal: true });
      prev = p;
      continue;
    }
    // "UA-UI1-7"
    const dq = tok.match(/^([A-Z0-9]+)-([A-Z0-9]+?)(\d)-(\d)$/);
    if (dq) {
      for (const p of expandRange(dq[1], dq[2])) for (const d of charRange(dq[3], dq[4])) rules.push({ code, prefix: p + d, literal: false });
      prev = dq[2];
      continue;
    }
    const range = tok.match(/^([A-Z0-9]+)-([A-Z0-9]+)$/);
    if (range) {
      const expanded = expandRange(range[1], range[2]);
      for (const p of expanded) {
        if (digits && /^[A-Z]{2}$/.test(p)) for (const d of digits) rules.push({ code, prefix: p + d, literal: false });
        else rules.push({ code, prefix: p, literal: false });
      }
      prev = range[2];
      continue;
    }
    if (/^[A-Z0-9]+$/.test(tok)) {
      rules.push({ code, prefix: tok, literal: true });
      prev = tok;
    }
  }
  return { rules, slash };
}

/* --------------------------------------------------------------------- */
/* Index                                                                  */
/* --------------------------------------------------------------------- */

type Entry = { codes: string[]; literal: boolean };

function buildIndex() {
  const prefixes = new Map<string, Entry>();
  const slash: SlashRule[] = [];
  const add = (r: Rule) => {
    const e = prefixes.get(r.prefix);
    if (!e) prefixes.set(r.prefix, { codes: [r.code], literal: r.literal });
    else if (r.literal && !e.literal) prefixes.set(r.prefix, { codes: [r.code], literal: true }); // literal beats range
    else if (r.literal === e.literal && !e.codes.includes(r.code)) e.codes.push(r.code);
  };
  for (const ent of DXCC_ENTITIES) {
    const o = PREFIX_OVERRIDES[ent.code];
    if (!o?.replace) {
      const parsed = parsePrefixField(ent.code, ent.prefix);
      parsed.rules.forEach(add);
      slash.push(...parsed.slash);
    }
    o?.add.forEach((p) => add({ code: ent.code, prefix: p, literal: true }));
    const sup = SUPPLEMENTARY_PREFIXES[ent.code];
    if (sup) {
      const parsed = parsePrefixField(ent.code, sup);
      parsed.rules.forEach((r) => add({ ...r, literal: true }));
      slash.push(...parsed.slash);
    }
  }
  // Order shared entries so the preferred entity comes first.
  for (const [p, e] of prefixes) {
    const want = PRIMARY_FOR_SHARED[p];
    if (want && e.codes.includes(want)) e.codes = [want, ...e.codes.filter((c) => c !== want)];
  }
  return { prefixes, slash };
}

let INDEX: ReturnType<typeof buildIndex> | null = null;
const index = () => (INDEX ??= buildIndex());

/* --------------------------------------------------------------------- */
/* Callsign handling                                                      */
/* --------------------------------------------------------------------- */

const MODIFIERS = new Set(["P", "M", "QRP", "QRPP", "A", "B", "LH", "J", "R", "T", "N", "LGT", "AE", "AG"]);

export type DxccResult = {
  /** Normalised callsign as entered. */
  callsign: string;
  /** Part of the call that decided the entity (e.g. "KH6" for "KH6/W1ABC"). */
  prefix: string;
  entity: DxccEntity;
  /** Other entities that share the same prefix, when it cannot be told apart. */
  alternatives: DxccEntity[];
} | {
  callsign: string;
  prefix: null;
  entity: null;
  alternatives: [];
  /** Why no entity: maritime/aeronautical mobile, invalid, or unknown prefix. */
  reason: "maritime" | "aeronautical" | "invalid" | "unknown";
};

const CALL_RE = /^[A-Z0-9]{1,4}\d[A-Z0-9]*[A-Z]$|^[A-Z0-9]*\d[A-Z]{1,4}$/;

/** True for strings that look like an amateur callsign (with optional /parts). */
export function looksLikeCallsign(input: string) {
  const parts = input.trim().toUpperCase().split("/").filter(Boolean);
  return parts.some((p) => p.length >= 3 && /\d/.test(p) && /[A-Z]/.test(p));
}

/** Picks the location-bearing part of a compound call and applies "/digit" area changes. */
function effectiveCall(raw: string): { call: string; reason?: "maritime" | "aeronautical" } {
  const parts = raw.split("/").filter(Boolean);
  if (parts.includes("MM")) return { call: "", reason: "maritime" };
  if (parts.includes("AM")) return { call: "", reason: "aeronautical" };
  const kept = parts.filter((p) => !MODIFIERS.has(p));
  const digitPart = kept.find((p) => /^\d$/.test(p));
  const named = kept.filter((p) => !/^\d$/.test(p));
  if (named.length === 0) return { call: "" };
  let call: string;
  if (named.length === 1) call = named[0];
  else {
    // "KH6/W1ABC" or "W1ABC/KH6": the shorter part is the location prefix.
    const sorted = [...named].sort((a, b) => a.length - b.length);
    call = sorted[0];
  }
  if (digitPart) {
    // "UA1ABC/9" → operating in call area 9: swap the first digit.
    const m = call.match(/^([A-Z0-9]*?[A-Z])(\d)(.*)$/) ?? call.match(/^(\D*)(\d)(.*)$/);
    if (m) call = m[1] + digitPart + m[3];
  }
  return { call };
}

export function resolveCallsign(input: string): DxccResult {
  const callsign = input.trim().toUpperCase().replace(/\s+/g, "");
  const none = (reason: "maritime" | "aeronautical" | "invalid" | "unknown"): DxccResult => ({
    callsign,
    prefix: null,
    entity: null,
    alternatives: [],
    reason,
  });
  if (!callsign || !/^[A-Z0-9/]+$/.test(callsign)) return none("invalid");
  const { call, reason } = effectiveCall(callsign);
  if (reason) return none(reason);
  if (!call) return none("invalid");

  const { prefixes, slash } = index();

  // Guantanamo Bay is KG4 + exactly two letters; every other KG4 call is mainland USA.
  if (call.startsWith("KG4")) return hit(callsign, "KG4", /^KG4[A-Z]{2}$/.test(call) ? ["105"] : ["291"]);

  // Slash rules ("FT/G" = FT + digit + G…) are more specific than any plain prefix of the same stem.
  let best: { prefix: string; codes: string[]; len: number } | null = null;
  for (const r of slash) {
    const m = call.match(new RegExp(`^${r.stem}\\d${r.letter}`));
    if (m && (!best || m[0].length > best.len)) best = { prefix: m[0], codes: [r.code], len: m[0].length };
  }
  for (let n = Math.min(call.length, 6); n >= 1; n--) {
    const p = call.slice(0, n);
    const e = prefixes.get(p);
    if (e) {
      if (!best || n > best.len) best = { prefix: p, codes: e.codes, len: n };
      break;
    }
  }
  if (!best) return none("unknown");
  return hit(callsign, best.prefix, best.codes);
}

function hit(callsign: string, prefix: string, codes: string[]): DxccResult {
  const [first, ...rest] = codes.map((c) => byCode.get(c)!).filter(Boolean);
  return { callsign, prefix, entity: first, alternatives: rest };
}

/** "Kuwait" / "Fiji (Republic of) — or Conway Reef, Rotuma I." */
export function describeEntity(r: DxccResult) {
  if (!r.entity) return null;
  return r.alternatives.length ? `${r.entity.name} (or ${r.alternatives.map((a) => a.name).join(", ")})` : r.entity.name;
}

export const CONTINENT_NAMES: Record<string, string> = {
  AF: "Africa",
  AN: "Antarctica",
  AS: "Asia",
  EU: "Europe",
  NA: "North America",
  OC: "Oceania",
  SA: "South America",
};

/** Continent codes for an entity ("EU,AS" → ["EU","AS"]). */
export function continentsOf(e: DxccEntity) {
  return e.continent.split(",").map((c) => c.trim()).filter(Boolean);
}

/** Validates a callsign shape (used by forms). */
export function isPlausibleCallsign(input: string) {
  const parts = input.trim().toUpperCase().split("/").filter(Boolean);
  const main = [...parts].sort((a, b) => b.length - a.length)[0] ?? "";
  return CALL_RE.test(main);
}

/** Short label for tables and tooltips: "Kuwait", or "" when unknown. */
export function dxccName(callsign: string) {
  return resolveCallsign(callsign).entity?.name ?? "";
}
