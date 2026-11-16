"use client";

import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  CQFeedSection,
  CQGramSection,
  HomeHero,
  OperatorsSection,
  StatTiles,
  UsersMapSection,
} from "@/components/home/HomeSections";
import { useAuth } from "@/hooks/useAuth";
import { fetchFeedItems } from "@/lib/feed";
import { haversineKm } from "@/lib/geocode";
import type { MapOperator } from "@/app/api/operators/route";
import type { ActivityItem } from "@/types";

export default function HomePage() {
  const { isLoggedIn, profile, user } = useAuth();
  const [feedItems, setFeedItems] = useState<ActivityItem[]>([]);
  const [operators, setOperators] = useState<MapOperator[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [loadingOps, setLoadingOps] = useState(true);

  // Both requests start in parallel on first render.
  useEffect(() => {
    let cancelled = false;
    fetchFeedItems(30)
      .then((items) => !cancelled && setFeedItems(items))
      .catch(() => !cancelled && setFeedItems([]))
      .finally(() => !cancelled && setLoadingFeed(false));
    fetch("/api/operators?limit=200")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: MapOperator[]) => !cancelled && setOperators(Array.isArray(data) ? data : []))
      .catch(() => undefined)
      .finally(() => !cancelled && setLoadingOps(false));
    return () => {
      cancelled = true;
    };
  }, []);

  // Nearby list: computed locally from the operators we already have.
  const nearby = useMemo(() => {
    const others = operators.filter((o) => o.id !== user?.id);
    const lat = profile?.latitude;
    const lng = profile?.longitude;
    if (lat == null || lng == null) return others.slice(0, 6);
    return others
      .map((o) => ({ ...o, distanceKm: haversineKm(lat, lng, o.latitude, o.longitude) }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 6);
  }, [operators, user?.id, profile?.latitude, profile?.longitude]);

  const myPhotoPosts = profile
    ? feedItems.filter((i) => i.image && i.user.callsign === profile.callsign).length
    : 0;

  return (
    <AppShell wide>
      <HomeHero operators={operators} loading={loadingOps} />

      <div className="space-y-14 sm:space-y-16 pb-4">
        {isLoggedIn && <StatTiles myPostsWithImages={myPhotoPosts} />}
        <CQGramSection items={feedItems} loading={loadingFeed} />
        <CQFeedSection items={feedItems} loading={loadingFeed} />
        <OperatorsSection operators={nearby} loading={loadingOps} />
        <UsersMapSection operators={operators} />
      </div>
    </AppShell>
  );
}
