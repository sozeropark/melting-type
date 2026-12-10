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
  const FAM = (i) => `"Climate Crisis KR ${FY[i]}", "Pretendard Variable", sans-serif`;
  // 연도 → 0..7 사이의 연속 위치
  const fontPos = (y) => {
    const v = clamp(y, FY[0], FY[7]);
    let i = 0;
    while (i < 6 && v > FY[i + 1]) i++;
    return i + (v - FY[i]) / (FY[i + 1] - FY[i]);
  };

  /* ================= 상태 ================= */
  const st = {
    text: "녹기전에지금", year: Y0, size: 72, waveMul: 0.6, rot: 0, bg: "video", ink: null, sun: 1, motion: "wave", ease: "back", extrude: "off", mt: 0,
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
    const S = st.size;
    ctx.font = `${S}px ${FAM(0)}`;
    const adv = Math.max(S * 0.6, ctx.measureText("가").width) * 1.06;
    const chars = [...(st.text || "녹기전에")].filter((c) => c !== " ");
    if (!chars.length) chars.push("녹");
    letters = [];
    // 가운데 정렬: 문장을 여러 줄로 쌓은 단정한 블록 (주변으로 배경이 보이게)
    const lead = S * 1.18;
    const lines = Math.max(3, Math.min(5, Math.floor((H * 0.6) / lead)));   // 최대 5줄
    const perLine = chars.length;                                             // 한 줄 = 문장 하나
    let id = 0, ci = 0;
    for (let r = 0; r < lines; r++) {
      const by = (r - (lines - 1) / 2) * lead;
      for (let c = 0; c < perLine; c++) {
        const bx = (c - (perLine - 1) / 2) * adv;
        const raw = Math.sin(bx * 0.0042 + 1.3) + Math.sin(by * 0.0057 + 2.1) + Math.sin((bx + by) * 0.0031 + 0.7) + (hash(id) - 0.5) * 0.9;
        letters.push({ ch: chars[ci++ % chars.length], bx, by, raw, u: 0, v: hash(id + 0.5) });
        id++;
      }
      ci = 0;   // 줄마다 문장 처음부터
    }
    // 순위로 바꿔 0~1 고르게 → '남은 글자 비율 = 남은 얼음 비율'이 정확히 맞도록
    const order = letters.map((L, i) => [L.raw, i]).sort((a, b) => a[0] - b[0]);
    order.forEach(([, i], k) => (letters[i].u = (k + 0.5) / order.length));
  }

  /* ================= 그리기 ================= */
  const buckets = Array.from({ length: 8 }, () => []);
  let lastBg = "rgb(242,246,248)";
  // 글자 색: 기본(배경에 맞춰 흰/검정) 또는 고른 색. 커서 열은 그 색에서 '녹은 색'으로 번진다
  const CYAN = [0, 174, 239];   // 인쇄 시안 C100 (#00AEEF)
  const hexRgb = (hx) => [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16));
  const inkOf = (h, light) => {
    const base = st.ink ? hexRgb(st.ink) : (light && !ICE.on) ? [8, 9, 10] : [234, 244, 248];   // 얼음 모드에선 기본이 얼음색
    let hot = CYAN;   // 커서 열 = 시안(C100)
    if (st.ink && Math.hypot(...base.map((v, i) => v - hot[i])) < 90) hot = light ? [8, 9, 10] : [255, 255, 255];
    const k = Math.min(1, h * 1.8);   // 탁한 중간색을 짧게 지나 바로 시안으로
    return base.map((v, i) => lerp(v, hot[i], k));
  };
  // 배경은 연도와 상관없이 늘 같은 색
  const bgColor = () => (st.bg === "light" ? "rgb(242,246,248)" : "rgb(8,9,10)");
  // 물방울: 녹는 글자에서 떨어져 흘러내린다
  const drops = [];
  const MAX_DROPS = 700;
  const spawn = (x, y, S, s, n = 1) => {
    for (let i = 0; i < n && drops.length < MAX_DROPS; i++) {
      drops.push({ x: x + (Math.random() - 0.5) * S * 0.5 * s, y, vx: (Math.random() - 0.5) * 18, vy: 20 + Math.random() * 60, r: S * (0.035 + Math.random() * 0.04) * s, life: 1 });
    }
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
    const A = S * (0.15 + 1.5 * tw) * st.waveMul;            // 물결 높이 = 기온
    const iceR = iceAt(y) / ICE0;                            // 남은 얼음 비율 = 남은 글자 비율
    const fpos = fontPos(y);
    const kx = (Math.PI * 2) / (W * 0.55 + 200), ky = (Math.PI * 2) / (H * 0.9 + 200);
    const F = 1100, R2 = Math.pow(S * 1.1 * st.sun, 2);   // 햇빛이 비추는 곳만 녹는다 (햇빛 크기에 비례)
    const cosR = Math.cos(st.rot), sinR = Math.sin(st.rot);
    const cx = W / 2, cy = H / 2;
    const light = st.bg === "light";

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    lastBg = bgColor();
    if (ICE.on) ctx.clearRect(0, 0, W, H);            // 얼음 셰이더가 배경을 칠한다
    else if (st.bg !== "video") { ctx.fillStyle = lastBg; ctx.fillRect(0, 0, W, H); }
    buckets.forEach((b) => (b.length = 0));

    for (const L of letters) {
      // 얼음이 줄어든 만큼 글자가 사라진다 — 경계의 글자는 아래로 늘어지며 녹아 흘러내린다
      const keep = clamp((iceR + 0.08 * (1 - clamp((1 - iceR) / 0.08)) - L.u) / 0.08);   // 1979년엔 모든 글자가 온전
      const wasKeep = L.k ?? keep;
      L.k = keep;
      if (keep <= 0) { if (wasKeep > 0 && L.sx !== undefined) spawn(L.sx, L.sy, S, 1, 5); continue; }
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
      const fp = clamp(fpos + (L.v - 0.5) * 0.3 + stage * (7 - fpos) + Math.sin(st.phase * 1.7 + L.v * 6.3) * 0.35 * stage + h * 7, 0, 7);
      const f0 = Math.floor(fp), f1 = Math.min(7, f0 + 1), ff = fp - f0;
      // 녹는 정도: 사라지는 중(1-keep) + 가장자리의 처짐 + 커서 열
      const melt = 1 - keep;
      const sag = melt * 1.9 + edge * 0.12 + h * 0.35 + Math.max(0, sn) * edge * 0.08;
      const sy = (1 + sag) * flip, sxs = 1 - Math.min(0.45, melt * 0.4 + h * 0.08);
      yy += S * 0.5 * s * sag + melt * melt * S * 0.8 * s;   // 윗부분은 붙어 있고 아래로 늘어진다
      const alpha = clamp(0.4 + (s - 0.88) * 2.4, 0.3, 1) * Math.pow(keep, 0.7);
      const bottom = yy + S * 0.5 * s * Math.abs(sy);
      L.sx = x; L.sy = bottom;
      // 물방울: 녹는 중인 글자·얼음 가장자리·커서 근처에서 떨어진다 (더울수록 자주)
      const rate = (melt > 0 ? 2.2 * melt : 0) + edge * 0.05 * (0.4 + tw) + h * 0.9;
      if (!reduce && Math.random() < rate * dt) spawn(x, bottom - S * 0.1 * s, S, s);
      // 이웃한 두 글꼴을 비율대로 겹쳐 연속된 축처럼 보이게 한다
      const a0 = alpha * Math.min(1, 2 * (1 - ff)), a1 = alpha * Math.min(1, 2 * ff);
      if (a0 > 0.01) buckets[f0].push([L.ch, x, yy, s, tilt, a0, h, sxs, sy, ex, ey]);
      if (f1 !== f0 && a1 > 0.01) buckets[f1].push([L.ch, x, yy, s, tilt, a1, h, sxs, sy, ex, ey]);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let fi = 0; fi < 8; fi++) {
      const list = buckets[fi];
      if (!list.length) continue;
      ctx.font = `${S}px ${FAM(fi)}`;
      const ext = st.extrude !== "off";
      const sk = `${S}|${DPR}|${st.bg}|${st.ink}|${st.extrude}`;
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
        ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${alpha.toFixed(3)})`;
        ctx.setTransform(m0, m1, m2, m3, x * DPR, yy * DPR);
        ctx.fillText(ch, 0, 0);
      }
    }

    // 물방울 이동·그리기: 중력으로 떨어지며 길게 늘어나고 옅어진다
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt * 0.55;
      if (d.y > H + 40 || d.life <= 0) drops.splice(i, 1);
    }
    if (drops.length) {
      const [r, g, b] = CYAN;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.fillStyle = `rgba(${r},${g},${b},0.85)`;
      ctx.beginPath();
      for (const d of drops) {
        const len = Math.min(S * 0.9, d.vy * 0.045) * Math.min(1, d.life * 1.5);
        const rr = d.r * Math.min(1, d.life * 1.4);
        if (rr < 0.3) continue;
        ctx.moveTo(d.x + rr, d.y - len / 2);
        ctx.ellipse(d.x, d.y - len / 2, rr, rr + len / 2, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }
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
      uniform vec2 uSun; uniform float uSunR, uSunOn, uClear, uUseInk, uDpr; uniform vec3 uBase;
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
        vec2 uv = vUv + offPx * px;
        // 가장자리 색수차(빛이 파장별로 다르게 꺾임)
        vec2 ca = dir * bend * 2.2 * uScale * inLens * px;
        vec4 m = texture2D(uMask, uv);
        float a = m.a;
        vec3 bg = uBg;
        // 렌즈 안 글자만 유리로 바뀐다 (렌즈 밖은 단색 글자)
        // 렌즈가 모은 햇빛(초점) 주변 글자가 녹아 액체 유리가 된다
        float reveal = exp(-pow(sl / (Rl * .85), 2.)) * (1. - smoothstep(.88, 1., r)) * uSunOn;   // 렌즈 안에서만
        vec2 Lxy = normalize(vec2(-.55, -.8));
        vec3 gC = vec3(1.); float gA = 0.;
        if (a > .004) {
          float cover = smoothstep(.05, .6, a);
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
            // 주변 환경이 비친 반사 줄무늬 (흐르는 크롬·유리처럼 휘어진 띠)
            vec2 e = n.xy * 2.4 + frag / (160. * uScale);
            float w = fbm(e * 1.3 + vec2(uTime * .08, -uTime * .05));
            float band = sin(e.x * 2.2 + e.y * 1.4 + w * 6.5);
            vec3 env = mix(vec3(.06, .07, .10), vec3(.93, .95, 1.), smoothstep(-.35, .75, band));
            // 얇은 막의 무지갯빛 (보는 각도와 줄무늬에 따라 색이 바뀜)
            vec3 iri = .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + fres * 1.2 + w * .8));
            vec3 liquid = mix(env, env * .55 + iri * .55, smoothstep(.2, .9, fres) * .55 + .12);
            // 두꺼운 가운데는 투명하게 비치고 가장자리는 어둡게 굴절
            liquid = mix(liquid, liquid * vec3(.35, .38, .45), smoothstep(.55, 1., fres) * .5);
            // 날카로운 반사광
            vec3 Hh = normalize(vec3(Lxy * .7, 1.) + vec3(0., 0., 1.));
            float sp = pow(max(dot(n, normalize(Hh)), 0.), 140.) * 1.6;
            vec3 Hp = normalize(vec3(-sd / (Rl * 1.5), 1.) + vec3(0., 0., 1.));
            sp += pow(max(dot(n, Hp), 0.), 90.) * 1.2;   // 초점의 햇빛이 비친 반사
            liquid += sp;
            if (uUseInk > .5) liquid = mix(liquid, liquid * (m.rgb * .7 + .3), .45);
            float liqA = cover * clamp(.72 + fres * .25 + sp, 0., 1.) * (1. - (1. - thick) * .25);
            gC = mix(solid, liquid, reveal);
            gA = mix(cover, liqA, reveal);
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
    const u = { mask: U("uMask"), res: U("uRes"), bg: U("uBg"), scale: U("uScale"), dark: U("uDark"), time: U("uTime"), sun: U("uSun"), sunR: U("uSunR"), sunOn: U("uSunOn"), clear: U("uClear"), useInk: U("uUseInk"), base: U("uBase"), dpr: U("uDpr") };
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
        gl.uniform1f(u.clear, st.bg === "video" ? 1 : 0);
        gl.uniform1f(u.useInk, st.ink ? 1 : 0);
        gl.uniform1f(u.dpr, DPR);
        const base = st.bg === "dark" ? [0.92, 0.96, 0.97] : [0.03, 0.035, 0.04];   // 검정 배경에선 흰 글자, 그 외엔 검정 글자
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
  function readout() {
    const y = Math.round(st.year);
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
    if (!reduce) st.phase += dt * (0.5 + 1.3 * tw);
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
  $("pText").addEventListener("input", (e) => { st.text = e.target.value.trim() || "녹기전에"; build(); });
  $("pSize").addEventListener("input", (e) => { st.size = +e.target.value; $("pSizeOut").textContent = st.size; build(); });
  const setSun = (pct) => {
    pct = Math.round(clamp(pct, 40, 350));
    st.sun = pct / 100; $("pSun").value = pct; $("pSunOut").textContent = `${pct}%`;
  };
  $("pSun").addEventListener("input", (e) => setSun(+e.target.value));
  setSun(100);   // 시작은 항상 100%
  // 마우스 휠로 렌즈 크기 조절 (위로 굴리면 커지고, 아래로 굴리면 작아짐)
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); setSun(st.sun * 100 * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  document.querySelectorAll("[data-motion]").forEach((b) => b.addEventListener("click", () => {
    st.motion = b.dataset.motion;
    document.querySelectorAll("[data-motion]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    // 텀블·줌·펀치는 옆면이 있어야 맛이 난다 → 처음 고를 때 입체를 켠다
    if (st.motion !== "wave" && st.extrude === "off" && !extTouched) { st.extrude = "assorted"; $("pExt").value = "assorted"; }
  }));
  let extTouched = false;
  $("pEase").addEventListener("change", (e) => (st.ease = e.target.value));
  $("pExt").addEventListener("change", (e) => { st.extrude = e.target.value; extTouched = true; });
  const inkBtns = document.querySelectorAll("[data-ink]"), inkPick = $("pInkPick");
  const setInk = (v, btn) => {
    st.ink = v;
    inkBtns.forEach((x) => x.setAttribute("aria-checked", String(x === btn)));
    inkPick.parentElement.setAttribute("aria-checked", String(!btn));
  };
  inkBtns.forEach((b) => b.addEventListener("click", () => setInk(b.dataset.ink === "auto" ? null : b.dataset.ink, b)));
  inkPick.addEventListener("input", (e) => setInk(e.target.value, null));
  document.querySelectorAll("[data-bg]").forEach((b) => b.addEventListener("click", () => {
    st.bg = b.dataset.bg;
    document.querySelectorAll("[data-bg]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    stage.classList.toggle("light", st.bg === "light");
    stage.classList.toggle("video", st.bg === "video");
  }));
  const fileBase = () => `녹는한글_grid_${st.text}_${Math.round(st.year)}`;
  const download = (blob, name) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  $("pSave").addEventListener("click", () => {
    const src = ICE.on ? ICE.canvas : canvas;
    if (ICE.on) ICE.render(performance.now() / 1000);
    src.toBlob((blob) => blob && download(blob, `${fileBase()}.png`), "image/png");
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
    const dropSnap = drops.map((d) => ({ ...d }));
    const bg = lastBg, light = st.bg === "light", S = st.size;
    svgBtn.disabled = true; svgBtn.textContent = "만드는 중…";
    try {
      const used = snap.map((b, i) => (b.length ? i : -1)).filter((i) => i >= 0);
      await Promise.all(used.map(async (i) => {
        if (fontData[i]) return;
        const r = await fetch(`fonts/cckr/ClimateCrisisKR-${FY[i]}.woff2`);
        fontData[i] = toB64(await r.arrayBuffer());
      }));
      const css = used.map((i) => `@font-face{font-family:"Climate Crisis KR ${FY[i]}";src:url(data:font/woff2;base64,${fontData[i]}) format("woff2");}`).join("");
      const out = [];
      out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
      out.push(`<title>${esc(`녹는 한글 — ${st.text} · ${Math.round(st.year)}`)}</title>`);
      out.push(`<defs><style>${css}</style></defs>`);
      if (st.bg !== "video") out.push(`<rect width="100%" height="100%" fill="${bg}"/>`);   // 영상 배경은 투명으로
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
          out.push(`<text transform="matrix(${m.map((v) => v.toFixed(4)).join(" ")} ${x.toFixed(2)} ${yy.toFixed(2)})" fill="${hex}"${alpha < 0.999 ? ` fill-opacity="${alpha.toFixed(3)}"` : ""}>${esc(ch)}</text>`);
        }
        out.push(`</g>`);
      }
      if (dropSnap.length) {
        const [r, g, b] = CYAN;
        const hex = "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
        out.push(`<g fill="${hex}" fill-opacity="0.85">`);
        for (const d of dropSnap) {
          const len = Math.min(S * 0.9, d.vy * 0.045) * Math.min(1, d.life * 1.5);
          const rr = d.r * Math.min(1, d.life * 1.4);
          if (rr < 0.3) continue;
          out.push(`<ellipse cx="${d.x.toFixed(2)}" cy="${(d.y - len / 2).toFixed(2)}" rx="${rr.toFixed(2)}" ry="${(rr + len / 2).toFixed(2)}"/>`);
        }
        out.push(`</g>`);
      }
      out.push(`</svg>`);
      download(new Blob([out.join("\n")], { type: "image/svg+xml" }), `${fileBase()}.svg`);
    } catch (err) {
      console.error(err);
    } finally {
      svgBtn.disabled = false; svgBtn.textContent = "SVG 저장";
    }
  });
  $("pMin").addEventListener("click", (e) => {
    const c = $("panel").classList.toggle("collapsed");
    e.currentTarget.textContent = c ? "+" : "−";
    e.currentTarget.setAttribute("aria-expanded", String(!c));
  });
  let rt;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 150); });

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
  })();

  /* ================= 연도 눈금 ================= */
  $("pNow").style.left = `calc(44px + (100% - 44px) * ${((LAST - Y0) / (Y1 - Y0)).toFixed(3)})`;
  $("pNow").textContent = LAST;
  const obsPct = ((LAST - Y0) / (Y1 - Y0)) * 100;
  $("pYear").style.setProperty("--track", `linear-gradient(90deg, var(--melt) 0 ${obsPct}%, var(--heat) ${obsPct}% 100%)`);
  if (innerWidth < 760) { st.size = 44; $("pSize").value = 44; $("pSizeOut").textContent = 44; }   // 조절판은 항상 펼친 채로 시작

  /* ================= 시작: 글꼴을 모두 불러온 뒤 ================= */
  Promise.all(FY.map((y) => document.fonts.load(`64px "Climate Crisis KR ${y}"`, "녹기전에지금가").catch(() => null))).then(() => {
    build();
    readout();
    // 첫 장면: 1979년, 녹기 전의 온전한 얼음 글자에서 멈춰 시작한다 (▶ 또는 YEAR로 시간을 흘려 보낸다)
    st.year = Y0; readout();
    requestAnimationFrame(frame);
  });
})();
