// The seagull thief (two wing positions, 26x18), the two buoys (16x20) and the frenzy splash (26x18).
include("kit.px.js")
const big = (id, w, h, draw) => { const g = new Buf(w, h); draw(g); sprite("fn_" + id, { w, h, outline: "#0a0d1f" }, (c) => g.flush(c)) };
const gullBody = (g) => {
  g.e(12, 11, 8, 3.6, WH).e(11, 12.4, 7, 2.2, "#c8d4e4").c(20, 8, 3.4, WH);           // body, belly shade, head
  g.y([0, 10, 5, 9, 5, 13, 1, 13], "#8a93ad").r(0, 11, 2, 1, INK);                      // tail
  g.y([22, 8, 26, 9, 22, 10], "#ff9a3a").p(25, 9, "#dd4650").r(20, 7, 2, 2, INK).p(20, 7, WH); // beak and eye
  g.l(18, 5, 22, 6, "#59627f").l(9, 15, 8, 17, "#ff9a3a").l(13, 15, 12, 17, "#ff9a3a"); // an angry brow, legs
};
big("gull1", 26, 18, (g) => { gullBody(g); g.y([7, 10, 3, 0, 9, 2, 16, 9], "#b9c8e8").y([3, 0, 9, 2, 6, 4], INK).l(6, 5, 12, 9, WH) });
big("gull2", 26, 18, (g) => { gullBody(g); g.y([6, 10, 16, 9, 10, 17, 5, 17], "#8a93ad").y([10, 17, 5, 17, 7, 14], INK).l(8, 11, 14, 10, WH) });
const buoy = (id, a, b) => big(id, 16, 20, (g) => {
  g.l(8, 0, 8, 5, "#8a93ad").y([9, 0, 14, 2, 9, 4], a);                               // pole and flag
  g.e(8, 12, 6.6, 6, a).r(2, 10, 13, 3, WH).e(5, 8, 1.6, 1.4, lt(a, 0.5)).y([2, 13, 14, 13, 12, 17, 4, 17], b);
  g.r(0, 17, 16, 1, "#6fc3e8").r(2, 18, 12, 1, "#cfe9f6").p(1, 18, "#6fc3e8").p(14, 18, "#6fc3e8");
});
buoy("buoy1", "#dd4650", "#8f2740"); buoy("buoy2", "#ffd76a", "#d99a35");
big("frenzy", 26, 18, (g) => {
  const fishy = (x, y, d, c) => g.e(x, y, 4, 2.6, c).y([x - 4 * d, y, x - 8 * d, y - 3, x - 8 * d, y + 3], dk(c, 0.2)).p(x + 2 * d, y - 1, INK);
  fishy(8, 5, 1, "#ff9a3a"); fishy(18, 7, -1, "#6fe3ff"); fishy(12, 12, 1, "#8ccf63");
  g.r(0, 15, 26, 3, "#2e79a8"); for (const x of [2, 9, 15, 21]) g.r(x, 14, 3, 1, "#cfe9f6").p(x + 1, 13, WH);
  g.p(3, 9, "#cfe9f6").p(22, 11, "#cfe9f6").p(14, 2, "#cfe9f6").p(24, 3, "#cfe9f6");
});
sheet("fun", ["fn_*"], { cols: 5, pad: 1 })
