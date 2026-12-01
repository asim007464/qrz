import { EQSL_PUBLIC_URL, fetchEqslLog } from "@/lib/eqslLogs";

/**
 * "Logs from eQSL.info" — the operator's QSOs logged on eQSL.info / Log Smith.
 * Shown when they linked this site's account on eQSL.info (Linked Accounts).
 * Server component: pass this site's account id (best), email and/or callsign.
 * `own` = the viewer is this operator (shows how to link when not linked yet).
 */
export async function EqslLogSection({
  userId,
  own = true,
  email,
  callsign,
  title = "Logs from eQSL.info",
  limit = 50,
  className = "",
}: {
  userId?: string | null;
  own?: boolean;
  email?: string | null;
  callsign?: string | null;
  title?: string;
  limit?: number;
  className?: string;
}) {
  const log = await fetchEqslLog({ userId, email, callsign }, limit);
  if (!log.configured) return null;
  // Someone else's page: only show a log the operator chose to share here.
  if (!own && (!log.found || log.error)) return null;

  return (
    <section className={`overflow-hidden rounded-2xl border border-sky-400/20 bg-gradient-to-br from-slate-900/80 to-slate-950/90 text-slate-100 shadow-lg ${className}`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3">
        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-black tracking-wider text-sky-300">eQSL</span>
        <h2 className="text-sm font-semibold">{title}</h2>
        {log.found && (
          <span className="text-xs text-slate-400">
            {log.operator?.callsign} · {log.total.toLocaleString("en-US")} QSOs · {log.confirmed.toLocaleString("en-US")} confirmed
          </span>
        )}
        <div className="ml-auto flex items-center gap-3">
          <a href={`${EQSL_PUBLIC_URL}/logsmith`} target="_blank" rel="noreferrer" className="text-xs font-semibold text-slate-300 hover:text-white hover:underline">
            Download Log Smith
          </a>
          <a href={`${EQSL_PUBLIC_URL}/dashboard/logbook`} target="_blank" rel="noreferrer" className="text-xs font-semibold text-sky-300 hover:underline">
            Open on eQSL.info →
          </a>
        </div>
      </div>
      {log.error ? (
        <p className="px-4 py-6 text-center text-sm text-amber-300">Couldn&apos;t reach eQSL.info right now ({log.error}).</p>
      ) : !log.found ? (
        <div className="flex flex-col items-center gap-3 px-4 py-6 text-center text-sm text-slate-300">
          <p>
            <b className="text-white">Show your Log Smith / eQSL.info log here.</b> Open eQSL.info → <b>Linked Accounts</b> and link this account. Your
            whole logbook appears here — earlier QSOs too.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <a
              href={`${EQSL_PUBLIC_URL}/dashboard/linked-accounts`}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-400"
            >
              Link on eQSL.info
            </a>
            <a
              href={`${EQSL_PUBLIC_URL}/logsmith`}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              Download Log Smith
            </a>
          </div>
        </div>
      ) : log.qsos.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-slate-400">No QSOs logged on eQSL.info yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-white/5 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2">Date (UTC)</th>
                <th className="px-3 py-2">Time</th>
                <th className="px-3 py-2">Callsign</th>
                <th className="px-3 py-2">Band</th>
                <th className="px-3 py-2">Mode</th>
                <th className="px-3 py-2">RST S/R</th>
                <th className="px-3 py-2">Grid</th>
                <th className="px-3 py-2">Country</th>
                <th className="px-3 py-2">eQSL</th>
              </tr>
            </thead>
            <tbody>
              {log.qsos.map((q) => (
                <tr key={q.id} className="border-t border-white/5 hover:bg-white/5">
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">{q.qso_date}</td>
                  <td className="px-3 py-2 tabular-nums">{String(q.qso_time ?? "").slice(0, 5)}</td>
                  <td className="px-3 py-2 font-semibold text-sky-200">{q.callsign}</td>
                  <td className="px-3 py-2">{q.band ?? "—"}</td>
                  <td className="px-3 py-2">{q.mode ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                    {q.rst_sent ?? "—"} / {q.rst_rcvd ?? "—"}
                  </td>
                  <td className="px-3 py-2">{q.grid ?? "—"}</td>
                  <td className="px-3 py-2">{q.entity ?? "—"}</td>
                  <td className={`px-3 py-2 font-semibold ${q.status === "CONFIRMED" ? "text-green-400" : "text-amber-300"}`}>
                    {q.status === "CONFIRMED" ? "Confirmed" : "Pending"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
