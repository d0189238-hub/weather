// 全台一週天氣概況：用氣象署一週鄉鎮預報，挑各縣市代表鄉鎮，整理成「北部、宜蘭、中部、南部、花東」每天一段
// 輸入 townData["縣市|鄉鎮"].w = [[日期, 最高, 最低, 天氣代碼, 降雨機率, 紫外線, 1白天有雨|2晚上有雨], ...]

const REGIONS = [
  ["北部", [["臺北市", "中正區"], ["新北市", "板橋區"], ["基隆市", "仁愛區"], ["桃園市", "桃園區"], ["新竹市", "東區"], ["新竹縣", "竹北市"]]],
  ["宜蘭", [["宜蘭縣", "宜蘭市"], ["宜蘭縣", "羅東鎮"]]],
  ["中部", [["苗栗縣", "苗栗市"], ["臺中市", "西區"], ["彰化縣", "彰化市"], ["南投縣", "南投市"], ["雲林縣", "斗六市"]]],
  ["南部", [["嘉義市", "東區"], ["嘉義縣", "太保市"], ["臺南市", "中西區"], ["高雄市", "苓雅區"], ["屏東縣", "屏東市"]]],
  ["花東", [["花蓮縣", "花蓮市"], ["臺東縣", "臺東市"]]],
  // 外島：各自一區，天氣冷暖相同時表格會合成一列
  ["澎湖", [["澎湖縣", "馬公市"]]],
  ["金門", [["金門縣", "金城鎮"]]],
  ["馬祖", [["連江縣", "南竿鄉"]]]
];
const MAIN = 5;   // 前 5 區是本島，「全台各地」與回暖／轉涼只看本島
const WX = [
  { icon: "☀️", text: "晴", short: "晴" },
  { icon: "🌤️", text: "晴到多雲", short: "晴到多雲" },
  { icon: "☁️🌥️", text: "多雲到陰", short: "多雲" },
  { icon: "☁️🌦️", text: "陰天，部分地區有短暫雨", short: "短暫雨" },
  { icon: "☁️🌧️", text: "陰天，易有雨", short: "有雨" }
];
// 體感用語：參考氣象署舒適度的說法（寒冷、偏冷、偏涼、舒適、溫暖、炎熱）
const feel = t => t <= 10 ? "寒冷" : t <= 15 ? "偏冷" : t <= 20 ? "偏涼" : t <= 26 ? "舒適" : t <= 30 ? "溫暖" : "炎熱";
const WK = ["日", "一", "二", "三", "四", "五", "六"];

function wxScore(r) {
  const wc = Number(r[3]), pop = r[4], wet = r[6] || 0;
  if ((pop != null && pop >= 60) || ((wet & 1) && (pop == null || pop >= 40))) return 4;
  if (wet || (pop != null && pop >= 30)) return 3;
  if (wc >= 4) return 2;
  if (wc >= 2) return 1;
  return 0;
}
const join = names => names.length === REGIONS.length ? "全台各地" : names.join("・");
const mainHi = reg => { const m = reg.filter(r => REGIONS.findIndex(x => x[0] === r.name) < MAIN); return m.length ? m.reduce((a, r) => a + r.hi, 0) / m.length : null; };

