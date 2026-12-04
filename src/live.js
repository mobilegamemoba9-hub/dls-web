// ====== DỮ LIỆU THẬT từ Firebase /web/may (lát 2, 05/11) ======
// Mỗi máy Xeon (gói WEB TÓM TẮT, web_tomtat.py) PUT /web/may/m<m> khi có đổi hoặc 10 phút/lần:
//   { v, m, moc, t, cpu?, ram?, kho:{READY..}, g7, k7, tabs:{ t<idx>: { i, s, n?, g?, tg?, k?, tk?, tr?, bd?, td?, san?, t7?, g7?, k7?, e?, kq? } } }
//   s = cay | cho (đủ 100 trận) | dung (tạm dừng) | loi | xong | ngung | san | tao | nhan | tat
// File này đổi dữ liệu đó sang dạng các trang đang dùng (giống data.js mẫu).

// Các máy Xeon đã nối Firebase (29/10). Máy chưa gửi dữ liệu -> hiện xám "chưa gửi dữ liệu".
export const KNOWN = [2, 10, 35, 38, 40, 42, 48, 56, 101, 202];
export const MAT_TIN_HIEU_S = 15 * 60;   // máy gửi ít nhất 10 phút/lần (+2 phút chu kỳ) -> quá 15 phút = mất tín hiệu
export const CPU_CAO = 85;
// (lát 4) bản web_tomtat mới nhất. Máy gửi 'b' từ 05/11c; bản cũ không có 'b' (05/11b có tên giả lập 'ten', 05/11 không có)
export const BAN_MOI = "07/11";
// (lát 5) bản có nút điều khiển (web_lenh) - máy bản cũ hơn: web không hiện nút
export const BAN_NUT = ["05/11d", "07/11"];
// (07/11) bản có thêm nút Lấy tay / Hủy lấy tay / Đã đổi tay việc Sheet
export const BAN_NUT7 = ["07/11"];

const num = (v) => (Number.isFinite(+v) ? +v : 0);

