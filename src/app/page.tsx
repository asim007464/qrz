"use client";

import { useEffect, useState } from "react";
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
import type { MapOperator } from "@/app/api/operators/route";
import type { ActivityItem } from "@/types";

export default function HomePage() {
  const { isLoggedIn, profile, user } = useAuth();
  const [feedItems, setFeedItems] = useState<ActivityItem[]>([]);
  const [operators, setOperators] = useState<MapOperator[]>([]);
  const [nearby, setNearby] = useState<MapOperator[]>([]);
  const [loadingOps, setLoadingOps] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchFeedItems(50)
      .then((items) => !cancelled && setFeedItems(items))
      .catch(() => !cancelled && setFeedItems([]));
    fetch("/api/operators?limit=200")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: MapOperator[]) => !cancelled && setOperators(Array.isArray(data) ? data : []))
      .catch(() => undefined)
      .finally(() => !cancelled && setLoadingOps(false));
    return () => {
      cancelled = true;
    };
  }, []);

  // Nearby list sorted by distance from the signed-in operator.
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ limit: "6" });
    if (user?.id) params.set("exclude", user.id);
    if (profile?.latitude != null && profile?.longitude != null) {
      params.set("lat", String(profile.latitude));
      params.set("lng", String(profile.longitude));
    }
    fetch(`/api/operators?${params}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data: MapOperator[]) => !cancelled && setNearby(Array.isArray(data) ? data : []))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user?.id, profile?.latitude, profile?.longitude]);

  const myPhotoPosts = profile
    ? feedItems.filter((i) => i.image && i.user.callsign === profile.callsign).length
    : 0;

  return (
    <AppShell wide>
      <HomeHero operators={operators} loading={loadingOps} />

      <div className="space-y-14 sm:space-y-16 pb-4">
        {isLoggedIn && <StatTiles myPostsWithImages={myPhotoPosts} />}
        <CQGramSection items={feedItems} />
        <CQFeedSection items={feedItems} />
        <OperatorsSection operators={nearby} />
        <UsersMapSection operators={operators} />
      </div>
    </AppShell>
  );
}
