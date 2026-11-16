"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  Check,
  IdCard,
  Images,
  MessageCircle,
  MessageSquare,
  Plus,
  Search,
  Share2,
  Users,
} from "lucide-react";
import type { MapOperator } from "@/app/api/operators/route";
import type { ActivityItem } from "@/types";
import { OperatorCard, type CardOperator } from "@/components/home/OperatorCard";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  FeedCardSkeleton,
  GramTileSkeleton,
  OperatorCardSkeleton,
  OperatorRowSkeleton,
  Skeleton,
} from "@/components/ui/Skeleton";

const OperatorsMap = dynamic(
  () => import("@/components/home/OperatorsMap").then((m) => m.OperatorsMap),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[340px] sm:h-[460px] rounded-2xl border border-slate-ui/40" />,
  }
);

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

export function SectionHead({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="qrz-section-head">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-3 shrink-0">{action}</div>}
    </div>
  );
}

export function Avatar({
  src,
  callsign,
  size = 36,
  className,
}: {
  src?: string | null;
  callsign: string;
  size?: number;
  className?: string;
}) {
  const label = (callsign || "?").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase();
  const isPlaceholder = !src || src.includes("pravatar.cc");
  if (isPlaceholder) {
    return (
      <span
        style={{ width: size, height: size, fontSize: Math.max(10, size * 0.34) }}
        className={cn(
          "rounded-full gradient-primary inline-flex items-center justify-center font-display font-semibold text-white shrink-0",
          className
        )}
      >
        {label}
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt={callsign}
      width={size}
      height={size}
      // Our own /api/img URLs are resized + converted to WebP by Next.js
      unoptimized={!src.startsWith("/")}
      style={{ width: size, height: size }}
      className={cn("rounded-full object-cover shrink-0", className)}
    />
  );
}

async function authHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

function formatDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString();
}

/* ------------------------------------------------------------------ */
/* Hero                                                                */
/* ------------------------------------------------------------------ */

type HeroProps = {
  operators: MapOperator[];
  loading: boolean;
};

