"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search as SearchIcon, MapPin, Eye, IdCard } from "lucide-react";
import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Avatar } from "@/components/home/HomeSections";
import type { MapOperator } from "@/app/api/operators/route";

const OperatorsMap = dynamic(
  () => import("@/components/home/OperatorsMap").then((m) => m.OperatorsMap),
  { ssr: false, loading: () => <div className="h-72 bg-navy border border-slate-ui/60 animate-pulse rounded-2xl" /> }
);

type SearchUser = {
  id: string;
  callsign: string;
  name: string;
  avatar: string;
  location: string;
  onAir: boolean;
  profileViews: number;
  cardsReceived: number;
};

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [users, setUsers] = useState<SearchUser[]>([]);
  const [mapOperators, setMapOperators] = useState<MapOperator[]>([]);
  const [loading, setLoading] = useState(true);

  // Pick up ?q= from the home page search box.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q") || "";
    if (q) {
      setQuery(q);
      setDebounced(q);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/operators?limit=200")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => !cancelled && setMapOperators(Array.isArray(d) ? d : []))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ limit: "50" });
    if (debounced.trim()) params.set("q", debounced.trim());
    setLoading(true);
    fetch(`/api/users?${params}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => !cancelled && setUsers(Array.isArray(d) ? d : []))
      .catch(() => undefined)
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  return (
    <AppShell>
      <PageHeader title="Operators" subtitle="Search the network by callsign, name or location" />

      <div className="relative mb-6">
        <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input
          placeholder="Search by callsign, name, or location…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full h-12 rounded-full bg-navy border border-slate-ui/70 pl-12 pr-5 text-sm text-light-text placeholder:text-gray-400 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
          autoFocus
        />
      </div>

      <OperatorsMap operators={mapOperators} className="h-72 sm:h-96 mb-8" />

      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-lg font-semibold text-light-text">
          {debounced.trim() ? `Results for “${debounced.trim()}”` : "All operators"}
        </h2>
        {!loading && <span className="text-xs text-muted-text">{users.length} found</span>}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {loading &&
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[84px] rounded-2xl bg-navy border border-slate-ui/60 animate-pulse" />
          ))}

        {!loading &&
          users.map((user) => (
            <Link
              key={user.id}
              href={`/profile/${user.callsign}`}
              className="qrz-card qrz-card-hover flex items-center gap-3 p-4"
            >
              <Avatar src={user.avatar} callsign={user.callsign} size={48} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display font-semibold text-light-text truncate">{user.callsign}</span>
                  {user.onAir && (
                    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium text-cyan bg-cyan/10 border border-cyan/30">
                      <span className="w-1 h-1 rounded-full bg-cyan" />
                      On air
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-600 truncate">{user.name}</p>
                {user.location && (
                  <p className="flex items-center gap-1 text-xs text-muted-text mt-0.5 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    {user.location}
                  </p>
                )}
              </div>
              <div className="text-right shrink-0 space-y-1">
                <p className="flex items-center justify-end gap-1 text-xs text-muted-text">
                  <Eye className="w-3.5 h-3.5" />
                  {user.profileViews}
                </p>
                <p className="flex items-center justify-end gap-1 text-xs text-muted-text">
                  <IdCard className="w-3.5 h-3.5" />
                  {user.cardsReceived}
                </p>
              </div>
            </Link>
          ))}
      </div>

      {!loading && users.length === 0 && (
        <div className="qrz-card p-10 text-center text-sm text-muted-text">No operators found.</div>
      )}
    </AppShell>
  );
}
