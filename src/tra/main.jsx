// TRANG TRA TIẾN ĐỘ CHO ĐỐI TÁC (lát 6, 06/11) - công khai, KHÔNG đăng nhập, KHÔNG dùng Firebase SDK.
// Link: https://mobilegamemoba9-hub.github.io/dls-web/tra/#<khóa 24 ký tự>  (khóa nằm sau dấu # -> không gửi lên máy chủ GitHub)
// Đọc DUY NHẤT 1 chỗ: GET <databaseURL>/pub/dt/<khóa>.json (luật Firebase: đọc từng khóa, không liệt kê được /pub/dt).
// Máy nhà (web_tra.py) ghi dữ liệu 10 phút/lần. Trang tự làm mới 5 phút khi đang mở; nút Làm mới khóa 60 giây; cache 60 giây.
// (6c) 4 ngôn ngữ EN / VI / BN / UZ; mỗi đơn 1 dòng gọn bấm để mở; 3 khu Đang làm / Hoàn thành / Đã dừng (2 khu sau thu gọn);
//      NGL xếp số nhỏ lên trên, IML xếp ngày cũ rồi số nhỏ; nút chép tiến độ 1 đơn; nhãn "Mới" cho đơn vừa xong/dừng từ lần mở trước.
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { RefreshCw, Search, X, ChevronDown, Copy, Check, Pause, Play, CircleCheck, LoaderCircle, TriangleAlert, Pin, RotateCcw, ListChecks, Square, SquareCheck } from "lucide-react";
import "../index.css";
import { cn, GoldBar, Coin, Gem } from "../ui.jsx";
import { firebaseConfig } from "../firebase-config.js";
import { T, T_DAY, T_DT, T_GH, NUT, TEN_NN } from "./lang.js";
import { GiaHan } from "./GiaHan.jsx";

const KHOA_RE = /^[a-z2-9]{20,40}$/;
const AUTO_MS = 5 * 60 * 1000;
const CHAN_MS = 60 * 1000;
const CU_MS = 30 * 60 * 1000;             // dữ liệu cũ hơn 30 phút -> báo "có thể chậm"
const MOCK = typeof window !== "undefined" ? window.__TRA_MOCK__ : undefined;
const NGON_NGU = ["en", "vi", "bn", "uz"];

const TONE_S = { noi: "wait", cay: "run", cho: "wait", tam: "warn", gd: "warn", xong: "ok", dung: "err", ket: "off" };
const DOT = { wait: "bg-wait", run: "bg-run", warn: "bg-warn", ok: "bg-ok", err: "bg-err", off: "bg-off" };
const CHU = { wait: "text-wait-ink", run: "text-run-ink", warn: "text-warn-ink", ok: "text-ok-ink", err: "text-err-ink", off: "text-ink-3" };
const SO_MAU = { run: "text-run-ink", gold: "text-gold-ink", ok: "text-ok-ink", err: "text-err-ink" };
const NHOM = (s) => (s === "xong" || s === "ket" ? "done" : s === "dung" ? "stop" : "run");

