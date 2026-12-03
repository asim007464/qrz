"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { AppIcon } from "@/components/AppIcon";
import { Download, MonitorDown } from "lucide-react";
import { LOGSMITH_URL, LogSmithLogo, SITE_APP_URL } from "@/components/LogSmithLogo";
import { useSiteCopy } from "@/hooks/useSiteCopy";

function startDownload(href: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.setAttribute("download", filename);
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function DownloadPageContent() {
  const searchParams = useSearchParams();
  const platform = searchParams.get("platform") || undefined;
  const { t } = useSiteCopy();

  useEffect(() => {
    if (platform === "android") {
      startDownload("/download/android-apk", "QRZ.apk");
    }
  }, [platform]);

  return (
    <AppShell>
      <PageHeader title={t("download.title")} backHref="/menu" />

      <div className="space-y-4">
        <Card className="overflow-hidden p-0">
          <div className="gradient-purple p-5 text-white">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-widest text-white/70">
                  {t("download.eyebrow")}
                </p>
                <h2 className="text-xl sm:text-2xl font-bold mt-1">
                  {t("download.headline")}
                </h2>
                <p className="text-sm text-white/80 mt-2">{t("download.body")}</p>
              </div>
              <AppIcon size={72} className="shrink-0 shadow-lg border border-white/20" />
            </div>
          </div>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-4">
            <div className="flex items-center gap-3 mb-3">
              <AppIcon size={44} />
              <div>
                <h3 className="font-semibold text-ham-purple text-sm uppercase tracking-widest">
                  {t("download.android_title")}
                </h3>
                <p className="text-xs text-gray-500">{t("download.android_subtitle")}</p>
              </div>
            </div>
            <p className="text-sm text-gray-600">{t("download.android_body")}</p>
            <div className="mt-4">
              <Button
                size="lg"
                className="w-full"
                onClick={() => startDownload("/download/android-apk", "QRZ.apk")}
              >
                {t("download.android_cta")}
              </Button>
            </div>
            <p className="text-xs text-gray-500 mt-3">
              After download, open the APK and allow install from this browser if Android asks.
            </p>
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              <p className="font-semibold mb-1">{t("download.play_protect_title")}</p>
              <p className="text-xs leading-relaxed mb-2">{t("download.play_protect_body")}</p>
              <ol className="list-decimal list-inside space-y-1 text-xs">
                <li>{t("download.play_protect_step1")}</li>
                <li>{t("download.play_protect_step2")}</li>
                <li>{t("download.play_protect_step3")}</li>
              </ol>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-3 mb-3">
              <AppIcon size={44} />
              <div>
                <h3 className="font-semibold text-ham-purple text-sm uppercase tracking-widest">
                  {t("download.ios_title")}
                </h3>
                <p className="text-xs text-gray-500">{t("download.ios_subtitle")}</p>
              </div>
            </div>
            <p className="text-sm text-gray-600">{t("download.ios_body")}</p>
            <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600">
              <p className="font-medium text-ham-purple mb-1">Add to Home Screen</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>Open Safari on iPhone.</li>
                <li>Tap Share → Add to Home Screen.</li>
                <li>Tap Add to install QRZ.</li>
              </ol>
            </div>
          </Card>
        </div>

        {/* Windows desktop apps — download straight away */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="flex flex-col p-4">
            <div className="flex items-center gap-3">
              <AppIcon size={44} />
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-widest text-ham-purple">QRZ.info for Windows</h3>
                <p className="text-xs text-gray-500">Desktop app · Windows 10 / 11</p>
              </div>
            </div>
            <p className="mt-3 flex-1 text-sm text-gray-600">
              QRZ.info in its own window with a desktop icon and Start-menu entry. Always up to date, stays signed in.
            </p>
            <a
              href={SITE_APP_URL}
              download
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0a58ea] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2f74f0]"
            >
              <MonitorDown className="h-4 w-4" /> Download for Windows
            </a>
          </Card>
          <Card className="flex flex-col p-4">
            <div className="flex items-center gap-3">
              <LogSmithLogo height={20} />
              <p className="text-xs text-gray-500">Logger · Windows 10 / 11</p>
            </div>
            <p className="mt-3 flex-1 text-sm text-gray-600">
              Desktop logger with DX cluster, propagation and map. Log a QSO once and it shows on QRZ.info, theDXflow,
              QSO Dates and eQSL.info — every site you link in Log Smith → Linked Accounts.
            </p>
            <a
              href={LOGSMITH_URL}
              download
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0a58ea] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2f74f0]"
            >
              <Download className="h-4 w-4" /> Download LogSmith
            </a>
          </Card>
        </div>
        <p className="text-center text-xs text-gray-500">
          Windows may show &quot;Windows protected your PC&quot; the first time — click <b>More info → Run anyway</b>.
        </p>
      </div>
    </AppShell>
  );
}

export default function DownloadPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <PageHeader title="Download the App" backHref="/menu" />
          <p className="text-sm text-gray-500">Loading…</p>
        </AppShell>
      }
    >
      <DownloadPageContent />
    </Suspense>
  );
}