export function buildWeek(townData, brief, todayStr) {
  const rowsOf = (pairs, date) => pairs.map(([c, t]) => {
    const T = townData[c + "|" + t] || Object.entries(townData).find(([k]) => k.startsWith(c + "|"))?.[1];
    return T && T.w ? T.w.find(r => r[0] === date) : null;
  }).filter(r => r && r[1] != null && r[2] != null);
  const dates = [...new Set(Object.values(townData).flatMap(T => (T.w || []).map(r => r[0])))].filter(d => d >= todayStr).sort().slice(0, 7);
  const days = [];
  // 回暖／轉涼要跟前一天比，所以多看今天之前一天
  const prevDate = [...new Set(Object.values(townData).flatMap(T => (T.w || []).map(r => r[0])))].filter(d => d < todayStr).sort().pop();
  let prevHi = null;
  if (prevDate) { const hs = REGIONS.slice(0, MAIN).map(([, pairs]) => { const R = rowsOf(pairs, prevDate); return R.length ? R.reduce((a, r) => a + r[1], 0) / R.length : null; }).filter(v => v != null); if (hs.length) prevHi = hs.reduce((a, b) => a + b, 0) / hs.length; }
  for (const date of dates) {
    const reg = [];
    for (const [name, pairs] of REGIONS) {
      const R = rowsOf(pairs, date); if (!R.length) continue;
      const hi = Math.round(R.reduce((a, r) => a + r[1], 0) / R.length), lo = Math.round(R.reduce((a, r) => a + r[2], 0) / R.length);
      const sc = R.map(wxScore).sort((a, b) => b - a), score = sc[Math.floor(sc.length * 0.4)];
      const fl = feel(lo), fh = feel(hi);
      reg.push({ name, hi, lo, score, temp: fl === fh ? "整日" + fl : `早晚${fl}，白天${fh}` });
    }
    if (reg.length < 3) continue;
    const group = (key, make) => { const m = new Map(); for (const r of reg) { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return [...m.values()].map(make); };
    const temp = group(r => r.temp, rs => ({ regions: join(rs.map(r => r.name)), text: rs[0].temp, lo: Math.min(...rs.map(r => r.lo)), hi: Math.max(...rs.map(r => r.hi)) }));
    const wx = group(r => r.score, rs => ({ regions: join(rs.map(r => r.name)), score: rs[0].score, icon: WX[rs[0].score].icon, text: WX[rs[0].score].text, short: WX[rs[0].score].short }))
      .sort((a, b) => b.score - a.score);
    const ahead = Math.round((Date.parse(date) - Date.parse(todayStr)) / 864e5);
    const wd = new Date(date + "T00:00:00Z").getUTCDay();
    const hiNow = mainHi(reg), diff = hiNow != null && prevHi != null ? hiNow - prevHi : 0;
    const trend = diff >= 3 ? "回暖" : diff <= -3 ? "轉涼" : null;
    prevHi = hiNow ?? prevHi;
    days.push({
      date, ahead, trend, main: MAIN, label: `週${WK[wd]}（${+date.slice(5, 7)}/${+date.slice(8, 10)}）`,
      why: ahead === 0 ? brief.why && brief.why.今天 : ahead === 1 ? brief.why && brief.why.明天 : null,
      temp, wx,
      // 表格用：每區的天氣分數與高低溫（App 會把天氣、冷暖都相同的地區合成一列）
      reg: reg.map(r => ({ name: r.name, hi: r.hi, lo: r.lo, score: r.score, text: WX[r.score].text, short: WX[r.score].short, temp: r.temp }))
    });
  }
  return { title: brief.title || null, days };
}

// 推播用：每天一行，例如「一 11/30｜北部・宜蘭有雨，其他多雲｜早晚偏冷」
export function weekPushBody(week, fromDate) {
  const ty = (week.ty || []).map(t => t.approaching ? `🌀 ${t.level}${t.name}：預計 ${t.nearLabel} 最接近臺灣，約 ${t.nearKm} 公里` : `🌀 ${t.level}${t.name}：距離臺灣約 ${t.nowKm} 公里`);
  return ty.concat(week.days.filter(d => d.date >= fromDate).slice(0, 7).map(d => {
    const w = d.wx.map((x, i) => (i > 0 && i === d.wx.length - 1 ? "其他" : x.regions) + x.short).join("，");
    const tc = new Map(); d.temp.forEach(t => tc.set(t.text, (tc.get(t.text) || 0) + t.regions.split("・").length));
    const mainTemp = [...tc.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return `${d.label.replace(/^週/, "").replace(/（(.+)）/, " $1")}｜${w}｜${mainTemp}` + (d.trend ? `｜${d.trend}` : "") + (d.air ? `｜😷 ${d.air.areas.join("・")}空氣差` : "");
  })).join("\n");
}
