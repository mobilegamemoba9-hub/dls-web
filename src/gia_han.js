// (28/12) Gia hạn đơn đối tác NGL / IML.
//   Máy nhà ghi mỗi lần gia hạn thành 1 khoản /web/gia_han/<gid> {n: tên gói, p, d: ngày gia hạn, l: "d"|"v", so, rev, t}.
//   Tiền tính vào NGÀY GIA HẠN, đơn gốc giữ tên + giá cũ. Trọng sửa / xóa khoản ở /web/sua/<gid> {rev, xoa}.
import { normName, giaTuDong, money } from "./store.js";

const DAY = 86400000;
const KEY = { NGL: "ngl", IML: "iml" };

/* gắn o.gh vào từng đơn (khớp tên gói); 2 dòng trùng tên: chỉ dòng chưa xóa đầu tiên */
export function ganGiaHan(orders, giaHan, sua) {
  const by = new Map();
  for (const o of orders) {
    o.gh = [];
    const k = normName(o.name), cu = by.get(k);
    if (!cu || (cu.xoa && !o.xoa)) by.set(k, o);
  }
  for (const [id, x] of Object.entries(giaHan || {})) {
    const s = (sua || {})[id] || {};
    const o = x && typeof x === "object" && by.get(normName(x.n));
    if (o && !s.xoa) o.gh.push({ id, day: x.d, l: x.l, so: x.so, rev: s.rev ?? x.rev ?? "", t: x.t });
  }
  for (const o of orders) o.gh.sort((a, b) => a.t - b.t);
  return orders;
}

/* mọi khoản tiền = đơn + các lần gia hạn (laGh). Khoản không khớp đơn nào vẫn tính cho đúng đối tác */
export function khoanTien(orders, giaHan, sua) {
  const co = new Map();
  for (const o of orders) { const k = normName(o.name); if (!co.has(k) || !o.xoa) co.set(k, o); }
  const out = [...orders];
  for (const [id, x] of Object.entries(giaHan || {})) {
    if (!x || typeof x !== "object" || !KEY[x.p] || !/^\d{4}-\d{2}-\d{2}$/.test(x.d || "")) continue;
    const s = (sua || {})[id] || {}, o = co.get(normName(x.n));
    out.push({ id, laGh: true, name: x.n, kenh: x.p, src: x.p, day: x.d, l: x.l, so: x.so, rev: s.rev ?? x.rev ?? "", xoa: !!s.xoa || !!(o && o.xoa), st: o ? o.st : "xong", t: x.t });
  }
  return out;
}

/* cộng tiền theo tháng (m) / ngày (d); n = số đơn gốc, gh = số lần gia hạn */
export function tongTien(khoan, rate) {
  const m = {}, d = {};
  const add = (box, key, x) => {
    const r = (box[key] ??= { ngl: 0, iml: 0, vn: 0, usd: 0, n: 0, gh: 0 });
    const t = money(x.rev);
    r[KEY[x.kenh] || "vn"] += (t.vnd + t.usd * rate) / 1e6;
    r.usd += t.usd; r[x.laGh ? "gh" : "n"]++;
  };
  for (const x of khoan) if (x.rev && !x.xoa) { add(m, x.day.slice(0, 7), x); add(d, x.day, x); }
  return { m, d };
}

/* các khoản của 1 đối tác trong kỳ công nợ (gồm cả đơn chưa có giá) */
export const trongKy = (khoan, kenh, tu, den) => khoan.filter((x) => !x.xoa && x.kenh === kenh && x.src !== "Tay" && x.day >= tu && x.day <= den);

export const themTxt = (x, en) => (x.l === "d" ? `+${x.so} ${en ? (x.so === 1 ? "day" : "days") : "ngày"}` : `+${x.so}K ${en ? "gold" : "vàng"}`);
export const tenKhoan = (x, en) => (x.laGh ? `${x.name} (${en ? "renewal" : "gia hạn"} ${themTxt(x, en)})` : x.name);
export function demTxt(n, gh, en) {
  if (en) return `${n} orders${gh ? ` + ${gh} renewal${gh > 1 ? "s" : ""}` : ""}`;
  return `${n} đơn${gh ? ` + ${gh} gia hạn` : ""}`;
}
export const demKhoan = (ds, en) => { const gh = ds.filter((x) => x.laGh).length; return demTxt(ds.length - gh, gh, en); };

/* đến hạn lùi theo các lần gia hạn: đơn ngày + số ngày; đơn vàng + số ngày của giá gói đó trong danh sách giá. Hạn chọn tay thắng */
export function congHan(o, h, prices) {
  if (!o.gh || !o.gh.length || o.han || h.dueT == null) return h;
  const them = o.gh.reduce((a, x) => a + (x.l === "d" ? x.so : (prices.find((p) => p.v === giaTuDong(`X.${x.so}K`, o.kenh)) || {}).d || 0), 0);
  const d = new Date(h.dueT); d.setDate(d.getDate() + them);
  const dueT = d.getTime();
  const r = { ...h, dueT, due: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}` };
  if (["xong", "ban"].includes(o.st)) return r;
  const now = new Date(); const n = Math.round((dueT - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / DAY);
  return { ...r, left: n < 0 ? `Trễ ${-n} ngày` : n === 0 ? "Hôm nay" : `${n} ngày`, ls: n < 0 ? "late" : "ok" };
}
