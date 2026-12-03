"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  CreditCard,
  Home,
  KeyRound,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu as MenuIcon,
  MessageSquare,
  Plus,
  Radio,
  Search,
  Settings,
  Shield,
  UserPen,
  Users,
  Wallet,
  BarChart3,
  Download,
  Globe,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { avatarForCallsign } from "@/lib/profileDefaults";
import { LOGSMITH_URL, LogSmithBadge, LogSmithLogo } from "@/components/LogSmithLogo";

const AUTH_PATHS = ["/login", "/register", "/forgot-password", "/auth"];

function isAuthPath(pathname: string) {
  return AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function hideChrome(pathname: string) {
  return isAuthPath(pathname) || pathname.startsWith("/admin") || pathname === "/contact";
}

const primaryLinks = [
  { href: "/feed", label: "Feed" },
  { href: "/gram", label: "CQ Gram" },
  { href: "/search", label: "Operators" },
  { href: "/qsl", label: "QSL" },
  { href: "/repeaters", label: "Repeaters" },
  { href: "/cluster", label: "Cluster" },
  { href: "/aprs", label: "APRS" },
  { href: "/map", label: "Map" },
];


/** Header download icons: install this website as an app, and Log Smith for Windows. */
function DownloadIcons({ labels = false }: { labels?: boolean }) {
  const base =
    "group relative inline-flex items-center gap-1.5 rounded-full text-gray-600 hover:text-white hover:bg-white/5 transition-colors";
  return (
    <>
      <Link
        href="/download"
        className={cn(base, labels ? "h-9 px-3 text-sm font-medium" : "h-9 w-9 justify-center xl:w-auto xl:px-2.5")}
        aria-label="Download the QRZ.info website app"
        title="Download the website (install QRZ.info as an app)"
      >
        <Globe className="h-[18px] w-[18px]" />
        <span className={cn(labels ? "" : "hidden xl:inline", "text-xs font-semibold")}>Website</span>
      </Link>
      <a
        href={LOGSMITH_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(base, labels ? "h-9 px-3 text-sm font-medium" : "h-9 w-9 justify-center xl:w-auto xl:px-2.5")}
        aria-label="Download Log Smith for Windows"
        title="Download Log Smith (Windows logger)"
      >
        <span className="relative flex">
          <LogSmithBadge size={18} />
          <Download className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full bg-midnight p-px text-cyan" />
        </span>
        <span className={cn(labels ? "" : "hidden xl:inline", "text-xs font-semibold")}>LogSmith</span>
      </a>
    </>
  );
}

/** White pill logo, cropped from the square brand PNG. */
export function NavLogo({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="QRZ"
      className={cn(
        "inline-block h-9 w-[88px] shrink-0",
        className
      )}
      style={{
        backgroundImage: "url(/qrz-logo.png)",
        backgroundSize: "120px 120px",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }}
    />
  );
}

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Toggle the signed-in operator's on-air status. */
function useGoLive() {
  const { profile, refreshProfile } = useAuth();
  const [onAir, setOnAir] = useState<boolean>(Boolean(profile?.on_air));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setOnAir(Boolean(profile?.on_air));
  }, [profile?.on_air]);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    const next = !onAir;
    setOnAir(next);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ on_air: next }),
      });
      if (!res.ok) throw new Error("Failed");
      await refreshProfile();
    } catch {
      setOnAir(!next);
    } finally {
      setBusy(false);
    }
  };

  return { onAir, toggle, busy };
}

