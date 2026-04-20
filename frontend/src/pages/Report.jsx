import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../lib/api";

export default function Report() {
  const navigate = useNavigate();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await apiClient.get("/report/me");
        setReport(data);
      } finally { setLoading(false); }
    })();
  }, []);

  const downloadJSON = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dopamine-report-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPDF = () => {
    // Simple printable HTML → user uses browser Print → Save as PDF
    const w = window.open("", "_blank");
    const html = `<!doctype html><html><head><title>Dopamine Report</title>
      <style>
        body { font-family: 'Courier New', monospace; max-width: 800px; margin: 40px auto; padding: 20px; color: #000; }
        h1, h2 { font-family: 'Arial Black', sans-serif; text-transform: uppercase; letter-spacing: -0.02em; }
        h1 { font-size: 48px; border-bottom: 4px solid #FF331F; padding-bottom: 12px; }
        h2 { font-size: 24px; margin-top: 32px; border-top: 2px solid #000; padding-top: 12px; }
        .tag { color: #888; font-size: 10px; letter-spacing: 0.2em; text-transform: uppercase; }
        .stat { display: inline-block; border: 2px solid #000; padding: 12px 16px; margin: 6px; min-width: 120px; }
        .stat-val { font-size: 32px; font-weight: 900; font-family: 'Arial Black', sans-serif; }
        pre { white-space: pre-wrap; background: #f5f5f5; padding: 16px; border: 2px solid #000; }
        @media print { body { margin: 20px; } }
      </style></head><body>
      <div class="tag">DOPAMINE LOADING PROTOCOL // PROGRESS REPORT</div>
      <h1>${report.user.name}</h1>
      <div class="tag">Day ${report.user.day_number} of the resistance // Generated ${new Date(report.generated_at).toLocaleString()}</div>

      <h2>The Reset Plan</h2>
      <div><strong>${report.reset_plan?.headline || ""}</strong></div>
      <p>${report.reset_plan?.diagnosis || ""}</p>

      <h2>Totals</h2>
      <div class="stat"><div class="tag">Pomodoros</div><div class="stat-val">${report.totals.pomodoros}</div></div>
      <div class="stat"><div class="tag">Focus Min</div><div class="stat-val">${report.totals.focus_minutes}</div></div>
      <div class="stat"><div class="tag">Deposits</div><div class="stat-val">${report.totals.deposits}</div></div>
      <div class="stat"><div class="tag">Clean Days</div><div class="stat-val">${report.totals.clean_days}</div></div>
      <div class="stat"><div class="tag">Avg Feel</div><div class="stat-val">${report.totals.avg_feeling}</div></div>

      ${report.ai_narrative ? `<h2>AI Analyst Narrative</h2><pre>${report.ai_narrative}</pre>` : ""}

      <h2>Recent Reflections</h2>
      ${(report.recent_reflections || []).map(r => `<div style="border-left:4px solid #FF331F;padding:8px 16px;margin:12px 0;"><div class="tag">${r.date} // Feeling ${r.feeling_rating}/5</div><div>${r.text}</div></div>`).join("")}

      <h2>Bug Counts</h2>
      <pre>${JSON.stringify(report.bug_counts, null, 2)}</pre>

      </body></html>`;
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 300);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center label-tag ticker-blink">GENERATING REPORT</div>;
  if (!report) return null;

  return (
    <div className="min-h-screen bg-background" data-testid="report-screen">
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-signal" />
          <span className="label-tag">PROGRESS REPORT</span>
        </div>
        <button onClick={() => navigate("/dashboard")} className="label-tag hover:text-signal" data-testid="report-back">← DASHBOARD</button>
      </div>

      <div className="px-6 md:px-12 py-10 max-w-4xl">
        <div className="label-tag text-muted-foreground mb-3">DAY {String(report.user.day_number).padStart(2,"0")} OF THE RESISTANCE</div>
        <h1 className="font-display text-4xl md:text-6xl font-black uppercase leading-[0.95] tracking-tighter">
          {report.reset_plan?.headline || "YOUR PROGRESS REPORT"}
        </h1>

        <div className="mt-8 grid grid-cols-2 md:grid-cols-5 gap-0 brutal-border">
          <Stat label="POMODOROS" val={report.totals.pomodoros} />
          <Stat label="FOCUS MIN" val={report.totals.focus_minutes} b />
          <Stat label="DEPOSITS" val={report.totals.deposits} b />
          <Stat label="CLEAN DAYS" val={report.totals.clean_days} b />
          <Stat label="AVG FEEL" val={`${report.totals.avg_feeling}/5`} b />
        </div>

        {report.is_paid ? (
          <>
            <div className="mt-10 brutal-border bg-black text-white p-6" data-testid="ai-narrative">
              <div className="label-tag text-signal mb-3">AI ANALYST NARRATIVE</div>
              <div className="font-mono text-sm md:text-base leading-relaxed whitespace-pre-wrap">
                {report.ai_narrative}
              </div>
            </div>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <button onClick={downloadPDF} data-testid="download-pdf-btn" className="brutal-border bg-signal text-white px-6 py-4 font-display text-lg font-black uppercase hard-shadow hover:bg-black transition-colors">
                ↓ DOWNLOAD AS PDF
              </button>
              <button onClick={downloadJSON} data-testid="download-json-btn" className="brutal-border bg-black text-white px-6 py-4 font-display text-lg font-black uppercase hover:bg-signal transition-colors">
                ↓ DOWNLOAD AS JSON
              </button>
            </div>
          </>
        ) : (
          <div className="mt-10 brutal-border bg-signal text-white p-6 hard-shadow" data-testid="report-paywall">
            <div className="label-tag text-white/80">LOCKED // PRO REQUIRED</div>
            <div className="font-display text-3xl md:text-4xl font-black uppercase mt-2 leading-tight">
              {report.paywall.message}
            </div>
            <button onClick={() => navigate("/pricing")} data-testid="paywall-unlock-btn" className="mt-6 brutal-border border-white bg-black text-white px-6 py-4 font-display text-lg font-black uppercase hover:bg-white hover:text-signal transition-colors">
              UNLOCK PRO FOR ₹199 →
            </button>
          </div>
        )}

        {report.recent_reflections?.length > 0 && (
          <div className="mt-10">
            <div className="label-tag text-muted-foreground mb-3">RECENT REFLECTIONS</div>
            <div className="brutal-border">
              {report.recent_reflections.map((r, i) => (
                <div key={r.reflection_id || i} className={`p-4 ${i>0?"border-t-2 border-black":""}`}>
                  <div className="flex items-center justify-between">
                    <span className="label-tag">{r.date} // FEELING {r.feeling_rating}/5</span>
                    <span className="label-tag text-muted-foreground">{r.context}</span>
                  </div>
                  <div className="mt-2 font-mono text-sm">{r.text}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, val, b }) {
  return (
    <div className={`p-5 ${b ? "border-l-2 border-black" : ""}`}>
      <div className="label-tag text-muted-foreground">{label}</div>
      <div className="font-display text-3xl md:text-4xl font-black mt-1">{val}</div>
    </div>
  );
}
