// (28/12) Nút GIA HẠN cho đơn đang chạy của đối tác NGL / IML (chỉ hiện khi máy nhà cấp khóa x.gk + bảng giá).
// Gửi: PUT /pub/gh/<gk> {so, t: giờ máy chủ, n: mã lần bấm}. Kết quả: GET /pub/ghx/<gk> {s: san|gui|ok|loi|chua_ro, n, so, t} do máy nhà ghi.
// Chỉ đọc kết quả khi bấm nút hoặc còn lần bấm đang chờ (nhớ trong máy, tải lại trang vẫn còn). Tiền do máy nhà tính, trang này chỉ gửi số.
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarPlus, CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import { cn } from "../ui.jsx";
import { firebaseConfig } from "../firebase-config.js";

const HOI_MS = 5000;
const CHUA_NHAN_MS = 2 * 60 * 1000;
const KHOA_MS = 10.5 * 60 * 1000;          // máy nhà bỏ yêu cầu quá 10 phút -> sau mốc này bấm lại không sợ cộng 2 lần
const CHUA_RO_MS = 24 * 3600 * 1000;       // máy nhà chặn 24 giờ khi chưa rõ kết quả
const url = (nhanh, gk) => `${firebaseConfig.databaseURL}/pub/${nhanh}/${gk}.json`;
const NHO = (gk) => "tra:gh:" + gk;
const docNho = (gk) => { try { const v = JSON.parse(localStorage.getItem(NHO(gk)) || "null"); return v && Date.now() - v.at < CHUA_RO_MS ? v : null; } catch { return null; } };
const ghiNho = (gk, v) => { try { if (v) localStorage.setItem(NHO(gk), JSON.stringify(v)); else localStorage.removeItem(NHO(gk)); } catch { /* chế độ riêng tư */ } };
const NUT = "inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-default disabled:opacity-50";
const PHU = "border border-line bg-white text-ink hover:bg-wash";
const CHINH = "bg-brand text-white hover:bg-brand-ink";
/* (31/12) đơn ngày: đối tác tự nhập số ngày, giá đều mỗi ngày. g = xu nếu dưới 1000 (NGL), đồng nếu từ 1000 (IML); khớp gia_ngay ở máy nhà */
const giaNgay = (g, n) => (g < 1000 ? `${(g * n) / 100}$` : `${String(g * n).replace(/\B(?=(\d{3})+$)/g, ".")}đ`);