const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư */ } };
const khoaTuHash = () => { const h = decodeURIComponent((location.hash || "").replace(/^#\/?/, "")).trim().toLowerCase(); return KHOA_RE.test(h) ? h : ""; };
const so = (n) => { const m = /(?:NGL|IML)(\d+)/i.exec(String(n || "")) || /(\d+)/.exec(String(n || "")); return m ? +m[1] : 1e9; };

function useFmt(lang) {
  return useMemo(() => {
    const loc = lang === "vi" ? "vi-VN" : "en-US";              // UZ: tự đổi dấu phẩy -> khoảng trắng (nhiều trình duyệt thiếu dữ liệu tiếng Uzbek)
    const tz = lang === "vi" ? { timeZone: "Asia/Ho_Chi_Minh" } : {};
    let num, d1;
    try { num = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }); d1 = new Intl.NumberFormat(loc, { maximumFractionDigits: 1 }); }
    catch { num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }); d1 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }); }
    const dtf = new Intl.DateTimeFormat("en-US", { ...tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const dtv = new Intl.DateTimeFormat("en-US", { ...tz, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const hmf = new Intl.DateTimeFormat("en-US", { ...tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const parts = (f, d) => Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
    // EN: "Nov 5, 21:10" · VI/BN/UZ: "05/11 21:10" (tự ghép, không phụ thuộc kiểu trình duyệt)
    const dt = (s) => { const o = parts(lang === "en" ? dtf : dtv, new Date(s * 1000)); return lang === "en" ? `${o.month} ${o.day}, ${o.hour}:${o.minute}` : `${o.day}/${o.month} ${o.hour}:${o.minute}`; };
    const hm = (ms) => { const o = parts(hmf, new Date(ms)); return `${o.hour}:${o.minute}`; };
    let zone = "";
    try { zone = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" }).formatToParts(new Date()).find((x) => x.type === "timeZoneName")?.value || ""; } catch { zone = ""; }
    const uz = (x) => (lang === "uz" ? x.replace(/,/g, "\u00a0").replace(/\./g, ",") : x);
    return { n: (v) => uz(num.format(Math.round(+v || 0))), pc: (v) => uz(num.format(Math.round(+v || 0))) + "%", d1: (v) => uz(d1.format(+v || 0)), dt, hm, zone };
  }, [lang]);
}

async function taiDuLieu(k) {
  if (MOCK !== undefined) {
    await new Promise((r) => setTimeout(r, 30));
    const v = typeof MOCK === "function" ? MOCK(k) : MOCK;
    if (v === "net") throw new Error("net");
    return v ?? null;
  }
  const url = `${firebaseConfig.databaseURL}/pub/dt/${k}.json`;
  let res;
  try { res = await fetch(url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" }); } catch { throw new Error("net"); }
  if (res.status === 401 || res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error("net");
  return res.json();
}

// giờ cày lại = 07:00 giờ VN = 00:00 UTC kế tiếp
const ve7h = (now) => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };

function ghiChu(x, t, f, now) {
  if (x.s === "noi") return t.noi;
  if (x.cs) return t.cs;
  if (x.cn) return t.cn;                      // (01/12) game bắt cập nhật DLS27: bot dừng mã 87, gói tạm ngưng
  if (x.s === "cho") return t.cho(f.hm(ve7h(now)));
  if (x.s === "tam") return t.tam;
  if (x.s === "gd") return t.gd;
  if (x.s === "dung") return t.r[x.r] || t.r.khac;
  if (coDay(x) && !x.dy[3] && x.nhom === "run") return t.ns;      // (03/12) gói DAY: đang nâng sân (tặng), chưa tính trận
  return "";
}
// (03/12) gói DAY đối tác: dy = [số ngày, trận đã tính, trận cần, đã bắt đầu đếm 0/1, ngày đã qua x10, hạn chót (ngày)]
const coDay = (x) => Array.isArray(x.dy) && x.dy.length >= 6 && x.s !== "noi";
const nhan = (x, t) => (x.cn ? t.cnS : t.s[x.s]);   // nhãn trạng thái (01/12: chờ cập nhật DLS27)
const full100 = (x) => x.s === "cho" || +x.mt >= 100;
// dự kiến xong: gói vàng mới cày < 5% -> chưa đủ số liệu ("Đang tính"), tránh số vô lý kiểu ~164 ngày
const coDk = (x) => x.nhom === "run" && x.s !== "noi" && !x.cs && !x.cn;
const dk = (x) => (!coDk(x) ? undefined : x.tg > 0 && (+x.pc || 0) < 5 ? null : x.e == null ? undefined : +x.e);
const sapXong = (x) => { const d = dk(x); return d != null && d <= 1; };

// 1 dòng chép gửi khách: "NGL269.30K.29/10(8179) M48 — Farming · 24,000/30,000 gold (80%) · Matches today 45/100 · Est. finish ~2 days"
function textChep(x, t, f, now) {
  const a = [`${x.ten || x.n}${!x.ten && x.a ? " " + x.a : ""} — ${nhan(x, t)}`];
  if (x.tg > 0) a.push(`${f.n(x.g)}/${f.n(x.tg)} ${t.gold} (${f.pc(x.pc)})`);
  else if (coDay(x)) a.push(`${t.dayM(f.n(x.dy[1]), f.n(x.dy[2]))} (${f.pc(x.pc)})`);
  else if (+x.td > 0) a.push(`${t.day(f.d1(Math.min(+x.nd || 0, +x.td)), f.d1(x.td))} (${f.pc(x.pc)})`);
  if (x.tk > 0) a.push(`${f.n(x.k)}/${f.n(x.tk)} ${t.gems}`);
  if (x.nhom === "run" && x.mt != null && x.s !== "noi") a.push(full100(x) ? t.full : `${t.matches} ${f.n(x.mt)}/100`);
  const d = dk(x);
  if (d === null) a.push(`${t.eta}: ${t.calc}`);
  else if (d != null) a.push(`${t.eta} ${t.etaTxt(d)}`);
  if (x.nhom === "run" && +x.g7 > 0) a.push(`+${f.n(x.g7)} ${t.gold} ${t.today}`);
  if (x.nhom !== "run" && x.tx > 0) a.push(`${t.finished} ${f.dt(x.tx)}`);
  const g = x.s === "dung" || x.cn ? ghiChu(x, t, f, now) : "";
  return a.join(" · ") + (g ? ` — ${g}` : "");
}

function App() {
  const [k, setK] = useState(khoaTuHash);
  const cache0 = k ? lsGet("tra:" + k) : null;
  const [data, setData] = useState(cache0 ? cache0.d : undefined);   // undefined = đang tải, null = không thấy
  const [at, setAt] = useState(cache0 ? cache0.at : 0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [langPick, setLangPick] = useState(() => lsGet("tra:lang"));
  const lang = NGON_NGU.includes(langPick) ? langPick : data && NGON_NGU.includes(data.l) ? data.l : (navigator.language || "").toLowerCase().startsWith("vi") ? "vi" : "en";
  const t = useMemo(() => ({ ...T[lang], ...T_DAY[lang], dt: T_DT[lang], gh: T_GH[lang] }), [lang]);       // (03/12) + chữ gói DAY / thắng thua / khách đăng nhập / thẻ đối tác
  const f = useFmt(lang);
  const [q, setQ] = useState("");
  const [loc, setLoc] = useState("all");
  const [mo, setMo] = useState(() => ({ run: true, done: false, stop: false, ...(lsGet("tra:mo") || {}) }));
  const [moDon, setMoDon] = useState(() => new Set());
  const [moi, setMoi] = useState(() => new Set());
  const busyRef = useRef(false);
  const seenRef = useRef(undefined);

  useEffect(() => { document.documentElement.lang = lang; document.title = t.title; }, [lang, t]);
  useEffect(() => { const on = () => { setK(khoaTuHash()); }; addEventListener("hashchange", on); return () => removeEventListener("hashchange", on); }, []);

  const tai = useCallback(async (force) => {
    if (!k || busyRef.current) return;
    const c = lsGet("tra:" + k);
    if (!force && c && Date.now() - c.at < CHAN_MS) { setData(c.d); setAt(c.at); return; }
    busyRef.current = true; setBusy(true); setErr("");
    try {
      const d = await taiDuLieu(k);
      const v = d && typeof d === "object" && d.o && typeof d.o === "object" ? d : d && typeof d === "object" ? { ...d, o: {} } : null;
      const ts = Date.now();
      setData(v); setAt(ts); lsSet("tra:" + k, { at: ts, d: v });
    } catch { setErr("net"); }
    finally { busyRef.current = false; setBusy(false); }
  }, [k]);

  useEffect(() => {
    if (!k) { setData(null); return; }
    const c = lsGet("tra:" + k);
    if (c) { setData(c.d); setAt(c.at); } else setData(undefined);
    tai(false);
  }, [k, tai]);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const auto = setInterval(() => { if (document.visibilityState === "visible") tai(true); }, AUTO_MS);
    const vis = () => { if (document.visibilityState === "visible" && Date.now() - (lsGet("tra:" + k)?.at || 0) > AUTO_MS) tai(true); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(tick); clearInterval(auto); document.removeEventListener("visibilitychange", vis); };
  }, [k, tai]);

  const ds = useMemo(() => Object.entries((data && data.o) || {}).filter(([, x]) => x && typeof x === "object" && TONE_S[x.s])
    .map(([id, x]) => ({ id, ...x, g: +x.g || 0, tg: +x.tg || 0, k: +x.k || 0, tk: +x.tk || 0, nhom: NHOM(x.s) })), [data]);

  // nhãn "Mới": đơn xong/dừng chưa có ở lần mở trước (lần mở đầu tiên: không đánh dấu gì)
  useEffect(() => {
    if (!k || !data) return;
    const key = "tra:seen:" + k;
    if (seenRef.current === undefined) seenRef.current = lsGet(key);
    const prev = seenRef.current;
    const ended = ds.filter((x) => x.nhom !== "run").map((x) => x.id);
    if (Array.isArray(prev)) setMoi(new Set(ended.filter((id) => !prev.includes(id))));
    lsSet(key, [...new Set([...(Array.isArray(prev) ? prev : []), ...ended])].slice(-600));
  }, [k, data, ds]);

  const chon = (l) => { setLangPick(l); lsSet("tra:lang", l); };
  const doiMo = (g) => setMo((m) => { const v = { ...m, [g]: !m[g] }; lsSet("tra:mo", v); return v; });
  const doiDon = (id) => setMoDon((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const conLai = Math.min(60, Math.max(0, Math.ceil((at + CHAN_MS - now) / 1000)));
  // (18/12) CHỌN NHIỀU ĐƠN có nút (đơn tặng + đơn NGL gói DAY) -> Tạm dừng / Chạy lại 1 lần
  const [chonMo, setChonMo] = useState(false);
  const [chonSet, setChonSet] = useState(() => new Set());
  const [hoiN, setHoiN] = useState(false);
  const [baoN, setBaoN] = useState(null);       // {s: "gui" | "loi", n}
  useEffect(() => { if (!baoN) return undefined; const id = setTimeout(() => setBaoN(null), 6000); return () => clearTimeout(id); }, [baoN]);

  const p = (data && data.p) || "";
  const cmp = p === "IML" || p === "VN"
    ? (a, b) => (String(a.d || "") === String(b.d || "") ? so(a.n) - so(b.n) : String(a.d || "") < String(b.d || "") ? -1 : 1)     // IML: ngày cũ -> số nhỏ
    : (a, b) => so(a.n) - so(b.n) || (String(a.d || "") < String(b.d || "") ? -1 : 1);                                                // NGL: số nhỏ lên trên
  const dem = useMemo(() => ({ run: ds.filter((x) => x.nhom === "run").length, soon: ds.filter(sapXong).length,
    done: ds.filter((x) => x.nhom === "done").length, stop: ds.filter((x) => x.nhom === "stop").length }), [ds]);
  const qq = q.trim().toLowerCase().replace(/\s+/g, "");
  const loc2 = ds.filter((x) => (loc === "all" || (loc === "soon" ? sapXong(x) : x.nhom === loc)) && (!qq || String(x.n).toLowerCase().includes(qq) || String(x.ten || "").toLowerCase().replace(/\s+/g, "").includes(qq)));
  const laDt = (x) => !!(x.qk && !x.qd && x.nhom === "run");        // (18/12) qd = đơn NGL gói DAY thường (có nút nhưng KHÔNG ghim)
  const ghim = (a, b) => (laDt(b) ? 1 : 0) - (laDt(a) ? 1 : 0);   // (03/12) đơn đối tác ghim ô đầu
  const nhom = { run: loc2.filter((x) => x.nhom === "run").sort((a, b) => ghim(a, b) || cmp(a, b)), done: loc2.filter((x) => x.nhom === "done").sort(cmp), stop: loc2.filter((x) => x.nhom === "stop").sort(cmp) };
  const coNut = (x) => !!(x.qk && x.nhom === "run");
  const nutDs = loc2.filter(coNut);                       // đơn có nút đang hiện (theo lọc / tìm)
  const chonDs = ds.filter((x) => coNut(x) && chonSet.has(x.id));
  const tongNut = ds.filter(coNut).length;
  const doiChon = (id) => setChonSet((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const thoatChon = () => { setChonMo(false); setChonSet(new Set()); setHoiN(false); };
  const guiNhieu = async (l) => {
    const ds2 = chonDs.map((x) => ({ qk: x.qk, n: Math.random().toString(36).slice(2, 12) }));
    setHoiN(false);
    if (!ds2.length) return;
    const kq = await Promise.all(ds2.map((v) => guiYc(v.qk, l, v.n).then(() => true, () => false)));
    window.dispatchEvent(new CustomEvent("tra-nhieu", { detail: { l, ds: ds2.map((v, i) => ({ ...v, ok: kq[i] })) } }));   // thẻ đang hiện: chuyển "Chờ máy xác nhận"
    const loi = kq.filter((v) => !v).length;
    setBaoN(loi ? { s: "loi", n: loi } : { s: "gui", n: ds2.length });
    setChonMo(false); setChonSet(new Set());
  };
  const moThat = (g) => mo[g] || loc === g || (loc === "soon" && g === "run") || !!qq;     // lọc đúng khu hoặc đang tìm -> tự mở

  const nodeT = data && data.t ? data.t * 1000 : 0;
  const cu = nodeT && now - nodeT > CU_MS;
  const nut = NUT[p] || NUT[""];

  return (
    <div className={cn("mx-auto w-full max-w-[1180px] px-4 pt-[max(16px,env(safe-area-inset-top))] sm:px-6", chonMo ? "pb-36" : "pb-14")}>
      <header className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="min-w-0">
          <h1 className="text-[26px] font-bold tracking-[-0.02em] sm:text-[30px]">{t.title}</h1>
          {p && <p className="mt-0.5 text-[14.5px] font-semibold text-ink-2">{t.partner(p)}</p>}
          {nodeT > 0 && <p className="tnum mt-0.5 text-[12.5px] text-ink-3" title={f.dt(nodeT / 1000)}>{t.upd(t.ago(Math.floor((now - nodeT) / 60000)))}{err && <span className="ml-2 font-medium text-err-ink">{t.net}</span>}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={t.lang} className="inline-flex rounded-xl border border-line bg-white p-0.5 shadow-[var(--shadow-card)]">
            {nut.map((l) => (
              <button key={l} type="button" onClick={() => chon(l)} aria-pressed={lang === l} lang={l}
                className={cn("h-8 min-w-11 cursor-pointer rounded-[10px] px-2.5 text-[13px] font-semibold transition-colors", lang === l ? "bg-brand text-white" : "text-ink-2 hover:bg-wash")}>{TEN_NN[l]}</button>
            ))}
          </div>
          {k && data !== null && (
            <button type="button" onClick={() => tai(true)} disabled={busy || conLai > 0}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[13.5px] font-medium text-ink shadow-[var(--shadow-card)] hover:bg-wash disabled:cursor-default disabled:opacity-50">
              <RefreshCw className={cn("size-4", busy && "animate-spin")} />{conLai > 0 && !busy ? t.wait(conLai) : t.refresh}
            </button>
          )}
        </div>
      </header>

      {!k ? <Thong t={t.noKey} />
        : data === undefined && !err ? <DangTai />
        : data === undefined && err ? <Thong t={t.net} nut={t.retry} onNut={() => tai(true)} tone="err" />
        : data === null ? <Thong t={err ? t.net : t.notFound} nut={err ? t.retry : null} onNut={() => tai(true)} tone={err ? "err" : "off"} />
        : (
          <main className="space-y-4">
            {cu && <div className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-2.5 text-[13.5px] text-warn-ink">{t.stale}</div>}

            {/* 1 dải duy nhất: số đếm = nút lọc (bấm lại để bỏ lọc) */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <div role="group" className="grid flex-1 grid-cols-4 overflow-hidden rounded-xl border border-line bg-white">
                {[["run", "run"], ["soon", "gold"], ["done", "ok"], ["stop", "err"]].map(([x, tone], i) => (
                  <button key={x} type="button" onClick={() => setLoc(loc === x ? "all" : x)} aria-pressed={loc === x}
                    className={cn("min-w-0 cursor-pointer px-2 py-2 text-left transition-colors sm:px-3.5", i && "border-l border-line-2", loc === x ? "bg-ink text-white" : "hover:bg-wash")}>
                    <div className={cn("tnum text-[19px] font-bold leading-tight sm:text-[21px]", loc === x ? "text-white" : SO_MAU[tone])}>{f.n(dem[x])}</div>
                    <div className={cn("truncate text-[11.5px] font-medium sm:text-[12.5px]", loc === x ? "text-white/80" : "text-ink-3")}>{x === "soon" ? t.soon : t.f[x]}</div>
                  </button>
                ))}
              </div>
              <label className="flex h-10 min-w-0 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15 sm:h-auto sm:w-[280px]">
                <Search className="size-4 shrink-0 text-ink-3" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-ink focus:outline-none" />
                {q && <button type="button" onClick={() => setQ("")} aria-label={t.clear} className="grid size-6 cursor-pointer place-items-center rounded-md text-ink-3 hover:bg-wash"><X className="size-3.5" /></button>}
              </label>
            </div>

            {tongNut >= 2 && !chonMo && (
              <div className="-mb-2 flex justify-end">
                <button type="button" onClick={() => { setChonMo(true); setBaoN(null); }}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[12.5px] font-semibold text-ink hover:bg-wash">
                  <ListChecks className="size-4" aria-hidden="true" />{t.dt.nhieu}</button>
              </div>
            )}
            {!ds.length ? <Thong t={t.empty} tone="off" nho />
              : !loc2.length ? <Thong t={t.none} tone="off" nho />
              : ["run", "done", "stop"].filter((g) => nhom[g].length).map((g) => (
                <Nhom key={g} g={g} ten={t.sec[g]} n={nhom[g].length} moi={nhom[g].filter((x) => moi.has(x.id)).length} t={t} f={f} mo={moThat(g)} onDoi={() => doiMo(g)}>
                  {nhom[g].map((x) => <Dong gia={data && data.gia} key={x.id} x={x} t={t} f={f} now={now} mo={moDon.has(x.id)} onDoi={() => doiDon(x.id)} moi={moi.has(x.id)}
                    chonMo={chonMo && coNut(x)} daChon={chonSet.has(x.id)} onChon={() => doiChon(x.id)} />)}
                </Nhom>
              ))}
            <p className="pt-2 text-center text-[12.5px] leading-relaxed text-ink-3">{t.keep} {t.foot(f.zone)}</p>
          </main>
        )}
      {chonMo && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_28px_-14px_oklch(0_0_0/0.3)] sm:px-6">
          <div className="mx-auto max-w-[1180px]">
            {hoiN ? (
              <div className="flex flex-wrap items-center gap-2 text-[13px] leading-snug text-ink-2">
                <span className="min-w-[200px] flex-1">{t.dt.askN(chonDs.length, f.hm(ve7h(now)))}</span>
                <div className="ml-auto flex gap-1.5">
                  <button type="button" onClick={() => setHoiN(false)} className={NUT_PHU_S}>{t.dt.cancel}</button>
                  <button type="button" onClick={() => guiNhieu("dung")} className={NUT_CHINH_S}><Pause className="size-3.5 fill-current" aria-hidden="true" />{t.dt.pause}</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span role="status" className="tnum text-[13.5px] font-semibold text-ink">{t.dt.daChon(chonDs.length)}</span>
                {nutDs.length > 0 && (
                  <button type="button" onClick={() => setChonSet(nutDs.every((x) => chonSet.has(x.id)) ? new Set() : new Set(nutDs.map((x) => x.id)))}
                    className="cursor-pointer text-[13px] font-semibold text-brand-ink hover:underline underline-offset-4">
                    {nutDs.every((x) => chonSet.has(x.id)) ? t.dt.boChon : t.dt.chonHet}</button>
                )}
                <div className="ml-auto flex items-center gap-1.5">
                  <button type="button" disabled={!chonDs.length} onClick={() => setHoiN(true)} className={cn(NUT_PHU_S, "disabled:cursor-default disabled:opacity-45")}>
                    <Pause className="size-3.5 fill-current" aria-hidden="true" />{t.dt.pause}</button>
                  <button type="button" disabled={!chonDs.length} onClick={() => guiNhieu("chay")} className={cn(NUT_CHINH_S, "disabled:cursor-default disabled:opacity-45")}>
                    <Play className="size-3.5 fill-current" aria-hidden="true" />{t.dt.resume}</button>
                  <button type="button" onClick={thoatChon} aria-label={t.dt.xong} title={t.dt.xong}
                    className="grid size-9 cursor-pointer place-items-center rounded-lg text-ink-3 hover:bg-wash hover:text-ink"><X className="size-4" /></button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {baoN && !chonMo && (
        <div role="status" className={cn("fixed inset-x-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-xl px-4 py-2.5 text-center text-[13px] font-medium text-white shadow-[var(--shadow-card)]",
          baoN.s === "loi" ? "bg-err" : "bg-ink")}>{baoN.s === "loi" ? t.dt.loiN(baoN.n) : t.dt.guiN(baoN.n)}</div>
      )}
    </div>
  );
}

function Nhom({ g, ten, n, moi, t, f, mo, onDoi, children }) {
  const tone = { run: "run", done: "ok", stop: "err" }[g];
  return (
    <section>
      <button type="button" onClick={onDoi} aria-expanded={mo}
        className="mb-2 flex w-full cursor-pointer items-center gap-2 rounded-xl py-1 text-left text-[15px] font-semibold text-ink">
        <span className={cn("size-2 rounded-full", DOT[tone])} />
        {ten}<span className="tnum text-[13px] font-medium text-ink-3">{f.n(n)}</span>
        {moi > 0 && <span className="rounded-full bg-brand px-1.5 py-px text-[11px] font-bold text-white">{f.n(moi)} {t.neu}</span>}
        <span className="ml-auto grid size-7 place-items-center rounded-lg text-ink-3" aria-label={mo ? t.hide : t.show}><ChevronDown className={cn("size-4 transition-transform", mo && "rotate-180")} /></span>
      </button>
      {mo && <div className="grid grid-cols-1 items-start gap-2 md:grid-cols-2 xl:grid-cols-3">{children}</div>}
    </section>
  );
}

function Dong({ x, gia, t, f, now, mo, onDoi, moi, chonMo = false, daChon = false, onChon }) {
  const tone = TONE_S[x.s];
  const coVang = x.tg > 0 && x.s !== "noi" && !x.cs;
  const coNgay = !x.tg && +x.td > 0 && x.s !== "noi";
  const coDy = coDay(x);
  const coSo = coVang || coNgay || coDy || (x.tk > 0 && x.s !== "noi");
  const coTab = !!(x.wl || coDy);                         // (03/12) có mục Tỉ lệ thắng thua  (09/12 bỏ mục Khách đăng nhập)
  const [muc, setMuc] = useState("prog");
  const pct = Math.max(0, Math.min(100, +x.pc || 0));
  const barTone = x.s === "xong" ? "ok" : x.s === "dung" ? "err" : coNgay || coDy ? "run" : "gold";
  const gc = ghiChu(x, t, f, now);
  const ten = x.ten || x.n;
  // (18/12) đầu thẻ là <div> (không phải <button>) để GIỮ / KÉO chọn chữ được (chép tên đơn); kéo chọn chữ thì không mở/đóng thẻ.
  const keo = useRef(null);
  const bamDau = () => (chonMo ? onChon() : onDoi());
  const onBam = (e) => {
    const k = keo.current;
    if (k && Math.hypot(e.clientX - k[0], e.clientY - k[1]) > 6) return;          // vừa kéo chọn chữ
    const sel = typeof window !== "undefined" && window.getSelection ? window.getSelection() : null;
    if (sel && !sel.isCollapsed && e.currentTarget.contains(sel.anchorNode)) return;   // đang bôi đen chữ trong thẻ
    bamDau();
  };
  const dt = !!(x.qk && !x.qd && x.nhom === "run");     // (03/12) đơn tặng đối tác: thẻ nền xanh đậm (gradient) + nút tạm dừng/chạy lại
  const iml = dt && LA_IML.test(String(x.ten || x.n));   // (28/12) đơn tặng IML: nền chuyển màu xanh dương, chữ + nút trắng
  const nutNgl = !!(x.qk && x.qd && x.nhom === "run");   // (18/12) đơn NGL gói DAY: thẻ thường + cùng nút tạm dừng/chạy lại (bản sáng)
  return (
    <article style={iml ? IML_NEN : dt ? DT_NEN : undefined} className={cn("relative min-w-0 overflow-hidden rounded-xl border bg-white transition-colors", chonMo && daChon && "ring-2 ring-brand ring-offset-1",
      iml ? "border-[oklch(1_0_0/0.2)] shadow-[0_10px_24px_-14px_oklch(0.42_0.11_240/0.8)]" : dt ? "border-[oklch(1_0_0/0.08)] shadow-[0_10px_24px_-14px_oklch(0.27_0.055_168/0.8)]" : mo ? "border-brand/50 shadow-[var(--shadow-card)]" : "border-line hover:border-ink-3/40")}>
      {dt && (
        <div className={cn("flex items-center gap-1.5 pt-2.5 text-[11.5px] font-bold uppercase tracking-[0.06em]", iml ? "text-[#fff]" : "text-[oklch(0.84_0.14_85)]", "pl-3.5 pr-3.5")}>
          {!iml && <Co />}{t.dt.lab}
          <Pin className="ml-auto size-3.5 text-ink-3" aria-label={t.dt.pin} />
        </div>
      )}
      <div role="button" tabIndex={0} onClick={onBam} onPointerDown={(e) => { keo.current = [e.clientX, e.clientY]; }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); bamDau(); } }}
        aria-expanded={chonMo ? undefined : mo} aria-pressed={chonMo ? daChon : undefined}
        className={cn("block w-full cursor-pointer select-text py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand", dt ? "px-3.5 pt-1" : "px-3.5")}>
        <div className="flex items-center gap-2">
          {chonMo && (daChon ? <SquareCheck className={cn("size-[18px] shrink-0", iml ? "text-[#fff]" : dt ? "text-[oklch(0.84_0.14_85)]" : "text-brand")} aria-hidden="true" />
            : <Square className="size-[18px] shrink-0 text-ink-3" aria-hidden="true" />)}
          {moi && <span className="shrink-0 rounded-md bg-brand px-1.5 py-px text-[10.5px] font-bold uppercase text-white">{t.neu}</span>}
          <span className={cn("min-w-0 flex-1 text-[14px] font-semibold leading-snug text-ink", mo ? "[overflow-wrap:anywhere]" : "truncate")} title={ten}>{ten}</span>
          {x.a && !x.ten && <span className="tnum shrink-0 rounded-md bg-wash px-1.5 py-px text-[11.5px] font-semibold text-ink-2">{x.a}</span>}
          {coSo && <span className="tnum shrink-0 text-[14px] font-bold text-ink">{f.pc(pct)}</span>}
          <ChevronDown className={cn("size-4 shrink-0 text-ink-3 transition-transform", mo && "rotate-180")} />
        </div>
        {coSo && <GoldBar pct={pct} tone={barTone} className="mt-1.5 h-1.5" />}
        <div className="tnum mt-1.5 flex items-center gap-x-2.5 text-[12.5px]">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
            {(x.s !== "cay" || x.cs) && !dt && <span className={cn("inline-flex items-center gap-1 font-medium", CHU[tone])}><span className={cn("size-1.5 rounded-full", DOT[tone])} />{nhan(x, t)}</span>}
            {x.nhom === "run" && x.mt != null && x.s !== "noi" && x.s !== "cho" && (+x.mt >= 100
              ? <span className="font-medium text-wait-ink">{t.full}</span>
              : <span className="text-ink-2">{t.tran(f.n(x.mt))}</span>)}
            {x.nhom === "run" && +x.g7 > 0 && <span className="inline-flex items-center gap-0.5 font-medium text-gold-ink">+{f.n(x.g7)}<Coin className="size-[1em]" /><span className="font-normal text-ink-3">{t.today}</span></span>}
          </div>
          {coDk(x) && dk(x) !== undefined && <span className={cn("ml-auto shrink-0", dk(x) != null && dk(x) <= 1 ? "font-semibold text-ok-ink" : "text-ink-3")}>{dk(x) == null ? t.calc : t.left(dk(x))}</span>}
          {x.nhom !== "run" && x.tx > 0 && <span className="ml-auto shrink-0 text-ink-3">{f.dt(x.tx)}</span>}
        </div>
      </div>
      {(dt || nutNgl) && <NutDoiTac x={x} t={t} f={f} now={now} sang={nutNgl} iml={iml} />}
      {x.gk && x.nhom === "run" && gia && gia[x.gl] && <GiaHan key={x.gk} x={x} gia={gia} t={t.gh} f={f} now={now} />}
      {mo && (
        <div className="border-t border-line-2 px-3.5 pb-3 pt-2.5 text-[13px]">
          {coTab && (
            <div role="tablist" className="mb-2.5 flex gap-1 overflow-x-auto rounded-lg bg-wash p-0.5">
              {[["prog", t.tabProg], ["wl", t.tabWl]].map(([m, ten]) => (
                <button key={m} type="button" role="tab" aria-selected={muc === m} onClick={() => setMuc(m)}
                  className={cn("h-7 shrink-0 cursor-pointer rounded-md px-2.5 text-[12.5px] font-semibold transition-colors", muc === m ? "bg-white text-ink shadow-[var(--shadow-card)]" : "text-ink-3 hover:text-ink")}>{ten}</button>
              ))}
            </div>
          )}
          {coTab && muc === "wl" ? <MucWl x={x} t={t} f={f} />
          : <>
          {coDy && (
            <div className="tnum text-ink-2">
              <span className="font-semibold text-ink">{t.dayM(f.n(x.dy[1]), f.n(x.dy[2]))}</span>
              {x.dy[3] ? <div className="mt-0.5 text-[12.5px] text-ink-3">{t.dl(f.d1(Math.min(x.dy[4] / 10, x.dy[5])), f.d1(x.dy[5]))}</div> : null}
            </div>
          )}
          {coVang && (
            <div className="tnum flex flex-wrap items-center gap-x-1 text-ink-2">
              <span className="font-semibold text-ink">{f.n(x.g)}</span><span>/ {f.n(x.tg)}</span><Coin className="size-[1.05em]" /><span className="sr-only">{t.gold}</span>
            </div>
          )}
          {coNgay && <div className="tnum text-ink-2">{t.day(f.d1(Math.min(+x.nd || 0, +x.td)), f.d1(x.td))}</div>}
          {x.tk > 0 && x.s !== "noi" && (
            <div className="tnum mt-1 inline-flex items-center gap-1 text-ink-2">
              <span className="font-semibold text-ink">{f.n(x.k)}</span><span>/ {f.n(x.tk)}</span><Gem className="size-[1.05em]" /><span className="sr-only">{t.gems}</span>
            </div>
          )}
          {x.nhom !== "run" && x.tx > 0 && <div className="tnum mt-1 text-[12.5px] text-ink-3">{t.finished} <span className="font-medium text-ink-2">{f.dt(x.tx)}</span></div>}
          {gc && <p className={cn("mt-1.5 leading-snug", x.s === "dung" ? "text-err-ink" : x.s === "gd" || x.s === "tam" ? "text-warn-ink" : "text-ink-2")}>{gc}</p>}
          <div className="tnum mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
            {x.t0 > 0 && <span><span className="text-ink-3">{t.received} </span><span className="font-medium text-ink-2">{f.dt(x.t0)}</span></span>}
            <span className="ml-auto flex flex-wrap gap-1.5">
              <Chep text={ten} t={t} ten={t.copyName} />
              <Chep text={textChep(x, t, f, now)} t={t} />
            </span>
          </div>
          </>}
        </div>
      )}
    </article>
  );
}

// ---------------------------------------------------------------- (03/12) THẺ ĐỐI TÁC: nút Tạm dừng / Chạy lại
// Gửi: PUT /pub/yc/<qk> {l: "dung"|"chay", t: giờ máy chủ, n: mã lần bấm} (luật Firebase chỉ nhận đúng 3 ô này).
// Xác nhận: GET /pub/xn/<qk> {s, k, t, n, m} do máy Xeon ghi. Sau khi bấm: hỏi 2 giây/lần tới khi máy trả lời đúng mã lần bấm (tối đa 2 phút).
const XN_MOCK = typeof window !== "undefined" ? window.__TRA_XN_MOCK__ : undefined;
const CHO_XN_MS = 120 * 1000;
async function docXn(qk) {
  if (XN_MOCK !== undefined) return typeof XN_MOCK === "function" ? XN_MOCK(qk) : XN_MOCK;
  const r = await fetch(`${firebaseConfig.databaseURL}/pub/xn/${qk}.json`, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
  if (!r.ok) throw new Error("net");
  return r.json();
}
async function guiYc(qk, l, n) {
  if (XN_MOCK !== undefined) { window.__TRA_YC__ = { qk, l, n }; return; }
  const r = await fetch(`${firebaseConfig.databaseURL}/pub/yc/${qk}.json`, {
    method: "PUT", credentials: "omit", referrerPolicy: "no-referrer", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ l, t: { ".sv": "timestamp" }, n }),
  });
  if (!r.ok) throw new Error("net");
}

// Thẻ đối tác: cùng bộ màu "Xanh sân cỏ" của menu trang quản lí (index.css [data-shell="pitch"]): nền xanh có quầng sáng,
// chữ vàng nhấn, ô mờ trắng 6%, nút sáng kiểu chip. Đổi biến màu ngay trên thẻ -> chữ/viền/thanh bên trong (kể cả phần mở rộng) tự sang màu tối.
const DT_NEN = {
  background: "radial-gradient(18rem 11rem at 0% 0%, oklch(0.42 0.08 165 / 0.7), transparent 70%), radial-gradient(16rem 10rem at 100% 100%, oklch(0.6 0.12 82 / 0.26), transparent 70%), linear-gradient(165deg, oklch(0.32 0.06 168) 0%, oklch(0.27 0.055 168) 100%)",
  "--color-ink": "oklch(0.97 0.015 160)", "--color-ink-2": "oklch(0.88 0.03 162)", "--color-ink-3": "oklch(0.8 0.04 165)",
  "--color-line": "oklch(1 0 0 / 0.14)", "--color-line-2": "oklch(1 0 0 / 0.1)", "--color-wash": "oklch(1 0 0 / 0.06)",
  "--color-white": "oklch(1 0 0 / 0.12)",
  "--color-gold": "oklch(0.79 0.15 82)", "--color-gold-deep": "oklch(0.7 0.15 70)", "--color-gold-ink": "oklch(0.84 0.14 85)",
  "--color-run": "oklch(0.79 0.15 82)", "--color-run-ink": "oklch(0.84 0.14 85)",
  "--color-ok": "oklch(0.78 0.14 155)", "--color-ok-ink": "oklch(0.86 0.12 155)", "--color-err": "oklch(0.7 0.17 27)", "--color-err-ink": "oklch(0.82 0.1 27)",
  "--color-warn-ink": "oklch(0.86 0.12 70)", "--color-wait-ink": "oklch(0.84 0.08 300)",
};
const NUT_CHINH = "inline-flex h-9 min-w-[96px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[oklch(0.95_0.035_160)] px-3 text-[13px] font-semibold text-[oklch(0.3_0.06_168)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[oklch(0.79_0.15_82)]";
const NUT_PHU = "inline-flex h-9 min-w-[96px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[oklch(1_0_0/0.12)] px-3 text-[13px] font-semibold text-[oklch(0.97_0.015_160)] transition-colors hover:bg-[oklch(1_0_0/0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[oklch(0.79_0.15_82)]";

// (28/12) đơn tặng IML: 1 nền chuyển màu xanh dương (tông xanh trời Uzbekistan), mọi chữ / thanh / nút màu trắng.
const LA_IML = /^(?:GL\.|KICK\.?)?IML/i;
const IML_NEN = {
  background: "linear-gradient(150deg, oklch(0.42 0.11 245) 0%, oklch(0.49 0.115 236) 55%, oklch(0.55 0.11 225) 100%)",
  "--color-ink": "#fff", "--color-ink-2": "oklch(0.97 0.015 230)", "--color-ink-3": "oklch(0.95 0.025 230)",
  "--color-line": "oklch(1 0 0 / 0.24)", "--color-line-2": "oklch(1 0 0 / 0.18)", "--color-wash": "oklch(1 0 0 / 0.12)",
  "--color-white": "oklch(1 0 0 / 0.14)", "--color-gold": "#fff", "--color-gold-deep": "#fff", "--color-gold-ink": "#fff",
  "--color-run": "#fff", "--color-run-ink": "#fff", "--color-ok": "#fff", "--color-ok-ink": "#fff",
  "--color-err-ink": "#fff", "--color-warn-ink": "#fff", "--color-wait-ink": "#fff",
};
const NUT_IML = "inline-flex h-9 min-w-[96px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff] ";
const NUT_IML_TRANG = NUT_IML + "bg-[#fff] text-[oklch(0.42_0.11_245)] hover:bg-[oklch(0.95_0.025_230)]";
const NUT_IML_VIEN = NUT_IML + "text-[#fff] ring-1 ring-inset ring-[oklch(1_0_0/0.6)] hover:bg-[oklch(1_0_0/0.14)]";

function Co() {   // lá cờ Bangladesh nhỏ (vẽ bằng CSS, không dùng emoji)
  return <span aria-hidden="true" className="relative inline-block h-[11px] w-4 shrink-0 rounded-[2px] bg-[#006a4e] ring-1 ring-[rgb(255_255_255/0.55)]"><span className="absolute left-[5px] top-[2.5px] size-1.5 rounded-full bg-[#f42a41]" /></span>;
}

// (18/12) bản SÁNG cho thẻ thường (đơn NGL gói DAY): cùng hành vi, đổi màu nút / nền dải cho hợp nền trắng.
const NUT_CHINH_S = "inline-flex h-9 min-w-[96px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-brand px-3 text-[13px] font-semibold text-white transition-colors hover:bg-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const NUT_PHU_S = "inline-flex h-9 min-w-[96px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[13px] font-semibold text-ink transition-colors hover:bg-wash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

function NutDoiTac({ x, t, f, now, sang = false, iml = false }) {
  const d = t.dt;
  const NUT_C = iml ? NUT_IML_TRANG : sang ? NUT_CHINH_S : NUT_CHINH, NUT_P = iml ? NUT_IML_TRANG : sang ? NUT_PHU_S : NUT_PHU;
  const NEN = iml ? "bg-[oklch(0.3_0.09_245/0.22)]" : sang ? "bg-wash" : "bg-[oklch(1_0_0/0.06)]";
  const [xn, setXn] = useState(null);           // xác nhận mới nhất của máy
  const [cho, setCho] = useState(null);         // {l, n, at} đang chờ máy trả lời
  const [hoi, setHoi] = useState(false);        // đang hỏi lại trước khi Tạm dừng
  const [loi, setLoi] = useState("");           // lỗi phía trình duyệt (net / timeout)
  const [daDoc, setDaDoc] = useState(false);    // đã đọc xác nhận lần đầu chưa (chưa -> hiện "đang tải", không đoán trạng thái)
  const choRef = useRef(null);
  choRef.current = cho;

  const doc = useCallback(async () => {
    try {
      const v = await docXn(x.qk);
      if (v && typeof v === "object") {
        setXn(v);
        const c = choRef.current;
        if (c && v.n === c.n && v.s !== "cho_dung" && v.s !== "cho_chay") setCho(null);
      }
    } catch { /* lần sau đọc lại */ }
    setDaDoc(true);
  }, [x.qk]);
  useEffect(() => { doc(); const id = setInterval(() => { if (document.visibilityState === "visible") doc(); }, 60 * 1000); return () => clearInterval(id); }, [doc]);
  useEffect(() => {                                // đang chờ: hỏi 2 giây/lần, quá 2 phút -> báo máy chưa trả lời
    if (!cho) return undefined;
    const id = setInterval(() => { if (Date.now() - cho.at > CHO_XN_MS) { setCho(null); setLoi("timeout"); } else doc(); }, 2000);
    return () => clearInterval(id);
  }, [cho, doc]);

  useEffect(() => {                                // (18/12) trang vừa gửi lệnh cho NHIỀU đơn: thẻ này có trong đó -> hiện "chờ máy xác nhận" như tự bấm
    const nghe = (e) => {
      const v = ((e.detail && e.detail.ds) || []).find((z) => z.qk === x.qk);
      if (!v) return;
      setHoi(false);
      if (v.ok) { setLoi(""); setCho({ l: e.detail.l, n: v.n, at: Date.now() }); } else { setCho(null); setLoi("net"); }
    };
    window.addEventListener("tra-nhieu", nghe);
    return () => window.removeEventListener("tra-nhieu", nghe);
  }, [x.qk]);

  const gui = async (l) => {
    setHoi(false); setLoi("");
    const n = Math.random().toString(36).slice(2, 12);
    setCho({ l, n, at: Date.now() });
    try { await guiYc(x.qk, l, n); } catch { setCho(null); setLoi("net"); }
  };

  const gio7 = f.hm(ve7h(now));
  const may = xn && xn.m != null ? xn.m : (/\bM(\d+)\s*$/i.exec(String(x.ten || "")) || [])[1] || "";
  const luc = xn && xn.t ? d.at(may, f.hm(xn.t * 1000)) : "";
  // trạng thái hiển thị
  let st, nut;
  const s = xn ? xn.s : x.s === "tam" ? "dung" : "chay";
  if (!daDoc) {
    st = { tone: "", icon: LoaderCircle, spin: true, ten: d.tai };
    nut = null;
  } else if (cho || s === "cho_dung" || s === "cho_chay") {
    st = { tone: "wait", icon: LoaderCircle, spin: true, ten: d.cho };
    nut = { l: cho ? cho.l : s === "cho_chay" ? "chay" : "dung", tat: true };
  } else if (loi || s === "loi") {
    const k = loi || (xn && xn.k) || "khac";
    st = { tone: "err", icon: TriangleAlert, ten: d.err[k] || d.err.khac };
    nut = { l: xn && xn.k === "admin" ? null : "lai" };
  } else if (s === "dung") {
    const admin = xn && xn.k === "admin";
    st = { tone: "", icon: Pause, ten: admin ? d.admin : xn && xn.k === "bot_tat" ? d.dungTat : d.dung, luc: admin ? luc : d.auto(gio7) };
    nut = admin ? null : { l: "chay" };
  } else if (s === "tat") {
    st = { tone: "", icon: Pause, ten: xn && xn.k === "ngu_dem" ? d.tatDem : d.tat, luc };
    nut = null;
  } else {
    st = { tone: "run", icon: CircleCheck, ten: xn && xn.k === "7h" ? d.resumed : d.run, luc };
    nut = { l: "dung" };
  }
  const lai = () => gui(cho ? cho.l : xn && xn.s === "dung" ? "chay" : "dung");
  const Icon = st.icon;
  const mau = { run: sang || iml ? "text-ok-ink" : "text-[oklch(0.86_0.12_155)]", wait: "text-warn-ink", err: "text-err-ink", "": "text-ink-2" }[st.tone];
  const bam = (l) => (l === "dung" ? () => setHoi(true) : l === "chay" ? () => gui("chay") : lai);

  return (
    <div className="px-3.5 pb-2.5">
      {hoi ? (
        <div className={cn("rounded-lg px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-2", NEN)}>
          {d.ask(gio7)}
          <div className="mt-2 flex justify-end gap-1.5">
            <button type="button" onClick={() => setHoi(false)} className={cn(iml ? NUT_IML_VIEN : NUT_P, "min-w-20")}>{d.cancel}</button>
            <button type="button" onClick={() => gui("dung")} className={NUT_C}><Pause className="size-3.5 fill-current" aria-hidden="true" />{d.pause}</button>
          </div>
        </div>
      ) : (
        <div className={cn("flex min-h-12 items-center gap-2.5 rounded-lg py-1.5 pl-2.5 pr-1.5 text-[12.5px]", NEN)}>
          <span role="status" aria-live="polite" className={cn("flex min-w-0 flex-1 items-center gap-1.5", mau)}>
            <Icon className={cn("size-[15px] shrink-0", st.spin && "animate-spin", st.icon === Pause && "fill-current")} aria-hidden="true" />
            <span className="min-w-0 leading-snug [overflow-wrap:anywhere]"><b className="font-semibold">{st.ten}</b>{st.luc && <span className="whitespace-nowrap text-ink-3"> · {st.luc}</span>}</span>
          </span>
          {nut && (nut.tat ? (
            <button type="button" disabled className={cn("inline-flex h-9 min-w-[96px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold", iml ? "bg-[oklch(1_0_0/0.14)] text-[#fff]" : sang ? "border border-line bg-white text-ink-3" : "bg-[oklch(1_0_0/0.06)] text-[oklch(0.8_0.04_165)]")}>
              {nut.l === "chay" ? <Play className="size-3.5 fill-current" aria-hidden="true" /> : <Pause className="size-3.5 fill-current" aria-hidden="true" />}{nut.l === "chay" ? d.resume : d.pause}</button>
          ) : nut.l === "chay" ? (
            <button type="button" onClick={bam("chay")} className={NUT_C}><Play className="size-3.5 fill-current" aria-hidden="true" />{d.resume}</button>
          ) : (
            <button type="button" onClick={bam(nut.l)} className={NUT_P}>
              {nut.l === "lai" ? <RotateCcw className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5 fill-current" aria-hidden="true" />}{nut.l === "lai" ? d.retry : d.pause}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// (03/12) ngày 'YYYY-MM-DD' (giờ VN) -> 'DD/MM'
const ngayNgan = (s) => { const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(s)); return m ? `${m[2]}/${m[1]}` : String(s); };

function MucWl({ x, t, f }) {
  const a = Object.entries(x.wl || {}).filter(([, v]) => Array.isArray(v)).sort((p, q) => (p[0] < q[0] ? 1 : -1));
  if (!a.length) return <p className="py-2 text-ink-3">{t.wlEmpty}</p>;
  // (07/12) v = [thắng, hòa, thua(, không rõ)]: "không rõ" = trận đá xong nhưng máy không đọc được màn kết quả -> vào số trận, không vào tỉ lệ thắng
  const tong = a.reduce((s, [, v]) => [s[0] + (+v[0] || 0), s[1] + (+v[1] || 0), s[2] + (+v[2] || 0), s[3] + (+v[3] || 0)], [0, 0, 0, 0]);
  const coK = tong[3] > 0;
  const pt = (v) => { const n = (+v[0] || 0) + (+v[1] || 0) + (+v[2] || 0); return n ? f.pc((100 * (+v[0] || 0)) / n) : "—"; };
  const dong = (ten, v, dam) => (
    <tr key={ten} className={cn("border-t border-line-2", dam && "font-semibold text-ink")}>
      <td className="py-1 pr-2">{ten}</td><td className="px-1 text-right">{f.n((+v[0] || 0) + (+v[1] || 0) + (+v[2] || 0) + (+v[3] || 0))}</td>
      <td className="px-1 text-right text-ok-ink">{f.n(v[0])}</td><td className="px-1 text-right">{f.n(v[1])}</td>
      <td className="px-1 text-right text-err-ink">{f.n(v[2])}</td>{coK && <td className="px-1 text-right text-ink-3">{f.n(+v[3] || 0)}</td>}<td className="pl-1 text-right font-semibold">{pt(v)}</td>
    </tr>
  );
  return (
    <div>
      <table className="tnum w-full text-[12.5px] text-ink-2">
        <thead><tr className="text-left text-[11.5px] text-ink-3"><th className="pb-1 font-medium">{t.cDate}</th><th className="px-1 text-right font-medium">{t.cM}</th>
          <th className="px-1 text-right font-medium">{t.cW}</th><th className="px-1 text-right font-medium">{t.cD}</th><th className="px-1 text-right font-medium">{t.cL}</th>{coK && <th className="px-1 text-right font-medium">{t.cK}</th>}<th className="pl-1 text-right font-medium">{t.cP}</th></tr></thead>
        <tbody>{dong(t.total, tong, true)}{a.map(([d, v]) => dong(ngayNgan(d), v, false))}</tbody>
      </table>
      <p className="mt-1.5 text-[11.5px] text-ink-3">{coK ? t.wlNoteK : t.wlNote}</p>
    </div>
  );
}

function MucDn({ x, t, f }) {
  const [moNgay, setMoNgay] = useState(null);
  const a = Object.entries(x.dn || {}).map(([d, v]) => [d, Array.isArray(v) ? +v[0] || 0 : +v || 0, Array.isArray(v) ? String(v[1] || "").split(",").filter(Boolean) : []])
    .filter((z) => z[1] > 0).sort((p, q) => (p[0] < q[0] ? 1 : -1));
  if (!a.length) return <p className="py-2 text-ink-3">{x.nhom === "run" ? t.dnEmpty : t.dnClear}</p>;
  const tong = a.reduce((s, z) => s + z[1], 0);
  return (
    <div>
      <div className="tnum mb-1.5 text-ink-2"><span className="font-semibold text-gold-ink">{t.times(f.n(tong))}</span> <span className="text-[12px] text-ink-3">· {t.dnTap}</span></div>
      <ul className="divide-y divide-line-2 rounded-lg border border-line-2">
        {a.map(([d, n, gio]) => (
          <li key={d}>
            <button type="button" onClick={() => setMoNgay(moNgay === d ? null : d)} aria-expanded={moNgay === d}
              className="tnum flex w-full cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left text-[12.5px] hover:bg-wash">
              <span className="font-medium text-ink">{ngayNgan(d)}</span><span className="ml-auto font-semibold text-ink">{t.times(f.n(n))}</span>
              <ChevronDown className={cn("size-3.5 text-ink-3 transition-transform", moNgay === d && "rotate-180")} />
            </button>
            {moNgay === d && (
              <div className="bg-wash px-2.5 pb-2 pt-1">
                <div className="mb-1 text-[11.5px] text-ink-3">{t.dnTimes}</div>
                <div className="tnum flex flex-wrap gap-1">{gio.length ? gio.map((h, i) => <span key={i} className="rounded-md border border-line bg-white px-1.5 py-px text-[12px] font-medium text-ink-2">{h}</span>) : <span className="text-[12px] text-ink-3">—</span>}</div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-[11.5px] leading-snug text-ink-3">{t.dnNote} {t.dnClear}</p>
    </div>
  );
}

function Chep({ text, t, ten }) {
  const [ok, setOk] = useState(false);
  const id = useRef();
  const go = () => {
    const xong = () => { setOk(true); clearTimeout(id.current); id.current = setTimeout(() => setOk(false), 1600); };
    try { navigator.clipboard.writeText(text).then(xong, xong); } catch { xong(); }
  };
  return (
    <button type="button" onClick={go} data-chep={text}
      className={cn("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[12.5px] font-medium hover:bg-wash", ok ? "text-ok-ink" : "text-ink")}>
      {ok ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{ok ? t.copied : ten || t.copy}
    </button>
  );
}

function Thong({ t, nut, onNut, tone = "off", nho }) {
  return (
    <div className={cn("mx-auto max-w-[520px] rounded-[var(--radius-card)] border border-line bg-white px-5 text-center shadow-[var(--shadow-card)]", nho ? "py-6" : "mt-6 py-10")}>
      <p className={cn("text-[15px]", tone === "err" ? "text-err-ink" : "text-ink-2")}>{t}</p>
      {nut && <button type="button" onClick={onNut} className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-brand px-4 text-[14px] font-medium text-white hover:bg-brand-ink"><RefreshCw className="size-4" />{nut}</button>}
    </div>
  );
}

function DangTai() {
  return (
    <div className="space-y-3 pt-2" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[70px] animate-pulse rounded-2xl bg-white/70" />)}</div>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-white/70" />)}</div>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<StrictMode><App /></StrictMode>);