export function tuoi(s) {
  if (s < 60) return `${Math.max(0, Math.round(s))} giây`;
  if (s < 3600) return `${Math.round(s / 60)} phút`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ ${Math.round((s % 3600) / 60)} phút`;
  return `${Math.floor(s / 86400)} ngày`;
}

// trạng thái tab của web_tomtat -> khóa trang Máy
const K = { cay: "cay", cho: "cho", dung: "dung", loi: "warn", xong: "xong", ngung: "ngung", san: "san", sach: "sach", dp: "dp", tao: "tao", nhan: "nhan", tat: "off" };

// Mã thoát của bot (web_tomtat cắt lỗi còn 60 ký tự) -> chữ dễ đọc. 90 = ngủ đêm vì đủ 100 trận: KHÔNG phải lỗi.
const MA = { 92: "Acc bị khóa · bot đã dừng", 96: "Vàng/KC giảm (khách tiêu?) · bot đã dừng" };
const DAY = 86400000;
const bdMs = (bd) => { const t = bd ? new Date(bd.replace(" ", "T")).getTime() : NaN; return Number.isFinite(t) ? t : null; };

function tabOf(x, code, nowMs) {
  let k = K[x.s] || "off", health = x.e || "", nghi = false;
  if (x.lt === 1) { k = "tay"; health = ""; }                    // (07/11) tab READY đã khóa bằng "Lấy tay": không phải lỗi
  const ma = /thoát mã (\d+)/.exec(health);
  if (x.s === "loi" && ma && ma[1] === "90") { k = "cho"; health = ""; nghi = true; }
  else if (ma && MA[ma[1]]) health = MA[ma[1]];
  const tr = num(x.tr), g = num(x.g), tg = num(x.tg), td = num(x.td), bd = x.bd || "";
  const b = bdMs(bd);
  const ngay = td > 0 && b != null ? (nowMs - b) / DAY : null;   // gói theo ngày: số ngày đã cày
  // (04/12) gói ĐẾM TRẬN (DAY / VN 9NGAY): dy = [ngày, trận đã tính, trận cần, đã bắt đầu đếm]; gói DP: dp = [DP đã cày thêm, DP cần, trận, đã đọc DP gốc]
  const dy = Array.isArray(x.dy) && x.dy.length >= 4 && num(x.dy[2]) > 0 ? { tran: Math.max(0, num(x.dy[1])), can: num(x.dy[2]), dem: !!num(x.dy[3]) } : null;
  const dp = Array.isArray(x.dp) && x.dp.length >= 4 && num(x.dp[1]) > 0 ? { da: Math.max(0, num(x.dp[0])), can: num(x.dp[1]), doc: !!num(x.dp[3]) } : null;
  return {
    i: num(x.i), k, code, nghi,
    pkg: !!x.n,
    name: x.n || "",
    ten: x.ten || "",                    // tên giả lập (web_tomtat 05/11b đọc ldconsole)
    g, tg, td, ngay, dy, dp,
    kc: num(x.k7), kt: num(x.k), tk: num(x.tk),
    mt: num(x.t7),                       // trận từ 7h
    today: num(x.g7),                    // vàng từ 7h
    tr,                                  // trận cả gói
    gpm: tr > 0 && g > 0 ? g / tr : 0,   // vàng / trận trung bình của gói -> ước dự kiến xong
    bd,
    san: num(x.san),
    kq: x.kq || "",
    health,
    p: Number.isFinite(+x.p) ? +x.p : null,   // (05/11d) id gói đang hiện -> nút gửi kèm để máy kiểm đúng gói
    ps: x.ps === 1,                             // gói đang hiện là gói ĐÃ DỪNG (stopped)
    co: x.co || "",                             // cờ tab: D = DIRTY (xong đơn chưa dọn), R = đang xóa + clone
    kl: x.kl === 1,                             // tab NEW khóa vì tạo acc lỗi -> mở khóa được
    lt: x.lt === 1,                             // (07/11) tab đã khóa bằng "Lấy tay" (lay_tab) -> nút Hủy lấy tay
  };
}

// % tiến độ: gói theo vàng -> vàng/mục tiêu; gói theo NGÀY (mục tiêu vàng = 0) -> ngày đã cày / số ngày
export const pctOf = (t) => (t.dp ? Math.min(100, (t.dp.da / t.dp.can) * 100) : t.dy ? Math.min(100, (t.dy.tran / t.dy.can) * 100)
  : t.tg > 0 ? Math.min(100, (t.g / t.tg) * 100) : t.td > 0 && t.ngay != null ? Math.max(0, Math.min(100, (t.ngay / t.td) * 100)) : 0);   // (04/12) + DP / đếm trận

// raw = giá trị /web/may (object m<m> -> node) hoặc null
export function buildLive(raw, nowMs = Date.now()) {
  const now = nowMs / 1000;
  const nodes = {};
  for (const [key, v] of Object.entries(raw || {})) {
    if (!v || typeof v !== "object") continue;
    const m = Number.isFinite(+v.m) ? +v.m : +String(key).replace(/^m/, "");
    if (Number.isFinite(m)) nodes[m] = v;
  }
  const codes = [...new Set([...KNOWN, ...Object.keys(nodes).map(Number)])].sort((a, b) => a - b);
  const machines = codes.map((m) => {
    const code = "M" + m, v = nodes[m];
    if (!v) return { code, m, s: "none", cay: 0, cho: 0, san: 0, loi: 0, tat: 0, cpu: null, hb: "", why: "Chưa cài gói WEB TÓM TẮT", tabs: [], g7: 0, k7: 0, ban: "", cu: false };
    const raws = Object.values(v.tabs || {}).filter((x) => x && typeof x === "object");
    const tabs = raws.map((x) => tabOf(x, code, nowMs)).sort((a, b) => a.i - b.i);
    const ban = v.b ? String(v.b) : raws.some((x) => x.ten) ? "05/11b" : "05/11";
    const c = (...ks) => tabs.filter((t) => ks.includes(t.k)).length;
    const age = now - num(v.t);
    const cpu = v.cpu == null ? null : num(v.cpu);
    const loi = tabs.filter((t) => t.k === "warn" || (t.health && t.k !== "off"));
    const nLoi = tabs.filter((t) => t.k === "warn").length, nDon = loi.length - nLoi;
    let s = "ok", why = "";
    if (age > MAT_TIN_HIEU_S) { s = "err"; why = `Không có cập nhật ${tuoi(age)} (Agent tắt, máy treo hoặc mất mạng)`; }
    else if (loi.length || (cpu != null && cpu >= CPU_CAO)) {
      s = "warn";
      why = [nLoi ? `${nLoi} tab lỗi` : "", nDon ? `${nDon} tab xong đơn chưa dọn` : "", cpu != null && cpu >= CPU_CAO ? `CPU ${cpu}%` : ""].filter(Boolean).join(" · ");
    }
    return {
      code, m, s, why, cpu, ram: v.ram == null ? null : num(v.ram),
      hb: tuoi(age), age, t: num(v.t),
      cay: c("cay"), cho: c("cho"), dung: c("dung"), san: c("san"), sach: c("sach"), loi: loi.length, tat: c("off"),
      kho: v.kho || {}, g7: num(v.g7), k7: num(v.k7), moc: v.moc || "", tabs, real: true,
      ban, cu: ban !== BAN_MOI, kt: !!v.kh, nut: BAN_NUT.includes(ban), nut7: BAN_NUT7.includes(ban),
      sj: Array.isArray(v.sj) ? v.sj.filter((x) => x && Number.isFinite(+x.j)) : [],   // (07/11) việc Sheet kẹt "Cần đổi tay"
    };
  });
  return { machines, real: machines.filter((x) => x.s !== "none"), at: nowMs };
}

// dự kiến xong theo TRẬN (game cho 100 trận/ngày, reset 7h)
export function eta(t) {
  if (!t.tg && t.td > 0) {                                  // gói theo ngày
    if (t.ngay == null) return { ml: null, txt: "Chưa rõ ngày bắt đầu", d: null };
    const con = Math.ceil(t.td - t.ngay);
    return { ml: null, txt: con <= 0 ? "Đủ số ngày" : con === 1 ? "Ngày mai" : `~${con} ngày`, d: Math.max(0, con) };
  }
  if (!t.tg) return { ml: null, txt: "Chưa có mục tiêu", d: null };
  const left = Math.max(0, t.tg - t.g);
  if (t.tg > 0 && left === 0) return { ml: 0, txt: "Đủ mục tiêu", d: 0 };
  if (!t.gpm) return { ml: null, txt: "Chưa đủ số liệu", d: null };
  const ml = Math.ceil(left / t.gpm), rem = Math.max(0, 100 - t.mt);
  if (t.k !== "cho" && ml <= rem) return { ml, txt: "Hôm nay", d: 0 };
  const dd = Math.max(1, Math.ceil((ml - (t.k === "cho" ? 0 : rem)) / 100));
  return { ml, txt: dd === 1 ? "Ngày mai" : `~${dd} ngày`, d: dd };
}

const DANG = ["cay", "cho", "dung"];

// việc cần xử lý cho Tổng quan
export function issuesOf(live) {
  const out = [];
  for (const m of live.real) {
    if (m.s === "err") out.push({ id: m.code + "-hb", sev: "err", src: "Máy", t: `${m.code} mất tín hiệu`, time: m.hb + " trước", p: m.why + `. ${m.cay + m.cho} tab đang cày lúc cập nhật cuối.`, go: m.code });
    if (m.s === "err") continue;
    const loi = m.tabs.filter((t) => t.k === "warn" || (t.health && t.k !== "off"));
    if (loi.length) {
      const p = loi.slice(0, 4).map((t) => `Tab ${t.i}: ${t.health || "lỗi"}`).join(" · ") + (loi.length > 4 ? ` · +${loi.length - 4} tab` : "");
      out.push({ id: m.code + "-tab", sev: "warn", src: "Máy", t: `${m.code} có ${loi.length} tab cần xem`, time: m.hb + " trước", p, go: m.code });
    }
    if (m.sj && m.sj.length) out.push({ id: m.code + "-sj", sev: "warn", src: "Sheet", t: `${m.code} có ${m.sj.length} việc Sheet cần đổi tay`, time: m.hb + " trước", p: m.sj.slice(0, 3).map((x) => `${x.k} ${x.n}`).join(" · ") + (m.sj.length > 3 ? ` · +${m.sj.length - 3}` : "") + ". Sửa dòng đó trong Sheet rồi bấm \"Đã đổi tay\" ở trang máy.", go: m.code });
    if (m.cpu != null && m.cpu >= CPU_CAO) out.push({ id: m.code + "-cpu", sev: "warn", src: "Máy", t: `${m.code} CPU ${m.cpu}%`, time: m.hb + " trước", p: "Cao bất thường, giả lập có thể chậm/lag.", go: m.code });
  }
  const R = { err: 0, warn: 1 };
  return out.sort((a, b) => R[a.sev] - R[b.sev]);
}

export function soonOf(live) {
  const out = [];
  for (const m of live.real) for (const t of m.tabs) {
    if (!DANG.includes(t.k) || !t.pkg || (!t.tg && !t.td)) continue;
    const e = eta(t);
    if (e.d === 0 || e.d === 1) out.push({ n: t.name, d: e.d === 0 ? "Hôm nay" : "Ngày mai", p: Math.round(pctOf(t)), go: m.code });
  }
  return out.sort((a, b) => (a.d === b.d ? b.p - a.p : a.d === "Hôm nay" ? -1 : 1)).slice(0, 8);
}

// tab đang cày có vàng từ 7h < 50% trung vị các tab đang cày cùng máy (cần >= 3 tab và trung vị >= 2.000)
// (09/11) KHÔNG tính: gói bắt đầu sau mốc 7h gần nhất (đơn mới gửi hôm nay) và đơn chưa full sân (tên "60-7K": bot đang nâng sân)
const CHUA_FULL_SAN = /\d\s*-\s*\d+(?:[.,]\d+)?\s*K/i;
function moc7h(nowMs) { const d = new Date(nowMs); d.setHours(7, 0, 0, 0); if (d.getTime() > nowMs) d.setDate(d.getDate() - 1); return d.getTime(); }
export function slowOf(live, nowMs = Date.now()) {
  const out = [];
  const moc = moc7h(nowMs);
  for (const m of live.real) {
    const ts = m.tabs.filter((t) => (t.k === "cay" || t.k === "cho") && !CHUA_FULL_SAN.test(t.name || "") && !((bdMs(t.bd) ?? 0) >= moc));
    if (ts.length < 3) continue;
    const v = ts.map((t) => t.today).sort((a, b) => a - b);
    const med = v[Math.floor(v.length / 2)];
    if (med < 2000) continue;
    for (const t of ts) if (t.today < med * 0.5) out.push({ w: `${m.code} · tab ${t.i}`, n: t.name, today: t.today, note: `${t.mt} trận từ 7h, tab khác ~${med.toLocaleString("vi-VN")}`, ratio: Math.max(0.03, t.today / med), go: m.code });
  }
  return out.sort((a, b) => a.ratio - b.ratio);
}

// gói bắt đầu hôm nay (theo ngày máy tính đang xem)
export function newToday(live, nowMs = Date.now()) {
  const d = new Date(nowMs), p = (n) => String(n).padStart(2, "0");
  const today = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  let n = 0;
  for (const m of live.real) for (const t of m.tabs) if (t.pkg && t.bd.startsWith(today)) n++;
  return n;
}

const THU = ["Chủ nhật", "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy"];
export function ngayText(nowMs = Date.now()) {
  const d = new Date(nowMs), h = d.getHours();
  const buoi = h < 11 ? "Sáng" : h < 14 ? "Trưa" : h < 18 ? "Chiều" : "Tối";
  return `${buoi} ${d.getDay() === 0 ? "chủ nhật" : THU[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}
