"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import Link from "next/link";
import { Images, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { GramTile } from "@/components/home/HomeSections";
import { useAuth } from "@/hooks/useAuth";
import { fetchFeedItems } from "@/lib/feed";
import type { ActivityItem } from "@/types";

export default function CQGramPage() {
  const { isLoggedIn } = useAuth();
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchFeedItems(100)
      .then((all) => !cancelled && setItems(all.filter((i) => i.image)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AppShell>
      <PageHeader
        title="CQ Gram"
        subtitle="Photo posts from operators around the world"
        action={
          <Link
            href={isLoggedIn ? "/add/post" : "/login?next=/add/post"}
            className="qrz-btn qrz-btn--primary qrz-btn--sm"
          >
            <Plus className="w-4 h-4" />
            Post
          </Link>
        }
      />

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="qrz-card p-12 text-center">
          <Images className="w-9 h-9 mx-auto text-gray-400" />
          <p className="font-display text-lg text-light-text mt-4">No photos yet</p>
          <p className="text-sm text-muted-text mt-1">Share your shack, antenna farm or a summit activation.</p>
          <Link
            href={isLoggedIn ? "/add/post" : "/login?next=/add/post"}
            className="qrz-btn qrz-btn--primary qrz-btn--sm mt-6"
          >
            <Plus className="w-4 h-4" />
            Post a photo
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          {items.map((item) => (
            <GramTile key={item.id} item={item} />
          ))}
        </div>
      )}
    </AppShell>
  );
}