function GoLiveButton({ compact = false }: { compact?: boolean }) {
  const { isLoggedIn } = useAuth();
  const { onAir, toggle, busy } = useGoLive();

  if (!isLoggedIn) {
    return (
      <Link href="/register" className={cn("qrz-btn qrz-btn--primary", compact ? "qrz-btn--sm" : "qrz-btn--sm px-4")}>
        <Radio className="w-4 h-4" />
        Go Live
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      className={cn(
        "qrz-btn qrz-btn--sm",
        onAir ? "qrz-btn--ghost !border-cyan/60 text-cyan" : "qrz-btn--primary",
        !compact && "px-4"
      )}
      aria-pressed={onAir}
    >
      {onAir ? <span className="qrz-live-dot" /> : <Radio className="w-4 h-4" />}
      {onAir ? "On air" : "Go Live"}
    </button>
  );
}

function UserMenu() {
  const router = useRouter();
  const { profile, isLoggedIn, canAccessAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  if (!isLoggedIn || !profile) {
    return (
      <Link
        href="/login"
        className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-gray-700 hover:text-white px-3 h-9 rounded-full hover:bg-white/5"
      >
        <LogIn className="w-4 h-4" />
        Sign in
      </Link>
    );
  }

  const items = [
    { href: "/card", icon: CreditCard, label: "My digital card" },
    { href: "/profile/edit", icon: UserPen, label: "Edit profile" },
    { href: "/network", icon: Users, label: "My network" },
    { href: "/analytics", icon: BarChart3, label: "Analytics" },
    { href: "/download", icon: Download, label: "Download app" },
    { href: "/developer", icon: KeyRound, label: "Developer API" },
    ...(canAccessAdmin ? [{ href: "/admin", icon: Shield, label: "Admin panel" }] : []),
    { href: "/settings", icon: Settings, label: "Settings" },
  ];

  const logout = async () => {
    await supabase.auth.signOut();
    setOpen(false);
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-full pl-0.5 pr-2 h-9 border border-slate-ui/70 hover:border-primary/60 transition-colors"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Image
          src={avatarForCallsign(profile.callsign, profile.avatar_url)}
          alt={profile.callsign}
          width={32}
          height={32}
          className="w-8 h-8 rounded-full object-cover"
        />
        <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-60 qrz-card p-1.5 shadow-2xl shadow-black/50 z-50"
        >
          <div className="px-3 py-2.5 border-b border-gray-200 mb-1">
            <p className="font-display font-semibold text-sm text-gray-900">{profile.callsign}</p>
            <p className="text-xs text-gray-500 truncate">{profile.email}</p>
          </div>
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-gray-700 hover:bg-gray-100 hover:text-white"
            >
              <item.icon className="w-4 h-4 text-gray-500" />
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-red-400 hover:bg-red-500/10 mt-1 border-t border-gray-200"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export function TopNav() {
  const pathname = usePathname();
  const { isLoggedIn } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (hideChrome(pathname)) return null;

  return (
    <header className="sticky top-0 z-40 safe-area-pt border-b border-slate-ui/40 bg-midnight/80 backdrop-blur-xl">
      <div className="max-w-6xl mx-auto flex items-center gap-4 px-4 sm:px-6 h-16">
        <Link href="/" className="shrink-0 flex items-center" aria-label="QRZ home">
          <NavLogo />
        </Link>

        <nav className="hidden lg:flex items-center gap-0.5 ml-2 xl:ml-4">
          {primaryLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "px-2.5 xl:px-3 h-9 inline-flex items-center rounded-full text-sm font-medium transition-colors whitespace-nowrap",
                isActive(pathname, l.href)
                  ? "text-white bg-white/[0.06]"
                  : "text-muted-text hover:text-white"
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <div className="hidden sm:flex items-center gap-0.5 border-r border-slate-ui/50 pr-1.5 mr-0.5">
            <DownloadIcons />
          </div>
          <Link
            href="/search"
            className="w-9 h-9 inline-flex items-center justify-center rounded-full text-gray-600 hover:text-white hover:bg-white/5"
            aria-label="Search operators"
          >
            <Search className="w-[18px] h-[18px]" />
          </Link>
          <Link
            href={isLoggedIn ? "/messages" : "/login?next=/messages"}
            className="relative w-9 h-9 inline-flex items-center justify-center rounded-full text-gray-600 hover:text-white hover:bg-white/5"
            aria-label="Messages and notifications"
          >
            <Bell className="w-[18px] h-[18px]" />
            {isLoggedIn && (
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-primary ring-2 ring-midnight" />
            )}
          </Link>
          <div className="hidden sm:block">
            <GoLiveButton />
          </div>
          <UserMenu />
          <button
            type="button"
            className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-full text-gray-700 hover:bg-white/5"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-ui/40 bg-midnight/95 backdrop-blur-xl">
          <nav className="max-w-6xl mx-auto px-4 py-3 grid grid-cols-2 gap-1.5">
            {primaryLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "px-3 py-2.5 rounded-xl text-sm font-medium",
                  isActive(pathname, l.href)
                    ? "bg-primary/15 text-white"
                    : "text-gray-700 hover:bg-white/5"
                )}
              >
                {l.label}
              </Link>
            ))}
            <div className="col-span-2 flex flex-wrap gap-1 border-t border-slate-ui/40 pt-2 sm:hidden">
              <DownloadIcons labels />
            </div>
            <div className="col-span-2 pt-2 sm:hidden">
              <GoLiveButton compact />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

const bottomItems = [
  { href: "/", icon: Home, label: "Home" },
  { href: "/feed", icon: MessageSquare, label: "Feed" },
  { href: "/add", icon: Plus, label: "Add", isCenter: true },
  { href: "/map", icon: MapIcon, label: "Map" },
  { href: "/qsl", icon: Wallet, label: "QSL" },
];

export function BottomNav() {
  const pathname = usePathname();
  if (hideChrome(pathname)) return null;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 md:hidden safe-area-pb border-t border-slate-ui/50 bg-midnight/90 backdrop-blur-xl">
      <div className="flex items-center justify-around px-1 py-1.5">
        {bottomItems.map((item) => {
          const active =
            item.href === "/add"
              ? pathname.startsWith("/add") || pathname.startsWith("/qsl/send")
              : isActive(pathname, item.href);

          if (item.isCenter) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center -mt-5 px-1"
                aria-label={item.label}
              >
                <span className="w-12 h-12 rounded-full bg-primary flex items-center justify-center shadow-lg shadow-primary/40 ring-4 ring-midnight">
                  <item.icon className="w-6 h-6 text-white" />
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-xl min-w-0 flex-1 max-w-[4.5rem] transition-colors",
                active ? "text-white" : "text-gray-500"
              )}
            >
              <item.icon className={cn("w-5 h-5", active && "text-primary")} />
              <span className="text-[10px] font-medium truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function SiteFooter() {
  const pathname = usePathname();
  if (hideChrome(pathname)) return null;

  const cols = [
    {
      title: "Platform",
      links: [
        { href: "/card", label: "QRZ Card" },
        { href: "/qsl", label: "QSL Wallet" },
        { href: "/repeaters", label: "Repeaters" },
        { href: "/developer", label: "Developer API" },
      ],
    },
    {
      title: "Community",
      links: [
        { href: "/feed", label: "CQ Feed" },
        { href: "/gram", label: "CQ Gram" },
        { href: "/search", label: "Operators" },
        { href: "/map", label: "Live map" },
        { href: "/cluster", label: "DX Cluster" },
        { href: "/aprs", label: "APRS map" },
      ],
    },
    {
      title: "Support",
      links: [
        { href: "/contact", label: "Help Center" },
        { href: "/contact", label: "Contact" },
        { href: "/download", label: "Download app" },
      ],
    },
  ];

  return (
    <footer className="mt-16 border-t border-slate-ui/40 bg-navy/40 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.2fr]">
        <div className="col-span-2 lg:col-span-1">
          <NavLogo />
          <p className="text-sm text-muted-text mt-4 max-w-xs leading-relaxed">
            The radio operator network. Profiles, feeds, QSL cards and a live map for amateur radio operators worldwide.
          </p>
          <span className="qrz-chip mt-4">
            <span className="qrz-live-dot" />
            Operators on air right now
          </span>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-muted-text">{c.title}</p>
            <ul className="mt-4 space-y-2.5">
              {c.links.map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className="text-sm text-gray-700 hover:text-white transition-colors">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {/* Downloads: Log Smith (Windows) + this website as an app */}
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-muted-text">Download</p>
          <a
            href={LOGSMITH_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 block rounded-2xl border border-slate-ui/60 bg-midnight/60 p-3 transition-colors hover:border-primary/60"
            aria-label="Download Log Smith for Windows"
          >
            <LogSmithLogo size={36} />
            <span className="mt-3 flex items-center justify-center gap-1.5 rounded-full bg-primary px-3 py-2 text-xs font-semibold text-white">
              <Download className="h-3.5 w-3.5" />
              Download LogSmith
            </span>
          </a>
          <Link
            href="/download"
            className="mt-2 flex items-center justify-center gap-1.5 rounded-full border border-slate-ui/70 px-3 py-2 text-xs font-semibold text-gray-700 transition-colors hover:border-primary/60 hover:text-white"
          >
            <Globe className="h-3.5 w-3.5" />
            Website app
          </Link>
        </div>
      </div>
      <div className="border-t border-slate-ui/40">
        <p className="max-w-6xl mx-auto px-4 sm:px-6 py-5 text-xs text-muted-text text-center">
          © {new Date().getFullYear()} QRZ. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
