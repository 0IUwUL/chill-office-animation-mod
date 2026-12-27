// Small pixel pictures for the agent window's buttons: 12 x 10 art pixels, a letter per color.
import { div } from "gpui-kit";

const INK = {
  w: "#f3efe6", g: "#9aa1ad", k: "#2a1a1f", b: "#5aa7dc", c: "#bfe3f7", n: "#6b4026", r: "#e5534b", e: "#5fae57",
  d: "#3f8443", y: "#ffcf5a", o: "#e0953a", p: "#4f7fbf", u: "#7a4fc0", t: "#c96a3c", h: "#8a5a34",
};
const ART = {
  water: ["", "..wwwwwwww", "..w......w", "..wbbbbbbw", "..wbcbbbbw", "...wbbbbw", "...wbbcbw", "...wbbbbw", "...wwwwww"],
  coffee: ["...g..g", "....g..g", "", ".wwwwwwww", ".wnnnnnnwww", ".wwwwwwww.w", ".wwwwwwww.w", ".wwwwwwwwww", "..wwwwww"],
  lunch: ["", "....rr.ee", "...rrreeey", "..yyrreeyyy", ".wwwwwwwwww", ".wggggggggw", ".wwwwwwwwww", "..wwwwwwww", "...gggggg"],
  read: ["", ".pppp..pppp", ".pwwwppwwwp", ".pggwppwggp", ".pwwwppwwwp", ".pggwppwggp", ".pwwwppwwwp", ".pppppppppp", ".....pp"],
  outside: [".....y", "..y.....y", "....yyy", "...yyyyy", "y..yyyyy..y", "...yyyyy", "....yyy", "..y.....y", ".....y"],
  arcade: ["..uuuuuuu", "..uyyyyyu", "..ukkkkku", "..ukekrku", "..ukkbkku", ".uuuuuuuuu", ".ururuuyuu", "..uuuuuuu", "..ukkkkku", "..uuuuuuu"],
  pingpong: ["...rrrrr", "..rrrrrrr", "..rrrrrrr.ww", "..rrrrrrr.ww", "..rrrrrrr", "...rrrrr", "....hhh", ".....h", ".....h", ".....h"],
  feed: ["", ".....oo", "o...ooooo", "oo.owoowoo", "ooooowoowoko", "oo.owoowooo", "o...ooooo", ".....oo", "..b......b", ".b........b"],
  pet: [".o.......o", ".oo.....oo", ".ooooooooo", ".ooooooooo", ".okoooooko", ".oooowoooo", ".oowwrwwoo", "..oowwwoo", "...ooooo"],
  speed: ["", "......rrrr", ".g...rrrrrr", "....rrwrrr", "gg..rrwrrr", "...rrrrrrr", ".g.wwwwwwww", "....w.w..w"],
  stamina: ["", "......oo", ".....oooo", "..o..oooo.o", ".ooo..oo..o", "ooooooooooo", "bbcbbbcbbbcb", "cbbbcbbbcbbb", "bbcbbbcbbbcb"],
  power: ["", "...kkkkkk", "..kkggggkk", ".kkgg..ggkk", ".kkg....gkk", ".kkg....gkk", ".kkgg..ggkk", "..kkggggkk", "...kkkkkk"],
  guts: ["....r", "...rr", "...rrr.r", "..rrrrrr", "..rroorrr", ".rroooorr", ".rrooyoorr", ".rroyyyorr", "..rryyyrr", "...rrrrr"],
  wisdom: ["....yyy", "...yyyyy", "..yywwyyy", "..yywyyyy", "..yyyyyyy", "...yyyyy", "....yyy", "....ggg", "....ggg", ".....g"],
  waterplant: ["....ee", "....ed.ee", ".ee.ed.ed", ".ed.ed.ed", ".eeeedeed", "....ed", "..tttttt", "...tttt", "...tttt", "...tttt"],
};

// s: the size of one art pixel. Neighbours of one color are drawn as one box.
export function icon(name, s = 2) {
  const boxes = [];
  (ART[name] ?? []).forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const c = row[x];
      let n = 1;
      while (row[x + n] === c) n++;
      if (INK[c]) boxes.push(div().absolute().left(x * s).top(y * s).w(n * s).h(s).bg(INK[c]));
      x += n;
    }
  });
  return div().relative().flex_none().w(12 * s).h(10 * s).children(boxes);
}