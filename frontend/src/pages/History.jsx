import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../lib/api";

export default function History() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await apiClient.get("/history");
        setData(data);
      } finally { setLoading(false); }
    })();
  }, []);

  const onExport = async () => {
    setExporting(true);
    try {
      const { data } = await apiClient.get("/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dopamine-protocol-backup-${new Date().toISOString().slice(0,10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center label-tag ticker-blink">LOADING HISTORY</div>;

  const days = data?.days || [];
  const streak = data?.streak || 0;

  return (
    <div className="min-h-screen bg-background" data-testid="history-screen">
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 bg-signal" />
          <span className="label-tag">OPERATOR // HISTORY</span>
        </div>
        <button onClick={() => navigate("/dashboard")} className="label-tag hover:text-signal" data-testid="nav-back-dashboard">← DASHBOARD</button>
      </div>

      <div className="px-6 md:px-12 py-10">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <div>
            <div className="label-tag text-muted-foreground mb-4">RESISTANCE TIMELINE // LAST 30 DAYS</div>
            <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-[0.9] tracking-tighter">
              STREAK: <span className="text-signal">{streak}</span>
            </h1>
          </div>
          <button
            onClick={onExport}
            disabled={exporting}
            data-testid="export-data-btn"
            className="brutal-border bg-black text-white px-6 py-4 font-display text-lg font-black uppercase hover:bg-signal transition-colors hard-shadow-sm disabled:opacity-40"
          >
            {exporting ? "EXPORTING..." : "↓ EXPORT MY DATA (.JSON)"}
          </button>
        </div>
        <div className="mt-3 label-tag text-muted-foreground max-w-xl">
          [ DOWNLOAD A COMPLETE BACKUP OF YOUR STREAKS, TASKS, AND HISTORY. KEEP IT SAFE — IT WORKS REGARDLESS OF SUBSCRIPTION STATUS. ]
        </div>

        {/* Drift totals */}
        <div className="mt-10 grid grid-cols-3 brutal-border" data-testid="drift-totals">
          <div className="p-6 border-r-2 border-black">
            <div className="label-tag text-muted-foreground">CLEAN DAYS</div>
            <div className="font-display text-4xl md:text-5xl font-black mt-2" data-testid="clean-days">{data?.drift_totals?.clean_days || 0}</div>
            <div className="label-tag mt-1 text-muted-foreground">NO SKIPS, NO RESETS</div>
          </div>
          <div className="p-6 border-r-2 border-black">
            <div className="label-tag text-muted-foreground">TOTAL SKIPS</div>
            <div className={`font-display text-4xl md:text-5xl font-black mt-2 ${(data?.drift_totals?.total_skips || 0) > 0 ? "text-signal" : ""}`} data-testid="total-skips">{data?.drift_totals?.total_skips || 0}</div>
            <div className="label-tag mt-1 text-muted-foreground">DEPRIVATION SKIPPED</div>
          </div>
          <div className="p-6">
            <div className="label-tag text-muted-foreground">TOTAL RESETS</div>
            <div className={`font-display text-4xl md:text-5xl font-black mt-2 ${(data?.drift_totals?.total_resets || 0) > 0 ? "text-signal" : ""}`} data-testid="total-resets">{data?.drift_totals?.total_resets || 0}</div>
            <div className="label-tag mt-1 text-muted-foreground">DAYS WIPED</div>
          </div>
        </div>

        <div className="mt-10 brutal-border">
          <table className="w-full font-mono text-sm">
            <thead className="bg-black text-white">
              <tr>
                <th className="text-left label-tag p-3">DATE</th>
                <th className="text-left label-tag p-3">DAY</th>
                <th className="text-left label-tag p-3">DONE</th>
                <th className="text-left label-tag p-3">DRIFT</th>
                <th className="text-left label-tag p-3 hidden md:table-cell">TASKS</th>
              </tr>
            </thead>
            <tbody>
              {days.length === 0 && (
                <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No protocol history yet.</td></tr>
              )}
              {days.map(d => {
                const done = d.tasks?.filter(t => t.completed).length || 0;
                const total = d.tasks?.length || 0;
                const allDone = total > 0 && done === total;
                const skips = d.skip_count || 0;
                const resets = d.reset_count || 0;
                const drift = skips + resets;
                return (
                  <tr key={d.date} className="border-t-2 border-black" data-testid={`history-row-${d.date}`}>
                    <td className="p-3 font-bold">{d.date}</td>
                    <td className="p-3">{String(d.day_number).padStart(2,"0")}</td>
                    <td className={`p-3 font-bold ${allDone ? "text-signal" : ""}`}>{done}/{total || 3}</td>
                    <td className="p-3" data-testid={`drift-${d.date}`}>
                      {drift === 0 ? (
                        <span className="label-tag text-muted-foreground">CLEAN</span>
                      ) : (
                        <span className="flex flex-wrap gap-1">
                          {skips > 0 && <span className="label-tag bg-signal text-white px-2 py-1">SKIP×{skips}</span>}
                          {resets > 0 && <span className="label-tag bg-black text-white px-2 py-1">RESET×{resets}</span>}
                        </span>
                      )}
                    </td>
                    <td className="p-3 hidden md:table-cell text-muted-foreground truncate max-w-md">
                      {d.tasks?.map(t => t.text).join(" // ") || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
