import { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import {
  LineChart, Line, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";

const NGROK_URL = "https://reverend-promoter-scolding.ngrok-free.dev";

const TOOLS = [
  { label: "Invoke forecast endpoint", sub: "DeepAR · 3 months windows",       duration: 950  },
  { label: "Compute error metrics",    sub: "MAPE · RMSE · per period",        duration: 1100 },
  // { label: "Cluster error patterns",   sub: "k-means · direction + magnitude", duration: 1050 },
];
const TOTAL_ANIM_MS = TOOLS.reduce((s, t) => s + t.duration, 0) + 500;

function injectStyles() {
  if (document.getElementById("dx3-styles")) return;
  const s = document.createElement("style");
  s.id = "dx3-styles";
  s.textContent = `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
    @keyframes dx3-spin  { to { transform: rotate(360deg); } }
    @keyframes dx3-up    { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
    @keyframes dx3-bar   { from { width: 0; } }
    @keyframes dx3-blink { 0%,100%{opacity:1} 50%{opacity:.15} }
    @keyframes dx3-fade  { from{opacity:0} to{opacity:1} }
    @keyframes dx3-shimmer {
      0%  { background-position: -600px 0; }
      100%{ background-position:  600px 0; }
    }
    .dx3-skel {
      background: linear-gradient(90deg,rgba(255,255,255,.04) 25%,rgba(255,255,255,.07) 50%,rgba(255,255,255,.04) 75%);
      background-size: 600px 100%;
      animation: dx3-shimmer 1.4s infinite linear;
      border-radius: 4px;
    }
    .dx3-card {
      transition: box-shadow .18s ease, transform .18s ease;
      cursor: pointer;
    }
    .dx3-card:hover {
      box-shadow: 0 4px 20px rgba(0,0,0,.2) !important;
      transform: translateY(-1px);
    }
    .dx3-row:hover { background: rgba(255,255,255,.03) !important; }
  `;
  document.head.appendChild(s);
}

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "rgba(8,13,26,.97)", borderRadius: 10, padding: "11px 14px",
      boxShadow: "0 8px 28px rgba(0,0,0,.5)", border: "1px solid rgba(148,163,210,.15)",
    }}>
      <div style={{ fontSize: 10, color: "rgba(255,255,255,.3)", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 8 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <div style={{ width: 6, height: 6, borderRadius: "50%", background: p.color, boxShadow: `0 0 5px ${p.color}`, flexShrink: 0 }} />
          <span style={{ fontSize: 11, color: "rgba(255,255,255,.5)", flex: 1 }}>{p.name}</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#fff", paddingLeft: 16, fontVariantNumeric: "tabular-nums" }}>
            {typeof p.value === "number" ? p.value.toLocaleString() : p.value}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function Diagnosis() {
  const { filters } = useOutletContext();

  const [diagnosis,    setDiagnosis]    = useState([]);
  const [adjustments,  setAdjustments]  = useState([]);   // ← real adjustment_agent data
  const [phase,        setPhase]        = useState("idle");
  const [toolStep,     setToolStep]     = useState(-1);
  const [cardVisible,  setCardVisible]  = useState([]);
  const [expandedIdx,  setExpandedIdx]  = useState(null);
  const [revealed,     setRevealed]     = useState(false);

  const itemId = [filters.SKU, filters.Channel, filters.City, filters.Distributor]
    .filter(Boolean).join("_");

  const isLoading = phase === "loading";
  const isDone    = phase === "done";

  useEffect(() => { injectStyles(); }, []);
  useEffect(() => { if (itemId) runDiagnosis(); }, [itemId]);

  useEffect(() => {
    if (phase !== "loading") return;
    if (toolStep < 0 || toolStep >= TOOLS.length - 1) return;
    const t = setTimeout(() => setToolStep(s => s + 1), TOOLS[toolStep].duration);
    return () => clearTimeout(t);
  }, [toolStep, phase]);

  useEffect(() => {
    if (phase !== "done") return;
    setTimeout(() => setRevealed(true), 100);
    diagnosis.forEach((_, i) =>
      setTimeout(() => setCardVisible(v => { const n = [...v]; n[i] = true; return n; }), 300 + i * 80)
    );
  }, [phase, diagnosis]);

  const runDiagnosis = async () => {
    setPhase("loading");
    setToolStep(0);
    setCardVisible([]);
    setExpandedIdx(null);
    setRevealed(false);

    const apiCall = fetch(`${NGROK_URL}/get_agent_outputs?item_id=${itemId}`, {
      headers: { "ngrok-skip-browser-warning": "true" },
    }).then(r => r.json()).catch(() => null);

    const animTimer = new Promise(r => setTimeout(r, TOTAL_ANIM_MS));
    const [data] = await Promise.all([apiCall, animTimer]);

    if (data) {
      setDiagnosis(data.diagnosis_agent   || []);
      setAdjustments(data.adjustment_agent || []);  // ← fetch real adjusted forecasts
    }
    setPhase("done");
  };

  /* ── Derived stats — all from real data ── */
  const severe   = diagnosis.filter(d => Math.abs(d.DeviationPct ?? 0) > 15).length;
  const moderate = diagnosis.length - severe;
  const avgDev   = diagnosis.length
    ? (diagnosis.reduce((s, d) => s + Math.abs(d.DeviationPct ?? 0), 0) / diagnosis.length).toFixed(1)
    : null;

  /* ── Overall accuracy from real deviations ── */
  const overallAccuracy = diagnosis.length
    ? Math.max(0, Math.round(100 - parseFloat(avgDev || 0))).toString() + "%"
    : "—";

  /* ── Worst period — month with highest absolute deviation ── */
  const worstItem = diagnosis.length
    ? diagnosis.reduce((w, d) =>
        Math.abs(d.DeviationPct ?? 0) > Math.abs(w.DeviationPct ?? 0) ? d : w,
        diagnosis[0])
    : null;
  const worstAccuracy = worstItem
    ? Math.max(0, Math.round(100 - Math.abs(worstItem.DeviationPct ?? 0))).toString() + "%"
    : "—";
  const worstMonth = worstItem?.Month ?? "—";

  /* ── Build adjustment lookup map by month ── */
  const adjByMonth = {};
  for (const a of adjustments) {
    if (a.Month) adjByMonth[a.Month] = a;
  }

  /* ── Chart data — Original / Actual / Adjusted — all from real backend ── */
  const forecastData = diagnosis.slice(0, 8).map(d => {
    const adj = adjByMonth[d.Month];
    return {
      month:    d.Month,
      original: Math.round(d.Forecast ?? 0),          // real original forecast
      actual:   Math.round(d.Actual   ?? 0),          // real actual sales
      adjusted: adj
        ? Math.round(adj.Adjusted_Forecast ?? 0)      // real adjusted forecast from adjustment_agent
        : Math.round(d.Forecast ?? 0),                // fallback to original if no adjustment exists
    };
  });

  /* ── Heatmap sorted ── */
  const heatData = [...diagnosis]
    .sort((a, b) => (a.Month || "").localeCompare(b.Month || ""))
    .slice(0, 24);

  const devColor = (dev) => {
    const a = Math.abs(dev);
    if (a > 25) return "#C8332A";
    if (a > 15) return "#E8593C";
    if (a > 8)  return "#E8A23C";
    return "#2D9B6F";
  };

  return (
    <div className="mm-page" style={{ fontFamily: "'Inter',sans-serif" }}>

      {/* ══ LEFT ══ */}
      <div className="mm-main">

        {/* Hero */}
        <div style={{ marginBottom: 28, animation: "dx3-up .4s ease both" }}>
          <div style={{
            fontSize: 10, fontWeight: 700, letterSpacing: "0.12em",
            textTransform: "uppercase", color: "var(--mm-accent)",
            marginBottom: 10, display: "flex", alignItems: "center", gap: 7,
          }}>
            <span style={{
              width: 5, height: 5, borderRadius: "50%",
              background: "var(--mm-accent)", display: "inline-block",
              animation: isDone ? "dx3-fade 1s ease infinite alternate" : "none",
            }} />
            Agent 2 of 3 · Diagnosis
          </div>
          <h1 style={{
            fontSize: 28, fontWeight: 800, letterSpacing: "-0.03em",
            color: "var(--mm-text)", lineHeight: 1.2, marginBottom: 10,
          }}>
            Where does the model<br />systematically fail?
          </h1>
          <p style={{
            fontSize: 13, color: "var(--mm-text-muted)", lineHeight: 1.7,
            maxWidth: 500, fontWeight: 400,
          }}>
            Backtesting against historical actuals. The Diagnosis agent clusters errors by
            pattern and surfaces structural gaps — not just accuracy scores, but why the model
            is wrong and where.
          </p>
        </div>

        {/* ══ LOADING ══ */}
        {isLoading && (
          <div style={{
            background: "var(--mm-surface)", border: "1px solid var(--mm-border)",
            borderRadius: 12, padding: "24px 28px", marginBottom: 20,
            animation: "dx3-up .3s ease both",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
              <div style={{
                width: 16, height: 16, borderRadius: "50%",
                border: "2px solid var(--mm-accent)", borderTopColor: "transparent",
                animation: "dx3-spin .7s linear infinite", flexShrink: 0,
              }} />
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--mm-text)" }}>Running backtest…</span>
              <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--mm-text-hint)" }}>
                {Math.min(toolStep + 1, TOOLS.length)} of {TOOLS.length}
              </span>
            </div>

            <div style={{ height: 2, background: "var(--mm-bg)", borderRadius: 1, marginBottom: 22, overflow: "hidden" }}>
              <div style={{
                height: "100%", borderRadius: 1, background: "var(--mm-accent)",
                width: `${((toolStep + 1) / TOOLS.length) * 100}%`,
                transition: "width .6s ease",
              }} />
            </div>

            {TOOLS.map((tool, i) => {
              const done    = i < toolStep;
              const active  = i === toolStep;
              const pending = i > toolStep;
              return (
                <div key={i} style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "10px 12px", borderRadius: 8, marginBottom: 4,
                  background: active ? "rgba(255,153,0,.05)" : "transparent",
                  border: `1px solid ${active ? "rgba(255,153,0,.18)" : "transparent"}`,
                  opacity: pending ? 0.3 : 1, transition: "all .25s ease",
                }}>
                  <div style={{
                    width: 20, height: 20, borderRadius: 5, flexShrink: 0,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    background: done ? "rgba(45,155,111,.1)" : active ? "rgba(255,153,0,.1)" : "var(--mm-surface-2)",
                    border: `1px solid ${done ? "rgba(45,155,111,.3)" : active ? "rgba(255,153,0,.25)" : "var(--mm-border)"}`,
                    fontSize: 10, transition: "all .3s",
                  }}>
                    {done
                      ? <span style={{ color: "#2D9B6F", fontWeight: 700 }}>✓</span>
                      : active
                      ? <div style={{ width: 5, height: 5, borderRadius: "50%", background: "var(--mm-accent)", animation: "dx3-blink .8s ease infinite" }} />
                      : <div style={{ width: 5, height: 5, borderRadius: "50%", background: "var(--mm-text-hint)" }} />
                    }
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{
                      fontSize: 12, fontWeight: 600, transition: "color .3s",
                      color: done ? "#2D9B6F" : active ? "var(--mm-text)" : "var(--mm-text-muted)",
                    }}>{tool.label}</div>
                    <div style={{ fontSize: 10, color: "var(--mm-text-hint)", marginTop: 1 }}>{tool.sub}</div>
                  </div>
                  {active && (
                    <div style={{ display: "flex", gap: 3 }}>
                      {[0,1,2].map(d => (
                        <div key={d} style={{
                          width: 3, height: 3, borderRadius: "50%", background: "var(--mm-accent)",
                          animation: `dx3-blink .9s ease ${d*.2}s infinite`,
                        }} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ══ DONE ══ */}
        {isDone && (
          <div style={{ opacity: revealed ? 1 : 0, transition: "opacity .4s ease" }}>

            {/* ── 4-metric strip ── */}
            <div style={{
              display: "grid", gridTemplateColumns: "repeat(4,1fr)",
              gap: 1, marginBottom: 20,
              background: "var(--mm-border)", border: "1px solid var(--mm-border)",
              borderRadius: 10, overflow: "hidden",
              animation: "dx3-up .35s ease both",
            }}>
              {[
                { label: "Periods Analysed", value: diagnosis.length,            sub: "findings total",  accent: false },
                { label: "Severe Misses",    value: severe,                       sub: ">15% deviation",  accent: true  },
                { label: "Moderate Misses",  value: moderate,                     sub: "5–15% deviation", accent: false },
                { label: "Avg Deviation",    value: avgDev ? `${avgDev}%` : "—", sub: "mean abs error",  accent: false },
              ].map(({ label, value, sub, accent }, i) => (
                <div key={label} style={{ background: "var(--mm-surface)", padding: "16px 18px" }}>
                  <div style={{
                    fontSize: 9, fontWeight: 700, textTransform: "uppercase",
                    letterSpacing: "0.1em", color: "var(--mm-text-hint)", marginBottom: 8,
                  }}>{label}</div>
                  <div style={{
                    fontSize: 26, fontWeight: 800, letterSpacing: "-0.04em",
                    color: accent && severe > 0 ? "var(--mm-accent)" : "var(--mm-text)",
                    lineHeight: 1, marginBottom: 4, fontVariantNumeric: "tabular-nums",
                    animation: `dx3-up .4s ease ${i * .06}s both`,
                  }}>{value}</div>
                  <div style={{ fontSize: 10, color: "var(--mm-text-hint)", fontWeight: 500 }}>{sub}</div>
                </div>
              ))}
            </div>

            {/* ── Error Heatmap ── */}
            {heatData.length > 0 && (
              <div style={{
                background: "var(--mm-surface)", border: "1px solid var(--mm-border)",
                borderRadius: 12, overflow: "hidden", marginBottom: 20,
                animation: "dx3-up .4s .1s ease both",
              }}>
                <div style={{
                  padding: "12px 18px", borderBottom: "1px solid var(--mm-border)",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "-0.01em" }}>Error Distribution by Period</div>
                    <div style={{ fontSize: 10, color: "var(--mm-text-hint)", marginTop: 1 }}>Deviation magnitude · hover to inspect</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {[{c:"#2D9B6F",l:"Low"},{c:"#E8A23C",l:"Med"},{c:"#E8593C",l:"High"},{c:"#C8332A",l:"Crit"}].map(({c,l})=>(
                      <div key={l} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <div style={{ width: 8, height: 8, borderRadius: 2, background: c }} />
                        <span style={{ fontSize: 9, color: "var(--mm-text-hint)", fontWeight: 600 }}>{l}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{
                  padding: "14px 18px",
                  display: "grid",
                  gridTemplateColumns: `repeat(${Math.min(heatData.length, 8)},1fr)`,
                  gap: 5,
                }}>
                  {heatData.map((d, i) => {
                    const dev = d.DeviationPct ?? 0;
                    const abs = Math.abs(dev);
                    const over = (d.Forecast ?? 0) > (d.Actual ?? 0);
                    return (
                      <div key={i}
                        title={`${d.Month}: ${over?"+":"−"}${abs.toFixed(1)}%`}
                        style={{
                          background: devColor(dev), borderRadius: 6,
                          padding: "9px 5px",
                          display: "flex", flexDirection: "column",
                          alignItems: "center", justifyContent: "center",
                          minHeight: 62, cursor: "default",
                          transition: "transform .15s",
                          animation: `dx3-up .35s ease ${i*.03}s both`,
                        }}
                        onMouseEnter={e=>e.currentTarget.style.transform="scale(1.12)"}
                        onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}
                      >
                        <div style={{ fontSize: 8, fontWeight: 600, color: "rgba(255,255,255,.75)", marginBottom: 4, textAlign: "center" }}>
                          {(d.Month||"").slice(-7)}
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: "#fff", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
                          {over?"+":"−"}{abs.toFixed(0)}%
                        </div>
                        <div style={{ fontSize: 7, fontWeight: 700, color: "rgba(255,255,255,.6)", marginTop: 4, letterSpacing: "0.06em" }}>
                          {over?"OVER":"UNDER"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── Forecast chart — REAL Original / Actual / Adjusted ── */}
            {forecastData.length > 0 && (
              <div style={{
                background: "var(--mm-surface)", border: "1px solid var(--mm-border)",
                borderRadius: 12, overflow: "hidden", marginBottom: 20,
                animation: "dx3-up .4s .18s ease both",
              }}>
                <div style={{
                  padding: "12px 18px", borderBottom: "1px solid var(--mm-border)",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "-0.01em" }}>
                      Forecast Correction — Original · Actual
                    </div>
                    <div style={{ fontSize: 10, color: "var(--mm-text-hint)", marginTop: 1 }}>
                      Live data from backend · diagnosis_agent 
                    </div>
                  </div>
                  <div style={{
                    fontSize: 10, padding: "3px 10px", borderRadius: 20, fontWeight: 600,
                    background: "rgba(45,155,111,.1)", border: "1px solid rgba(45,155,111,.25)", color: "#2D9B6F",
                  }}>
                    ● Live data
                  </div>
                </div>

                <div style={{ padding: "16px 16px 12px" }}>
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={forecastData} margin={{ top: 6, right: 16, left: 0, bottom: 6 }}>
                      <CartesianGrid strokeDasharray="2 4" stroke="var(--mm-border)" vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 10, fill: "var(--mm-text-hint)", fontFamily: "Inter", fontWeight: 500 }}
                        axisLine={false} tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: "var(--mm-text-hint)", fontFamily: "Inter" }}
                        axisLine={false} tickLine={false} width={44}
                        tickFormatter={v => v >= 1000 ? `${(v/1000).toFixed(0)}k` : v}
                      />
                      <Tooltip content={<ChartTooltip />} />
                      <Legend wrapperStyle={{ fontSize: 10, fontFamily: "Inter", paddingTop: 6 }} />

                      {/* Original forecast from diagnosis_agent → d.Forecast */}
                      <Line
                        type="monotone" dataKey="original" name="Original Forecast"
                        stroke="rgba(148,163,210,.5)" strokeWidth={1.5} strokeDasharray="4 3"
                        dot={{ r: 3, fill: "rgba(148,163,210,.5)", stroke: "var(--mm-surface)", strokeWidth: 2 }}
                      />

                      {/* Actual sales from diagnosis_agent → d.Actual */}
                      <Line
                        type="monotone" dataKey="actual" name="Actual Sales"
                        stroke="var(--mm-accent)" strokeWidth={2.5}
                        dot={{ r: 4, fill: "var(--mm-accent)", stroke: "var(--mm-surface)", strokeWidth: 2 }}
                        activeDot={{ r: 6 }}
                      />

                      {/* Adjusted forecast from adjustment_agent → Adjusted_Forecast */}
                      {/* <Line
                        type="monotone" dataKey="adjusted" name="Adjusted Forecast"
                        stroke="#2D9B6F" strokeWidth={2} strokeDasharray="6 2"
                        dot={{ r: 3, fill: "#2D9B6F", stroke: "var(--mm-surface)", strokeWidth: 2 }}
                      /> */}
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* Legend explanation */}
                <div style={{
                  padding: "10px 18px", borderTop: "1px solid var(--mm-border)",
                  display: "flex", gap: 20, background: "rgba(0,0,0,.15)",
                }}>
                  {[
                    { color: "rgba(148,163,210,.5)", label: "Original Forecast", desc: "diagnosis_agent · Forecast field" },
                    { color: "var(--mm-accent)",      label: "Actual Sales",      desc: "diagnosis_agent · Actual field" },
                    // { color: "#2D9B6F",               label: "Adjusted Forecast", desc: "adjustment_agent · Adjusted_Forecast field" },
                  ].map(({ color, label, desc }) => (
                    <div key={label} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div style={{ width: 20, height: 2, background: color, flexShrink: 0, borderRadius: 1 }} />
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 600, color: "var(--mm-text)" }}>{label}</div>
                        <div style={{ fontSize: 9, color: "var(--mm-text-hint)" }}>{desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── Finding cards ── */}
            {diagnosis.length > 0 && (
              <>
                <div style={{
                  fontSize: 9, fontWeight: 700, textTransform: "uppercase",
                  letterSpacing: "0.1em", color: "var(--mm-text-hint)",
                  marginBottom: 14, display: "flex", alignItems: "center", gap: 10,
                }}>
                  <div style={{ flex: 1, height: 1, background: "var(--mm-border)" }} />
                  {diagnosis.length} findings
                  <div style={{ flex: 1, height: 1, background: "var(--mm-border)" }} />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>
                  {diagnosis.map((item, i) => {
                    const isOver   = (item.Forecast??0) > (item.Actual??0);
                    const devAbs   = Math.abs(item.DeviationPct??0).toFixed(1);
                    const isSevere = Math.abs(item.DeviationPct??0) > 15;
                    const isExp    = expandedIdx === i;
                    const acc      = isSevere ? "var(--mm-accent)" : "#C47D1A";
                    const accSoft  = isSevere ? "rgba(255,153,0,.08)" : "rgba(196,125,26,.08)";
                    const accBorder= isSevere ? "rgba(255,153,0,.2)"  : "rgba(196,125,26,.2)";

                    /* real adjusted value for this month */
                    const adjItem  = adjByMonth[item.Month];
                    const adjValue = adjItem ? Math.round(adjItem.Adjusted_Forecast ?? 0) : null;

                    return (
                      <div key={i} className="dx3-card"
                        onClick={() => setExpandedIdx(isExp ? null : i)}
                        style={{
                          background: "var(--mm-surface)",
                          border: `1px solid ${isExp ? acc : "var(--mm-border)"}`,
                          borderTop: `2px solid ${acc}`,
                          borderRadius: 10, padding: 16,
                          display: "flex", flexDirection: "column",
                          opacity: cardVisible[i] ? 1 : 0,
                          transform: cardVisible[i] ? "translateY(0)" : "translateY(10px)",
                          transition: "opacity .35s ease, transform .35s ease, box-shadow .18s, border-color .18s",
                          boxShadow: isExp ? `0 0 0 3px ${accSoft}` : "none",
                        }}>

                        {/* Header */}
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                          <span style={{ fontSize: 9, color: "var(--mm-text-hint)", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                            {String(i+1).padStart(2,"0")}
                          </span>
                          <span style={{
                            fontSize: 9, fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase",
                            color: acc, background: accSoft, border: `1px solid ${accBorder}`,
                            borderRadius: 4, padding: "2px 7px",
                          }}>
                            {isSevere ? "Severe" : "Moderate"}
                          </span>
                        </div>

                        {/* Driver title */}
                        <p style={{ fontSize: 12, fontWeight: 600, letterSpacing: "-0.01em", color: "var(--mm-text)", lineHeight: 1.4, marginBottom: 12 }}>
                          {item.Likely_Drivers?.[0] || (isOver ? "Over-forecast" : "Under-forecast")}
                        </p>

                        {/* Big deviation */}
                        <div style={{
                          fontSize: 34, fontWeight: 800, color: acc, lineHeight: 1,
                          letterSpacing: "-0.05em", marginBottom: 10,
                          fontVariantNumeric: "tabular-nums",
                        }}>
                          {isOver ? "+" : "−"}{devAbs}%
                        </div>

                        {/* Bar */}
                        <div style={{ height: 3, background: "rgba(255,255,255,.06)", borderRadius: 2, marginBottom: 12, overflow: "hidden" }}>
                          <div style={{
                            height: "100%", borderRadius: 2, background: acc,
                            width: cardVisible[i] ? `${Math.min((Math.abs(item.DeviationPct??0)/40)*100,100)}%` : "0%",
                            transition: `width .7s cubic-bezier(.22,.68,0,1.1) ${i*.05}s`,
                          }} />
                        </div>

                        {/* Metrics grid — now 4 cols with Adjusted ── */}
                        <div style={{
                          display: "grid",
                          gridTemplateColumns: adjValue !== null ? "repeat(4,1fr)" : "repeat(3,1fr)",
                          gap: 8, background: "rgba(255,255,255,.04)",
                          borderRadius: 7, padding: "9px 10px", marginBottom: 10,
                          border: "1px solid var(--mm-border)",
                        }}>
                          {[
                            { l: "Month",    v: item.Month },
                            { l: "Original", v: item.Forecast?.toFixed(0) ?? "—" },
                            { l: "Actual",   v: item.Actual ?? "—" },
                            ...(adjValue !== null ? [{ l: "Adjusted", v: adjValue.toLocaleString(), highlight: true }] : []),
                          ].map(({ l, v, highlight }) => (
                            <div key={l}>
                              <div style={{ fontSize: 8, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.09em", color: "var(--mm-text-hint)", marginBottom: 3 }}>{l}</div>
                              <div style={{
                                fontSize: 12, fontWeight: 700,
                                color: highlight ? "#2D9B6F" : "var(--mm-text)",
                                fontVariantNumeric: "tabular-nums",
                              }}>{v}</div>
                            </div>
                          ))}
                        </div>

                        {/* Reason */}
                        <p style={{
                          fontSize: 11, color: "var(--mm-text-muted)", lineHeight: 1.65, flex: 1,
                          display: "-webkit-box",
                          WebkitLineClamp: isExp ? "unset" : 2,
                          WebkitBoxOrient: "vertical", overflow: "hidden",
                        }}>
                          {item.Reason}
                        </p>

                        {/* Expanded drivers */}
                        {isExp && item.Likely_Drivers?.length > 1 && (
                          <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--mm-border)" }}>
                            <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.09em", color: "var(--mm-text-hint)", marginBottom: 7 }}>
                              Likely drivers
                            </div>
                            {item.Likely_Drivers.map((d, di) => (
                              <div key={di} style={{ display: "flex", gap: 7, fontSize: 11, color: "var(--mm-text-muted)", marginBottom: 5, lineHeight: 1.55 }}>
                                <span style={{ color: acc, fontWeight: 700, flexShrink: 0 }}>→</span>
                                <span>{d}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Footer */}
                        <div style={{
                          marginTop: 12, paddingTop: 10,
                          borderTop: "1px solid var(--mm-border)",
                          display: "flex", justifyContent: "space-between", alignItems: "center",
                        }}>
                          <span style={{ fontSize: 11, color: acc, fontWeight: 600 }}>
                            {isExp ? "Collapse ↑" : "Details →"}
                          </span>
                          <span style={{
                            fontSize: 8, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase",
                            color: isOver ? "#C47D1A" : "var(--mm-accent)",
                            background: isOver ? "rgba(196,125,26,.08)" : "rgba(255,153,0,.08)",
                            padding: "2px 7px", borderRadius: 4,
                          }}>
                            {item.Type || (isOver ? "OVER" : "UNDER")}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Empty state */}
            {diagnosis.length === 0 && (
              <div style={{
                padding: "40px 28px", background: "var(--mm-surface)",
                border: "1px solid var(--mm-border)", borderRadius: 12,
                animation: "dx3-fade .4s ease both",
              }}>
                <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--mm-text-hint)", marginBottom: 10 }}>
                  No findings
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--mm-text)", marginBottom: 6, letterSpacing: "-0.01em" }}>
                  No diagnosis data for this selection
                </div>
                <div style={{ fontSize: 12, color: "var(--mm-text-muted)", lineHeight: 1.6 }}>
                  Try selecting a different SKU, city, or time period to surface patterns.
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ══ SIDEBAR ══ */}
      <aside className="mm-sidebar-right">
        <div className="mm-panel-header" style={{ marginBottom: 16 }}>
          <div className="mm-panel-avatar" style={{ background: "var(--mm-agent-d)", position: "relative" }}>
            D
            {isLoading && (
              <div style={{
                position: "absolute", inset: -3, borderRadius: "50%",
                border: "2px solid var(--mm-accent)", borderTopColor: "transparent",
                animation: "dx3-spin .9s linear infinite",
              }} />
            )}
          </div>
          <div>
            <div className="mm-panel-name">Diagnosis Agent</div>
            <div className="mm-panel-sub">
              {isLoading
                ? <span style={{ color: "var(--mm-accent)", fontWeight: 600 }}>Running backtest…</span>
                : isDone
                ? <span style={{ color: "#2D9B6F", fontWeight: 600 }}>● Complete · {diagnosis.length} findings</span>
                : <span>Ready</span>
              }
            </div>
          </div>
        </div>

        <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--mm-text-hint)", marginBottom: 10 }}>
          Tools called
        </div>
        {TOOLS.map(({ label, sub }, i) => {
          const active  = isLoading && toolStep === i;
          const done    = isDone || (isLoading && toolStep > i);
          const pending = isLoading && toolStep < i;
          return (
            <div key={label} className="mm-log-item" style={{
              marginBottom: 5, padding: "7px 8px", borderRadius: 7,
              background: active ? "rgba(255,153,0,.05)" : "transparent",
              border: `1px solid ${active ? "rgba(255,153,0,.18)" : "transparent"}`,
              opacity: pending ? 0.3 : 1, transition: "all .25s",
            }}>
              <div className="mm-log-icon" style={{
                width: 24, height: 24, borderRadius: 5, flexShrink: 0,
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11,
                background: done ? "rgba(45,155,111,.1)" : active ? "rgba(255,153,0,.08)" : "var(--mm-surface-2)",
                border: `1px solid ${done ? "rgba(45,155,111,.25)" : active ? "rgba(255,153,0,.18)" : "var(--mm-border)"}`,
                transition: "all .3s", color: done ? "#2D9B6F" : "transparent", fontWeight: 700,
              }}>
                {done ? "✓" : ""}
              </div>
              <div>
                <div className="mm-log-text" style={{
                  fontSize: 11,
                  color: done ? "#2D9B6F" : active ? "var(--mm-text)" : "var(--mm-text-muted)",
                  transition: "color .3s",
                }}>{label}</div>
                <div className="mm-log-sub">{sub}</div>
              </div>
            </div>
          );
        })}

        <div className="mm-divider" />

        {/* ── Overall Accuracy — computed from real deviation data ── */}
        <div className="mm-stat-block">
          <div className="mm-stat-label">Overall Accuracy</div>
          <div className="mm-stat-value">{overallAccuracy}</div>
          <div className="mm-stat-desc">
            {avgDev ? `Avg deviation ${avgDev}% across ${diagnosis.length} periods` : "MAPE across backtest window"}
          </div>
          <div style={{ marginTop: 8, height: 3, background: "rgba(255,255,255,.06)", borderRadius: 2, overflow: "hidden" }}>
            <div style={{
              height: "100%", borderRadius: 2,
              background: "linear-gradient(90deg,var(--mm-accent),#E8A23C)",
              width: isDone && avgDev ? `${Math.max(0, 100 - parseFloat(avgDev))}%` : "0%",
              transition: "width 1s ease .3s",
            }} />
          </div>
        </div>

        <div className="mm-divider" />

        {/* ── Worst Period — from real data ── */}
        <div className="mm-stat-block">
          <div className="mm-stat-label">Worst Period</div>
          <div className="mm-stat-value" style={{ color: "var(--mm-accent)" }}>{worstAccuracy}</div>
          <div className="mm-stat-desc">
            {worstItem
              ? `${worstMonth} — ${Math.abs(worstItem.DeviationPct??0).toFixed(1)}% deviation · ${worstItem.Type || ""}`
              : "—"}
          </div>
          <div style={{ marginTop: 8, height: 3, background: "rgba(255,255,255,.06)", borderRadius: 2, overflow: "hidden" }}>
            <div style={{
              height: "100%", borderRadius: 2, background: "var(--mm-accent)",
              width: isDone && worstItem ? `${Math.max(0, 100 - Math.abs(worstItem.DeviationPct??0))}%` : "0%",
              transition: "width 1s ease .5s",
            }} />
          </div>
        </div>

        {isDone && diagnosis.length > 0 && (
          <>
            <div className="mm-divider" />
            <div style={{
              padding: "12px 14px", borderRadius: 9,
              background: "rgba(255,153,0,.05)", border: "1px solid rgba(255,153,0,.15)",
            }}>
              <div style={{ fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--mm-accent)", marginBottom: 5 }}>
                {severe} critical pattern{severe !== 1 ? "s" : ""} found
              </div>
              <div style={{ fontSize: 11, color: "var(--mm-text-muted)", lineHeight: 1.6 }}>
                {severe} severe · {moderate} moderate<br />
                {avgDev ? `avg ${avgDev}% deviation` : ""}
              </div>
            </div>
          </>
        )}

        <div className="mm-divider" />
        <button
          onClick={runDiagnosis}
          style={{
            width: "100%", border: "1px solid var(--mm-border)",
            background: "var(--mm-surface-2)", borderRadius: 7, padding: "8px 0",
            fontSize: 11, fontWeight: 600, color: "var(--mm-text-muted)",
            cursor: "pointer", fontFamily: "Inter,sans-serif", transition: "all .15s ease",
          }}
          onMouseEnter={e => { e.currentTarget.style.background = "var(--mm-text)"; e.currentTarget.style.color = "var(--mm-surface)"; e.currentTarget.style.borderColor = "var(--mm-text)"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "var(--mm-surface-2)"; e.currentTarget.style.color = "var(--mm-text-muted)"; e.currentTarget.style.borderColor = "var(--mm-border)"; }}
        >
          ↺ Re-run analysis
        </button>
      </aside>
    </div>
  );
}