"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import Link from "next/link";
import { Check, Copy, KeyRound, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/hooks/useAuth";
import { getSiteUrl } from "@/lib/siteUrl";
import { supabase } from "@/lib/supabase";

type KeyInfo = {
  api_key: string;
  created_at: string;
  last_used_at: string | null;
  base_url: string;
  rate_limit: { limit: number; window_seconds: number };
};

function CodeBlock({ id, code, copied, onCopy }: { id: string; code: string; copied: string | null; onCopy: (id: string, value: string) => void }) {
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-xl bg-gray-950 text-gray-100 text-xs leading-relaxed p-4 pr-16">{code}</pre>
      <button
        type="button"
        onClick={() => onCopy(id, code)}
        className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] text-white hover:bg-white/20"
      >
        {copied === id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        {copied === id ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export default function DeveloperPage() {
  const { isLoggedIn, loading, profile } = useAuth();
  const [keyInfo, setKeyInfo] = useState<KeyInfo | null>(null);
  const [pageError, setPageError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState("");
  const [testBody, setTestBody] = useState("");

  const callsign = profile?.callsign?.trim() || "YOURCALL";
  const siteUrl = getSiteUrl();

  const loadKey = useCallback(async () => {
    setPageError("");
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      setPageError("Sign in to view your API key.");
      return;
    }
    const res = await fetch("/api/developer/key", {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setPageError(body.error || "Could not load your API key.");
      return;
    }
    setKeyInfo(body as KeyInfo);
  }, []);

  useEffect(() => {
    if (!loading && isLoggedIn) void loadKey();
  }, [loading, isLoggedIn, loadKey]);

  const copy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(id);
      window.setTimeout(() => setCopied((current) => (current === id ? null : current)), 2000);
    } catch {
      setPageError("Could not copy. Select the text and copy it manually.");
    }
  };

  const resetKey = async () => {
    if (!window.confirm("Reset your API key? Websites using the current key will stop working.")) return;
    setBusy(true);
    setPageError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setPageError("Sign in to reset your API key.");
        return;
      }
      const res = await fetch("/api/developer/key", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "reset" }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPageError(body.error || "Could not reset your API key.");
        return;
      }
      setKeyInfo(body as KeyInfo);
      setTestBody("");
      setTestStatus("");
    } finally {
      setBusy(false);
    }
  };

  const examples = useMemo(() => {
    const base = `${siteUrl}/api/v1`;
    const key = keyInfo?.api_key || "qrz_your_key";
    const publicUrl = `${siteUrl}/api/v1/public/${encodeURIComponent(callsign)}`;
    const auth = `-H "Authorization: Bearer ${key}"`;
    const jsonHeader = `-H "Content-Type: application/json"`;
    return [
      {
        title: "Get details",
        text: "Read your public profile and every detail you have stored. Use this from another website when you also need to change data.",
        curl: `curl ${base}/details \\\n  ${auth}`,
        js: `const res = await fetch("${base}/details", {\n  headers: {\n    Authorization: "Bearer ${key}",\n  },\n});\nconst data = await res.json();\nconsole.log(data.profile, data.details);`,
      },
      {
        title: "Add a detail",
        text: "Create one detail. The response includes the new id.",
        curl: `curl -X POST ${base}/details \\\n  ${auth} \\\n  ${jsonHeader} \\\n  -d "{\\"title\\":\\"Station\\",\\"content\\":\\"IC-7300 and a 20m dipole\\",\\"url\\":\\"https://example.com\\"}"`,
        js: `const res = await fetch("${base}/details", {\n  method: "POST",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({\n    title: "Station",\n    content: "IC-7300 and a 20m dipole",\n    url: "https://example.com",\n  }),\n});\nconst data = await res.json();\nconsole.log(data.detail.id);`,
      },
      {
        title: "Update a detail",
        text: "Send only the fields you want to change. Replace DETAIL_ID with the id from add or get.",
        curl: `curl -X PATCH ${base}/details/DETAIL_ID \\\n  ${auth} \\\n  ${jsonHeader} \\\n  -d "{\\"content\\":\\"Updated station notes\\"}"`,
        js: `await fetch("${base}/details/DETAIL_ID", {\n  method: "PATCH",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({\n    content: "Updated station notes",\n  }),\n});`,
      },
      {
        title: "Delete a detail",
        text: "Remove one detail by id. This does not delete your profile.",
        curl: `curl -X DELETE ${base}/details/DETAIL_ID \\\n  ${auth}`,
        js: `await fetch("${base}/details/DETAIL_ID", {\n  method: "DELETE",\n  headers: {\n    Authorization: "Bearer ${key}",\n  },\n});`,
      },
      {
        title: "List the QSL wallet",
        text: "Same lists as the wallet page. Use direction all, sent, or received. The response also includes the QSL templates you can pick when sending.",
        curl: `curl "${base}/qsl?direction=all" \\\n  ${auth}`,
        js: `const res = await fetch("${base}/qsl?direction=sent", {\n  headers: { Authorization: "Bearer ${key}" },\n});\nconst data = await res.json();\nconsole.log(data.cards);`,
      },
      {
        title: "Submit a digital QSL card",
        text: "Sends a pending card, the same as Send QSL Card on the website. The recipient can accept or reject it.",
        curl: `curl -X POST ${base}/qsl \\\n  ${auth} \\\n  ${jsonHeader} \\\n  -d "{\\"to_callsign\\":\\"DL9XX\\",\\"qso_date\\":\\"2026-09-27\\",\\"qso_utc\\":\\"14:32\\",\\"mhz\\":\\"14.230\\",\\"mode\\":\\"FT8\\",\\"rst\\":\\"599\\",\\"qsl_via\\":\\"QRZ.INFO\\"}"`,
        js: `await fetch("${base}/qsl", {\n  method: "POST",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({\n    to_callsign: "DL9XX",\n    qso_date: "2026-09-27",\n    qso_utc: "14:32",\n    mhz: "14.230",\n    mode: "FT8",\n    rst: "599",\n    qsl_via: "QRZ.INFO",\n  }),\n});`,
      },
      {
        title: "Accept or reject a received card",
        text: "Only the recipient can do this, and only while the card is pending. Replace CARD_ID with the id from the wallet.",
        curl: `curl -X PATCH ${base}/qsl/CARD_ID \\\n  ${auth} \\\n  ${jsonHeader} \\\n  -d "{\\"status\\":\\"accepted\\"}"`,
        js: `await fetch("${base}/qsl/CARD_ID", {\n  method: "PATCH",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({ status: "accepted" }),\n});`,
      },
      {
        title: "Update the digital card",
        text: "Changes the same text the digital card page saves: bio, station, antenna, QSL info, phone, location, and country.",
        curl: `curl -X PATCH ${base}/card \\\n  ${auth} \\\n  ${jsonHeader} \\\n  -d "{\\"bio\\":\\"HF station on 20m\\",\\"station_setup\\":\\"IC-7300\\"}"`,
        js: `await fetch("${base}/card", {\n  method: "PATCH",\n  headers: {\n    Authorization: "Bearer ${key}",\n    "Content-Type": "application/json",\n  },\n  body: JSON.stringify({\n    bio: "HF station on 20m",\n    station_setup: "IC-7300",\n  }),\n});`,
      },
      {
        title: "Show details on another website",
        text: "This public URL is read-only and does not use your secret key, so a public page cannot add, update, or delete anything. Escape the text before you put it into HTML.",
        curl: `curl ${publicUrl}`,
        js: `fetch("${publicUrl}")\n  .then((res) => res.json())\n  .then((data) => {\n    const profile = data.profile;\n    document.getElementById("qrz").textContent =\n      profile.callsign + " — " + profile.name;\n    const list = document.getElementById("details");\n    for (const item of data.details) {\n      const row = document.createElement("li");\n      row.textContent = item.title + ": " + item.content;\n      list.appendChild(row);\n    }\n  });`,
      },
    ];
  }, [callsign, keyInfo, siteUrl]);

  const runGetTest = async () => {
    if (!keyInfo) return;
    setTestStatus("Sending GET…");
    setTestBody("");
    const res = await fetch("/api/v1/details", {
      headers: { Authorization: `Bearer ${keyInfo.api_key}` },
    });
    const text = await res.text();
    setTestStatus(`HTTP ${res.status} · remaining ${res.headers.get("X-RateLimit-Remaining") ?? "—"} of ${res.headers.get("X-RateLimit-Limit") ?? keyInfo.rate_limit.limit}`);
    try {
      setTestBody(JSON.stringify(JSON.parse(text), null, 2));
    } catch {
      setTestBody(text);
    }
  };

  return (
    <AppShell>
      <PageHeader title="API" />

      <Card className="mb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-ham-purple/10 text-ham-purple flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-gray-900">Your API key</h2>
            <p className="text-sm text-gray-500 mt-1">
              Each signed-in operator has one key. Use it to manage details, submit digital QSL cards, review the wallet, and update the digital card.
              The limit is {keyInfo?.rate_limit.limit ?? 60} requests per minute. After that the API returns HTTP 429.
            </p>
          </div>
        </div>

        {!loading && !isLoggedIn && (
          <div className="mt-4 flex gap-2">
            <Link href="/login?next=/developer" className="px-4 py-2 rounded-xl gradient-purple text-white text-sm font-medium">
              Sign in
            </Link>
            <Link href="/register" className="px-4 py-2 rounded-xl border border-ham-purple text-ham-purple text-sm font-medium">
              Register
            </Link>
          </div>
        )}

        {pageError && <p className="mt-4 text-sm text-red-600">{pageError}</p>}

        {isLoggedIn && !keyInfo && !pageError && <Skeleton className="mt-4 h-12 rounded-xl" />}

        {keyInfo && (
          <div className="mt-4 space-y-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">API key</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <code className="flex-1 break-all rounded-xl bg-gray-50 border border-gray-200 px-3 py-2 text-sm text-gray-800">
                  {keyInfo.api_key}
                </code>
                <Button type="button" variant="outline" size="sm" onClick={() => copy("key", keyInfo.api_key)}>
                  {copied === "key" ? "Copied" : "Copy key"}
                </Button>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">API URL</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <code className="flex-1 break-all rounded-xl bg-gray-50 border border-gray-200 px-3 py-2 text-sm text-gray-800">
                  {siteUrl}/api/v1
                </code>
                <Button type="button" variant="outline" size="sm" onClick={() => copy("url", `${siteUrl}/api/v1`)}>
                  {copied === "url" ? "Copied" : "Copy URL"}
                </Button>
              </div>
            </div>
            <p className="text-xs text-gray-400">
              Created {new Date(keyInfo.created_at).toLocaleString()}
              {keyInfo.last_used_at ? ` · Last used ${new Date(keyInfo.last_used_at).toLocaleString()}` : " · Not used yet"}
              {" · "}
              {keyInfo.rate_limit.limit} requests / {keyInfo.rate_limit.window_seconds} seconds
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="danger" size="sm" onClick={resetKey} disabled={busy}>
                <RefreshCw className="w-4 h-4 mr-1.5" />
                {busy ? "Resetting…" : "Reset API key"}
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={runGetTest}>
                Test GET request
              </Button>
            </div>
            {testStatus && (
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">{testStatus}</p>
                {testBody && (
                  <pre className="overflow-x-auto rounded-xl bg-gray-950 text-gray-100 text-xs leading-relaxed p-4 max-h-72">{testBody}</pre>
                )}
              </div>
            )}
          </div>
        )}
      </Card>

      <div className="mb-2">
        <h2 className="text-lg font-bold text-ham-purple">How to use the API</h2>
        <p className="text-sm text-gray-500 mt-1">
          Send the key in the <code className="text-gray-700">Authorization: Bearer</code> header or in <code className="text-gray-700">X-API-Key</code>.
          Keep the key private. Reset it if you paste it into a public page. Detail fields are <code className="text-gray-700">title</code>, <code className="text-gray-700">content</code>, and optional <code className="text-gray-700">url</code>. QSL submissions use the same fields as the Send QSL Card form.
        </p>
      </div>

      <div className="space-y-4">
        {examples.map((example) => (
          <Card key={example.title}>
            <h3 className="text-sm font-semibold text-gray-900">{example.title}</h3>
            <p className="text-sm text-gray-500 mt-1 mb-3">{example.text}</p>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">cURL</p>
            <CodeBlock id={`${example.title}-curl`} code={example.curl} copied={copied} onCopy={copy} />
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mt-3 mb-1">JavaScript</p>
            <CodeBlock id={`${example.title}-js`} code={example.js} copied={copied} onCopy={copy} />
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