export function HomeHero({ operators, loading }: HeroProps) {
  const { isLoggedIn, profile, user, loading: authLoading } = useAuth();
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);

  const cards: CardOperator[] = useMemo(() => {
    const list: CardOperator[] = [];
    if (profile && user) {
      list.push({
        id: user.id,
        callsign: profile.callsign,
        name: profile.name,
        avatar: profile.avatar_url,
        location: profile.location || profile.country || "",
        onAir: Boolean(profile.on_air),
        band: profile.active_band,
        frequency: profile.active_frequency,
        mode: profile.active_mode,
        cqZone: profile.cq_zone,
        ituZone: profile.itu_zone,
        grid: profile.grid,
        socialLinks: profile.social_links ?? null,
        cardsReceived: profile.cards_received ?? 0,
        profileViews: profile.profile_views ?? 0,
      });
    }
    for (const op of operators) {
      if (list.length >= 6) break;
      if (op.id === user?.id) continue;
      list.push({
        id: op.id,
        callsign: op.callsign,
        name: op.name,
        avatar: op.avatar?.includes("pravatar.cc") ? null : op.avatar,
        location: op.location || op.country,
        onAir: op.onAir,
        band: op.band,
        frequency: op.frequency,
        mode: op.mode,
        cqZone: op.cqZone,
        ituZone: op.ituZone,
        grid: op.grid,
        socialLinks: op.socialLinks,
        cardsReceived: op.cardsReceived,
        profileViews: op.profileViews,
      });
    }
    if (list.length === 0) {
      list.push({
        id: "qrz",
        callsign: "QRZ",
        location: "Los Angeles",
        band: "20m",
        frequency: "14.200 MHz",
        mode: "USB",
        cqZone: "22",
        ituZone: "8",
        grid: "MK7QB",
      });
    }
    return list;
  }, [operators, profile, user]);

  const total = cards.length;
  const safeIndex = Math.min(index, total - 1);
  const go = (delta: number) => setIndex((i) => (i + delta + total) % total);

  const countries = new Set(operators.map((o) => o.country).filter(Boolean)).size;
  const onAir = operators.filter((o) => o.onAir).length;

  return (
    <section className="relative grid lg:grid-cols-[1.05fr_1fr] gap-10 lg:gap-14 items-center pt-10 sm:pt-14 lg:pt-20 pb-12">
      <div className="min-w-0">
        <h1 className="qrz-hero-title text-light-text">
          Where radio operators
          <br className="hidden sm:block" /> meet <span className="text-[#2f74f0]">on air.</span>
        </h1>
        <p className="mt-5 text-base text-muted-text max-w-lg leading-relaxed">
          QRZ is the social network for amateur (ham) radio operators: profile cards, the CQ feed,
          QSL cards and a live map of who is on the air right now.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          {isLoggedIn ? (
            <Link href="/card" className="qrz-btn qrz-btn--primary">
              Open my card
            </Link>
          ) : (
            <Link href="/register" className="qrz-btn qrz-btn--primary">
              Join the network
            </Link>
          )}
          <Link href="/map" className="qrz-btn qrz-btn--ghost">
            Explore the map
          </Link>
        </div>
        <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
          <div>
            <dt className="sr-only">Operators</dt>
            <dd className="font-display text-2xl font-semibold text-light-text">
              {loading ? <Skeleton className="h-7 w-10" /> : operators.length.toLocaleString()}
            </dd>
            <p className="text-xs text-muted-text mt-0.5">operators</p>
          </div>
          <div>
            <dt className="sr-only">Countries</dt>
            <dd className="font-display text-2xl font-semibold text-light-text">{loading ? <Skeleton className="h-7 w-8" /> : countries}</dd>
            <p className="text-xs text-muted-text mt-0.5">countries</p>
          </div>
          <div>
            <dt className="sr-only">On air now</dt>
            <dd className="font-display text-2xl font-semibold text-light-text">{loading ? <Skeleton className="h-7 w-8" /> : onAir}</dd>
            <p className="text-xs text-muted-text mt-0.5 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan" />
              on air now
            </p>
          </div>
        </dl>
      </div>

      <div
        className="relative min-w-0"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current == null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
          touchX.current = null;
        }}
      >
        <div className="pointer-events-none absolute inset-0 -m-10 rounded-full bg-primary/10 blur-3xl" />
        {loading || authLoading ? (
          <OperatorCardSkeleton className="max-w-md mx-auto lg:ml-auto" />
        ) : (
          <OperatorCard
            key={cards[safeIndex].id}
            operator={cards[safeIndex]}
            index={safeIndex}
            total={total}
            onPrev={() => go(-1)}
            onNext={() => go(1)}
            className="max-w-md mx-auto lg:ml-auto"
          />
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard stat tiles (signed-in)                                    */
/* ------------------------------------------------------------------ */

export function StatTiles({ myPostsWithImages }: { myPostsWithImages: number }) {
  const { profile } = useAuth();
  const [network, setNetwork] = useState<number | null>(null);
  const [messages, setMessages] = useState<number | null>(null);
  const [qsl, setQsl] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const headers = await authHeaders();
      const [n, m, q] = await Promise.all([
        fetch("/api/network?type=following", { headers }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
        fetch("/api/messages", { headers }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
        fetch("/api/qsl", { headers }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
      ]);
      if (cancelled) return;
      setNetwork(Array.isArray(n) ? n.length : 0);
      const convs: { unreadCount?: number }[] = Array.isArray(
        (m as { conversations?: unknown }).conversations
      )
        ? (m as { conversations: { unreadCount?: number }[] }).conversations
        : [];
      setMessages(convs.reduce((s, c) => s + (c.unreadCount ?? 0), 0));
      setQsl(Array.isArray(q) ? q.length : profile?.cards_received ?? 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [profile?.cards_received]);

  const tiles = [
    { icon: Users, value: network, label: "My Network", href: "/network" },
    { icon: MessageSquare, value: messages, label: "Messages", href: "/messages" },
    { icon: Images, value: myPostsWithImages, label: "CQ Gram", href: "/gram" },
    { icon: IdCard, value: qsl, label: "QSL Cards", href: "/qsl" },
  ];

  return (
    <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {tiles.map((t) => (
        <Link
          key={t.label}
          href={t.href}
          className="qrz-card qrz-card-hover flex items-center gap-4 p-4 sm:p-5"
        >
          <span className="w-11 h-11 rounded-xl bg-primary/12 border border-primary/30 flex items-center justify-center text-[#4f8ff7]">
            <t.icon className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-2xl font-semibold text-light-text leading-none">
              {t.value == null ? <Skeleton className="h-6 w-8" /> : t.value}
            </p>
            <p className="text-xs text-muted-text mt-1.5">{t.label}</p>
          </div>
        </Link>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* CQ Gram                                                             */
/* ------------------------------------------------------------------ */

export function GramTile({ item, className }: { item: ActivityItem; className?: string }) {
  return (
    <Link
      href={`/profile/${item.user.callsign}`}
      className={cn(
        "group relative block overflow-hidden rounded-2xl border border-slate-ui/60 bg-navy aspect-[4/5]",
        className
      )}
    >
      <Image
        src={item.image as string}
        alt={item.content || `Photo by ${item.user.callsign}`}
        fill
        sizes="(min-width: 768px) 33vw, (min-width: 640px) 33vw, 100vw"
        unoptimized={!(item.image as string).startsWith("/")}
        className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-midnight via-midnight/20 to-transparent" />
      <div className="absolute left-0 right-0 bottom-0 p-4">
        <p className="font-display text-sm font-semibold text-white">{item.user.callsign}</p>
        {item.content && <p className="text-xs text-white/70 mt-0.5 line-clamp-2">{item.content}</p>}
      </div>
    </Link>
  );
}

export function CQGramSection({ items, loading = false }: { items: ActivityItem[]; loading?: boolean }) {
  const { isLoggedIn } = useAuth();
  const photos = items.filter((i) => i.image).slice(0, 3);

  return (
    <section>
      <SectionHead
        title="CQ Gram"
        subtitle="Photo posts from operators"
        action={
          <>
            <Link href="/gram" className="qrz-link">
              Explore
            </Link>
            <Link
              href={isLoggedIn ? "/add/post" : "/login?next=/add/post"}
              className="qrz-btn qrz-btn--primary qrz-btn--sm"
            >
              <Plus className="w-4 h-4" />
              Post
            </Link>
          </>
        }
      />
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <GramTileSkeleton />
          <div className="hidden sm:block"><GramTileSkeleton /></div>
          <div className="hidden sm:block"><GramTileSkeleton /></div>
        </div>
      ) : photos.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {photos.map((p) => (
            <GramTile key={p.id} item={p} />
          ))}
        </div>
      ) : (
        <div className="qrz-card p-10 text-center">
          <Images className="w-8 h-8 mx-auto text-gray-400" />
          <p className="text-sm text-muted-text mt-3">No photos yet. Share your shack, antenna or a summit activation.</p>
          <Link
            href={isLoggedIn ? "/add/post" : "/login?next=/add/post"}
            className="qrz-btn qrz-btn--primary qrz-btn--sm mt-5"
          >
            <Plus className="w-4 h-4" />
            Post a photo
          </Link>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* CQ Feed cards                                                       */
/* ------------------------------------------------------------------ */

export function FeedCard({ item }: { item: ActivityItem }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = `${window.location.origin}/profile/${encodeURIComponent(item.user.callsign)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${item.user.callsign} on QRZ`, text: item.content, url });
      } else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }
    } catch {
      /* user cancelled */
    }
  };

  return (
    <article className="qrz-card qrz-card-hover p-5 flex flex-col">
      <div className="flex items-center gap-3">
        <Link href={`/profile/${item.user.callsign}`}>
          <Avatar src={item.user.avatar} callsign={item.user.callsign} size={36} />
        </Link>
        <div className="min-w-0">
          <Link
            href={`/profile/${item.user.callsign}`}
            className="font-display text-sm font-semibold text-light-text hover:text-white block truncate"
          >
            {item.user.callsign}
          </Link>
          <p className="text-[11px] text-muted-text">{formatDate(item.createdAt) || item.timestamp}</p>
        </div>
      </div>
      <p className="text-sm text-gray-700 mt-4 leading-relaxed line-clamp-4 flex-1">{item.content}</p>
      <div className="flex items-center gap-5 mt-5 pt-4 border-t border-slate-ui/50 text-xs text-muted-text">
        <Link href="/feed" className="inline-flex items-center gap-1.5 hover:text-white">
          <MessageCircle className="w-4 h-4" />
          {item.replyCount ?? 0}
        </Link>
        <button type="button" onClick={share} className="inline-flex items-center gap-1.5 hover:text-white">
          {copied ? <Check className="w-4 h-4 text-cyan" /> : <Share2 className="w-4 h-4" />}
          {copied ? "Copied" : "Share"}
        </button>
      </div>
    </article>
  );
}

export function CQFeedSection({ items, loading = false }: { items: ActivityItem[]; loading?: boolean }) {
  const { isLoggedIn } = useAuth();
  const posts = items.filter((i) => i.content).slice(0, 3);

  return (
    <section>
      <SectionHead
        title="CQ Feed"
        subtitle="Latest posts from the network"
        action={
          <Link href="/feed" className="qrz-link">
            See more
          </Link>
        }
      />
      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      ) : posts.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-3">
          {posts.map((p) => (
            <FeedCard key={p.id} item={p} />
          ))}
        </div>
      ) : (
        <div className="qrz-card p-10 text-center">
          <p className="text-sm text-muted-text">The feed is quiet. Call CQ and be the first to post.</p>
          <Link
            href={isLoggedIn ? "/add/post" : "/register"}
            className="qrz-btn qrz-btn--primary qrz-btn--sm mt-5"
          >
            Write a post
          </Link>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Operators panel                                                     */
/* ------------------------------------------------------------------ */

export function OperatorRow({ op }: { op: MapOperator }) {
  return (
    <Link
      href={`/profile/${op.callsign}`}
      className="flex items-center gap-3 px-2 py-3 rounded-xl hover:bg-white/[0.03] transition-colors"
    >
      <Avatar src={op.avatar} callsign={op.callsign} size={36} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-display text-sm font-semibold text-light-text truncate">{op.callsign}</span>
          {op.onAir ? (
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium text-cyan bg-cyan/10 border border-cyan/30">
              <span className="w-1 h-1 rounded-full bg-cyan" />
              On air
            </span>
          ) : (
            <span className="rounded-full px-2 py-0.5 text-[10px] font-medium text-muted-text bg-dark-blue border border-slate-ui/70">
              Idle
            </span>
          )}
        </div>
        <p className="text-xs text-muted-text truncate mt-0.5">{op.location || op.country}</p>
      </div>
      {op.distanceKm != null && (
        <span className="text-xs text-muted-text shrink-0">{op.distanceKm.toFixed(1)} km away</span>
      )}
    </Link>
  );
}

export function OperatorsSection({
  operators,
  loading = false,
}: {
  operators: MapOperator[];
  loading?: boolean;
}) {
  const router = useRouter();
  const { isLoggedIn } = useAuth();
  const [q, setQ] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/search");
  };

  return (
    <section>
      <SectionHead
        title="Operators"
        subtitle="Search the network and see who is nearby"
        action={
          <Link href="/search" className="qrz-link">
            See all
          </Link>
        }
      />
      <div className="space-y-4">
        <div className="qrz-card flex items-center gap-4 p-4">
          <span className="w-10 h-10 rounded-xl bg-primary/12 border border-primary/30 flex items-center justify-center text-[#4f8ff7]">
            <MessageSquare className="w-5 h-5" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-light-text">Messages</p>
            <p className="text-xs text-muted-text">Direct messages with other operators</p>
          </div>
          <Link href={isLoggedIn ? "/messages" : "/login?next=/messages"} className="qrz-btn qrz-btn--ghost qrz-btn--sm">
            Open
          </Link>
        </div>

        <div className="qrz-card p-4 sm:p-5">
          <form onSubmit={submit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Callsign or name…"
                className="w-full h-11 rounded-full bg-midnight/70 border border-slate-ui/70 pl-11 pr-4 text-sm text-light-text placeholder:text-gray-400 focus:outline-none focus:border-primary"
              />
            </div>
            <button type="submit" className="qrz-btn qrz-btn--primary h-11 px-6">
              Go
            </button>
          </form>
          <div className="mt-3 divide-y divide-slate-ui/40">
            {loading && Array.from({ length: 5 }).map((_, i) => <OperatorRowSkeleton key={i} />)}
            {!loading && operators.slice(0, 6).map((op) => (
              <OperatorRow key={op.id} op={op} />
            ))}
            {!loading && operators.length === 0 && (
              <p className="text-sm text-muted-text text-center py-8">No operators on the map yet.</p>
            )}
          </div>
        </div>

        <div className="qrz-card flex items-center gap-4 p-4">
          <span className="w-10 h-10 rounded-xl bg-primary/12 border border-primary/30 flex items-center justify-center text-[#4f8ff7]">
            <IdCard className="w-5 h-5" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-light-text">QSL Cards</p>
            <p className="text-xs text-muted-text">Design and send a card to confirm a contact</p>
          </div>
          <Link href={isLoggedIn ? "/qsl/send" : "/login?next=/qsl/send"} className="qrz-btn qrz-btn--ghost qrz-btn--sm">
            Design
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Users map                                                           */
/* ------------------------------------------------------------------ */

export function UsersMapSection({ operators }: { operators: MapOperator[] }) {
  return (
    <section>
      <SectionHead
        title="Users map"
        subtitle="Operators reporting in from around the world"
        action={
          <Link href="/map" className="qrz-link">
            Open live map
          </Link>
        }
      />
      <OperatorsMap operators={operators} className="h-[340px] sm:h-[460px]" />
    </section>
  );
}
