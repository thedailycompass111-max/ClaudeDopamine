import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
export default function Login() {
  const { user, loading } = useAuth();

  if (!loading && user) return <Navigate to="/dashboard" replace />;

  const handleLogin = () => {
    const redirectUrl = window.location.origin + "/dashboard";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col" data-testid="login-screen">
      {/* Top bar */}
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 bg-signal" />
          <span className="label-tag">DOPAMINE // PROTOCOL</span>
        </div>
        <span className="label-tag text-muted-foreground">OPERATOR SYSTEM v1.0</span>
      </div>

      <div className="flex-1 grid md:grid-cols-5">
        {/* Left — hero */}
        <div className="md:col-span-3 border-b-2 md:border-b-0 md:border-r-2 border-black p-8 md:p-16 flex flex-col justify-between min-h-[60vh] md:min-h-[80vh]">
          <div>
            <div className="label-tag text-signal mb-8">CHALLENGE // 05 DAYS</div>
            <h1 className="font-display text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-black uppercase leading-[0.9] tracking-tighter">
              5-DAY<br />
              <span className="text-signal">DOPAMINE</span><br />
              CHALLENGE.
            </h1>
            <p className="mt-8 max-w-md font-mono text-sm leading-relaxed text-muted-foreground">
              A 5-day resistance timeline engineered to crash your dopamine baseline and rebuild it around friction, not cheap stimulation. Commit 3 tasks. Lock the screen. Earn the payoff.
            </p>
          </div>

          <div className="mt-12 border-2 border-black">
            <table className="w-full font-mono text-sm">
              <thead className="bg-black text-white">
                <tr>
                  <th className="text-left label-tag p-3">DAY</th>
                  <th className="text-left label-tag p-3">STATE</th>
                  <th className="text-left label-tag p-3 hidden sm:table-cell">YOUR BRAIN</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["01", "HELL", "SCREAMING FOR PHONE"],
                  ["02", "HELL", "WITHDRAWAL"],
                  ["03", "HELL", "CRACKS FORMING"],
                  ["04", "BASELINE RESET", "WORK = REWARD"],
                  ["05", "MOMENTUM", "YOU RUN THE GAME"],
                ].map(([d, s, b]) => (
                  <tr key={d} className="border-t-2 border-black">
                    <td className="p-3 font-bold">{d}</td>
                    <td className={`p-3 font-bold ${s === "HELL" ? "text-signal" : ""}`}>{s}</td>
                    <td className="p-3 text-muted-foreground hidden sm:table-cell">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right — login */}
        <div className="md:col-span-2 p-8 md:p-12 flex flex-col justify-center">
          <div className="brutal-border hard-shadow bg-white p-8">
            <div className="label-tag mb-2">ENTER THE PROTOCOL</div>
            <h2 className="font-display text-3xl font-black uppercase leading-tight mb-6">
              ONE BUTTON.<br/>NO BACKUP.
            </h2>
            <p className="font-mono text-sm text-muted-foreground mb-8">
              Sign in with Google to begin your 5-day resistance timeline. No credit card. No backup plan.
            </p>
            <button
              onClick={handleLogin}
              data-testid="google-login-btn"
              className="w-full brutal-border bg-black text-white py-4 px-6 font-display text-lg font-black uppercase tracking-wider hover:bg-signal transition-colors duration-150"
            >
              SIGN IN WITH GOOGLE →
            </button>
            <div className="mt-6 text-xs font-mono text-muted-foreground">
              [ DAYS 1–3 WILL FEEL LIKE HELL ]<br/>
              [ DAY 4 TRIGGERS BASELINE RESET ]
            </div>
          </div>
        </div>
      </div>

      <div className="border-t-2 border-black p-4 flex justify-between label-tag text-muted-foreground">
        <span>PHASE_01 // GUT DECISION</span>
        <span className="hidden sm:inline">PHASE_02 // DEPRIVATION 30:00</span>
        <span>PHASE_05 // TSUNAMI</span>
      </div>
    </div>
  );
}
