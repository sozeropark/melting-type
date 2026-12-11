/* 녹는 한글 v2 — 데이터로 움직이는 한글 타입 그리드
   얼음 면적 → 남은 글자 수 · 기온 → 물결 높이 · 연도 → 글꼴(기후위기-한글 8단계) · 커서 → 열원 */
(() => {
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ================= 데이터 ================= */
  const C = window.CLIMATE;
  const OBS = new Map(C.ice);
  const Y0 = C.ice[0][0], LAST = C.ice[C.ice.length - 1][0], Y1 = 2050, ICE_END = 0.9;
  const vLast = OBS.get(LAST);
  const iceYear = (y) => (y <= LAST ? OBS.get(y) : vLast - (vLast - ICE_END) * Math.pow((y - LAST) / (Y1 - LAST), 1.3));
  const T = new Map(C.temp);
  const tLastY = C.temp[C.temp.length - 1][0];
  const t5 = C.temp.slice(-5);
  const tNow = t5.reduce((s, [, v]) => s + v, 0) / 5;
  const tAnchor = t5.reduce((s, [y]) => s + y, 0) / 5;
  const tempYear = (y) => (y <= tLastY ? T.get(y) : lerp(tNow, 2.0, clamp((y - tAnchor) / (Y1 - tAnchor))));
  // 소수 연도(재생 중)도 부드럽게
  const interp = (f, y) => { const a = Math.floor(y), b = Math.min(Y1, a + 1); return lerp(f(a), f(b), y - a); };
  const iceAt = (y) => interp(iceYear, clamp(y, Y0, Y1));
  const tempAt = (y) => interp(tempYear, clamp(y, Y0, Y1));
  const ICE0 = iceYear(Y0);
  const isObs = (y) => Math.round(y) <= LAST;
  const signed = (v, d = 2) => (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(v).toFixed(d);

  /* ================= 글꼴 ================= */
  const FY = [1979, 1990, 2000, 2010, 2019, 2030, 2040, 2050];
  // 글꼴: 국문(기본) = 기후위기-한글 8단계 / 영문 = Google Fonts "Climate Crisis" (YEAR 축 1979–2050을 같은 8개 연도로)
  const FAM = (i) => (window.__fontLang === "en"
    ? `"Climate Crisis EN ${FY[i]}", "Climate Crisis KR ${FY[i]}", "Pretendard Variable", sans-serif`
    : `"Climate Crisis KR ${FY[i]}", "Pretendard Variable", sans-serif`);
  const EN_URL = {};   // 연도별 영문 글꼴(라틴) 파일 주소 — SVG 저장에 쓴다
  let enReady = null;
  // Google Fonts는 YEAR 축 연도별 파일을 주지 않아서(항상 1979 모양), 원본 가변 글꼴(OFL)에서 8개 연도를 잘라 fonts/en/에 둔다
  const loadEN = () => enReady || (enReady = Promise.all(FY.map(async (y) => {
    const url = `fonts/en/ClimateCrisisEN-${y}.woff2`;
    EN_URL[y] = url;
    const f = new FontFace(`Climate Crisis EN ${y}`, `url(${url})`);
    document.fonts.add(f);
    await f.load();
  })));
  // 연도 → 0..7 사이의 연속 위치
  const fontPos = (y) => {
    const v = clamp(y, FY[0], FY[7]);
    let i = 0;
    while (i < 6 && v > FY[i + 1]) i++;
    return i + (v - FY[i]) / (FY[i + 1] - FY[i]);
  };

  /* ================= 상태 ================= */
  const st = {
    text: "녹기 전에, 적어 두세요.", year: Y0, size: 72, waveMul: 0.6, rot: 0, bg: "video", ink: null, sun: 1, motion: "wave", ease: "back", extrude: "off", mt: 0, align: "center", outline: false,
    phase: 0, mx: -9999, my: -9999, heat: 0, heatOn: false,
  };
  const canvas = $("grid"), ctx = canvas.getContext("2d"), stage = $("stage");
  let W = 0, H = 0, DPR = 1, letters = [];

  // 위치마다 늘 같은 난수(문장·크기를 바꿔도 같은 글자가 같은 순서로 사라짐)
  const hash = (n) => { let x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  /* ================= 외곽선: 북극 해빙 · 남극 대륙 =================
     [경도, 위도] 근사 좌표 → 극 투영(극점이 가운데). 글자는 이 외곽선을 따라 흐른다.
     북극: 1979년 9월 해빙 가장자리(근사). 연도가 흐르면 실제 해빙 면적만큼 오그라든다.
     남극: 대륙 해안선 + 빙붕(근사). */
  const ARCTIC = [[0,81],[20,80.5],[40,81.3],[60,81.6],[80,79.3],[100,78],[120,76.4],[140,75],[160,74],[180,73.4],[-160,72.8],[-140,72.4],[-120,73.2],[-100,75],[-80,77.2],[-62,79.4],[-45,80.6],[-32,79],[-24,77.2],[-16,78.4],[-8,80.2]];
  const ANTARCTIC = [[0,-70],[20,-69.8],[40,-68.5],[55,-67],[70,-68.3],[80,-66.8],[90,-66.4],[100,-65.9],[110,-66.1],[120,-66.6],[135,-66],[150,-68.4],[160,-70.4],[166,-73],[170,-76],[178,-78.2],[-170,-78.6],[-160,-77.6],[-150,-76.3],[-140,-75],[-130,-74.2],[-120,-73.6],[-110,-74.2],[-100,-73],[-90,-72.6],[-80,-73.2],[-75,-71],[-70,-69],[-66,-66.4],[-62,-64.3],[-57.5,-63.3],[-58.5,-65.2],[-61,-68.2],[-62,-71.2],[-60,-74.2],[-52,-77.4],[-40,-78.1],[-30,-77],[-20,-74.2],[-10,-71]];
  const project = (pts, south) => pts.map(([lon, lat]) => {
    const r = (90 - Math.abs(lat)) / 25, t = (lon * Math.PI) / 180;
    return south ? [r * Math.sin(t), -r * Math.cos(t)] : [r * Math.sin(t), r * Math.cos(t)];
  });
  // 모서리를 둥글게 (Chaikin 2회)
  const smooth = (p) => { for (let it = 0; it < 2; it++) { const q = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } p = q; } return p; };
  const SHAPES = { arctic: smooth(project(ARCTIC, false)), antarctic: smooth(project(ANTARCTIC, true)) };
  const RINGS = [-0.62, 0.62];   // 외곽선 양옆으로 평행한 두 줄 (글자 크기 배수)

  function build() {
    W = stage.clientWidth; H = stage.clientHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    { const bc = document.getElementById("beads"); if (bc) { bc.width = canvas.width; bc.height = canvas.height; } }
    const S = st.size;
    ctx.font = `${S}px ${FAM(0)}`;
    const adv = Math.max(S * 0.6, ctx.measureText("가").width) * 1.06;
    // 입력칸의 줄마다 한 줄씩. 줄이 그리드 줄 수보다 적으면 반복한다 (띄어쓰기는 빈칸으로 유지)
    const rowsText = (st.text || "녹기 전에, 적어 두세요.").split("\n").map((t) => t.trim()).filter(Boolean);
    if (!rowsText.length) rowsText.push("녹기 전에, 적어 두세요.");
    letters = [];
    // 가운데 정렬: 문장을 여러 줄로 쌓은 단정한 블록 (주변으로 배경이 보이게)
    const lead = S * 1.18;
    const lines = Math.max(3, Math.min(4, Math.floor((H * 0.6) / lead)));   // 최대 4줄
    // 한 줄 = 문장 하나. 글자마다 실제 폭으로 배치(띄어쓰기·쉼표는 좁게)
    const wOf = (ch) => (ch.trim() ? Math.max(S * 0.45, ctx.measureText(ch).width) * 1.04 : S * 0.32);
    const rowsW = rowsText.map((t) => { const cs = [...t], ws = cs.map(wOf); return { cs, ws, total: ws.reduce((a, b) => a + b, 0) }; });
    const shift = 0;   // 화면 가운데 정렬
    let id = 0;
    for (let r = 0; r < lines; r++) {
      const by = (r - (lines - 1) / 2) * lead - (W >= 760 ? H * 0.05 : 0);   // 살짝 위로 (왼쪽 아래 FIG 상자와 겹치지 않게)
      const { cs: chars, ws, total } = rowsW[r % rowsW.length];
      // 정렬: 가장 긴 줄의 폭을 블록 폭으로 삼아 왼쪽·가운데·오른쪽에 맞춘다
      // 정렬: 왼쪽 = 화면 왼쪽 여백에 붙임, 오른쪽 = 조절판 바로 왼쪽에 붙임, 가운데 = 화면 가운데
      const marg = Math.max(W > 760 ? 40 : 16, W * 0.05);
      let x = st.align === "left" ? -(W - pad.r) / 2 + marg : st.align === "right" ? W / 2 + pad.r / 2 - marg - total : -total / 2;   // 왼쪽 = 화면 왼쪽 끝, 오른쪽 = 화면 오른쪽 끝 (조절판 무시)
      chars.forEach((ch, c) => {
        const bx = x + ws[c] / 2 + shift; x += ws[c];
        const raw = Math.sin(bx * 0.0042 + 1.3) + Math.sin(by * 0.0057 + 2.1) + Math.sin((bx + by) * 0.0031 + 0.7) + (hash(id) - 0.5) * 0.9;
        if (ch.trim()) letters.push({ ch, bx, by, raw, u: 0, v: hash(id + 0.5) });
        id++;
      });
    }
    // 순위로 바꿔 0~1 고르게 → '남은 글자 비율 = 남은 얼음 비율'이 정확히 맞도록
    const order = letters.map((L, i) => [L.raw, i]).sort((a, b) => a[0] - b[0]);
    order.forEach(([, i], k) => (letters[i].u = (k + 0.5) / order.length));
  }

  /* ================= 그리기 ================= */
  // 반응형: 조절판이 차지한 자리(오른쪽 사이드바 폭 / 아래쪽 패널 높이)를 빼고 남은 화면 가운데에 글자를 둔다
  const pad = { r: 0, b: 0 };
  const measurePad = () => {
    const p = document.getElementById("panel");
    if (!p) return;
    const wide = innerWidth > 760, col = p.classList.contains("collapsed");
    pad.r = wide && !col ? p.offsetWidth : 0;
    pad.b = !wide && !col ? p.offsetHeight + 12 : 0;
  };
  const buckets = Array.from({ length: 8 }, () => []);
  /* ── OUTLINE 보기: 글꼴 파일 속 곡선(기준점·손잡이)을 그대로 꺼내 선으로 그린다 ── */
  const OUT = { ko: [], en: [] }, OUT_P = { ko: [], en: [] }, geoCache = new Map();
  const loadOutline = (lang, fi) => {
    if (OUT[lang][fi] || OUT_P[lang][fi] || !window.opentype) return;
    const url = `fonts/outline/ClimateCrisis${lang === "en" ? "EN" : "KR"}-${FY[fi]}.woff`;
    OUT_P[lang][fi] = fetch(url).then((r) => r.arrayBuffer()).then((buf) => { OUT[lang][fi] = opentype.parse(buf); }).catch((e) => console.warn(e));
  };
  // 글자 하나의 윤곽: 글꼴 단위 → 글자 중심 기준 CSS px (fillText의 center/middle과 같은 자리)
  /* 펜툴처럼 최소한의 점으로: 글꼴 윤곽을 촘촘히 펼친 뒤, 꺾이는 모서리는 남기고
     부드러운 구간은 가능한 적은 3차 곡선으로 다시 맞춘다 (Schneider 곡선 맞춤 방식) */
  const V = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1]], add: (a, b) => [a[0] + b[0], a[1] + b[1]],
    mul: (a, k) => [a[0] * k, a[1] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1],
    len: (a) => Math.hypot(a[0], a[1]), dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
    norm: (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; },
  };
  const bez = (deg, c, t) => {   // de Casteljau
    const p = c.slice(0, deg + 1).map((q) => q.slice());
    for (let i = 1; i <= deg; i++) for (let j = 0; j <= deg - i; j++) p[j] = [p[j][0] * (1 - t) + p[j + 1][0] * t, p[j][1] * (1 - t) + p[j + 1][1] * t];
    return p[0];
  };
  const fitCurve = (pts, tolSq) => {
    const out = [];
    const chord = (f, l) => { const u = [0]; for (let i = f + 1; i <= l; i++) u.push(u[i - f - 1] + V.dist(pts[i], pts[i - 1])); const m = u[u.length - 1] || 1; return u.map((x) => x / m); };
    const gen = (f, l, u, t1, t2) => {
      const p1 = pts[f], p2 = pts[l], C = [[0, 0], [0, 0]], X = [0, 0];
      for (let i = 0; i <= l - f; i++) {
        const uu = u[i], t = 1 - uu, bb = 3 * uu * t, b0 = t * t * t, b1 = bb * t, b2 = bb * uu, b3 = uu * uu * uu;
        const a1 = V.mul(t1, b1), a2 = V.mul(t2, b2);
        const tmp = V.sub(V.sub(pts[f + i], V.mul(p1, b0 + b1)), V.mul(p2, b2 + b3));
        C[0][0] += V.dot(a1, a1); C[0][1] += V.dot(a1, a2); C[1][1] += V.dot(a2, a2);
        X[0] += V.dot(a1, tmp); X[1] += V.dot(a2, tmp);
      }
      C[1][0] = C[0][1];
      const det = C[0][0] * C[1][1] - C[1][0] * C[0][1];
      let al1, al2;
      if (Math.abs(det) > 1e-12) { al1 = (X[0] * C[1][1] - X[1] * C[0][1]) / det; al2 = (C[0][0] * X[1] - C[1][0] * X[0]) / det; }
      else { const c0 = C[0][0] + C[0][1], c1 = C[1][0] + C[1][1]; al1 = al2 = Math.abs(c0) > 1e-12 ? X[0] / c0 : Math.abs(c1) > 1e-12 ? X[1] / c1 : 0; }
      const sl = V.dist(p1, p2);
      if (al1 < 1e-6 * sl || al2 < 1e-6 * sl || al1 > sl * 2 || al2 > sl * 2) al1 = al2 = sl / 3;
      return [p1, V.add(p1, V.mul(t1, al1)), V.add(p2, V.mul(t2, al2)), p2];
    };
    const maxErr = (f, l, c, u) => {
      let m = 0, idx = Math.floor((l - f + 1) / 2) + f;
      for (let i = f + 1; i < l; i++) { const d = V.sub(bez(3, c, u[i - f]), pts[i]), e = V.dot(d, d); if (e >= m) { m = e; idx = i; } }
      return [m, idx];
    };
    const newton = (c, p, u) => {
      const c1 = [0, 1, 2].map((i) => V.mul(V.sub(c[i + 1], c[i]), 3)), c2 = [0, 1].map((i) => V.mul(V.sub(c1[i + 1], c1[i]), 2));
      const q = bez(3, c, u), q1 = bez(2, c1, u), q2 = bez(1, c2, u), d = V.sub(q, p), df = V.dot(q1, q1) + V.dot(d, q2);
      return Math.abs(df) < 1e-12 ? u : u - V.dot(d, q1) / df;
    };
    const fit = (f, l, t1, t2, depth) => {
      if (l - f <= 1 || depth > 12) { const dd = V.dist(pts[f], pts[l]) / 3; out.push([pts[f], V.add(pts[f], V.mul(t1, dd)), V.add(pts[l], V.mul(t2, dd)), pts[l]]); return; }
      let u = chord(f, l), split = f, maxE = Math.max(tolSq, tolSq * tolSq), inOrder = true;
      for (let it = 0; it <= 4; it++) {
        const c = gen(f, l, u, t1, t2), [e, idx] = maxErr(f, l, c, u);
        if (e < tolSq && inOrder) { out.push(c); return; }
        split = idx;
        if (e >= maxE) break;
        u = u.map((uu, i) => newton(c, pts[f + i], uu));
        inOrder = u.every((x, i) => i === 0 || x > u[i - 1]);
        maxE = e;
      }
      split = Math.min(l - 1, Math.max(f + 1, split));
      const tc = V.norm(V.sub(pts[split - 1], pts[split + 1]));
      fit(f, split, t1, tc, depth + 1); fit(split, l, V.mul(tc, -1), t2, depth + 1);
    };
    const n = pts.length - 1;
    fit(0, n, V.norm(V.sub(pts[Math.min(2, n)], pts[0])), V.norm(V.sub(pts[Math.max(n - 2, 0)], pts[n])), 0);
    return out;
  };
  const simplifyGlyph = (commands, tol) => {
    // 1) 윤곽(contour)별로 조각 나누기
    const contours = []; let cur = null, pos = null;
    for (const c of commands) {
      if (c.type === "M") { cur = { start: [c.x, c.y], segs: [] }; contours.push(cur); pos = [c.x, c.y]; }
      else if (c.type === "L") { cur.segs.push({ c: [pos, [c.x, c.y]] }); pos = [c.x, c.y]; }
      else if (c.type === "Q") { cur.segs.push({ c: [pos, [c.x1, c.y1], [c.x, c.y]] }); pos = [c.x, c.y]; }
      else if (c.type === "C") { cur.segs.push({ c: [pos, [c.x1, c.y1], [c.x2, c.y2], [c.x, c.y]] }); pos = [c.x, c.y]; }
      else if (c.type === "Z" && cur) { if (V.dist(pos, cur.start) > 0.5) cur.segs.push({ c: [pos, cur.start] }); }
    }
    const res = [];
    for (const ct of contours) {
      const segs = ct.segs.filter((sg) => V.dist(sg.c[0], sg.c[sg.c.length - 1]) > 0.3 || sg.c.length > 2);
      if (!segs.length) continue;
      const tIn = (sg) => { const c = sg.c; for (let i = c.length - 2; i >= 0; i--) if (V.dist(c[i], c[c.length - 1]) > 0.3) return V.norm(V.sub(c[c.length - 1], c[i])); return [1, 0]; };
      const tOut = (sg) => { const c = sg.c; for (let i = 1; i < c.length; i++) if (V.dist(c[i], c[0]) > 0.3) return V.norm(V.sub(c[i], c[0])); return [1, 0]; };
      // 2) 모서리: 들어오는 방향과 나가는 방향이 28° 넘게 꺾이는 점
      const N = segs.length, corner = segs.map((sg, i) => V.dot(tIn(segs[(i - 1 + N) % N]), tOut(sg)) < Math.cos(28 * Math.PI / 180));
      let s0 = corner.indexOf(true);
      const smoothLoop = s0 < 0; if (smoothLoop) s0 = 0;
      // 3) 모서리에서 모서리까지 한 구간씩 촘촘히 펼친 뒤 곡선 맞춤
      const runs = []; let run = [];
      for (let k = 0; k < N; k++) {
        const i = (s0 + k) % N;
        if (k > 0 && corner[i]) { runs.push(run); run = []; }
        run.push(segs[i]);
      }
      runs.push(run);
      const out = [];
      for (const r of runs) {
        const pts = [r[0].c[0]];
        for (const sg of r) {
          const c = sg.c, deg = c.length - 1, steps = deg === 1 ? 1 : 12;
          for (let j = 1; j <= steps; j++) { const p = bez(deg, c, j / steps); if (V.dist(p, pts[pts.length - 1]) > 0.4) pts.push(p); }
        }
        if (pts.length < 2) continue;
        const allLines = r.every((sg) => sg.c.length === 2);
        // 곧은 선이 이어진 구간은 꺾임 없이 거의 일직선이면 한 줄로
        const a = pts[0], z = pts[pts.length - 1], dz = V.norm(V.sub(z, a));
        const straight = pts.every((p) => Math.abs((p[0] - a[0]) * dz[1] - (p[1] - a[1]) * dz[0]) < tol * 0.6);
        if (straight || (allLines && r.length === 1)) out.push(["L", a, z]);
        else for (const c of fitCurve(pts, tol * tol)) out.push(["C", c[0], c[1], c[2], c[3]]);
      }
      if (out.length) res.push(out);
    }
    return res;
  };
  const simpCache = new Map();
  const glyphGeo = (lang, fi, ch, S) => {
    const font = OUT[lang][fi];
    if (!font) return null;
    const key = `${lang}|${fi}|${ch}|${S}`;
    let g = geoCache.get(key);
    if (g) return g;
    if (geoCache.size > 3000) geoCache.clear();
    const gl = font.charToGlyph(ch), k = S / font.unitsPerEm;
    const sk = `${lang}|${fi}|${ch}`;
    let simp = simpCache.get(sk);
    if (!simp) { simp = simplifyGlyph(gl.path.commands, font.unitsPerEm * 0.012); simpCache.set(sk, simp); }   // 허용 오차: 글자 높이의 1.2%
    const ox = -gl.advanceWidth * k / 2, oy = (font.ascender + font.descender) / 2 * k;
    const P = (p) => [p[0] * k + ox, -p[1] * k + oy];
    const cmds = [], on = [], off = [], hd = [];
    for (const contour of simp) {
      const st0 = P(contour[0][1]);
      cmds.push(["M", st0]); on.push(st0);
      contour.forEach((sg, i) => {
        const end = P(sg[sg.length - 1]), last = i === contour.length - 1;
        if (sg[0] === "L") cmds.push(["L", end]);
        else {
          const p0 = P(sg[1]), a = P(sg[2]), b = P(sg[3]);
          cmds.push(["C", a, b, end]); off.push(a, b); hd.push([p0, a], [end, b]);
        }
        if (!last) on.push(end);
      });
      cmds.push(["Z"]);
    }
    g = { cmds, on, off, hd };
    geoCache.set(key, g);
    return g;
  };
  // 글자 위치·기울기·늘어짐 행렬을 적용해 화면 좌표로
  const geoMap = (g, x, yy, a, b, c, d) => {
    const T = (p) => [x + a * p[0] + c * p[1], yy + b * p[0] + d * p[1]];
    return {
      cmds: g.cmds.map((cm) => [cm[0], ...cm.slice(1).map(T)]),
      on: g.on.map(T), off: g.off.map(T), hd: g.hd.map(([p, q]) => [T(p), T(q)]),
    };
  };
  const pathTo = (cx2, cmds) => {
    for (const cm of cmds) {
      if (cm[0] === "M") cx2.moveTo(cm[1][0], cm[1][1]);
      else if (cm[0] === "L") cx2.lineTo(cm[1][0], cm[1][1]);
      else if (cm[0] === "C") cx2.bezierCurveTo(cm[1][0], cm[1][1], cm[2][0], cm[2][1], cm[3][0], cm[3][1]);
      else if (cm[0] === "Q") cx2.quadraticCurveTo(cm[1][0], cm[1][1], cm[2][0], cm[2][1]);
      else cx2.closePath();
    }
  };
  const pathD = (cmds) => cmds.map((cm) => cm[0] === "Z" ? "Z" : cm[0] + cm.slice(1).map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ")).join("");
  // 한 글자를 아웃라인으로 그린다: 지금 윤곽(실선) + 손잡이 + 기준점
  const drawOutline = (fi, ch, x, yy, a, b, c, d, rgb, alpha, S) => {
    const lang = window.__fontLang === "en" ? "en" : "ko";
    loadOutline(lang, fi);
    const g = glyphGeo(lang, fi, ch, S);
    if (!g) return false;
    const m = geoMap(g, x, yy, a, b, c, d);
    const col = (al) => `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${(al * alpha).toFixed(3)})`;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // 글자 크기에 맞춰 선·점을 가늘게: 작은 글자(24px)는 가는 선 위주, 큰 글자(110px~)는 영상처럼 점·손잡이까지
    const k = Math.max(0, Math.min(1, (S - 24) / 86));
    ctx.lineWidth = 0.45 + 0.75 * k; ctx.strokeStyle = col(1);
    ctx.beginPath(); pathTo(ctx, m.cmds); ctx.stroke();
    const kh = Math.max(0, Math.min(1, (S - 40) / 50));   // 손잡이·빈 점은 40px 아래에선 숨기고 점점 나타난다
    if (kh > 0.02) {
      ctx.lineWidth = 0.35 + 0.35 * k; ctx.strokeStyle = col(0.6 * kh);
      ctx.beginPath(); for (const [p, q] of m.hd) { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); } ctx.stroke();
    }
    const pr = 0.5 + 1.7 * k;   // 점 크기: 글자가 작으면 작게
    if (kh > 0.02) {
      ctx.lineWidth = 0.4 + 0.4 * k; ctx.strokeStyle = col(0.8 * kh);
      ctx.beginPath(); for (const p of m.off) { ctx.moveTo(p[0] + pr * 0.9, p[1]); ctx.arc(p[0], p[1], pr * 0.9, 0, Math.PI * 2); } ctx.stroke();
    }
    ctx.fillStyle = col(0.5 + 0.5 * k);
    ctx.beginPath(); for (const p of m.on) { ctx.moveTo(p[0] + pr, p[1]); ctx.arc(p[0], p[1], pr, 0, Math.PI * 2); } ctx.fill();
    return true;
  };
  window.__outline = { glyphGeo, geoMap, pathD, loadOutline };
  let fontGen = 0;   // 글꼴이 새로 불러와질 때마다 올라간다 (불러오기 전의 대체 글꼴 모양을 캐시에 남기지 않게)
  document.fonts.addEventListener("loadingdone", () => fontGen++);
  let lastBB = null;   // 마지막으로 그린 글자 영역
  let lastBg = "rgb(242,246,248)";
  // 글자 색: 기본(배경에 맞춰 흰/검정) 또는 고른 색. 커서 열은 그 색에서 '녹은 색'으로 번진다
  const CYAN = [0, 174, 239];   // 인쇄 시안 C100 (#00AEEF)
  const hexRgb = (hx) => [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16));
  const inkOf = (h, light) => {
    const base = st.ink ? hexRgb(st.ink) : (light && !ICE.on) ? [8, 9, 10] : [234, 244, 248];   // 얼음 모드에선 기본이 얼음색
    if (st.outline) {   // 아웃라인: 얼음색(하늘색)으로 바뀌지 않고, 커서를 댄 곳은 흰색으로
      const b0 = st.ink ? base : (light && !ICE.on) ? [8, 9, 10] : [255, 255, 255];
      return b0.map((v) => lerp(v, 255, Math.min(1, h * 1.8)));
    }
    if (st.ink) return base;   // 폰트 컬러를 고르면 녹을 때도 그 색 그대로 (하늘색으로 바뀌지 않게)
    let hot = CYAN;   // 기본(흰 글자)일 때만 커서 열 = 시안(C100)
    const k = Math.min(1, h * 1.8);   // 탁한 중간색을 짧게 지나 바로 시안으로
    return base.map((v, i) => lerp(v, hot[i], k));
  };
  // 배경은 연도와 상관없이 늘 같은 색
  const bgColor = () => (st.bg === "light" ? "rgb(242,246,248)" : "rgb(8,9,10)");
  // 흘러내림(drip): 떨어지는 물방울 대신, 아이스크림처럼 글자 아래 가장자리에 붙은 채로 천천히 늘어지며 녹아내린다
  //   글자의 실제 아래쪽 윤곽(가장 낮은 획)을 읽어 그 자리에서만 흘러내리고, 끝은 둥글게 맺힌 뒤 다시 글자로 스며든다
  const drops = [];
  const MAX_DROPS = 160;
  const lowCache = new Map();
  const lowPts = (fi, ch) => {   // 글자의 아래쪽 끝점들 (글자 크기 1 기준 좌표)
    const key = `${window.__fontLang}|${fontGen}|${fi}|${ch}`;
    let v = lowCache.get(key);
    if (v) return v;
    const N = 120, cv = document.createElement("canvas"); cv.width = cv.height = N * 2;
    const c = cv.getContext("2d", { willReadFrequently: true });
    c.font = `${N}px ${FAM(fi)}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(ch, N, N);
    const px = c.getImageData(0, 0, N * 2, N * 2).data, cols = [];
    for (let x = 0; x < N * 2; x += 2) {
      for (let y = N * 2 - 1; y >= 0; y--) if (px[(y * N * 2 + x) * 4 + 3] > 140) { cols.push([x, y]); break; }
    }
    v = [];
    if (cols.length) {
      const maxY = Math.max(...cols.map((p) => p[1]));
      // 아래쪽 획 끝(가장 낮은 곳 근처)만 후보로: 높이 차이가 글자 크기의 22% 안쪽
      // 각 점마다 '그 자리 아래 가장자리가 얼마나 넓게 평평한지'(반폭)도 잰다 → 굵은 획엔 굵은 흘러내림, 가는 획엔 가는 실
      for (let i = 0; i < cols.length; i++) {
        const [x, y] = cols[i];
        if (y < maxY - N * 0.22) continue;
        let a = i, b = i;
        while (a > 0 && cols[a - 1][0] === cols[a][0] - 2 && Math.abs(cols[a - 1][1] - y) < N * 0.04) a--;
        while (b < cols.length - 1 && cols[b + 1][0] === cols[b][0] + 2 && Math.abs(cols[b + 1][1] - y) < N * 0.04) b++;
        const half = Math.min(x - cols[a][0], cols[b][0] - x) / N;   // 가장자리 끝까지 남은 거리
        v.push([(x - N) / N, (y - N) / N, half, (cols[b][0] - cols[a][0]) / N]);
      }
    }
    if (lowCache.size > 2000) lowCache.clear();
    lowCache.set(key, v);
    return v;
  };
  let frameNo = 0;
  const spawn = (L, S) => {
    if (drops.length >= MAX_DROPS || !L.dm) return;
    if (drops.reduce((n, d) => n + (d.L === L), 0) >= 4) return;   // 한 글자에 최대 4줄기
    const pts = lowPts(L.dm[6], L.ch);
    if (!pts.length) return;
    const [u, v, half, span] = pts[(Math.random() * pts.length) | 0];
    // 레퍼런스(녹는 혀·입술)처럼 크기가 제각각: 굵고 짧게 처진 덩어리 · 덩어리 끝에서 가는 실이 길게 이어지는 것 · 가는 실만
    const r = Math.random();
    const kind = r < 0.5 ? "lobe" : r < 0.82 ? "lobeThread" : "thread";
    const maxW = Math.max(0.012, Math.min(span * 0.42, half * 1.6 + 0.02));   // 그 자리 획 폭을 넘지 않게
    const w = kind === "thread" ? 0.007 + Math.random() * 0.006 : Math.min(maxW, 0.025 + Math.pow(Math.random(), 1.4) * 0.11);
    const lobeMax = kind === "thread" ? w * 3 : w * (2.2 + Math.random() * 3.2);
    drops.push({
      L, u, v, kind,
      w: w * S, lobe: 0, lobeMax: lobeMax * S,
      th: 0, thMax: kind === "lobe" ? 0 : S * (0.6 + Math.random() * 2.2), tw: S * (0.004 + Math.random() * 0.005),
      speed: 0.18 + Math.random() * 0.3, hold: 1.2 + Math.random() * 3, life: 1,
      lean: (Math.random() - 0.5) * 0.35, asym: (Math.random() - 0.5) * 0.3, ph: Math.random() * 6.3,
    });
  };
  // 흘러내림 모양 — 점성이 큰 액체(녹는 아이스크림·립글로스)처럼:
  //   ① 글자 아래 가장자리에서 넓게 퍼진 오목한 맺힘(표면장력)
  //   ② 무게가 아래로 모여 아래쪽이 불룩해지는 처진 '주머니' 모양 (위는 살짝 잘록, 아래는 볼록하고 둥근 끝)
  //   ③ 일부는 주머니 끝에서 아주 가는 실이 길게 늘어진다
  //   폭을 세로로 여러 점 샘플링해 좌우 윤곽을 만들고 부드러운 곡선으로 잇는다 (SVG 경로 → 캔버스 Path2D · SVG 내보내기 공용)
  const dripPath = (d) => {
    const L = d.L, [x0, y0, m0, m1, m2, m3, , sS] = L.dm;
    const lx = d.u * sS, ly = d.v * sS;
    const fade = 0.3 + 0.7 * d.life;
    const w = d.w * fade;
    const ax = x0 + m0 * lx + m2 * ly, ay = y0 + m1 * lx + m3 * ly - w * 0.5;
    const Lb = Math.max(d.lobe, w * 0.8);                 // 주머니 길이
    const g = Math.min(1, Lb / (w * 3));                  // 얼마나 처졌는지 (0 = 막 맺힘)
    const f = w * (1.6 + 1.4 * g);                        // 위쪽 맺힘 반폭
    const fh = Math.min(Lb * 0.45, w * (1.1 + 0.9 * g));  // 맺힘 높이
    const bulge = 1 + 0.32 * g;                           // 아래쪽 불룩함
    const capR = w * bulge;                               // 둥근 끝 반지름
    const body = Math.max(0, Lb - fh - capR * 0.6);
    const n = (v) => v.toFixed(1);
    // 세로 위치 t(0~1, 맺힘 아래 ~ 둥근 끝 시작)에서의 반폭과 중심 이동
    const wAt = (t) => w * (1 - 0.16 * g * Math.sin(Math.PI * Math.min(1, t / 0.6)) + (bulge - 1) * Math.pow(t, 2.2));
    const cAt = (t) => d.lean * w * 2 * t * t + Math.sin(d.ph + t * 2.5) * w * 0.08 * g;
    const K = 7, left = [], right = [];
    const yTop = ay + fh;
    for (let k = 0; k <= K; k++) {
      const t = k / K, y = yTop + body * t, c = cAt(t), ww = wAt(t);
      left.push([ax + c - ww * (1 - d.asym * 0.3), y]); right.push([ax + c + ww * (1 + d.asym * 0.3), y]);
    }
    const tipY = yTop + body, tc = ax + cAt(1);
    const lw = left[K][0], rw = right[K][0];
    let p = `M${n(ax - f)},${n(ay - w)}L${n(ax - f)},${n(ay)}`;
    p += `C${n(ax - w - (f - w) * 0.4)},${n(ay)} ${n(left[0][0])},${n(ay + fh * 0.4)} ${n(left[0][0])},${n(yTop)}`;
    for (let k = 1; k <= K; k++) {   // 왼쪽 윤곽: 중점을 지나는 부드러운 곡선
      const [px, py] = left[k - 1], [qx, qy] = left[k];
      p += k < K ? `Q${n(px)},${n(py)} ${n((px + qx) / 2)},${n((py + qy) / 2)}` : `Q${n(px)},${n(py)} ${n(qx)},${n(qy)}`;
    }
    // 둥근 끝: 아래로 살짝 처진 반타원
    const capH = (rw - lw) / 2 * (1.05 + 0.25 * g);
    p += `C${n(lw)},${n(tipY + capH * 0.75)} ${n(tc - (rw - lw) * 0.32)},${n(tipY + capH)} ${n(tc)},${n(tipY + capH)}`;
    p += `C${n(tc + (rw - lw) * 0.32)},${n(tipY + capH)} ${n(rw)},${n(tipY + capH * 0.75)} ${n(rw)},${n(tipY)}`;
    for (let k = K - 1; k >= 0; k--) {
      const [px, py] = right[k + 1], [qx, qy] = right[k];
      p += k > 0 ? `Q${n(px)},${n(py)} ${n((px + qx) / 2)},${n((py + qy) / 2)}` : `Q${n(px)},${n(py)} ${n(qx)},${n(qy)}`;
    }
    p += `C${n(right[0][0])},${n(ay + fh * 0.4)} ${n(ax + w + (f - w) * 0.4)},${n(ay)} ${n(ax + f)},${n(ay)}L${n(ax + f)},${n(ay - w)}Z`;
    // 가는 실: 주머니 끝에서 아래로 길게 (끝에 아주 작은 맺힘)
    if (d.th > 1) {
      const tw = d.tw * fade, ty0 = tipY + capH * 0.6, ty1 = tipY + capH + d.th, sway = Math.sin(d.ph) * tw * 3;
      const tb = tw * 1.7;
      p += `M${n(tc - tw * 3)},${n(ty0)}C${n(tc - tw)},${n(ty0 + tw * 4)} ${n(tc - tw)},${n(ty0 + tw * 6)} ${n(tc - tw)},${n(ty0 + tw * 8)}` +
        `L${n(tc + sway - tw * 0.8)},${n(ty1 - tb * 2)}` +
        `C${n(tc + sway - tb)},${n(ty1 - tb)} ${n(tc + sway - tb)},${n(ty1)} ${n(tc + sway)},${n(ty1)}` +
        `C${n(tc + sway + tb)},${n(ty1)} ${n(tc + sway + tb)},${n(ty1 - tb)} ${n(tc + sway + tw * 0.8)},${n(ty1 - tb * 2)}` +
        `L${n(tc + tw)},${n(ty0 + tw * 8)}C${n(tc + tw)},${n(ty0 + tw * 6)} ${n(tc + tw)},${n(ty0 + tw * 4)} ${n(tc + tw * 3)},${n(ty0)}Z`;
    }
    return p;
  };
  /* ---- 물방울 맺힘: 녹는 글자 표면에 체리 위 물방울처럼 맺혔다가, 일부는 천천히 미끄러져 내려가고, 증발하듯 사라진다 ---- */
  const beads = [];
  const MAX_BEADS = 320;
  const beadCv = document.getElementById("beads"), bctx = beadCv ? beadCv.getContext("2d") : null;
  const inCache = new Map();
  const innerPts = (fi, ch) => {   // 획 안쪽 점들 (물방울이 획 밖으로 삐져나오지 않게, 둘레에서 충분히 떨어진 곳만) + 그 자리의 여유 반지름
    const key = `${window.__fontLang}|${fontGen}|${fi}|${ch}`;
    let v = inCache.get(key);
    if (v) return v;
    const N = 120, M = N * 2, cv = document.createElement("canvas"); cv.width = cv.height = M;
    const c = cv.getContext("2d", { willReadFrequently: true });
    c.font = `${N}px ${FAM(fi)}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(ch, N, N);
    const px = c.getImageData(0, 0, M, M).data;
    const on = (x, y) => x >= 0 && y >= 0 && x < M && y < M && px[(y * M + x) * 4 + 3] > 140;
    v = [];
    for (let y = 2; y < M; y += 3) for (let x = 2; x < M; x += 3) {
      if (!on(x, y)) continue;
      let d = 1;
      while (d < 16 && on(x + d, y) && on(x - d, y) && on(x, y + d) && on(x, y - d) && on(x + d * 0.7 | 0, y + d * 0.7 | 0) && on(x - d * 0.7 | 0, y - d * 0.7 | 0)) d++;
      if (d >= 3) v.push([(x - N) / N, (y - N) / N, d / N]);
    }
    const mask = new Uint8Array(M * M);
    for (let k = 0; k < M * M; k++) mask[k] = px[k * 4 + 3] > 140 ? 1 : 0;
    v.mask = mask; v.M = M; v.N = N;
    if (inCache.size > 2000) inCache.clear();
    inCache.set(key, v);
    return v;
  };
  const spawnBead = (L, S) => {
    if (!bctx || beads.length >= MAX_BEADS || !L.dm) return;
    if (beads.reduce((n, b) => n + (b.L === L), 0) >= 7) return;   // 한 글자에 최대 7방울
    const pts = innerPts(L.dm[6], L.ch);
    if (!pts.length) return;
    const [u, v, room] = pts[(Math.random() * pts.length) | 0];
    const big = Math.random() < 0.18;   // 가끔 큰 물방울, 대부분 작은 물방울 (레퍼런스처럼 크기가 제각각)
    const r = Math.min(room * 0.92, (big ? 0.055 + Math.random() * 0.045 : 0.02 + Math.random() * 0.03));
    if (r * S < 1.2) return;
    beads.push({
      L, u, v, r, t: 0,
      life: 3 + Math.random() * 6,
      slide: big || Math.random() < 0.25 ? 0.015 + Math.random() * 0.04 : 0,   // 일부는 무게 때문에 아래로 미끄러진다
      dy: 0, room, sq: 0.9 + Math.random() * 0.35, rot: (Math.random() - 0.5) * 0.4,
    });
  };
  const drawBeads = (dt, S, light) => {
    if (!bctx) return;
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, beadCv.width, beadCv.height);
    if (st.outline) { beads.length = 0; return; }   // 아웃라인 보기에선 물방울 없음
    const [lr, lg, lb] = inkOf(0, light);
    // 물방울 테두리 색: 글자색을 어둡게 + 살짝 푸르게 (흰 글자 위에선 차가운 회청색 테)
    const er = lr * 0.45 + 20, eg = lg * 0.5 + 40, eb = lb * 0.55 + 90;
    const lensR = Math.max(30, S * 0.72) * st.sun * 1.35 * 1.08;
    bctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (let i = beads.length - 1; i >= 0; i--) {
      const b = beads[i], L = b.L;
      if (!L.dm || L.dm[8] !== frameNo) { beads.splice(i, 1); continue; }
      b.t += dt;
      if (b.slide) {   // 미끄러지는 방울: 아래로 천천히, 획 안쪽 여유만큼만
        b.dy = Math.min(b.dy + b.slide * dt, b.room * 0.9 + 0.08);
      }
      const grow = Math.min(1, b.t / 0.6), fade = Math.min(1, (b.life - b.t) / 1.2);
      if (fade <= 0) { beads.splice(i, 1); continue; }
      const [x0, y0, m0, m1, m2, m3, fiNow, sS] = L.dm;
      // 글자가 녹아 가늘어져 물방울 자리가 획 밖이 되면, 그 방울은 빠르게 증발한다
      { const ip = innerPts(fiNow, L.ch), M = ip.M, N = ip.N;
        if (ip.mask) { const qx = Math.round(b.u * N + N), qy = Math.round((b.v + b.dy) * N + N);
          if (qx < 0 || qy < 0 || qx >= M || qy >= M || !ip.mask[qy * M + qx]) b.life = Math.min(b.life, b.t + 0.25); } }
      const lx = b.u * sS, ly = (b.v + b.dy) * sS;
      const x = x0 + m0 * lx + m2 * ly, y = y0 + m1 * lx + m3 * ly;
      const sc = Math.sqrt(Math.abs(m0 * m3 - m1 * m2));   // 글자의 현재 확대 비율
      const r = b.r * sS * sc * grow * (0.55 + 0.45 * fade);
      if (r < 0.8) continue;
      // 햇빛 렌즈 안에서는 셰이더가 글자를 굴절시키므로 물방울을 숨긴다
      if (st.heatOn) { const dl = Math.hypot(x - st.mx, y - st.my); if (dl < lensR) continue; }
      const moving = b.slide && b.dy < b.room * 0.9 + 0.08;
      const rx = r * (moving ? 0.9 : 1), ry = r * b.sq * (moving ? 1.25 : 1);   // 미끄러지는 방울은 아래로 길쭉
      const a = fade;
      bctx.save();
      bctx.translate(x, y); bctx.rotate(b.rot * 0.3);
      // ① 아래쪽 접촉 그림자 (물방울이 표면 위에 떠 있는 느낌)
      bctx.globalAlpha = 0.5 * a;
      const sh = bctx.createRadialGradient(r * 0.15, r * 0.35, r * 0.4, r * 0.15, r * 0.35, r * 1.25);
      sh.addColorStop(0, `rgba(${er * 0.4 | 0},${eg * 0.4 | 0},${eb * 0.5 | 0},.55)`); sh.addColorStop(1, "rgba(0,0,0,0)");
      bctx.fillStyle = sh; bctx.beginPath(); bctx.ellipse(r * 0.15, r * 0.35, rx * 1.25, ry * 1.2, 0, 0, Math.PI * 2); bctx.fill();
      // ② 몸통: 가운데는 투명, 가장자리로 갈수록 진한 테 (볼록렌즈 굴절)
      bctx.globalAlpha = a;
      const body = bctx.createRadialGradient(-rx * 0.15, -ry * 0.2, r * 0.1, 0, 0, Math.max(rx, ry));
      body.addColorStop(0, `rgba(${lr | 0},${lg | 0},${lb | 0},0)`);
      body.addColorStop(0.55, `rgba(${er | 0},${eg | 0},${eb | 0},.18)`);
      body.addColorStop(0.86, `rgba(${er | 0},${eg | 0},${eb | 0},.62)`);
      body.addColorStop(1, `rgba(${er * 0.6 | 0},${eg * 0.6 | 0},${eb * 0.75 | 0},.9)`);
      bctx.fillStyle = body; bctx.beginPath(); bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); bctx.fill();
      // ③ 아래쪽 안쪽의 모인 빛 (빛이 물방울을 통과해 아래에 모인다)
      const cau = bctx.createRadialGradient(0, ry * 0.45, 0, 0, ry * 0.45, rx * 0.75);
      cau.addColorStop(0, "rgba(255,255,255,.75)"); cau.addColorStop(1, "rgba(255,255,255,0)");
      bctx.fillStyle = cau; bctx.beginPath(); bctx.ellipse(0, ry * 0.45, rx * 0.7, ry * 0.35, 0, 0, Math.PI * 2); bctx.fill();
      // ④ 왼쪽 위 반짝임 (또렷한 하이라이트 + 작은 점)
      bctx.fillStyle = "rgba(255,255,255,.95)";
      bctx.beginPath(); bctx.ellipse(-rx * 0.38, -ry * 0.42, rx * 0.28, ry * 0.17, -0.6, 0, Math.PI * 2); bctx.fill();
      if (r > 3) { bctx.beginPath(); bctx.arc(rx * 0.32, ry * 0.12, r * 0.07, 0, Math.PI * 2); bctx.fill(); }
      bctx.restore();
    }
    bctx.globalAlpha = 1;
  };
  /* ---- 모션(텍스트 이모션): Space Type Generator BOOST의 텀블·줌·펀치 + 이징 + 입체 옆면을 참고 ---- */
  const c4 = (2 * Math.PI) / 3, cb = 1.70158 * 1.525;
  const bounceOut = (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  };
  const EASE = {
    sine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
    cubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    expo: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
    back: (t) => (t < 0.5 ? (Math.pow(2 * t, 2) * ((cb + 1) * 2 * t - cb)) / 2 : (Math.pow(2 * t - 2, 2) * ((cb + 1) * (t * 2 - 2) + cb) + 2) / 2),
    bounce: bounceOut,
    elastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1),
  };
  // 한 주기: 가기(0.38) → 멈춤 → 돌아오기(0.38) → 멈춤. 글자마다 시차(delay)를 둬서 물결처럼 번진다
  const cycleV = (delay) => {
    const E = EASE[st.ease] || EASE.sine;
    const t = ((st.mt - delay) % 1 + 1) % 1;
    if (t < 0.38) return E(t / 0.38);
    if (t < 0.5) return 1;
    if (t < 0.88) return 1 - E((t - 0.5) / 0.38);
    return 0;
  };
  const mixRgb = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  const BG_RGB = () => (st.bg === "light" ? [242, 246, 248] : [8, 9, 10]);
  const ICE_SIDES = { dark: [[143, 216, 247], [61, 123, 255], [27, 42, 107], [234, 244, 248]], light: [[143, 216, 247], [61, 123, 255], [27, 42, 107], [185, 211, 222]] };
  // 입체 옆면 색: 단색 = 글자색을 배경 쪽으로 눌러 그림자처럼, 여러색 = 얼음 팔레트(또는 고른 색의 변주)를 층마다 번갈아
  const sideRgb = (k, light) => {
    const base = inkOf(0, light);
    if (st.extrude === "solid") return mixRgb(base, BG_RGB(), 0.45 + k * 0.05);
    const pal = st.ink ? [base, mixRgb(base, [143, 216, 247], 0.55), mixRgb(base, BG_RGB(), 0.4), mixRgb(base, [27, 42, 107], 0.5)] : ICE_SIDES[light ? "light" : "dark"];
    return pal[k % pal.length];
  };
  const EXT_LAYERS = 5;
  // 옆면 층은 글자를 매번 새로 그리지 않고 미리 그려 둔 조각(스프라이트)을 찍는다 → 빠름
  const sprites = new Map();
  let spriteKey = "";
  const sprite = (fi, ch, rgb) => {
    const S = st.size, k = `${fi}|${ch}|${rgb.map((v) => v | 0).join(",")}`;
    let c = sprites.get(k);
    if (c) return c;
    const sz = Math.ceil(S * 1.7 * DPR);
    c = document.createElement("canvas");
    c.width = c.height = sz;
    const g = c.getContext("2d");
    g.font = `${S * DPR}px ${FAM(fi)}`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = `rgb(${rgb.map((v) => v | 0).join(",")})`;
    g.fillText(ch, sz / 2, sz / 2);
    sprites.set(k, c);
    return c;
  };

  function draw(dt = 1 / 60) {
    const S = st.size, y = st.year;
    const temp = tempAt(y);
    const tw = clamp((temp - 0.2) / 1.8);                    // 기온 0.2℃→2.0℃ 를 0→1로
    const A = S * 1.65 * st.waveMul;            // 물결 높이: 1979년부터 2050년과 같은 물결로 자연스럽게 움직인다
    const iceR = iceAt(y) / ICE0;                            // 남은 얼음 비율 = 남은 글자 비율
    const fpos = fontPos(y);
    const kx = (Math.PI * 2) / (W * 0.55 + 200), ky = (Math.PI * 2) / (H * 0.9 + 200);
    const F = 1100, R2 = Math.pow(S * 1.1 * st.sun, 2);   // 햇빛이 비추는 곳만 녹는다 (햇빛 크기에 비례)
    const cosR = Math.cos(st.rot), sinR = Math.sin(st.rot);
    const cx = (W - pad.r) / 2, cy = (H - pad.b) / 2;   // 조절판을 뺀 남은 화면의 가운데
    const light = st.bg === "light";

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    lastBg = bgColor();
    if (ICE.on) ctx.clearRect(0, 0, W, H);            // 얼음 셰이더가 배경을 칠한다
    else if (st.bg !== "video" && st.bg !== "image") { ctx.fillStyle = lastBg; ctx.fillRect(0, 0, W, H); }
    buckets.forEach((b) => (b.length = 0));
    const bb = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };   // 이번 프레임에 그려진 글자 영역 (내보내기에서 글자가 잘리지 않게)

    for (const L of letters) {
      // 얼음이 줄어든 만큼 글자가 사라진다 — 경계의 글자는 아래로 늘어지며 녹아 흘러내린다
      const keep = 1;   // 글자는 사라지지 않는다 — 대신 해가 갈수록 모두 2050년 글꼴처럼 가늘게 녹는다
      const wasKeep = L.k ?? keep;
      L.k = keep;
      if (keep <= 0) continue;
      // 북극 외곽선은 실제 해빙 면적만큼 오그라든다 (면적 ∝ 반지름²)
      if (L.shrink) { const k = Math.sqrt(iceR); L.bx = L.mcx + (L.ox - L.mcx) * k; L.by = L.mcy + (L.oy - L.mcy) * k; }
      const ang = L.bx * kx + L.by * ky + st.phase;
      const sn = Math.sin(ang), cs = Math.cos(ang);
      let z = A * sn;
      const px = L.bx + A * 0.25 * cs, py = L.by;
      const rx = px * cosR - py * sinR, ry = px * sinR + py * cosR;
      let s = F / (F - z);
      let x = cx + rx * s, yy = cy + ry * s;
      if (x < -S * 2 || x > W + S * 2 || yy < -S * 2 || yy > H + S * 2) continue;
      // 커서 = 열원: 가까울수록 떠오르고, 2050년 글꼴로 녹는다
      let h = 0;
      if (st.heat > 0.01) {
        const d2 = (x - st.mx) ** 2 + (yy - st.my) ** 2;
        h = Math.exp(-d2 / R2) * st.heat;
        if (h > 0.01) { z += h * S * 1.6; s = F / (F - z); x = cx + rx * s; yy = cy + ry * s; }
      }
      // 오래 쬘수록 녹음이 쌓인다: CO₂(햇빛)를 계속 받으면 약 4초 만에 2050년처럼 가늘어지고, 떼면 아주 천천히 굳는다
      {
        const acc0 = L.acc || 0;
        L.acc = h > 0.05 ? Math.min(1, acc0 + h * dt * 0.28 * (0.7 + 0.3 * st.sun)) : Math.max(0, acc0 - dt * 0.04);
      }
      let tilt = 0.26 * Math.tanh(A * cs * kx) + st.rot + (L.ang || 0);   // 외곽선 방향을 따라 눕는다
      // 모션: 기온이 높을수록 동작이 커진다
      let flip = 1, ex = 0, ey = 0;
      const mk = 0.6 + 0.8 * tw;
      if (st.motion === "tumble") {
        const v = cycleV(((x / W) * 0.55 + (yy / H) * 0.45) * 0.5);
        const th = v * Math.PI;
        flip = Math.cos(th);                        // 카드처럼 앞뒤로 뒤집힌다
        ey = Math.sin(th) * S * 0.06 * s * mk;      // 뒤집힐 때 옆면(두께)이 드러난다
        tilt += Math.sin(th) * 0.12;
      } else if (st.motion === "zoom") {
        const v = cycleV((Math.hypot(x - cx, yy - cy) / Math.hypot(cx, cy)) * 0.5);
        const k = 1 + v * 0.4 * mk;
        x = cx + (x - cx) * k; yy = cy + (yy - cy) * k; s *= 1 + v * 1.1 * mk;
        ex = (cx - x) * 0.014 * v; ey = (cy - yy) * 0.014 * v;   // 소실점(가운데) 쪽으로 꼬리가 남는다
      } else if (st.motion === "punch") {
        const v = cycleV(((1 - x / W) * 0.4 + (yy / H) * 0.6) * 0.6);
        s *= 1 + v * 0.7 * mk;
        ex = S * 0.035 * s * v * mk; ey = S * 0.05 * s * v * mk;   // 앞으로 튀어나온 만큼 옆면이 길어진다
      } else {
        ex = cs * S * 0.012 * s; ey = S * (0.02 + 0.02 * (sn + 1) / 2) * s;   // 물결: 얼음판의 두께
      }
      // 사라지기 직전의 글자일수록 더 녹은 글꼴 → 얼음 가장자리가 먼저 녹는다
      // 1979년(얼음 100%)에는 녹는 기미가 전혀 없도록, 녹은 양에 비례해 서서히 나타난다
      const lostK = clamp((1 - iceR) / 0.12);
      const edge = clamp((L.u - iceR + 0.18) / 0.18) * lostK;
      // 글자 축: 얼음 경계에 다가갈수록 1979 → 2050 글꼴 축을 끊김 없이 지나며 녹는다
      //   stage 0 = 아직 단단한 얼음, 1 = 사라지기 직전. 숨 쉬듯 미세하게 출렁인다
      const stage = clamp((L.u - iceR + 0.4) / 0.4) * lostK;
      const fp = clamp(fpos + (L.v - 0.5) * 0.3 + stage * (7 - fpos) + Math.sin(st.phase * 1.7 + L.v * 6.3) * 0.35 * stage + h * 1.2 + (L.acc || 0) * 7, 0, 7);   // 처음엔 형태가 남아 얼음으로 보이고, 오래 쬐면 2050년 글꼴처럼 가늘게
      const f0 = Math.floor(fp), f1 = Math.min(7, f0 + 1), ff = fp - f0;
      // 녹는 정도: 사라지는 중(1-keep) + 가장자리의 처짐 + 커서 열
      const melt = 1 - keep;
      const sag = melt * 1.9 + edge * 0.12 + h * 0.35 + (L.acc || 0) * 0.55 + Math.max(0, sn) * edge * 0.08;   // 오래 녹은 글자는 아래로 처진다
      const sy = (1 + sag) * flip, sxs = 1 - Math.min(0.45, melt * 0.4 + h * 0.08);
      yy += S * 0.5 * s * sag + melt * melt * S * 0.8 * s;   // 윗부분은 붙어 있고 아래로 늘어진다
      const alpha = clamp(0.4 + (s - 0.88) * 2.4, 0.8, 1) * Math.pow(keep, 0.7);   // 녹은 글자도 또렷하게 읽히도록
      const bottom = yy + S * 0.5 * s * Math.abs(sy);
      L.sx = x; L.sy = bottom;
      // 흘러내림: 녹는 중인 글자·얼음 가장자리·커서 근처에서 글자 아래로 흘러내린다 (더울수록 자주)
      {
        const c = Math.cos(tilt) * s, sn2 = Math.sin(tilt) * s;
        L.dm = [x, yy, c * sxs, sn2 * sxs, -sn2 * sy, c * sy, Math.round(fp), S, frameNo];
      }
      const rate = (melt > 0 ? 2.2 * melt : 0) + edge * 0.05 * (0.4 + tw) + h * 0.9 + (L.acc || 0) * 0.25;
      if (!reduce && Math.random() < rate * dt) spawn(L, S);
      // 물방울 맺힘: 녹는 중일수록(커서 열·오래 쬔 정도·연도) 글자 표면에 더 많이 맺힌다
      const brate = h * 3.2 + (L.acc || 0) * 1.6 + edge * 0.5 + stage * 0.35 + (1 - iceR) * 0.08;
      if (!reduce && Math.random() < brate * dt) spawnBead(L, S);
      // 이웃한 두 글꼴을 비율대로 겹쳐 연속된 축처럼 보이게 한다
      const a0 = alpha * Math.min(1, 2 * (1 - ff)), a1 = alpha * Math.min(1, 2 * ff);
      { const rx2 = S * s * 0.62, ry2 = S * s * 0.62 * Math.abs(sy) + S * 0.2; bb.x0 = Math.min(bb.x0, x - rx2); bb.x1 = Math.max(bb.x1, x + rx2); bb.y0 = Math.min(bb.y0, yy - ry2); bb.y1 = Math.max(bb.y1, yy + ry2); }
      if (st.outline) buckets[Math.round(fp)].push([L.ch, x, yy, s, tilt, alpha, h, sxs, sy, 0, 0]);   // 아웃라인은 겹쳐 그리지 않고 가장 가까운 연도 하나만
      else {
        if (a0 > 0.01) buckets[f0].push([L.ch, x, yy, s, tilt, a0, h, sxs, sy, ex, ey]);
        if (f1 !== f0 && a1 > 0.01) buckets[f1].push([L.ch, x, yy, s, tilt, a1, h, sxs, sy, ex, ey]);
      }
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let fi = 0; fi < 8; fi++) {
      const list = buckets[fi];
      if (!list.length) continue;
      ctx.font = `${S}px ${FAM(fi)}`;
      lastBB = bb.x1 > bb.x0 ? bb : lastBB;
      const ext = st.extrude !== "off";
      const sk = `${S}|${DPR}|${st.bg}|${st.ink}|${st.extrude}|${window.__fontLang}|${fontGen}`;   // 언어·글꼴 로딩이 바뀌면 다시 그린다
      if (sk !== spriteKey || sprites.size > 1500) { sprites.clear(); spriteKey = sk; }
      for (const [ch, x, yy, s, tilt, alpha, h, sxs, sy, ex, ey] of list) {
        const c = Math.cos(tilt) * s * DPR, sn = Math.sin(tilt) * s * DPR;
        const m0 = c * sxs, m1 = sn * sxs, m2 = -sn * sy, m3 = c * sy;
        // 입체 옆면: 뒤에서부터 층을 쌓는다
        if (ext && (Math.abs(ex) + Math.abs(ey)) > 0.05) {
          ctx.globalAlpha = alpha;
          for (let k = EXT_LAYERS; k >= 1; k--) {
            const sp = sprite(fi, ch, sideRgb(k, light)), hs = sp.width / 2;
            ctx.setTransform(m0 / DPR, m1 / DPR, m2 / DPR, m3 / DPR, (x + ex * k) * DPR, (yy + ey * k) * DPR);
            ctx.drawImage(sp, -hs, -hs);
          }
          ctx.globalAlpha = 1;
        }
        const [r, g, b] = inkOf(h, light);
        if (st.outline && drawOutline(fi, ch, x, yy, m0 / DPR, m1 / DPR, m2 / DPR, m3 / DPR, [r, g, b], alpha, S)) continue;
        ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${alpha.toFixed(3)})`;
        ctx.setTransform(m0, m1, m2, m3, x * DPR, yy * DPR);
        ctx.fillText(ch, 0, 0);
      }
    }


    // 흘러내림: 천천히(점점 느리게) 늘어지고 → 끝이 둥글게 맺혀 잠시 머문 뒤 → 가늘어지며 글자로 스며든다
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      if (!d.L.dm || d.L.dm[8] !== frameNo) { drops.splice(i, 1); continue; }   // 글자가 화면에서 빠지면 함께 사라진다
      // 처음엔 천천히 맺히다가(표면장력) 무게가 붙으면 쭉 흐르고, 끝에 가까울수록 다시 느려진다 — 꿀·시럽 같은 점성
      // 주머니: 처음엔 천천히 맺히다 무게가 붙으면 처지고, 끝에 가까울수록 느려진다 (점성)
      const p = d.lobe / d.lobeMax, ease = 0.3 + 2.2 * p * (1 - p) + 0.25 * (1 - p);
      if (p < 0.985) d.lobe = Math.min(d.lobeMax, d.lobe + d.lobeMax * d.speed * ease * dt);
      // 실: 주머니가 충분히 처지면 끝에서 가늘게 쭉 늘어진다 (주머니보다 빠르게, 끝으로 갈수록 느리게)
      if (d.thMax && p > 0.7 && d.th < d.thMax * 0.985) d.th += (d.thMax - d.th) * Math.min(1, dt * 0.9);
      const done = p >= 0.985 && (!d.thMax || d.th >= d.thMax * 0.985);
      if (done && d.hold > 0) { d.hold -= dt; d.lobe += d.lobeMax * 0.012 * dt; }   // 머무는 동안에도 아주 천천히 처진다
      else if (done) d.life -= dt * 0.3;
      if (d.life <= 0) drops.splice(i, 1);
    }
    if (drops.length) {
      const [r, g, b] = st.outline ? (st.ink ? hexRgb(st.ink) : [255, 255, 255]) : inkOf(0, light);   // 글자와 같은 색으로 이어진다
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (st.outline) {   // 아웃라인 보기: 흘러내림도 선으로만
        const k = clamp((S - 24) / 86);
        ctx.lineWidth = 0.45 + 0.75 * k; ctx.strokeStyle = `rgba(${r},${g},${b},0.9)`;
        for (const d of drops) ctx.stroke(new Path2D(dripPath(d).slice(0, -1)));   // 윗변(글자 안쪽)은 닫지 않아 글자 윤곽과 자연스럽게 이어진다
      } else {
        ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
        for (const d of drops) ctx.fill(new Path2D(dripPath(d)));
      }
    }
    drawBeads(dt, S, light);
    frameNo++;
  }


  /* ================= 얼음 렌더링 (WebGL) =================
     2D로 그린 글자(색 + 모양)를 받아, 픽셀마다 두께·굴곡을 계산해 진짜 얼음처럼 칠한다.
     - 두께가 두꺼운 곳일수록 푸르고 불투명, 가장자리는 얇아 투명
     - 내부의 서리(노이즈) · 미세한 균열 · 기포
     - 커서 = 햇빛: 빛 쪽을 향한 면에 반사광과 반짝임, 닿은 자리는 젖어 투명해진다 */
  const ICE = (() => {
    const cv = $("ice");
    const gl = cv && cv.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
    if (!gl) { if (cv) cv.remove(); return { on: false, render() {}, canvas: null }; }
    const VS = "attribute vec2 p; varying vec2 vUv; void main(){ vUv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }";
    const FS = `precision highp float; varying vec2 vUv;
      uniform sampler2D uMask; uniform vec2 uRes; uniform vec3 uBg; uniform float uScale, uDark, uTime;
      uniform vec2 uSun; uniform float uSunR, uSunOn, uClear, uUseInk, uDpr, uCo2, uOutline; uniform vec3 uBase;
      float A(vec2 uv){ return texture2D(uMask, uv).a; }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), u.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), u.x), u.y); }
      float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a*noise(p); p = p*2.03 + 17.1; a *= .5; } return v; }
      float crackLine(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y));
          vec2 o = vec2(hash(i+g), hash(i+g+19.7)); float d = length(g+o-f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        return d2 - d1; }
      // 위에 한 겹 덮기 (투명 합성)
      vec4 over(vec4 dst, vec3 c, float al){ float o = al + dst.a * (1. - al); return vec4(o > 1e-4 ? (c * al + dst.rgb * dst.a * (1. - al)) / o : c, o); }
      void main(){
        vec2 px = 1. / uRes;
        vec2 frag = vUv * uRes;
        // ── 커서 = 햇빛을 모으는 유리 렌즈 (Liquid Glass) ──
        float Rl = uSunR * 1.35;                       // 렌즈 반지름
        vec2 sd = frag - uSun; float sl = length(sd);
        float r = sl / Rl;
        vec2 dir = sd / (sl + 1e-3);
        float inLens = (1. - smoothstep(.985, 1., r)) * uSunOn;
        // 굴절: 가운데는 평평하고(살짝 확대), 가장자리로 갈수록 강하게 휘어 안쪽을 끌어당긴다
        float bend = pow(clamp(r, 0., 1.), 3.2);
        vec2 offPx = (-dir * bend * Rl * .32 - sd * .10) * inLens;
        // 아지랑이 굴절: 렌즈 둘레 원형 띠 안의 글자가 열기에 일렁인다 (CO₂가 높을수록 넓고 세게)
        // 렌즈 둘레(상하좌우 원형)로 뜨거운 공기가 위로 흘러 오르며 뒤의 글자를 아른거리게 한다
        float hzr = smoothstep(.92, 1.08, r) * (1. - smoothstep(1.25, 1.7 + .55 * uCo2, r)) * uSunOn;
        vec2 hq = frag / (34. * uDpr);
        vec2 hzo = vec2(fbm(hq * vec2(1., .5) + vec2(0., uTime * 2.6)), fbm(hq * vec2(1., .5) + vec2(4.3, uTime * 2.1))) - .5;
        offPx += hzo * 6. * uDpr * (.6 + .4 * uCo2) * hzr;
        vec2 uv = vUv + offPx * px;
        // 가장자리 색수차(빛이 파장별로 다르게 꺾임)
        vec2 ca = dir * bend * 2.2 * uScale * inLens * px;
        vec4 m = texture2D(uMask, uv);
        float a = m.a;
        vec3 bg = uBg;
        // 렌즈 안 글자만 유리로 바뀐다 (렌즈 밖은 단색 글자)
        // 렌즈가 모은 햇빛(초점) 주변 글자가 녹는 빙하 얼음이 된다
        float reveal = exp(-pow(sl / (Rl * .85), 2.)) * (1. - smoothstep(.88, 1., r)) * uSunOn * (1. - uOutline);   // 렌즈 안에서만 (아웃라인 보기에선 얼음 효과 없이 선 그대로)
        vec2 Lxy = normalize(vec2(-.55, -.8));
        vec3 gC = vec3(1.); float gA = 0.;
        if (a > .004) {
          float cover = uOutline > .5 ? a : smoothstep(.05, .6, a);   // 아웃라인은 가는 선을 부풀리지 않고 그대로
          vec3 solid = uUseInk > .5 ? m.rgb : uBase;
          gC = solid; gA = cover;
          if (reveal > .01) {
            // 두께 · 굴곡: 녹은 글자는 둥글게 부푼 액체 표면
            float r1 = 1.8 * uScale, r2 = 5. * uScale;
            float t1 = (A(uv + vec2(r1,0.)*px) + A(uv - vec2(r1,0.)*px) + A(uv + vec2(0.,r1)*px) + A(uv - vec2(0.,r1)*px)) * .25;
            float t2 = (A(uv + vec2(r2,0.)*px) + A(uv - vec2(r2,0.)*px) + A(uv + vec2(0.,r2)*px) + A(uv - vec2(0.,r2)*px)) * .25;
            float thick = clamp(a * .2 + t1 * .35 + t2 * .45, 0., 1.);
            float gx = (A(uv + vec2(r1,0.)*px) - A(uv - vec2(r1,0.)*px)) * .7 + (A(uv + vec2(r2,0.)*px) - A(uv - vec2(r2,0.)*px)) * .6;
            float gy = (A(uv + vec2(0.,r1)*px) - A(uv - vec2(0.,r1)*px)) * .7 + (A(uv + vec2(0.,r2)*px) - A(uv - vec2(0.,r2)*px)) * .6;
            vec3 n = normalize(vec3(-gx * 2.2, -gy * 2.2, 1.));
            float fres = pow(1. - n.z, 1.3);
            // ── 얼음 글자 (레퍼런스: 반짝이는 투명 얼음 · 서리 낀 속 · 젖은 표면) ──
            // 두툼한 얼음 덩어리: 넓은 반경까지 더해 둥글게 솟은 굴곡
            float r3 = 10. * uScale;
            float t3 = (A(uv + vec2(r3,0.)*px) + A(uv - vec2(r3,0.)*px) + A(uv + vec2(0.,r3)*px) + A(uv - vec2(0.,r3)*px)) * .25;
            float gx3 = A(uv + vec2(r3,0.)*px) - A(uv - vec2(r3,0.)*px), gy3 = A(uv + vec2(0.,r3)*px) - A(uv - vec2(0.,r3)*px);
            // 표면의 울퉁불퉁한 녹은 결(작은 굴곡)을 노멀에 섞는다
            vec2 bq = frag / (9. * uScale);
            float bx = fbm(bq + vec2(.7, 0.)) - fbm(bq - vec2(.7, 0.)), by = fbm(bq + vec2(0., .7)) - fbm(bq - vec2(0., .7));
            vec3 N = normalize(vec3(-(gx * 2.4 + gx3 * 1.6) - bx * .9, -(gy * 2.4 + gy3 * 1.6) - by * .9, 1.));
            float body = clamp(a * .2 + t1 * .3 + t2 * .3 + t3 * .2, 0., 1.);
            float F = pow(1. - N.z, 1.6);
            float melt = clamp(exp(-sl / (Rl * .45)) * 1.1, 0., 1.);
            // 속: 투명한 청색 + 뿌연 서리 덩어리 + 흰 균열 + 기포
            vec2 q = frag / (13. * uScale);
            float cloud = fbm(q * vec2(.7, 1.3) + fbm(q * .5 + 2.) * 1.6);
            vec3 deep = vec3(.16, .36, .72), clear = vec3(.62, .82, 1.), frosty = vec3(.92, .96, 1.);
            // 렌즈 안은 글자색과 상관없이 늘 같은 녹는 얼음 (렌즈 밖 글자만 고른 색)
            vec3 ice = mix(deep, clear, smoothstep(.15, .7, 1. - body * .8));
            float frost = smoothstep(.45, .85, cloud) * (1. - melt * .7);
            ice = mix(ice, frosty, frost * .85);
            float cl = crackLine(frag / (17. * uScale) + cloud * 1.1);
            float crack = (1. - smoothstep(0., .045, cl)) * smoothstep(.35, .8, body);
            ice = mix(ice, vec3(.95, .98, 1.), crack * .8);
            float bub = step(.982, hash(floor(frag / (3. * uScale)))) * smoothstep(.45, 1., body);
            ice = mix(ice, vec3(1.), bub * .7);
            // 반사: 위는 밝은 하늘, 아래는 어두운 물 — 얼음 굴곡을 따라 휘는 강한 명암 띠
            vec3 R = reflect(vec3(0., 0., -1.), N);
            float sky = smoothstep(-.35, .55, -R.y + (fbm(R.xy * 3. + 4.) - .5) * .9);
            vec3 env = mix(vec3(.02, .05, .16), vec3(.96, .98, 1.), sky);
            ice = mix(ice, env, clamp(F * .55 + .04, 0., .6));
            // 가장자리 안쪽의 어두운 굴절선 + 바깥 테두리의 빛
            float rimIn = smoothstep(.25, .6, a) * (1. - smoothstep(.6, .95, a));
            ice = mix(ice, vec3(.04, .12, .32), rimIn * .55);
            // 반짝임: 고정 조명 + 햇빛 초점에서 오는 빛 — 작고 날카로운 하이라이트
            vec3 L1 = normalize(vec3(Lxy, 1.2)), L2 = normalize(vec3(-sd / (Rl * 1.4), 1.));
            float g1 = pow(max(dot(N, normalize(L1 + vec3(0., 0., 1.))), 0.), 220.) * 1.6;
            float g2 = pow(max(dot(N, normalize(L2 + vec3(0., 0., 1.))), 0.), mix(120., 260., melt)) * (1. + 1.5 * melt);
            ice += (g1 + g2) * vec3(1., .99, .96);
            // 녹는 부분: 표면이 젖어 투명해지고 물방울 반사가 생긴다
            float wet = melt * smoothstep(.5, .9, fbm(vec2(frag.x / (5. * uScale), frag.y / (22. * uScale) - uTime * 1.2)));
            ice = mix(ice, ice * .7 + vec3(.05, .12, .2), wet * .45);
            ice += wet * .25 * F;
            // 반투명 얼음: 맑은 속은 뒤 배경이 비쳐 보이고, 서리·균열·기포·가장자리 반사·반짝임은 더 불투명하게
            float iceA = cover * clamp(mix(.68, .5, melt) + frost * .25 + crack * .35 + bub * .4 + rimIn * .25 + F * .45 + g1 + g2, 0., 1.);
            float rv = uUseInk > .5 ? smoothstep(0., .3, reveal) : reveal;   // 고른 색 글자도 렌즈 안은 온통 얼음으로 (가장자리에 색이 섞여 남지 않게)
            gC = mix(solid, ice, rv);
            gA = mix(cover, iceA, rv);
          }
        }
        // 색수차: 렌즈 가장자리에서 글자 윤곽이 붉은/푸른 빛으로 살짝 갈라진다
        if (inLens > .01) {
          float aR = A(uv + ca), aB = A(uv - ca);
          float fr = (aR - aB) * inLens;
          gC = mix(gC, vec3(1., .35, .25), clamp(fr, 0., 1.) * .45);
          gC = mix(gC, vec3(.25, .55, 1.), clamp(-fr, 0., 1.) * .45);
          gA = max(gA, abs(fr) * .4);
        }
        // 1) 배경 (불투명 모드만)  2) 렌즈 그림자  3) 글자  4) 렌즈 유리  5) 초점
        vec4 outc = uClear > .5 ? vec4(0.) : vec4(bg, 1.);
        // 렌즈 아래 그림자: 살짝 아래로, 부드럽게
        float rs = length(sd - vec2(0., Rl * .14)) / Rl;
        float shadow = (1. - smoothstep(.9, 1.28, rs)) * (1. - inLens * .85) * uSunOn * .22;
        outc = over(outc, vec3(0.), shadow);
        outc = over(outc, gC, gA);
        if (uSunOn > .01) {
          // 렌즈 몸체: 거의 투명, 가장자리 안쪽이 살짝 어두워지는 두께감
          float body = inLens * (.015 + bend * .09);
          outc = over(outc, mix(vec3(1.), vec3(.55, .6, .66), bend), body);
          // 또렷한 테두리 링: 위·왼쪽은 밝게, 아래·오른쪽엔 두 번째 반사
          float ring = (1. - smoothstep(.985, 1.0, r)) * smoothstep(.955, .982, r) * uSunOn;
          float tl = max(dot(dir, Lxy), 0.), br = max(dot(dir, -Lxy), 0.);
          outc = over(outc, vec3(1.), ring * clamp(.35 + .65 * pow(tl, 1.5) + .45 * pow(br, 3.), 0., 1.));
          // 안쪽 반사 호 (위 왼쪽에 얇게)
          float arc = smoothstep(.06, 0., abs(r - .9)) * pow(tl, 6.) * uSunOn;
          outc = over(outc, vec3(1.), arc * .5);
          // 초점: 렌즈가 모은 햇빛 — 아주 작은 백열점 + 짧은 따뜻한 번짐
          // 햇빛 점은 렌즈 크기와 상관없이 늘 같은 크기로 또렷하게
          float core = (1. - smoothstep(6. * uDpr, 7.5 * uDpr, sl)) * uSunOn;
          float hot = max(core, exp(-sl * sl / (64. * uDpr * uDpr)) * uSunOn);
          float warm = exp(-sl / (16. * uDpr)) * .55 * uSunOn;
          outc = over(outc, vec3(1., .72, .35), warm);
          // 열기로 일렁이는 공기 (초점 주변이 살짝 밝게 떨린다)
          // 아지랑이 빛결: 뜨거운 공기 속에서 빛이 아른거리는 아주 옅은 밝음 (색 없음)
          float hzv = smoothstep(.9, 1.1, r) * (1. - smoothstep(1.2, 1.55 + .45 * uCo2, r)) * uSunOn;
          float flick = fbm(vec2(frag.x / (14. * uDpr), frag.y / (9. * uDpr) + uTime * 3.2));
          outc = over(outc, vec3(1.), smoothstep(.55, .8, flick) * hzv * .06);
          // 연기(레퍼런스: 가늘게 꼬이는 반투명 연기 실): 렌즈 원형 테두리에서 사방으로 자연스럽게 퍼져 나간다
          //   · 바깥으로 흘러가는 무늬 + 소용돌이 왜곡 → 꼬이는 연기
          //   · 몸통(뿌연 덩어리) + 가는 빛 실(필라멘트) 두 겹, 위쪽으로 조금 더 많이 오른다
          // 연기 크기는 렌즈 크기와 상관없이 화면 픽셀 기준 (렌즈를 키워도 화면 전체로 번지지 않게)
          vec2 sq = sd / (95. * uDpr);
          vec2 od = sd / (sl + 1e-3);
          float sLen = 260. * uDpr * (.85 + .15 * uCo2);              // 렌즈 테두리에서 퍼지는 거리 (CO₂가 높을수록 조금 더)
          float sMask = smoothstep(Rl * .82, Rl * 1.04, sl) * (1. - smoothstep(Rl + sLen * .3, Rl + sLen, sl));
          sMask *= .6 + .8 * pow(max(-od.y, 0.), 1.3);                // 담배 연기처럼 주로 위로, 옆·아래는 옅게
          // 흐름 지도 기법: 두 위상을 엇갈려 섞어 무늬가 끝없이 바깥으로 흘러가도 늘어지지 않게
          float ph1 = fract(uTime * .34), ph2 = fract(uTime * .34 + .5);   // 더 빠르게 피어난다
          float wB = abs(ph1 - .5) * 2.;                                   // 두 위상의 섞음 비율
          vec2 base = sq * 1.5 + vec2(0., uTime * .05);
          vec2 q1 = base - od * ph1 * 1.8 + vec2(0., ph1 * .7), q2 = base - od * ph2 * 1.8 + vec2(3.7, ph2 * .7);
          vec2 w1 = vec2(fbm(q1 * 1.2 + 1.3), fbm(q1 * 1.2 + 6.1)) - .5, w2 = vec2(fbm(q2 * 1.2 + 1.3), fbm(q2 * 1.2 + 6.1)) - .5;
          q1 += w1 * 1.8; q2 += w2 * 1.8;
          float b1 = smoothstep(.42, .82, fbm(q1 * 1.1)), b2 = smoothstep(.42, .82, fbm(q2 * 1.1));
          float f1 = pow(1. - abs(2. * fbm(q1 * 2.1 + 3.7) - 1.), 7.) + .5 * pow(1. - abs(2. * fbm(q1 * 3.4 - 1.3) - 1.), 9.);
          float f2 = pow(1. - abs(2. * fbm(q2 * 2.1 + 3.7) - 1.), 7.) + .5 * pow(1. - abs(2. * fbm(q2 * 3.4 - 1.3) - 1.), 9.);
          float smBody = mix(b1, b2, wB), smFil = mix(f1, f2, wB);
          float co = clamp(.6 + .3 * uCo2, 0., 1.3);
          // 담배 연기: 듬성듬성 끊긴 가는 실 몇 가닥만 (빈틈이 많게)
          float gaps = smoothstep(.42, .66, fbm(q1 * .6 + 9.1) * (1. - wB) + fbm(q2 * .6 + 9.1) * wB);
          // 바깥으로 갈수록 옅어지며 사라진다 (테두리 근처가 가장 진하게 뿜어져 나옴)
          float fadeOut = 1. - smoothstep(Rl, Rl + sLen, sl);
          float smoke = (pow(smFil, 1.9) * 1.35 * gaps + smBody * gaps * .05) * sMask * fadeOut * co * uSunOn;
          outc = over(outc, vec3(.02, .04, .16), clamp(pow(smFil, 2.6) * gaps * sMask * .1 * co, 0., .14) * uSunOn);   // 밝은 배경에서도 보이게 아주 옅은 그림자
          outc = over(outc, vec3(.93, .95, .98), clamp(smoke, 0., .55));
          outc = over(outc, vec3(1., .98, .92), hot);
        }
        gl_FragColor = outc;
      }`;
    const mk = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    let prog;
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(prog, 0, "p"); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (e) { console.warn("얼음 셰이더를 쓸 수 없어 기본 그리기로 표시합니다.", e); cv.remove(); return { on: false, render() {}, canvas: null }; }
    const U = (n) => gl.getUniformLocation(prog, n);
    const u = { mask: U("uMask"), res: U("uRes"), bg: U("uBg"), scale: U("uScale"), dark: U("uDark"), time: U("uTime"), sun: U("uSun"), sunR: U("uSunR"), sunOn: U("uSunOn"), clear: U("uClear"), useInk: U("uUseInk"), base: U("uBase"), dpr: U("uDpr"), co2: U("uCo2"), outline: U("uOutline") };
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    let sunOn = 0;
    return {
      on: true, canvas: cv,
      render(t) {
        if (cv.width !== canvas.width || cv.height !== canvas.height) { cv.width = canvas.width; cv.height = canvas.height; }
        gl.viewport(0, 0, cv.width, cv.height);
        gl.useProgram(prog);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
        gl.uniform1i(u.mask, 0);
        gl.uniform2f(u.res, cv.width, cv.height);
        const bg = st.bg === "light" ? [242, 246, 248] : [8, 9, 10];
        gl.uniform3f(u.bg, bg[0] / 255, bg[1] / 255, bg[2] / 255);
        gl.uniform1f(u.dark, st.bg === "light" ? 0 : 1);
        gl.uniform1f(u.clear, st.bg === "video" || st.bg === "image" ? 1 : 0);   // 영상·업로드 이미지는 뒤가 비치게
        gl.uniform1f(u.useInk, st.ink || st.outline ? 1 : 0);   // 아웃라인의 선 색(점선·손잡이 농도)을 그대로 살린다
        gl.uniform1f(u.dpr, DPR);
        gl.uniform1f(u.outline, st.outline ? 1 : 0);
        gl.uniform1f(u.co2, st.sun);   // CO₂ 슬라이더(0.4~3.5) → 연기 세기
        const base = st.bg === "light" ? [0.03, 0.035, 0.04] : [0.97, 0.98, 1.0];   // 흰 배경에선 검정 글자, 블루 영상·검정 배경에선 흰 글자
        gl.uniform3f(u.base, base[0], base[1], base[2]);
        gl.uniform1f(u.scale, DPR * Math.max(0.6, st.size / 64));
        gl.uniform1f(u.time, t);
        sunOn = lerp(sunOn, st.heatOn ? 1 : 0, 0.2);
        gl.uniform2f(u.sun, st.mx * DPR, st.my * DPR);
        gl.uniform1f(u.sunR, Math.max(30, st.size * 0.72) * st.sun * DPR);   // 햇빛 크기 슬라이더
        gl.uniform1f(u.sunOn, sunOn);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
    };
  })();
  if (ICE.on) document.body.classList.add("ice-on");

  /* ================= 화면 표시 ================= */
  // 데이터 주석(HUD): 해빙 그래프 + 수치
  const SPK = (() => {
    const W = 200, H = 64, lo = 0.5, hi = 7.6;
    const X = (y) => ((y - Y0) / (Y1 - Y0)) * W, Yv = (v) => H - ((v - lo) / (hi - lo)) * H;
    const pts = (a, b) => { const p = []; for (let y = a; y <= b; y++) p.push(`${X(y).toFixed(1)},${Yv(iceYear(y)).toFixed(1)}`); return "M" + p.join("L"); };
    $("sparkObs") && $("sparkObs").setAttribute("d", pts(Y0, LAST));
    $("sparkProj") && $("sparkProj").setAttribute("d", pts(LAST, Y1));
    return { X, Yv };
  })();
  let hudY = -1;
  function hud() {
    if (!$("hudIce")) return;
    const y = Math.round(st.year);
    if (y === hudY) return; hudY = y;
    const ice = iceYear(y), pct = (ice / ICE0 - 1) * 100, t = tempYear(y);
    $("hudIce").textContent = `${ice.toFixed(2)} M KM²`;
    $("hudPct").textContent = `${pct > 0 ? "+" : pct < 0 ? "−" : "±"}${Math.abs(pct).toFixed(1)}%`;
    $("hudTemp").textContent = `${t >= 0 ? "+" : "−"}${Math.abs(t).toFixed(2)} °C`;
    $("hudStatus").textContent = y <= LAST ? "OBSERVED" : "PROJECTED";
    const x = SPK.X(y).toFixed(1);
    ["sparkMk", "sparkMkGlow", "sparkMkSpark"].forEach((id) => { $(id).setAttribute("x1", x); $(id).setAttribute("x2", x); });   // 세로선 + 빛 번짐 + 흐르는 빛
    $("sparkDot").setAttribute("cx", x); $("sparkDot").setAttribute("cy", SPK.Yv(ice).toFixed(1));
  }

  function readout() {
    const y = Math.round(st.year);
    hud();
    $("pYearOut").textContent = y;
    if (+$("pYear").value !== y) $("pYear").value = y;
  }

  /* ================= 애니메이션 루프 ================= */
  let visible = true, last = performance.now();
  let tween = null; // { from, to, t0, dur }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (tween) {
      const k = clamp((now - tween.t0) / tween.dur);
      const e = tween.ease ? 1 - Math.pow(1 - k, 3) : k;
      st.year = lerp(tween.from, tween.to, e);
      readout();
      if (k >= 1) { tween = null; stopPlayUI(); }
    }
    const tw = clamp((tempAt(st.year) - 0.2) / 1.8);
    if (!reduce) st.phase += dt * 1.8;   // 물결 속도도 연도와 상관없이 같게
    if (!reduce) st.mt += dt / (3 - 1.3 * tw);             // 모션 한 주기: 더울수록 빠르게         // 더울수록 빠르게
    st.heat = lerp(st.heat, st.heatOn ? 1 : 0, 0.12);
    if (visible) { draw(dt); ICE.render(now / 1000); }
    requestAnimationFrame(frame);
  }
  new IntersectionObserver((es) => es.forEach((e) => (visible = e.isIntersecting))).observe(stage);

  /* ================= 입력 ================= */
  const pointer = (e) => {
    const r = canvas.getBoundingClientRect();
    st.mx = e.clientX - r.left; st.my = e.clientY - r.top; st.heatOn = true;
  };
  canvas.addEventListener("pointermove", pointer);
  canvas.addEventListener("pointerdown", pointer);
  canvas.addEventListener("pointerleave", () => (st.heatOn = false));
  canvas.addEventListener("pointercancel", () => (st.heatOn = false));
  addEventListener("pointerup", (e) => { if (e.pointerType === "touch") st.heatOn = false; });

  const play = $("pPlay");
  const stopPlayUI = () => { play.classList.remove("on"); play.textContent = "▶"; };
  play.addEventListener("click", () => {
    if (tween && !tween.ease) { tween = null; stopPlayUI(); return; }
    const from = Math.round(st.year) >= Y1 ? Y0 : st.year;
    tween = { from, to: Y1, t0: performance.now(), dur: (Y1 - from) * 130, ease: false };
    play.classList.add("on"); play.textContent = "❚❚";
  });
  $("pYear").addEventListener("input", (e) => { tween = null; stopPlayUI(); st.year = +e.target.value; readout(); });
  // 국문 / 영문 글꼴 전환 — 영문은 Google Fonts "Climate Crisis"를 처음 고를 때 불러온다
  const KO_TEXT = "녹기 전에, 적어 두세요.", EN_TEXT = "Write it down, before it melts.";
  document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", async () => {
    const lang = b.dataset.lang;
    document.querySelectorAll("[data-lang]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    if (lang === "en") { b.textContent = "LOADING…"; try { await loadEN(); } catch (e) { console.warn("영문 글꼴을 불러오지 못했습니다", e); } b.textContent = "EN"; }
    window.__fontLang = lang;
    document.body.classList.toggle("lang-en", lang === "en");
    // 기본 문장 그대로라면 그 언어의 기본 문장으로 바꾼다 (직접 쓴 문장은 그대로 둔다)
    const t = $("pText");
    if (lang === "en" && t.value.trim() === KO_TEXT) t.value = EN_TEXT;
    if (lang === "ko" && t.value.trim() === EN_TEXT) t.value = KO_TEXT;
    st.text = t.value.trim() || (lang === "en" ? EN_TEXT : KO_TEXT);
    $("brandWord").style.fontFamily = FAM(0);
    st.size = st.wantSize = 72; fitSize(); $("pSize").value = st.size; $("pSizeOut").textContent = st.size;   // 언어를 바꾸면 그 문장 길이에 맞춰 크기를 다시 맞춘다
    build();
  }));
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
    st.outline = b.dataset.view === "outline";
    document.querySelectorAll("[data-view]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    document.body.classList.toggle("outline", st.outline);
  }));
  document.querySelectorAll("[data-align]").forEach((b) => b.addEventListener("click", () => {
    st.align = b.dataset.align;
    document.querySelectorAll("[data-align]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    build();
  }));
  $("pText").addEventListener("input", (e) => { st.text = e.target.value.trim() || "녹기 전에, 적어 두세요."; fitSize(); build(); });
  $("pSize").addEventListener("input", (e) => { st.size = st.wantSize = +e.target.value; $("pSizeOut").textContent = st.size; build(); });
  const setSun = (pct) => {
    pct = Math.round(clamp(pct, 40, 350));
    st.sun = pct / 100; $("pSun").value = pct;
    // 렌즈 크기를 CO₂ 농도로 표시: 40% = 산업화 이전 280ppm · 100% = 오늘날 약 419ppm · 350% = 1000ppm
    $("pSunOut").textContent = `${Math.round(280 + (pct - 40) * (720 / 310))} ppm`;
  };
  $("pSun").addEventListener("input", (e) => setSun(+e.target.value));
  setSun(100);   // 시작은 항상 100%
  // 마우스 휠로 렌즈 크기 조절 (위로 굴리면 커지고, 아래로 굴리면 작아짐)
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); setSun(st.sun * 100 * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  document.querySelectorAll("[data-motion]").forEach((b) => b.addEventListener("click", () => {
    st.motion = b.dataset.motion;
    document.querySelectorAll("[data-motion]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    // 텀블·줌·펀치는 옆면이 있어야 맛이 난다 → 처음 고를 때 입체를 켠다
    if (st.motion !== "wave" && st.extrude === "off" && !extTouched) { st.extrude = "assorted"; }   // 텀블·줌·펀치는 입체 옆면을 자동으로 켠다
  }));
  let extTouched = false;
  const inkBtns = document.querySelectorAll("[data-ink]"), inkPick = $("pInkPick");
  const setInk = (v, btn) => {
    st.ink = v;
    inkBtns.forEach((x) => x.setAttribute("aria-checked", String(x === btn)));
    inkPick.parentElement.setAttribute("aria-checked", String(!btn));
  };
  inkBtns.forEach((b) => b.addEventListener("click", () => setInk(b.dataset.ink === "auto" ? null : b.dataset.ink, b)));
  inkPick.addEventListener("input", (e) => setInk(e.target.value, null));
  // 배경 이미지: 기본 예시(부서지는 해빙) + 사용자가 올린 사진들을 썸네일로 골라 쓴다
  //   올린 사진은 이 브라우저 안에서만 쓰이고 어디에도 올라가지 않는다
  const bgImg = $("bgImg"), thumbs = $("thumbs");
  const markThumbs = () => thumbs.querySelectorAll(".thumb").forEach((t) => t.setAttribute("aria-checked", String(st.bg === "image" && t.dataset.src === bgImg.dataset.url)));
  const setImage = (src) => {
    bgImg.dataset.url = src; bgImg.src = src;
    st.bg = "image";
    document.querySelectorAll("[data-bg]").forEach((x) => x.setAttribute("aria-checked", String(x.dataset.bg === "image")));
    stage.classList.remove("light", "video", "dark"); stage.classList.add("image");
    markThumbs();
  };
  // 기본 배경 이미지를 미리 불러 둔다 → IMAGE를 누르면 바로 바뀐다
  thumbs.querySelectorAll(".thumb").forEach((t) => { const im = new Image(); im.src = t.dataset.src; });
  bgImg.src = thumbs.querySelector(".thumb").dataset.src;
  thumbs.addEventListener("click", (e) => { const t = e.target.closest(".thumb"); if (t) setImage(t.dataset.src); });
  // 배경 이미지 모아보기 창: 기본 사진 + 올린 사진을 크게 보여 주고, 누르면 배경으로
  const gallery = $("gallery"), galGrid = $("galGrid");
  const updateCount = () => { $("galCount").textContent = `(${thumbs.querySelectorAll(".thumb").length})`; };
  const openGallery = () => {
    galGrid.innerHTML = "";
    thumbs.querySelectorAll(".thumb").forEach((t, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "gal-item";
      if (st.bg === "image" && t.dataset.src === bgImg.dataset.url) b.classList.add("on");
      const img = document.createElement("img"); img.src = t.dataset.src; img.alt = t.title || "";
      const cap = document.createElement("span");
      cap.textContent = `${String(i + 1).padStart(2, "0")} · ${t.dataset.user ? "UPLOADED" : "DEFAULT"} · ${(t.title || "").toUpperCase()}`;
      b.append(img, cap);
      b.addEventListener("click", () => { setImage(t.dataset.src); closeGallery(); });
      galGrid.appendChild(b);
    });
    gallery.hidden = false;
    $("galClose").focus();
  };
  const closeGallery = () => { gallery.hidden = true; $("pGallery").focus(); };
  $("pGallery").addEventListener("click", openGallery);
  $("galClose").addEventListener("click", closeGallery);
  gallery.addEventListener("click", (e) => { if (e.target === gallery) closeGallery(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !gallery.hidden) closeGallery(); });

  $("pBgFile").addEventListener("change", (e) => {
    let last = null;
    [...(e.target.files || [])].forEach((f) => {
      const url = URL.createObjectURL(f);
      const b = document.createElement("button");
      b.type = "button"; b.className = "thumb"; b.setAttribute("role", "radio"); b.dataset.src = url;
      b.title = f.name; b.style.backgroundImage = `url("${url}")`;
      b.dataset.user = "1";
      thumbs.appendChild(b); last = url;
    });
    if (last) setImage(last);
    updateCount();
    e.target.value = "";
  });
  document.querySelectorAll("[data-bg]").forEach((b) => b.addEventListener("click", () => {
    // '이미지'를 누르면 마지막으로 고른 사진(처음엔 예시 이미지)을 깐다
    if (b.dataset.bg === "image") { setImage(bgImg.dataset.url || thumbs.querySelector(".thumb").dataset.src); return; }
    st.bg = b.dataset.bg;
    document.querySelectorAll("[data-bg]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    stage.classList.toggle("light", st.bg === "light");
    stage.classList.toggle("video", st.bg === "video");
    stage.classList.toggle("image", st.bg === "image");
    stage.classList.toggle("dark", st.bg === "dark");
    markThumbs();
  }));
  const fileBase = () => `녹는한글_grid_${st.text}_${Math.round(st.year)}`;
  const download = (blob, name) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  // ── 내보내기: 비율(화면 · 9:16 · 1:1) + PNG · JPG · SVG · MP4 ──
  //   지금 보고 있는 화면을 탭 캡처로 그대로 찍는다 (영상 배경 포함). 조절판은 찍는 순간만 숨긴다.
  let exportRatio = "window";
  document.querySelectorAll("[data-ratio]").forEach((r) => r.addEventListener("change", () => (exportRatio = r.value)));
  // 잘라낼 영역(CSS px): 항상 글자 영역을 중심으로, 글자가 잘리지 않을 만큼 크게
  const cropRect = () => {
    if (exportRatio === "window") return { x: 0, y: 0, w: W, h: H };
    const a = exportRatio === "vertical" ? 9 / 16 : 1;
    const B = lastBB || { x0: W * .3, x1: W * .7, y0: H * .3, y1: H * .7 };
    const bw = (B.x1 - B.x0) * 1.12, bh = (B.y1 - B.y0) * 1.2;
    let h = Math.min(H, W / a);
    let w = h * a;
    if (w < bw) { w = bw; h = w / a; }
    if (h < bh) { h = bh; w = h * a; }
    const cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2;
    return { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h) };
  };
  // 탭 캡처 (처음 한 번 브라우저가 '이 탭 공유'를 물어본다. 허락하면 이후엔 바로 찍힌다)
  let capStream = null, capVideo = null;
  const getCapture = async () => {
    if (capStream && capStream.active) return capVideo;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return null;
    try {
      capStream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: "browser", cursor: "never", frameRate: 30 }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include", surfaceSwitching: "exclude" });
    } catch (e) { return null; }
    capVideo = document.createElement("video");
    capVideo.muted = true; capVideo.playsInline = true; capVideo.srcObject = capStream;
    await capVideo.play();
    capStream.getVideoTracks()[0].addEventListener("ended", () => { capStream = null; });
    return capVideo;
  };
  const nextFrames = (n) => new Promise((r) => { const f = () => (--n <= 0 ? setTimeout(r, 90) : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const panelEl = $("panel");
  // 화면 한 장 찍기 (hideText: 글자 없이 배경만)
  const grab = async (hideText) => {
    const v = await getCapture();
    if (!v) return null;
    panelEl.style.visibility = "hidden";
    if (hideText) { ICE.canvas && (ICE.canvas.style.visibility = "hidden"); canvas.style.visibility = "hidden"; }
    await nextFrames(4);
    const f = document.createElement("canvas");
    f.width = v.videoWidth; f.height = v.videoHeight;
    f.getContext("2d").drawImage(v, 0, 0);
    panelEl.style.visibility = "";
    if (hideText) { ICE.canvas && (ICE.canvas.style.visibility = ""); canvas.style.visibility = ""; }
    return f;
  };
  // 잘라낸 영역을 그린다. 화면 밖으로 넘친 부분은 같은 화면을 크게 흐리게 깔아 자연스럽게 채운다
  const drawCrop = (g, frame, cr, outW, outH) => {
    const fw = frame.videoWidth || frame.width, fh = frame.videoHeight || frame.height, sc = outW / cr.w;
    g.save();
    g.filter = "blur(28px) brightness(.85)";
    const cover = Math.max(outW / fw, outH / fh) * 1.15;
    g.drawImage(frame, (outW - fw * cover) / 2, (outH - fh * cover) / 2, fw * cover, fh * cover);
    g.restore();
    g.drawImage(frame, 0, 0, fw, fh, -cr.x * sc, -cr.y * sc, W * sc, H * sc);
  };
  // 탭 캡처를 못 쓸 때(거절·미지원): 이전 방식으로 직접 합성 (영상 배경은 블루 단색)
  const composeFallback = () => {
    if (ICE.on) ICE.render(performance.now() / 1000);
    const src = ICE.on ? ICE.canvas : canvas, f = document.createElement("canvas");
    f.width = src.width; f.height = src.height;
    const g = f.getContext("2d");
    if (st.bg === "image" && bgImg.complete && bgImg.naturalWidth) {
      const kk = Math.max(f.width / bgImg.naturalWidth, f.height / bgImg.naturalHeight);
      g.filter = "grayscale(1) contrast(1.25) brightness(.95)";
      g.drawImage(bgImg, (f.width - bgImg.naturalWidth * kk) / 2, (f.height - bgImg.naturalHeight * kk) / 2, bgImg.naturalWidth * kk, bgImg.naturalHeight * kk);
      g.filter = "none"; g.globalCompositeOperation = "multiply"; g.fillStyle = "#2f55ff"; g.fillRect(0, 0, f.width, f.height); g.globalCompositeOperation = "source-over";
    } else { g.fillStyle = st.bg === "video" ? "#1f3fd6" : lastBg; g.fillRect(0, 0, f.width, f.height); }
    g.drawImage(src, 0, 0);
    if (beadCv) g.drawImage(beadCv, 0, 0, f.width, f.height);   // 물방울 층도 함께
    return f;
  };
  const saveImage = async (type, btn) => {
    const label = btn.textContent; btn.disabled = true; btn.textContent = "CAPTURING…";
    try {
      const cr = cropRect();
      const frame = (await grab(false)) || composeFallback();
      const sc = Math.min(frame.width / W, 4000 / Math.max(cr.w, cr.h));
      const c = document.createElement("canvas");
      c.width = Math.round(cr.w * sc); c.height = Math.round(cr.h * sc);
      drawCrop(c.getContext("2d"), frame, cr, c.width, c.height);
      c.toBlob((blob) => blob && download(blob, `${fileBase()}_${exportRatio}.${type}`), type === "jpg" ? "image/jpeg" : "image/png", .95);
    } finally { btn.disabled = false; btn.textContent = label; }
  };
  // PNG: 배경 없이(투명) 글자만 — 글자 층(canvas)만 잘라 저장한다
  $("pSave").addEventListener("click", () => {
    const cr = cropRect(), k = canvas.width / W;
    const c = document.createElement("canvas");
    c.width = Math.round(cr.w * k); c.height = Math.round(cr.h * k);
    c.getContext("2d").drawImage(canvas, cr.x * k, cr.y * k, cr.w * k, cr.h * k, 0, 0, c.width, c.height);
    if (beadCv) c.getContext("2d").drawImage(beadCv, cr.x * k, cr.y * k, cr.w * k, cr.h * k, 0, 0, c.width, c.height);   // 글자 위 물방울도 함께
    c.toBlob((blob) => blob && download(blob, `${fileBase()}_${exportRatio}.png`), "image/png");
  });
  $("pJpg").addEventListener("click", (e) => saveImage("jpg", e.currentTarget));
  window.__grabBg = () => grab(true);   // SVG 배경용

  // MP4 녹화: 지금 보이는 화면(영상 배경 포함)을 6초 동안 녹화. 녹화 중엔 조절판을 숨긴다
  const recBtn = $("pMp4");
  recBtn.addEventListener("click", async () => {
    if (recBtn.dataset.rec) return;
    const types = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
    const mime = types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
    if (!mime) { alert("이 브라우저는 화면 녹화를 지원하지 않아요."); return; }
    const v = await getCapture();
    const cr = cropRect();
    const srcW = v ? v.videoWidth : W * DPR;
    const sc = Math.min(srcW / W, 1920 / Math.max(cr.w, cr.h));
    const c = document.createElement("canvas");
    c.width = Math.round(cr.w * sc / 2) * 2; c.height = Math.round(cr.h * sc / 2) * 2;
    const g = c.getContext("2d");
    const ext = mime.startsWith("video/mp4") ? "mp4" : "webm";
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: mime, videoBitsPerSecond: 8e6 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      panelEl.style.visibility = "";
      download(new Blob(chunks, { type: mime.split(";")[0] }), `${fileBase()}_${exportRatio}.${ext}`);
      delete recBtn.dataset.rec; recBtn.textContent = "SAVE MP4";
    };
    recBtn.dataset.rec = "1";
    if (v) { panelEl.style.visibility = "hidden"; await nextFrames(3); }
    const DUR = 6000, t0 = performance.now();
    const tick = () => {
      const t = performance.now() - t0;
      drawCrop(g, v || composeFallback(), cr, c.width, c.height);
      recBtn.textContent = `● REC ${Math.ceil((DUR - t) / 1000)}s`;
      if (t < DUR) requestAnimationFrame(tick); else rec.stop();
    };
    rec.start(); tick();
  });

  // SVG: 지금 화면의 글자들을 그대로 <text>로 옮기고, 쓰인 글꼴만 파일 안에 넣는다
  const fontData = {};
  const toB64 = (buf) => {
    const u = new Uint8Array(buf); let s = "";
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const svgBtn = $("pSvg");
  svgBtn.addEventListener("click", async () => {
    const snap = buckets.map((b) => b.slice());
    const dropSnap = drops.map((d) => dripPath(d));
    const bg = lastBg, light = st.bg === "light", S = st.size;
    svgBtn.disabled = true; svgBtn.textContent = "SAVING…";
    try {
      const used = snap.map((b, i) => (b.length ? i : -1)).filter((i) => i >= 0);
      await Promise.all(used.map(async (i) => {
        if (fontData[i] && fontData[i + "_lang"] === window.__fontLang) return;
        fontData[i + "_lang"] = window.__fontLang;
        const r = await fetch(window.__fontLang === "en" ? EN_URL[FY[i]] : `fonts/cckr/ClimateCrisisKR-${FY[i]}.woff2`);
        fontData[i] = toB64(await r.arrayBuffer());
      }));
      const css = used.map((i) => `@font-face{font-family:"Climate Crisis KR ${FY[i]}";src:url(data:font/woff2;base64,${fontData[i]}) format("woff2");}`).join("");
      const out = [];
      const cr = cropRect();
      out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${cr.w}" height="${cr.h}" viewBox="${cr.x} ${cr.y} ${cr.w} ${cr.h}">`);
      out.push(`<title>${esc(`녹는 한글 — ${st.text} · ${Math.round(st.year)}`)}</title>`);
      out.push(`<defs><style>${css}</style></defs>`);
      // 배경: 글자를 숨기고 찍은 지금 화면(영상·이미지 포함)을 그림으로 깔고, 그 위에 글자는 벡터로
      const bgFrame = await window.__grabBg();
      if (bgFrame) {
        const bc = document.createElement("canvas"), bsc = Math.min(2, bgFrame.width / W);
        bc.width = Math.round(cr.w * bsc); bc.height = Math.round(cr.h * bsc);
        drawCrop(bc.getContext("2d"), bgFrame, cr, bc.width, bc.height);
        out.push(`<image x="${cr.x}" y="${cr.y}" width="${cr.w}" height="${cr.h}" href="${bc.toDataURL("image/jpeg", .9)}"/>`);
      } else if (st.bg !== "video" && st.bg !== "image") out.push(`<rect x="${cr.x}" y="${cr.y}" width="${cr.w}" height="${cr.h}" fill="${bg}"/>`);
      for (const i of used) {
        out.push(`<g font-family="'Climate Crisis KR ${FY[i]}'" font-size="${S}" text-anchor="middle" dominant-baseline="central">`);
        for (const [ch, x, yy, s, tilt, alpha, h, sxs, sy, ex, ey] of snap[i]) {
          const [r, g, b] = inkOf(h, light);
          const c = Math.cos(tilt) * s, sn = Math.sin(tilt) * s;
          const m = [c * sxs, sn * sxs, -sn * sy, c * sy];
          if (st.extrude !== "off" && (Math.abs(ex) + Math.abs(ey)) > 0.05) {
            for (let k = EXT_LAYERS; k >= 1; k--) {
              const sc = "#" + sideRgb(k, light).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
              out.push(`<text transform="matrix(${m.map((v) => v.toFixed(4)).join(" ")} ${(x + ex * k).toFixed(2)} ${(yy + ey * k).toFixed(2)})" fill="${sc}"${alpha < 0.999 ? ` fill-opacity="${alpha.toFixed(3)}"` : ""}>${esc(ch)}</text>`);
            }
          }
          const hex = "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
          // OUTLINE 보기: 글자 대신 윤곽선·손잡이·기준점을 벡터 선으로
          const OL = window.__outline, lang = window.__fontLang === "en" ? "en" : "ko";
          const og = st.outline && OL.glyphGeo(lang, i, ch, S);
          if (og) {
            const M = OL.geoMap(og, x, yy, ...m), op = alpha < 0.999 ? ` opacity="${alpha.toFixed(3)}"` : "";
            out.push(`<g fill="none" stroke="${hex}"${op}>`);
            const k = Math.max(0, Math.min(1, (S - 24) / 86)), kh = Math.max(0, Math.min(1, (S - 40) / 50)), pr = 0.5 + 1.7 * k;   // 화면과 같은 굵기 규칙
            out.push(`<path d="${OL.pathD(M.cmds)}" stroke-width="${(0.45 + 0.75 * k).toFixed(2)}"/>`);
            if (kh > 0.02 && M.hd.length) out.push(`<path d="${M.hd.map(([p, q]) => `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join("")}" stroke-width="${(0.35 + 0.35 * k).toFixed(2)}" stroke-opacity="${(0.6 * kh).toFixed(2)}"/>`);
            if (kh > 0.02) for (const p of M.off) out.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(pr * 0.9).toFixed(2)}" stroke-width="${(0.4 + 0.4 * k).toFixed(2)}" stroke-opacity="${(0.8 * kh).toFixed(2)}"/>`);
            out.push(`</g><g fill="${hex}" fill-opacity="${((0.5 + 0.5 * k) * alpha).toFixed(3)}">`);
            for (const p of M.on) out.push(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${pr.toFixed(2)}"/>`);
            out.push(`</g>`);
            continue;
          }
          out.push(`<text transform="matrix(${m.map((v) => v.toFixed(4)).join(" ")} ${x.toFixed(2)} ${yy.toFixed(2)})" fill="${hex}"${alpha < 0.999 ? ` fill-opacity="${alpha.toFixed(3)}"` : ""}>${esc(ch)}</text>`);
        }
        out.push(`</g>`);
      }
      if (dropSnap.length) {
        const [r, g, b] = st.outline ? (st.ink ? hexRgb(st.ink) : [255, 255, 255]) : inkOf(0, light);
        const hex = "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
        const k = clamp((S - 24) / 86);
        out.push(st.outline ? `<g fill="none" stroke="${hex}" stroke-width="${(0.45 + 0.75 * k).toFixed(2)}">` : `<g fill="${hex}">`);
        for (const d of dropSnap) out.push(`<path d="${st.outline ? d.slice(0, -1) : d}"/>`);
        out.push(`</g>`);
      }
      out.push(`</svg>`);
      download(new Blob([out.join("\n")], { type: "image/svg+xml" }), `${fileBase()}_${exportRatio}.svg`);
    } catch (err) {
      console.error(err);
    } finally {
      svgBtn.disabled = false; svgBtn.textContent = "SAVE SVG";
    }
  });
  $("pMin").addEventListener("click", (e) => {
    const c = $("panel").classList.toggle("collapsed");
    e.currentTarget.textContent = c ? "+" : "−";
    e.currentTarget.setAttribute("aria-expanded", String(!c));
    requestAnimationFrame(() => { measurePad(); fitSize(); build(); });   // 접고 펼치면 남는 공간이 바뀐다
  });
  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { measurePad(); fitSize(); build(); }, 150); });   // 창 크기에 맞춰 글자 크기·위치도 다시

  /* ================= 로고: 녹아서 뼈대만 ================= */
  (() => {
    const w = $("brandWord"), link = w.closest("a");
    let i = 0, timer = 0;
    const run = (dir) => {
      clearInterval(timer);
      if (dir < 0) w.classList.remove("bone");
      timer = setInterval(() => {
        const n = i + dir;
        if (n < 0 || n > 7) { clearInterval(timer); if (dir > 0) w.classList.add("bone"); return; }
        i = n; w.style.fontFamily = FAM(i);
      }, 75);
    };
    link.addEventListener("pointerenter", () => run(1));
    link.addEventListener("pointerleave", () => run(-1));
    // 로고 = 홈: 누르면 바로 처음 들어온 상태(1979년 · 기본 문장 · 기본 배경)로 다시 시작
    link.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;   // 새 탭으로 열기는 그대로
      e.preventDefault();
      location.href = location.pathname;
    });
  })();

  /* ================= 연도 눈금 ================= */
  const obsPct = ((LAST - Y0) / (Y1 - Y0)) * 100;
  if (innerWidth <= 760) $("pMin").click();   // 좁은 화면은 조절판을 접은 채로 시작 (글자가 먼저 보이게)
  measurePad();
  // 조절판 크기가 바뀌면(접기·펼치기 애니메이션 포함) 남는 공간을 다시 재고 글자 크기를 맞춘다
  if (window.ResizeObserver) { let ro; new ResizeObserver(() => { clearTimeout(ro); ro = setTimeout(() => { measurePad(); fitSize(); build(); }, 60); }).observe($("panel")); }

  /* ================= 시작: 글꼴을 모두 불러온 뒤 ================= */
  // 처음 열 때 문장 한 줄이 화면(조절판 제외)에 들어오도록 글자 크기를 맞춘다
  function fitSize() {
    measurePad();
    const avail = (innerWidth - pad.r) * (innerWidth > 760 ? 0.88 : 0.92);   // 조절판을 뺀 남은 폭에 맞춘다
    ctx.font = `100px ${FAM(0)}`;
    const w100 = Math.max(...st.text.split("\n").map((t) => [...t.trim()].reduce((a, ch) => a + (ch.trim() ? Math.max(45, ctx.measureText(ch).width) * 1.04 : 32), 0)), 100);   // 가장 긴 줄 기준
    const maxS = Math.max(20, Math.floor((avail / w100) * 100));
    const want = st.wantSize || st.size;   // 사용자가 고른 크기를 기억해 두고, 창이 다시 커지면 그 크기로 돌아간다
    const ns = Math.min(want, maxS);
    if (ns !== st.size) { st.size = ns; $("pSize").value = ns; $("pSizeOut").textContent = ns; }
  }
  Promise.all(FY.map((y) => document.fonts.load(`64px "Climate Crisis KR ${y}"`, "녹기 전에, 적어 두세요가").catch(() => null))).then(() => {
    fitSize();
    build();
    readout();
    // 데스크톱: 처음부터 TEXT 칸에 커서가 깜빡이게 (바로 쓰고 싶어지도록)
    if (innerWidth >= 760) { const t = $("pText"); t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); }
    // 첫 장면: 1979년, 녹기 전의 온전한 얼음 글자에서 멈춰 시작한다 (▶ 또는 YEAR로 시간을 흘려 보낸다)
    st.year = Y0; readout();
    requestAnimationFrame(frame);
  });
})();