export function GiaHan({ x, gia, t, f, now }) {
  const { gk, gl } = x;
  const [mo, setMo] = useState(false);
  const [chonS, setChon] = useState(null);                     // [số, giá] - đơn vàng chọn mức
  const [soTxt, setSoTxt] = useState("");                      // đơn ngày: số ngày đang gõ
  const nhap = gl === "d" && gia && gia.n ? gia.n : null;      // máy nhà bản cũ chưa có giá mỗi ngày -> vẫn chọn mức
  const soN = +soTxt;
  const chon = nhap ? (soN >= 1 && soN <= nhap.m ? [soN, giaNgay(nhap.g, soN)] : null) : chonS;
  const [cho, setChoS] = useState(() => docNho(gk));           // {so, n, at}: lần bấm chưa có kết quả
  const [xn, setXn] = useState(null);
  const [bao, setBao] = useState(null);                        // {s: ok|loi|net, so}
  const choRef = useRef(cho);
  const setCho = useCallback((v) => { choRef.current = v; ghiNho(gk, v); setChoS(v); }, [gk]);

  const doc = useCallback(async () => {
    try {
      const r = await fetch(url("ghx", gk), { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!r.ok) return;
      const v = (await r.json()) || {};
      setXn(v);
      const c = choRef.current;
      if (c && v.n === c.n && (v.s === "ok" || v.s === "loi")) { setCho(null); setBao({ s: v.s, so: c.so, k: v.k }); }
    } catch { /* lần sau đọc lại */ }
  }, [gk, setCho]);

  const nhan = !!(cho && xn && xn.n === cho.n);                // máy nhà đã nhận đúng lần bấm này
  const tuoi = cho ? now - cho.at : 0;
  const chuaRo = !!(xn && xn.s === "chua_ro" && now - (+xn.t || 0) * 1000 < CHUA_RO_MS);
  const dangLam = !!cho || !!(xn && xn.s === "gui");
  const hoi = dangLam || chuaRo;
  useEffect(() => {
    if (!hoi) return undefined;
    doc();
    const id = setInterval(() => { if (document.visibilityState === "visible") doc(); }, HOI_MS);
    return () => clearInterval(id);
  }, [hoi, doc]);
  useEffect(() => { if (cho && xn && !nhan && tuoi > KHOA_MS) setCho(null); }, [cho, xn, nhan, tuoi, setCho]);

  const bamMo = () => { setBao(null); setChon(null); setSoTxt(""); if (!mo) { setXn(null); doc(); } setMo(!mo); };
  const gui = async () => {
    if (!chon || choRef.current) return;
    const c = { so: chon[0], n: Math.random().toString(36).slice(2, 12).padEnd(8, "0"), at: Date.now() };
    setCho(c); setMo(false); setChon(null); setSoTxt(""); setBao(null);
    let ma = 0;
    try {
      ma = (await fetch(url("gh", gk), { method: "PUT", credentials: "omit", referrerPolicy: "no-referrer", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ so: c.so, t: { ".sv": "timestamp" }, n: c.n }) })).status;
    } catch { /* rớt mạng: có thể đã tới nơi -> giữ khóa, chờ máy nhà */ }
    if (ma >= 400 && ma < 500) { setCho(null); setBao({ s: "net" }); }
  };

  const ds = (gia && gia[gl]) || [];
  const luong = (n) => (gl === "d" ? t.d(f.n(n)) : t.v(f.n(n)));
  let st = null;
  if (chuaRo) st = { mau: "text-warn-ink", I: TriangleAlert, chu: t.chuaRo };
  else if (cho && !nhan && tuoi > CHUA_NHAN_MS && !(xn && xn.s === "gui")) st = { mau: "text-warn-ink", I: TriangleAlert, chu: t.chuaNhan };
  else if (dangLam) st = { mau: "text-warn-ink", I: LoaderCircle, quay: true, chu: t.cho };
  else if (bao) st = bao.s === "ok" ? { mau: "text-ok-ink", I: CircleCheck, chu: t.ok(luong(bao.so)) } : { mau: "text-err-ink", I: TriangleAlert, chu: bao.s === "net" ? t.net : bao.k === "qua_lan" ? t.quaLan : t.loi };
  else if (+x.gt > 0) st = { mau: "text-ink-3", chu: t.tong(luong(x.gt)) };
  const khoa = dangLam || chuaRo;
  return (
    <div className="px-3.5 pb-2.5">
      <div className="flex items-center gap-2.5 text-[12.5px]">
        <span role="status" aria-live="polite" className={cn("flex min-w-0 flex-1 items-center gap-1.5 leading-snug", st && st.mau)}>
          {st && st.I && <st.I className={cn("size-[15px] shrink-0", st.quay && "animate-spin")} aria-hidden="true" />}
          {st && <span className="min-w-0 [overflow-wrap:anywhere]">{st.chu}</span>}
        </span>
        <button type="button" disabled={khoa} aria-expanded={mo && !khoa} onClick={bamMo} className={cn(NUT, PHU)}><CalendarPlus className="size-3.5" aria-hidden="true" />{t.nut}</button>
      </div>
      {mo && !khoa && (
        <div className="mt-2 rounded-lg bg-wash px-3 py-2.5 text-[12.5px] text-ink-2">
          {!xn ? <span className="flex items-center gap-1.5"><LoaderCircle className="size-[15px] animate-spin" aria-hidden="true" />{t.tai}</span> : <>
            {nhap ? <label className="block">{t.nhap}
              <input value={soTxt} onChange={(e) => setSoTxt(e.target.value.replace(/\D/g, "").slice(0, 3))} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} inputMode="numeric" autoComplete="off" placeholder="0"
                aria-invalid={soTxt !== "" && !chon} className="tnum mt-1.5 block h-11 w-full rounded-lg border border-line bg-white px-3 text-[16px] font-semibold text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 aria-invalid:border-err-ink" />
              <span className={cn("tnum mt-1.5 block", soTxt !== "" && !chon && "font-semibold text-err-ink")}>{t.mot(giaNgay(nhap.g, 1), nhap.m)}</span>
            </label> : <><div>{t.chon}</div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {ds.map(([n, g]) => (
                <button key={n} type="button" aria-pressed={!!chon && chon[0] === n} onClick={() => setChon([n, g])}
                  className={cn("tnum flex min-h-10 cursor-pointer flex-wrap items-center justify-between gap-x-2 rounded-lg border bg-white px-2.5 py-1.5 text-[13px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand", chon && chon[0] === n ? "border-brand ring-1 ring-brand" : "border-line hover:border-ink-3/40")}>
                  <span>{luong(n)}</span><span className="font-medium text-ink-2">{g}</span></button>
              ))}
            </div></>}
            {chon && <div className="tnum mt-2.5 text-[13px] font-semibold text-ink">{t.them(luong(chon[0]), gl === "d" ? f.n(chon[0] * 100) : "", chon[1])}</div>}
            <div className="mt-2 flex justify-end gap-1.5">
              <button type="button" onClick={bamMo} className={cn(NUT, PHU)}>{t.huy}</button>
              <button type="button" disabled={!chon} onClick={gui} className={cn(NUT, CHINH)}>{t.xn}</button>
            </div>
          </>}
        </div>
      )}
    </div>
  );
}
