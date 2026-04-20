import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../lib/api";

const RAZORPAY_KEY = process.env.REACT_APP_RAZORPAY_KEY_ID;

function loadRazorpayScript() {
  return new Promise(resolve => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export default function Pricing() {
  const navigate = useNavigate();
  const [sub, setSub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  const refresh = async () => {
    const { data } = await apiClient.get("/subscription/me");
    setSub(data);
    return data;
  };

  useEffect(() => {
    (async () => {
      try { await refresh(); } finally { setLoading(false); }
    })();
  }, []);

  const startPayment = async () => {
    setError("");
    setPaying(true);
    try {
      const ok = await loadRazorpayScript();
      if (!ok) { setError("Razorpay failed to load. Check your connection."); setPaying(false); return; }

      const { data: order } = await apiClient.post("/payment/create-order", {});
      const options = {
        key: order.key_id || RAZORPAY_KEY,
        amount: order.amount,
        currency: order.currency,
        name: "Dopamine Loading Protocol",
        description: "PRO Quarterly — 3 months of full access",
        order_id: order.order_id,
        handler: async (resp) => {
          try {
            await apiClient.post("/payment/verify", {
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            await refresh();
            navigate("/dashboard");
          } catch (e) {
            setError("Payment verification failed. If amount was debited, it will be refunded in 5–7 days.");
          } finally {
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
        theme: { color: "#FF331F" },
      };
      const rp = new window.Razorpay(options);
      rp.on("payment.failed", () => {
        setError("Payment failed. Try again or use a different method.");
        setPaying(false);
      });
      rp.open();
    } catch (e) {
      setError(e.response?.data?.detail || "Could not start payment");
      setPaying(false);
    }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center label-tag ticker-blink">LOADING PLANS</div>;

  return (
    <div className="min-h-screen bg-background" data-testid="pricing-screen">
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-signal" />
          <span className="label-tag">DOPAMINE // PROTOCOL // PRICING</span>
        </div>
        <button onClick={() => navigate("/dashboard")} className="label-tag hover:text-signal" data-testid="pricing-back">← DASHBOARD</button>
      </div>

      <div className="px-6 md:px-12 py-12 max-w-4xl">
        <div className="label-tag text-signal mb-4">UNLOCK PRO</div>
        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-[0.9] tracking-tighter">
          ONE LATTE.<br/><span className="text-signal">3 MONTHS</span> OF DEEP WORK.
        </h1>
        <p className="mt-6 font-mono text-sm md:text-base text-muted-foreground max-w-2xl leading-relaxed">
          PRO unlocks the AI-generated Progress Reports (weekly narrative + downloadable), unlimited Diagnostic Teardowns, and full Reset Plan history. One payment. No subscription traps.
        </p>

        {sub?.active && (
          <div className="mt-8 brutal-border bg-black text-white p-6" data-testid="sub-active-card">
            <div className="label-tag text-white/60">PRO // ACTIVE</div>
            <div className="font-display text-3xl font-black mt-2">YOU'RE IN.</div>
            <div className="label-tag mt-2 text-white/60">EXPIRES {new Date(sub.expires_at).toLocaleDateString()}</div>
          </div>
        )}

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-0 brutal-border">
          <div className="p-8 md:border-r-2 border-black">
            <div className="label-tag text-muted-foreground">FREE</div>
            <div className="font-display text-5xl font-black mt-3">₹0</div>
            <div className="label-tag mt-2">FOREVER</div>
            <ul className="mt-6 font-mono text-sm space-y-3">
              <li>• Full 5-Day Dopamine Challenge</li>
              <li>• All phases (Deprivation, Pomodoro, Break, Tsunami)</li>
              <li>• Diagnostic Teardown</li>
              <li>• Strategic Recovery</li>
              <li>• Onboarding Quiz + Reset Plan</li>
              <li>• Export raw data (JSON)</li>
              <li>• <span className="text-muted-foreground">Report: basic stats only (no AI narrative)</span></li>
            </ul>
          </div>
          <div className="p-8 bg-black text-white hard-shadow-red">
            <div className="flex items-center gap-2">
              <span className="label-tag text-signal">PRO</span>
              <span className="label-tag bg-signal text-white px-2 py-1">MOST POPULAR</span>
            </div>
            <div className="font-display text-5xl font-black mt-3 text-signal">₹199</div>
            <div className="label-tag mt-2 text-white/70">FOR 3 MONTHS // JUST ₹{sub?.price_per_day_inr || 2.21} / DAY</div>
            <ul className="mt-6 font-mono text-sm space-y-3">
              <li>• <span className="text-signal font-bold">EVERYTHING in FREE</span></li>
              <li>• AI-written Progress Reports (weekly)</li>
              <li>• Downloadable PDF reports</li>
              <li>• Unlimited Diagnostic AI overrides</li>
              <li>• Priority feature access</li>
              <li>• Full Reset Plan history</li>
            </ul>
            {!sub?.active && (
              <button
                onClick={startPayment}
                disabled={paying}
                data-testid="razorpay-pay-btn"
                className="mt-8 w-full brutal-border border-white bg-signal text-white py-4 font-display text-xl font-black uppercase hover:bg-white hover:text-signal transition-colors disabled:opacity-40"
              >
                {paying ? "OPENING RAZORPAY..." : "PAY ₹199 // UNLOCK PRO"}
              </button>
            )}
            <div className="mt-3 label-tag text-white/50 text-center">UPI // CARDS // NET BANKING // WALLETS</div>
          </div>
        </div>

        {error && <div className="mt-6 brutal-border bg-signal text-white p-4 label-tag" data-testid="pricing-error">{error}</div>}

        <div className="mt-10 label-tag text-muted-foreground max-w-2xl">
          [ ONE-TIME PAYMENT. 90 DAYS OF PRO. NO AUTO-RENEWAL. NO TRAPS. PAY AGAIN IF YOU LOVE IT. ]
        </div>
      </div>
    </div>
  );
}
