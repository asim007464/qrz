"use client";

import Link from "next/link";
import { Activity, ChevronRight, Radio, CreditCard, ExternalLink, PenSquare } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { OPENREPEATER_SITE } from "@/lib/openRepeater";

const options = [
  {
    href: "/add/post",
    icon: PenSquare,
    title: "Make Post",
    description: "Share an update, photo, or CQ call on the CQ Feed.",
    color: "from-ham-purple to-violet-500",
  },
  {
    href: "/qsl/send",
    icon: CreditCard,
    title: "Send QSL Card",
    description: "Create and send a digital QSL card to another operator.",
    color: "from-ham-purple to-ham-accent",
  },
  {
    href: "/repeaters",
    icon: Radio,
    title: "Browse Repeaters",
    description: "Search the worldwide repeater list from Open Repeater.",
    color: "from-qsl-teal to-ham-accent",
  },
];

export default function AddPage() {
  return (
    <AppShell>
      <PageHeader title="Add" backHref="/" />

      <p className="text-sm text-gray-600 mb-4">What would you like to do?</p>

      {/* Live DX Cluster — opens the Cluster page */}
      <Link href="/cluster" className="mb-3 block">
        <Card className="relative flex items-center gap-4 overflow-hidden border-primary/50 bg-gradient-to-r from-primary/20 via-primary/5 to-transparent transition-colors hover:border-cyan/60">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-cyan">
            <Activity className="h-7 w-7 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-2 font-semibold text-ham-purple">
              See the DX Cluster
              <span className="inline-flex items-center gap-1 rounded-full bg-green-500/15 px-2 py-0.5 text-[10px] font-bold text-green-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" /> LIVE
              </span>
            </h3>
            <p className="mt-0.5 text-sm text-gray-500">Live DX spots from theDXflow cluster, by band and mode.</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-gray-400" />
        </Card>
      </Link>

      <div className="space-y-3">
        {options.map((opt) => (
          <Link key={opt.href} href={opt.href}>
            <Card className="flex items-center gap-4 hover:border-ham-accent/40 transition-colors cursor-pointer">
              <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${opt.color} flex items-center justify-center shrink-0`}>
                <opt.icon className="w-7 h-7 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-ham-purple">{opt.title}</h3>
                <p className="text-sm text-gray-500 mt-0.5">{opt.description}</p>
              </div>
            </Card>
          </Link>
        ))}

        <a
          href={`${OPENREPEATER_SITE}/add`}
          target="_blank"
          rel="noopener noreferrer"
          className="block"
        >
          <Card className="flex items-center gap-4 hover:border-ham-accent/40 transition-colors">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-qsl-orange flex items-center justify-center shrink-0">
              <ExternalLink className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-ham-purple">Add Repeater on Open Repeater</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                Submit a new repeater listing to the Open Repeater database.
              </p>
            </div>
          </Card>
        </a>
      </div>
    </AppShell>
  );
}
