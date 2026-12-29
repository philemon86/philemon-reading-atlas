(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const all = (selector) => Array.from(document.querySelectorAll(selector));
  const field = $("field");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const small = matchMedia("(max-width:700px), (max-height:500px)");
  const bottomSheet = matchMedia("(max-width:700px) and (min-height:501px)");
  const coarse = matchMedia("(pointer:coarse)");
  const zones = {
    TL: {
      name: "信仰生活",
      lead: ["12001", "C072", "C260", "C277", "C284", "C084"],
      mood: "想把信仰帶進生活",
      picks: ["12001", "C277", "C195", "C269", "C084"],
    },
    TR: {
      name: "深入查考",
      lead: ["C005", "C184", "C207", "C133"],
      mood: "想深入研經與教義",
      picks: ["C154", "C088", "C006", "C290", "C299", "C043", "C180"],
    },
    BL: {
      name: "慕道・生活入門",
      lead: ["C221", "C300", "C243", "C297", "C298", "C024"],
      mood: "剛想認識信仰",
      picks: ["C023", "C024", "C025", "C221", "C300"],
    },
    BR: {
      name: "讀經入門",
      lead: ["C016", "C291", "C083", "C146", "C265", "C136"],
      mood: "想開始讀聖經",
      picks: ["C083", "C136", "C016", "C018", "C138", "C265"],
    },
  };
  const order = ["BL", "BR", "TL", "TR"];
  const zoneId = { 信仰生活: "TL", 深入查考: "TR", 生活入門: "BL", 讀經入門: "BR" };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const round = (v) => Math.round(v * 100) / 100;
  const right = (q) => q[1] === "R";
  const lower = (q) => q[0] === "B";
  const state = {
    x: 0.5,
    y: 0.5,
    focus: "",
    mood: "",
    term: "",
    zoom: 1,
    mode: "map",
    filter: "",
    preview: null,
    selected: null,
    hover: null,
  };
  const icons = (name) => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  function make(tag, cls, txt) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt != null) el.textContent = txt;
    return el;
  }
  function btn(cls, label) {
    const el = make("button", cls);
    el.type = "button";
    el.setAttribute("aria-label", label);
    return el;
  }
  function animate(el, frames, duration = 270, delay = 0, easing = "cubic-bezier(.22,.75,.17,1)") {
    if (!el || motion.matches || !el.animate) return null;
    return el.animate(frames, { duration, delay, easing, fill: "backwards" });
  }
  // Keep the map geometry independent of image loading. The two cached
  // scripts contain real, alpha-preserving WebP thumbnails, not original files.
  const previews = new Map(),
    originals = new Map(),
    readyOriginals = new Set(),
    fallback = new Set();
  const waves = [];
  const coverRoot = document.documentElement.dataset.covers || "covers/";
  const coverURL = (code) => coverRoot + code + ".webp";
  const dpr = () => Math.min(devicePixelRatio || 1, 3);
  function showPreview(img) {
    const code = img.dataset.cover;
    if (img.hasAttribute("src")) return;
    const preview = previews.get(code);
    if (readyOriginals.has(code) || fallback.has(code)) img.src = coverURL(code);
    else if (preview) img.src = preview.src;
  }
  function requestOriginal(img, hero = false) {
    const code = img.dataset.cover;
    const src = coverURL(code);
    if (img.getAttribute("src") === src) return;
    if (readyOriginals.has(code)) {
      img.src = src;
      return;
    }
    let pending = originals.get(code);
    if (!pending) {
      const full = new Image();
      full.decoding = "async";
      full.fetchPriority = hero ? "high" : "low";
      full.src = src;
      const done = full
        .decode()
        .then(
          () => {
            readyOriginals.add(code);
            return true;
          },
          () => false,
        )
        .finally(() => originals.delete(code));
      pending = { full, done };
      originals.set(code, pending);
    } else if (hero) pending.full.fetchPriority = "high";
    // Preserve the current pixels until the replacement is decoded. A stale
    // response never changes the next title after a swipe or a search.
    pending.done.then((ok) => {
      if (ok && img.isConnected && img.dataset.cover === code) img.src = src;
    });
  }
  function refine(img) {
    if (!img.isConnected || !img.clientWidth) return;
    const preview = previews.get(img.dataset.cover);
    if (!preview || img.clientWidth * dpr() > preview.width * 1.08) requestOriginal(img);
  }
  function watchVisible() {
    if (!("IntersectionObserver" in window)) return null;
    return new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          setTimeout(() => {
            const r = entry.target.getBoundingClientRect();
            if (r.bottom > -65 && r.top < innerHeight + 65) refine(entry.target);
            else if (entry.target.isConnected) observer.observe(entry.target);
          }, 110);
        }
      },
      { rootMargin: "60px 0px" },
    );
  }
  const shelfWatch = watchVisible(),
    resultWatch = watchVisible();
  function photo(code, alt = "") {
    const img = make("img");
    img.dataset.cover = code;
    img.alt = alt;
    [img.width, img.height] = coverSizes[code];
    img.style.aspectRatio = coverSizes[code].join("/");
    img.decoding = "async";
    img.draggable = false;
    showPreview(img);
    return img;
  }
  function covers(b, cls = "covers", watcher = null) {
    const group = make("span", cls);
    const hero = cls.includes("hero");
    for (const c of b.codes) {
      const img = photo(c, hero ? b.title + " 書封 " + c : "");
      img.style.setProperty("--ratio", coverSizes[c][0] / coverSizes[c][1]);
      group.append(img);
      if (hero) requestOriginal(img, true);
      else if (watcher) watcher.observe(img);
      else setTimeout(() => refine(img), 130);
    }
    return group;
  }
  function loadThumbnails(id, key, first) {
    const link = $(id);
    const script = make("script");
    script.fetchPriority = first ? "auto" : "low";
    script.src = link.href;
    const done = () => {
      const batch = window[key] || {};
      for (const [code, [width, encoded]] of Object.entries(batch)) {
        previews.set(code, { width, src: "data:image/webp;base64," + encoded });
      }
      delete window[key];
      for (const img of document.querySelectorAll("img[data-cover]:not([src])")) showPreview(img);
      // Very large high-density displays may need the originals of just the
      // prominent covers. Use the planned width, without forcing a layout.
      if (layout && state.mode === "map" && !state.term && !state.mood && !drag) {
        for (const v of books) {
          const spot = layout.plan[v.id],
            thumb = previews.get(v.code);
          if (spot.big && batch[v.code] && spot.w * dpr() > thumb.width * 1.1)
            requestOriginal(v.el.querySelector("img"));
        }
      }
      for (const wave of waves) {
        if (wave.first !== first) continue;
        // If the optimised asset is unavailable, the original is still valid.
        for (const img of wave.el.querySelectorAll("img:not([src])")) {
          fallback.add(img.dataset.cover);
          img.src = coverURL(img.dataset.cover);
        }
        if (!motion.matches && state.mode === "map" && !state.term && !state.preview && !drag) {
          animate(
            wave.el,
            [
              { opacity: 0.12, transform: "scale(" + (first ? 0.915 : 0.955) + ")" },
              { opacity: 1, transform: "none" },
            ],
            first ? 385 : 315,
            wave.delay,
          );
        }
      }
      script.remove();
    };
    script.onload = script.onerror = done;
    document.head.append(script);
  }
  let zoomTimer;
  function refineMap(geo) {
    clearTimeout(zoomTimer);
    if (!state.term && !state.mood && state.x === 0.5 && state.y === 0.5 && state.zoom <= 1) return;
    if (state.term && matches.length > 12) return;
    zoomTimer = setTimeout(() => {
      if (state.mode !== "map" || drag) return;
      for (const v of books) {
        if (!geo.plan[v.id].big || !selectable(v) || (state.focus && state.focus !== v.q)) continue;
        for (const img of v.el.querySelectorAll("img")) refine(img);
      }
    }, 290);
  }
  const normalize = (v) =>
    String(v ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\p{P}\p{Z}\s]/gu, "");
  const aliases = new Map([
    ["溫柔已對", "溫柔以對"],
    ["不會禱告", "禱告"],
    ["怎麼開始讀經", "讀經"],
  ]);
  const books = data.map((b, id) => {
    const q = zoneId[b.quadrant],
      code = b.codes[0];
    const search = [
      b.code,
      ...b.codes,
      b.title,
      b.label,
      b.author,
      b.question,
      b.category,
      b.series,
      ...(b.search_aliases || []),
      b.isbn,
    ].map(normalize);
    const ratio = Math.max(...b.codes.map((c, i) => coverSizes[c][0] / coverSizes[c][1] + i * 0.24));
    return { b, id, q, code, search, ratio, lead: zones[q].lead.indexOf(code), match: true };
  });
  function selectable(v) {
    return v.match && (!state.mood || zones[state.mood].picks.includes(v.code));
  }
  const byCode = new Map(books.flatMap((v) => v.b.codes.map((c) => [c, v])));
  for (const [q, z] of Object.entries(zones)) {
    z.books = books.filter((v) => v.q === q);
    z.region = document.querySelector(".region." + q.toLowerCase());
    const el = btn("corner " + q.toLowerCase(), "放大" + z.name + "，" + z.books.length + " 本");
    el.dataset.q = q;
    const title = make("strong", "", z.name);
    if (q === "BL") title.innerHTML = "<span>慕道<span>・</span></span>生活入門";
    el.append(title, make("small", "", z.books.length));
    el.insertAdjacentHTML("beforeend", icons("arrow"));
    el.addEventListener("click", () => focusZone(q));
    $("corners").append(el);
    z.button = el;
    for (const first of [true, false]) {
      const layer = make("div", "cover-wave");
      $("markers").append(layer);
      z[first ? "leads" : "rest"] = layer;
      waves.push({ el: layer, first, delay: order.indexOf(q) * 24 });
    }
  }
  for (const v of books) {
    const el = btn("pin", v.b.title);
    el.dataset.code = v.code;
    el.dataset.q = v.q;
    el.tabIndex = v.id === 0 ? 0 : -1;
    const cover = make("span");
    for (const [i, c] of v.b.codes.entries()) {
      const img = photo(c);
      if (v.b.codes.length > 1) {
        // Bound all volumes of a set inside one clickable marker.
        img.style.left = (100 * i * 0.24) / v.ratio + "%";
        img.style.zIndex = v.b.codes.length - i;
      }
      cover.append(img);
    }
    el.append(cover);
    zones[v.q][v.lead >= 0 && v.lead < 2 ? "leads" : "rest"].append(el);
    v.el = el;
  }
  for (const rail of all(".rail")) {
    for (let i = 1; i < 5; i++) {
      const tick = make("i");
      tick.style[rail.matches(".north,.south") ? "top" : "left"] = i * 20 + "%";
      rail.append(tick);
    }
  }

  /* Keep the editorial record immutable. Only the rendered cover may move away
   from its score. The reticle uses the original piecewise-linear axes. */
  function box(q, w, h, x, y) {
    const l = right(q) ? x : 0,
      t = lower(q) ? y : 0;
    return { l, t, w: right(q) ? w - x : x, h: lower(q) ? h - y : y };
  }
  function anchor(v, a) {
    return {
      x: a.l + a.w * (v.b.x / 50 - (right(v.q) ? 1 : 0)),
      y: a.t + a.h * ((100 - v.b.y) / 50 - (lower(v.q) ? 1 : 0)),
    };
  }
  function safeBounds(w, h) {
    const compact = small.matches,
      short = h < 460;
    return {
      mx: Math.min(0.38, Math.max(compact ? 0.23 : 0.185, (compact ? 112 : 205) / w)),
      my: Math.min(0.36, Math.max(short ? 0.31 : 0.19, (short ? 75 : 132) / h)),
    };
  }
  function dimensions() {
    const w = field.clientWidth,
      h = field.clientHeight;
    const { mx, my } = safeBounds(w, h);
    const x = clamp(Math.round(state.x * w), Math.ceil(mx * w), Math.floor((1 - mx) * w));
    const y = clamp(Math.round(state.y * h), Math.ceil(my * h), Math.floor((1 - my) * h));
    return { w, h, x, y };
  }

  /* Nearest legal point for an axis-aligned cover. A nearest point is on the
   requested vertical line or on the edge of an exclusion rectangle. */
  function place(tx, ty, w, h, space, obstacles) {
    const dx = w / 2,
      dy = h / 2,
      left = space.left + dx,
      right = space.right - dx,
      top = space.top + dy,
      bottom = space.bottom - dy;
    if (left > right || top > bottom) return null;
    const aimX = clamp(tx, left, right),
      aimY = clamp(ty, top, bottom);
    const xs = [aimX];
    for (const r of obstacles) {
      if (r.left - dx >= left) xs.push(r.left - dx);
      if (r.right + dx <= right) xs.push(r.right + dx);
    }
    xs.sort((a, b) => Math.abs(a - tx) - Math.abs(b - tx));
    let best = Infinity,
      pos;
    for (const x of xs) {
      const ex = (x - tx) ** 2;
      if (ex >= best) break;
      if (x < left || x > right) continue;
      let lo = aimY,
        hi = aimY;
      for (const r of obstacles) {
        if (x + dx <= r.left + 0.001 || x - dx >= r.right - 0.001) continue;
        if (hi + dy > r.top + 0.001 && hi - dy < r.bottom - 0.001) hi = r.bottom + dy;
      }
      for (let i = obstacles.length - 1; i >= 0; i--) {
        const r = obstacles[i];
        if (x + dx <= r.left + 0.001 || x - dx >= r.right - 0.001) continue;
        if (lo + dy > r.top + 0.001 && lo - dy < r.bottom - 0.001) lo = r.top - dy;
      }
      for (const y of [lo, hi]) {
        if (y < top || y > bottom) continue;
        const score = ex + (y - ty) ** 2;
        if (score < best) {
          best = score;
          pos = { x, y };
        }
      }
      if (best < 0.01) break;
    }
    return pos;
  }
  function condense(q, width) {
    const compact = small.matches;
    const size = compact
      ? clamp(innerWidth * 0.037, 13, 18)
      : innerWidth <= 960
        ? 18
        : clamp(innerWidth * 0.0155, 19, 26);
    const letters = zones[q].name.length;
    return width < (compact ? 75 + 1.035 * letters * size : 144 + 1.09 * letters * size);
  }
  function pack(q, a, plan) {
    const z = zones[q],
      compact = small.matches,
      narrow = a.w < 220,
      tiny = a.w < 155 || a.h < 155;

    const active = state.mood === q;
    const pad = Math.min(compact ? 10 : 21, a.w * 0.05, a.h * 0.061);
    const width = a.w,
      height = a.h;
    const count = z.books.length;
    const space = { left: pad, top: pad, right: width - pad, bottom: height - pad };
    const occupied = [];
    const reserve = (x, y, w, h) => {
      occupied.push({ left: x, top: y, right: x + w, bottom: y + h });
    };
    const titleW = z.button.offsetWidth + 5,
      titleH = z.button.offsetHeight + 2;
    reserve(right(q) ? width - titleW : 0, lower(q) ? height - titleH : 0, titleW, titleH);
    const poleW = compact ? 36 : 50,
      poleH = compact ? 30 : 38;
    reserve(right(q) ? 0 : width - poleW, lower(q) ? height - poleH : 0, poleW, poleH);
    const xEnd = compact ? 82 : 105;
    reserve(right(q) ? width - xEnd : 0, lower(q) ? 0 : height - 20, xEnd, 20);
    reserve(right(q) ? 0 : width - 29, lower(q) ? 0 : height - 29, 29, 29);

    const area = width * height;

    const base = Math.sqrt(area / count);
    const nLead = width < 120 || height < 132 ? 0 : area < 50000 ? 2 : area < 120000 ? 3 : 4;
    const found = state.term ? z.books.filter((v) => v.match).length : 0;
    let items = z.books.map((v) => {
      const seed = (v.id * 0.61803398875) % 1;
      const spot = anchor(v, { ...a, l: 0, t: 0 });
      const lx = (v.b.label_x - 690) / 2775 - (right(q) ? 1 : 0);
      const ly = (v.b.label_y - 965) / 2785 - (lower(q) ? 1 : 0);
      const pick = active ? z.picks.indexOf(v.code) : -1;
      const lead = v.lead >= 0 && v.lead < nLead;
      const emphasis = state.term ? v.match : active ? pick >= 0 : lead;
      let weight = 0.85 + seed * 0.3;
      if (emphasis) {
        const hero = (count > 50 ? 4 : 2.75) * ([1.14, 0.94, 0.71, 0.65][v.lead] || 1);
        weight = state.term ? clamp(Math.sqrt(count / (found || 1)) * 1.9, 1.25, 6) : active ? 2.95 : hero;
      } else if ((state.term && found) || active) weight *= 0.66;
      const ratio = clamp(v.ratio, 0.63, 1.12);
      const t = emphasis ? 0.45 : 0.65;
      const tx = mix(spot.x, lx * width, t),
        ty = mix(spot.y, ly * height, t);
      return { v, weight, ratio, tx, ty, emphasis, pick, seed };
    });
    for (const [key, span] of [
      ["tx", width],
      ["ty", height],
    ]) {
      const values = items.map((p) => p[key]),
        low = Math.min(...values),
        high = Math.max(...values);
      for (const p of items) {
        const normal = (p[key] - low) / (high - low);
        const target = span * (0.12 + 0.76 * normal);
        p[key] = mix(p[key], target, 0.58);
      }
    }
    // Reserve one two-by-two block for the four doctrine titles. They keep
    // their cover ratios and separate hit areas, including the shared score.
    if (q === "TR") {
      const members = ["C180", "C290", "C043", "C299"].map((code) =>
        items.find((it) => it.v.code === code),
      );
      if (members.every((m) => m && m.v.match === members[0].v.match)) {
        items = items.filter((it) => !members.includes(it));
        const mean = (k) => members.reduce((s, m) => s + m[k], 0) / members.length;
        items.push({
          ...members[0],
          members,
          tx: mean("tx"),
          ty: mean("ty"),
          ratio: 0.77,
          weight: mean("weight") * 2.65,
        });
      }
    }
    items.sort(
      (a, b) =>
        b.emphasis - a.emphasis ||
        (a.emphasis ? b.weight - a.weight : !!b.members - !!a.members || a.ty - b.ty || a.tx - b.tx),
    );
    const scale = Math.sqrt(
      (area * (tiny ? 0.145 : compact ? 0.196 : 0.2)) / items.reduce((s, v) => s + v.weight ** 2, 0),
    );
    for (let attempt = 0; attempt < 14; attempt++) {
      const k = scale * state.zoom * 0.93 ** attempt;
      const walls = occupied.slice().sort((a, b) => a.top - b.top);
      let unplaced = false;
      const slots = [];
      for (const item of items) {
        const { v, weight, ratio, tx, ty, emphasis, seed, members } = item;
        const aspect = members ? ratio : v.ratio;
        const maxW = members
          ? Math.min(width * 0.46, height * 0.49 * aspect, 290)
          : Math.min(width * (narrow ? 0.34 : 0.33), height * 0.41 * aspect, emphasis ? 194 : 125);
        const w = Math.min(maxW, k * weight * Math.sqrt(ratio)),
          h = w / aspect;
        const gap =
          Math.min(w * 0.69, base * (0.224 + seed * 0.105), 24) *
          0.93 ** attempt *
          clamp(1.9 - state.zoom, 0.44, 1);
        const pos = place(tx, ty, w + gap, h + gap, space, walls);
        if (!pos) {
          unplaced = true;
          break;
        }
        const { x, y } = pos;
        const obstacle = {
          left: x - (w + gap) / 2,
          right: x + (w + gap) / 2,
          top: y - (h + gap) / 2,
          bottom: y + (h + gap) / 2,
        };
        const i = walls.findIndex((r) => r.top > obstacle.top);
        if (i < 0) walls.push(obstacle);
        else walls.splice(i, 0, obstacle);
        if (members) {
          members.forEach(({ v }, index) => {
            const mw = Math.min(0.435 * w, 0.435 * h * v.ratio);
            plan[v.id] = {
              x: x + a.l + (((index % 2) - 0.5) * w) / 2,
              y: y + a.t + ((Math.floor(index / 2) - 0.5) * h) / 2,
              w: mw,
              h: mw / v.ratio,
              big: emphasis,
            };
          });
        } else if (emphasis) plan[v.id] = { x: x + a.l, y: y + a.t, w, h, big: true };
        else slots.push({ item, x, y, w, h });
      }
      if (unplaced) continue;

      // Nearby covers may compete for the same slot. Exchange assignments
      // only when both titles together get closer to their editorial targets.
      // Normalize the two axes so portrait and landscape stay comparable.
      const scaleX = 1 / (width * width),
        scaleY = 1 / (height * height);
      for (let pass = 0; pass < 5; pass++) {
        let changed = false;
        for (let i = 0; i < slots.length; i++) {
          const u = slots[i];
          for (let j = i + 1; j < slots.length; j++) {
            const v = slots[j];
            const benefit =
              (u.x - v.x) * (v.item.tx - u.item.tx) * scaleX +
              (u.y - v.y) * (v.item.ty - u.item.ty) * scaleY;
            if (benefit <= 0.0001) continue;
            const temp = u.item;
            u.item = v.item;
            v.item = temp;
            changed = true;
          }
        }
        if (!changed) break;
      }
      for (const slot of slots) {
        const { v } = slot.item;
        const w = Math.min(slot.w, slot.h * v.ratio);
        plan[v.id] = { x: slot.x + a.l, y: slot.y + a.t, w, h: w / v.ratio, big: false };
      }
      return;
    }
    // Extremely short split panes can have no space between the two end labels.
    // Keep every record in the accessible bookcase even with a soft keyboard up.
    for (const v of z.books) plan[v.id] = { ...anchor(v, a), w: 0, h: 0, big: false };
  }
  let layout = null;
  let frame = 0;
  function setAxes(geo) {
    field.style.setProperty("--x", geo.x + "px");
    field.style.setProperty("--y", geo.y + "px");
  }
  function paint(geo) {
    layout = geo;
    setAxes(geo);
    if (activePin && !drag) alignProjection(activePin);
    for (const v of books) {
      const p = geo.plan[v.id];
      v.el.style.transform =
        "translate(" +
        round(p.x - p.w / 2) +
        "px," +
        round(p.y - p.h / 2) +
        "px) scale(" +
        (p.w / v.baseW).toFixed(4) +
        ")";
    }
  }
  function update(instant = false) {
    $("scale").textContent = Math.round(state.zoom * 100) + "%";
    $("zoomIn").disabled = state.zoom >= 1.4;
    $("zoomOut").disabled = state.zoom <= 0.8;
    if (state.mode !== "map") return;
    const to = dimensions();
    if (!to.w || !to.h) return;
    to.plan = [];
    for (const q of Object.keys(zones)) {
      const z = zones[q],
        on = state.focus === q;
      z.button.setAttribute("aria-pressed", String(on));
      z.region.classList.toggle("active", on);
      z.button.classList.toggle("condensed", condense(q, right(q) ? to.w - to.x : to.x));
    }
    // Finish class changes before measuring the four label rectangles.
    for (const q of Object.keys(zones)) pack(q, box(q, to.w, to.h, to.x, to.y), to.plan);
    refineMap(to);
    const from = layout;
    const init = from === null;
    if (!books.some((v) => v.el.tabIndex === 0 && selectable(v))) {
      const first = books.find(selectable);
      for (const v of books) v.el.tabIndex = v === first ? 0 : -1;
    }
    for (const v of books) {
      const p = to.plan[v.id];
      v.el.disabled = !selectable(v);
      v.el.classList.toggle("big", p.big);
      v.el.classList.toggle("quiet", !!state.focus && state.focus !== v.q && !state.term);
      v.el.classList.toggle("dim", v.el.disabled);
      v.baseW = Math.max(1, p.w);
      v.el.style.width = v.baseW + "px";
      v.el.style.height = v.baseW / v.ratio + "px";
    }
    cancelAnimationFrame(frame);
    if (instant || motion.matches || init) {
      paint(to);
      project(state.hover || state.preview);
      return;
    }
    const start = performance.now();
    const duration = state.term ? 360 : 535;
    function step(now) {
      const phase = clamp((now - start) / duration, 0, 1);
      if (phase === 1) {
        paint(to);
        project(state.hover || state.preview);
        return;
      }
      const t = 1 - (1 - phase) ** 4;
      const nowGeo = { ...to, x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) };
      nowGeo.plan = to.plan.map((p, i) => {
        const b = from.plan[i];
        const w = mix(b.w, p.w, t);
        return { x: mix(b.x, p.x, t), y: mix(b.y, p.y, t), w, h: w / books[i].ratio };
      });
      paint(nowGeo);
      frame = requestAnimationFrame(step);
    }
    step(start);
  }

  function target(q) {
    state.focus = q;
    state.x = q ? (right(q) ? 0.24 : 0.76) : 0.5;
    state.y = q ? (lower(q) ? 0.24 : 0.76) : 0.5;
  }
  function focusZone(q) {
    endHover();
    dismissReader();
    state.mood = "";
    target(state.focus === q ? "" : q);
    syncGuide();
    update();
  }
  function fit() {
    endHover();
    dismissReader();
    closeGuide();
    closeSearch(false);
    state.mood = "";
    state.zoom = 1;
    state.filter = "";
    target("");
    syncGuide();
    update();
  }
  function zoom(direction) {
    endHover();
    state.zoom = clamp(round(state.zoom + direction * 0.2), 0.8, 1.4);
    update();
  }
  $("fit").onclick = fit;
  $("zoomIn").onclick = () => zoom(1);
  $("zoomOut").onclick = () => zoom(-1);
  field.addEventListener("dblclick", (e) => {
    if (e.target !== field) return;
    const r = field.getBoundingClientRect();
    focusZone((e.clientY - r.top < layout.y ? "T" : "B") + (e.clientX - r.left < layout.x ? "L" : "R"));
  });

  /* The divider follows the pointer directly, then the books settle into
   available gaps once at release. No idle animation loop. */
  let drag = null,
    dragFrame = 0,
    lastDrag = -Infinity;
  const origin = $("origin");
  function dragTo(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (Math.hypot(e.clientX - drag.px, e.clientY - drag.py) < 3 && !drag.moved) return;
    if (!drag.moved) project(null);
    drag.moved = true;
    const { w, h } = drag.layout,
      { mx, my } = safeBounds(w, h);
    state.x = clamp((drag.layout.x + e.clientX - drag.px) / w, mx, 1 - mx);
    state.y = clamp((drag.layout.y + e.clientY - drag.py) / h, my, 1 - my);
    if (!dragFrame)
      dragFrame = requestAnimationFrame(() => {
        dragFrame = 0;
        if (!drag) return;
        const src = drag.layout,
          dst = dimensions();
        dst.plan = [];
        for (const [q, z] of Object.entries(zones)) {
          const a = box(q, src.w, src.h, src.x, src.y),
            d = box(q, dst.w, dst.h, dst.x, dst.y);
          const sx = d.w / a.w,
            sy = d.h / a.h;
          z.button.classList.toggle("condensed", condense(q, d.w));
          z.button.setAttribute("aria-pressed", "false");
          z.region.classList.remove("active");
          for (const v of z.books) {
            const p = src.plan[v.id],
              w = p.w * Math.min(sx, sy);
            dst.plan[v.id] = { x: (p.x - a.l) * sx + d.l, y: (p.y - a.t) * sy + d.t, w, h: w / v.ratio };
          }
        }
        paint(dst);
      });
  }
  origin.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0 || !layout) return;
    e.stopPropagation();
    endHover();
    cancelAnimationFrame(frame);
    drag = { id: e.pointerId, px: e.clientX, py: e.clientY, layout, moved: false };
    origin.setPointerCapture(e.pointerId);
    field.classList.add("dragging");
  });
  origin.addEventListener("pointermove", dragTo);
  function finishDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.type === "pointerup") dragTo(e);
    const moved = drag.moved;
    drag = null;
    cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    field.classList.remove("dragging");
    if (moved) {
      lastDrag = performance.now();
      state.focus = "";
      if (state.mood) dismissReader();
      state.mood = "";
      syncGuide();
      update();
    }
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    origin.addEventListener(type, finishDrag);
  origin.onclick = (e) => {
    if (!e.detail || performance.now() - lastDrag > 280) fit();
  };
  origin.addEventListener("keydown", (e) => {
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!dirs[e.key]) return;
    e.preventDefault();
    const { mx, my } = safeBounds(layout.w, layout.h);
    const [dx, dy] = dirs[e.key];
    state.x = clamp(layout.x / layout.w + dx * 0.065, mx, 1 - mx);
    state.y = clamp(layout.y / layout.h + dy * 0.065, my, 1 - my);
    state.focus = "";
    if (state.mood) dismissReader();
    state.mood = "";
    syncGuide();
    update();
  });

  /* The point under a lifted book reports the original scores, even when
   a series has multiple titles at precisely the same coordinate. */
  let activePin = null,
    hoverCandidate = null,
    hoverTimer,
    hideTimer;
  function project(v) {
    const svg = $("projection");
    if (activePin && activePin !== v) activePin.el.classList.remove("selected");
    activePin = v;
    if (!v || !layout || drag || state.mode !== "map") {
      svg.classList.remove("show");
      return;
    }
    v.el.classList.add("selected");
    svg.style.color = getComputedStyle(zones[v.q].region).getPropertyValue("--color");
    alignProjection(v);
    svg.classList.add("show");
  }
  function alignProjection(v) {
    const { w, h, x, y, plan } = layout;
    const p = plan[v.id];
    const a = anchor(v, box(v.q, w, h, x, y));
    const ax = round(a.x),
      ay = round(a.y);
    $("rays").setAttribute("d", "M" + x + " " + ay + "H" + ax + "V" + y);
    $("stem").setAttribute("d", "M" + ax + " " + ay + "L" + p.x + " " + p.y);
    for (const [id, cx, cy] of [
      ["point", ax, ay],
      ["vx", ax, y],
      ["vy", x, ay],
    ]) {
      $(id).setAttribute("cx", cx);
      $(id).setAttribute("cy", cy);
    }
  }
  function bookInfo(v, caption = "", short = false) {
    const b = v.b,
      txt = make("span", "info");
    if (caption) txt.append(make("span", "caption", caption));
    txt.append(make("strong", "", short ? b.label : b.title));
    if (b.author) txt.append(make("span", "author", b.author));
    return txt;
  }
  function endHover() {
    clearTimeout(hoverTimer);
    clearTimeout(hideTimer);
    hoverCandidate = null;
    field.classList.remove("near");
    state.hover = null;
    $("peek").hidden = true;
    project(state.preview);
  }
  function showPeek(v) {
    if (drag || state.selected || state.mode !== "map" || !selectable(v) || !$("guideList").hidden) return;
    const peek = $("peek"),
      b = v.b;
    if (state.hover === v && !peek.hidden) return;
    state.hover = v;
    project(v);
    const info = bookInfo(v, zones[v.q].name, true);
    const measures = make("span", "values");
    measures.append(make("span", "", "經文 " + b.x), make("span", "", "背景 " + b.y));
    info.append(measures);
    const wasHidden = peek.hidden;
    peek.replaceChildren(covers(b), info);
    peek.className = "panel " + v.q.toLowerCase();
    peek.hidden = false;
    const fieldRect = field.getBoundingClientRect(),
      r = v.el.getBoundingClientRect();
    const w = peek.offsetWidth,
      h = peek.offsetHeight;
    const lx = r.left,
      rx = r.right,
      cy = r.top + r.height / 2;
    const offset = r.width * 0.08 + 17;
    const prefersRight =
      rx + offset + w < fieldRect.right && (lx - w - offset < fieldRect.left || !right(v.q));
    const px = clamp(prefersRight ? rx + offset : lx - offset - w, fieldRect.left, fieldRect.right - w);
    let py = clamp(cy - h / 2, fieldRect.top + 5, fieldRect.bottom - h - 5);
    const ox = fieldRect.left + layout.x,
      oy = fieldRect.top + layout.y;
    if (px < ox + 27 && px + w > ox - 27 && py < oy + 27 && py + h > oy - 27) {
      const alt = cy < oy ? oy - h - 31 : oy + 31;
      if (alt >= fieldRect.top && alt + h <= fieldRect.bottom) py = alt;
    }
    peek.style.left = px + "px";
    peek.style.top = py + "px";
    if (wasHidden)
      animate(
        peek,
        [
          { opacity: 0, transform: "translateY(6px) scale(.975)" },
          { opacity: 1, transform: "none" },
        ],
        190,
      );
    else
      animate(
        peek.firstChild,
        [
          { opacity: 0.4, transform: "translateX(5px)" },
          { opacity: 1, transform: "none" },
        ],
        155,
      );
  }
  function delayPeek(v) {
    clearTimeout(hideTimer);
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => showPeek(v), state.hover ? 42 : 100);
  }
  function spatial(v, key) {
    const p = layout.plan[v.id];
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    if (!d) return null;
    let score = Infinity,
      best;
    for (const other of books) {
      if (other === v || !selectable(other)) continue;
      const pos = layout.plan[other.id];
      const dx = pos.x - p.x,
        dy = pos.y - p.y;
      const fwd = dx * d[0] + dy * d[1];
      if (fwd <= 0.1) continue;
      const cost = Math.hypot(dx, dy) + Math.abs(dx * d[1] - dy * d[0]) * 1.65;
      if (cost < score) {
        score = cost;
        best = other;
      }
    }
    return best;
  }
  let stopTap = -Infinity;
  function selectFromField(v, isTouch) {
    if (!v || !selectable(v) || performance.now() - stopTap < 270) return;
    if (isTouch && state.preview !== v) showReader(v);
    else openBook(v, v.el);
  }
  // Extend the small mouse targets into the surrounding whitespace. A
  // direct hit always wins, even when two books share the same score.
  function leaveBook() {
    hoverCandidate = null;
    field.classList.remove("near");
    clearTimeout(hoverTimer);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(endHover, 75);
  }
  field.addEventListener("pointermove", (e) => {
    if (
      e.pointerType !== "mouse" ||
      e.buttons ||
      small.matches ||
      drag ||
      state.preview ||
      state.selected ||
      !$("guideList").hidden
    )
      return;
    const button = e.target.closest("button");
    const v = button ? byCode.get(button.dataset.code) : nearestTouch(e, 8);
    field.classList.toggle("near", !!v && !button);
    if (v === hoverCandidate) return;
    if (!v) {
      if (hoverCandidate || state.hover) leaveBook();
      return;
    }
    hoverCandidate = v;
    delayPeek(v);
  });
  field.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") leaveBook();
  });
  field.addEventListener("click", (e) => {
    if (e.target !== field || e.pointerType === "touch" || small.matches || drag || state.preview) return;
    const v = nearestTouch(e, 8);
    if (v) selectFromField(v, false);
  });
  for (const v of books) {
    v.el.addEventListener("focus", () => {
      if (v.el.matches(":focus-visible") && !small.matches && !coarse.matches) showPeek(v);
    });
    v.el.addEventListener("blur", endHover);
    v.el.addEventListener("keydown", (e) => {
      const n = spatial(v, e.key);
      if (!n) return;
      e.preventDefault();
      v.el.tabIndex = -1;
      n.el.tabIndex = 0;
      n.el.focus({ preventScroll: true });
      if (small.matches || coarse.matches) showReader(n);
    });
    v.el.onclick = (e) =>
      selectFromField(v, !!e.detail && (e.pointerType === "touch" || small.matches || coarse.matches));
  }

  /* A single, thumb-reachable reading strip is shared by touch and the
   guided routes. Swiping always has an equivalent button. */
  let sequence = [],
    sequenceIndex = 0;
  function dismissReader() {
    if (state.mood) {
      state.mood = "";
      syncGuide();
    }
    state.preview = null;
    $("reader").hidden = true;
    $("reader").classList.remove("route");
    field.classList.remove("reading");
    project(state.hover);
  }
  function orderedFrom(v) {
    const pool = zones[v.q].books.filter((x) => x.match && x !== v);
    const order = [v];
    while (pool.length) {
      const last = order[order.length - 1];
      pool.sort((a, b) => distance(last, a) - distance(last, b) || a.id - b.id);
      order.push(pool.shift());
    }
    return order;
  }
  function showReader(v, step = 0) {
    if (!v) return;
    endHover();
    if (!step) {
      if (state.mood && !zones[state.mood].picks.includes(v.code)) {
        state.mood = "";
        syncGuide();
        update();
      }
      sequence = state.mood ? zones[state.mood].picks.map((c) => byCode.get(c)) : orderedFrom(v);
      sequenceIndex = sequence.indexOf(v);
    }
    const reader = $("reader"),
      body = $("read");
    const closed = reader.hidden;
    state.preview = v;
    reader.hidden = false;
    reader.classList.toggle("route", !!state.mood);
    reader.dataset.q = v.q;
    field.classList.add("reading");
    const caption = state.mood
      ? zones[v.q].mood + "　" + (sequenceIndex + 1) + " / " + sequence.length
      : zones[v.q].name;
    const content = bookInfo(v, caption, true);
    body.replaceChildren(covers(v.b), content);
    body.className = v.q.toLowerCase();
    body.removeAttribute("aria-label");
    $("prev").disabled = $("next").disabled = sequence.length < 2;
    project(v);
    if (closed)
      animate(
        reader,
        [
          { opacity: 0, transform: "translateY(18px)" },
          { opacity: 1, transform: "none" },
        ],
        275,
      );
    animate(
      body.firstChild,
      [
        { opacity: 0, transform: "translateX(" + step * 28 + "px) rotate(" + step * 4 + "deg)" },
        { opacity: 1, transform: "none" },
      ],
      275,
    );
    animate(
      content,
      [
        { opacity: 0, transform: "translateX(" + step * 20 + "px)" },
        { opacity: 1, transform: "none" },
      ],
      260,
      30,
    );
  }
  function stepReader(dir) {
    if (!sequence.length) return;
    sequenceIndex = (sequenceIndex + dir + sequence.length) % sequence.length;
    showReader(sequence[sequenceIndex], dir);
  }
  $("prev").onclick = () => stepReader(-1);
  $("next").onclick = () => stepReader(1);
  $("closeReader").onclick = () => {
    dismissReader();
    update();
  };
  $("read").onclick = () => {
    if (state.preview && performance.now() - stopTap > 300) openBook(state.preview, $("read"));
  };
  function swipe(el, onSwipe) {
    let first = null;
    el.addEventListener(
      "touchstart",
      (e) => {
        first = e.touches.length === 1 ? e.touches[0] : null;
      },
      { passive: true },
    );
    el.addEventListener(
      "touchend",
      (e) => {
        if (!first || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - first.clientX,
          dy = e.changedTouches[0].clientY - first.clientY;
        first = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          stopTap = performance.now();
          onSwipe(dx < 0 ? 1 : -1);
        }
      },
      { passive: true },
    );
    el.addEventListener("touchcancel", () => (first = null), { passive: true });
  }
  swipe($("read"), stepReader);

  let touch = null;
  function nearestTouch(e, radius) {
    const r = field.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    const q = (y < layout.y ? "T" : "B") + (x < layout.x ? "L" : "R");
    let best = null,
      bestScore = radius;
    for (const v of zones[q].books) {
      if (!selectable(v)) continue;
      const p = layout.plan[v.id];
      const dx = Math.abs(x - p.x),
        dy = Math.abs(y - p.y);
      const score =
        Math.hypot(Math.max(0, dx - p.w / 2), Math.max(0, dy - p.h / 2)) + 0.04 * Math.hypot(dx, dy);
      if (score < bestScore) {
        best = v;
        bestScore = score;
      }
    }
    return best;
  }
  field.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || !e.isPrimary || drag || e.target.closest(".corner,#origin")) return;
    touch = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, v: null };
  });
  field.addEventListener("pointermove", (e) => {
    if (!touch || touch.id !== e.pointerId || drag) return;
    if (!touch.moved && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 8) return;
    touch.moved = true;
    const v = nearestTouch(e, 44);
    if (!v || v === touch.v) return;
    touch.v = v;
    field.classList.add("scrubbing");
    const peek = $("peek");
    peek.hidden = false;
    peek.className = "panel loupe " + v.q.toLowerCase();
    peek.replaceChildren(covers(v.b), bookInfo(v, "", true));
    const w = peek.offsetWidth,
      h = peek.offsetHeight;
    peek.style.left = clamp(e.clientX - w / 2, 8, window.innerWidth - w - 8) + "px";
    peek.style.top = (e.clientY - h - 66 > 0 ? e.clientY - h - 58 : e.clientY + 46) + "px";
    project(v);
  });
  field.addEventListener("pointerup", (e) => {
    if (!touch || touch.id !== e.pointerId) return;
    const { v, moved } = touch;
    touch = null;
    field.classList.remove("scrubbing");
    $("peek").hidden = true;
    if (moved) {
      if (v) showReader(v);
      stopTap = performance.now();
    } else if (!e.target.closest("button")) {
      const near = nearestTouch(e, 18);
      if (near) showReader(near);
      else if (state.preview) {
        dismissReader();
        update();
      }
    }
  });
  field.addEventListener("pointercancel", () => {
    touch = null;
    field.classList.remove("scrubbing");
    endHover();
  });

  function closeGuide() {
    $("guideList").hidden = true;
    $("guide").setAttribute("aria-expanded", "false");
  }
  function syncGuide() {
    $("guide").classList.toggle("on", !!state.mood);
    for (const el of all("[data-mood]"))
      el.setAttribute("aria-pressed", String(el.dataset.mood === state.mood));
  }
  for (const q of order) {
    const z = zones[q],
      v = byCode.get(z.picks[0]);
    const item = btn("choice " + q.toLowerCase(), z.mood);
    item.dataset.mood = q;
    item.append(covers(v.b), make("span", "", z.mood));
    item.insertAdjacentHTML("beforeend", icons("arrow"));
    item.onclick = (e) => {
      const same = state.mood === q;
      closeGuide();
      closeSearch(false);
      dismissReader();
      if (state.mode !== "map") setMode("map");
      if (same) {
        fit();
        return;
      }
      state.mood = q;
      target(q);
      syncGuide();
      showReader(v);
      update();
      if (e.detail === 0) $("read").focus({ preventScroll: true });
    };
    $("guideList").append(item);
  }
  $("guide").onclick = () => {
    const el = $("guideList");
    if (!el.hidden) {
      closeGuide();
      return;
    }
    closeSearch(false);
    endHover();
    el.hidden = false;
    el.querySelectorAll("img").forEach(refine);
    $("guide").setAttribute("aria-expanded", "true");
    animate(
      el,
      [
        { opacity: 0, transform: "translateY(-8px)" },
        { opacity: 1, transform: "none" },
      ],
      210,
    );
    Array.from(el.children).forEach((n, i) =>
      animate(
        n,
        [
          { opacity: 0, transform: "translateX(8px)" },
          { opacity: 1, transform: "none" },
        ],
        250,
        i * 35,
      ),
    );
    update();
  };

  /* Search the original names, aliases, author, series, question, identifier
   and every volume code. An exact book code wins over incidental text. */
  const search = $("search");
  let resultIndex = -1,
    matches = books;
  function terms(value) {
    const q = value.normalize("NFKC").trim(),
      whole = normalize(q);
    if (aliases.has(whole)) return [aliases.get(whole)];
    return q
      .split(/\s+/)
      .map(normalize)
      .filter(Boolean)
      .map((t) => aliases.get(t) || t);
  }
  function markResults(index) {
    const items = $("results").children;
    if (!items.length) return;
    if (resultIndex >= 0 && items[resultIndex]) items[resultIndex].classList.remove("current");
    resultIndex = (index + items.length) % items.length;
    items[resultIndex].classList.add("current");
    items[resultIndex].scrollIntoView({ block: "nearest" });
    search.setAttribute("aria-activedescendant", items[resultIndex].id);
  }
  function showResults() {
    $("resultPane").hidden = !state.term;
    resultIndex = -1;
    search.removeAttribute("aria-activedescendant");
    const out = $("results");
    resultWatch?.disconnect();
    out.replaceChildren();
    if (!state.term) return;
    $("resultCount").textContent = matches.length
      ? matches.length + " 本符合搜尋"
      : "找不到這本書，換個關鍵字試試。";
    for (const v of matches) {
      const item = btn(
        "choice result " + v.q.toLowerCase(),
        [v.b.title, v.b.author, v.b.code].filter(Boolean).join(" "),
      );
      item.id = "hit-" + v.id;
      item.dataset.code = v.code;
      item.append(covers(v.b, "covers", resultWatch), bookInfo(v));
      item.insertAdjacentHTML("beforeend", icons("next"));
      item.onclick = () => {
        search.blur();
        openBook(v, item);
        $("resultPane").hidden = true;
      };
      out.append(item);
    }
    out.scrollTop = 0;
    animate(
      out,
      [
        { opacity: 0.45, transform: "translateY(-3px)" },
        { opacity: 1, transform: "none" },
      ],
      175,
    );
  }
  function filterBooks(value) {
    const keys = terms(value);
    state.term = keys.length ? value.trim() : "";
    for (const v of books) v.match = keys.every((t) => v.search.some((s) => s.includes(t)));
    const rank = (v) =>
      v.b.codes.some((c) => normalize(c) === normalize(value))
        ? 0
        : v.search.some((s) => s === normalize(value))
          ? 1
          : keys.every((t) => normalize(v.b.title).includes(t))
            ? 2
            : 3;
    matches = books.filter((v) => v.match);
    if (state.term) matches.sort((a, b) => rank(a) - rank(b) || a.id - b.id);
    for (const v of books) v.el.tabIndex = -1;
    if (matches.length) matches[0].el.tabIndex = 0;
    $("total").textContent = (state.term ? matches.length + " / " : "") + books.length + " 本";
    $("clearSearch").hidden = !value;
  }
  function runSearch() {
    dismissReader();
    endHover();
    filterBooks(search.value);
    const qs = new Set(matches.map((v) => v.q));
    target(state.term && qs.size === 1 ? matches[0].q : "");
    if (state.mode === "shelf") {
      state.filter = "";
      renderShelf();
    }
    showResults();
    update();
  }
  function openSearch() {
    closeGuide();
    endHover();
    if (state.preview) {
      dismissReader();
      update();
    }
    const box = $("searchBox");
    box.hidden = false;
    $("openSearch").setAttribute("aria-expanded", "true");
    $("openSearch").hidden = true;
    document.body.classList.add("searching");
    animate(
      box,
      [
        { opacity: 0, transform: "translateX(8px)" },
        { opacity: 1, transform: "none" },
      ],
      200,
    );
    search.focus({ preventScroll: true });
    showResults();
  }
  function closeSearch(refresh = true, restore = false) {
    if ($("searchBox").hidden) return;
    const had = !!state.term;
    search.value = "";
    filterBooks("");
    search.blur();
    document.body.classList.remove("searching");
    $("searchBox").hidden = $("resultPane").hidden = true;
    $("openSearch").hidden = false;
    $("openSearch").setAttribute("aria-expanded", "false");
    if (restore) $("openSearch").focus({ preventScroll: true });
    if (had) target("");
    if (refresh) {
      if (state.mode === "shelf") renderShelf();
      update();
    }
  }
  $("openSearch").onclick = openSearch;
  search.addEventListener("input", (e) => {
    if (!e.isComposing) runSearch();
  });
  search.addEventListener("compositionend", () =>
    requestAnimationFrame(() => {
      if (!$("searchBox").hidden) runSearch();
    }),
  );
  search.addEventListener("focus", () => {
    if (state.term) showResults();
  });
  search.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeSearch(true, true);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!state.term) return;
      e.preventDefault();
      if ($("resultPane").hidden) showResults();
      markResults(
        resultIndex < 0
          ? e.key === "ArrowUp"
            ? matches.length - 1
            : 0
          : resultIndex + (e.key === "ArrowDown" ? 1 : -1),
      );
    }
    if (e.key === "Enter" && state.term) {
      e.preventDefault();
      if (matches.length === 1 || resultIndex >= 0)
        $("results").children[Math.max(0, resultIndex)]?.click();
      else {
        search.blur();
        $("resultPane").hidden = true;
      }
    }
  });
  $("clearSearch").onclick = () => {
    search.value = "";
    runSearch();
    search.focus();
  };
  $("cancelSearch").onclick = () => closeSearch(true, true);
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.target.closest("#guideTools")) closeGuide();
      if (!e.target.closest("#searchTools,dialog")) {
        $("resultPane").hidden = true;
        if (!state.term) closeSearch(false);
      }
    },
    true,
  );

  /* The existing full shelf remains available, including combined editions. */
  const ages = [
    ["4–7 歲", "親子共讀，學著開口禱告", ["C286","C243"]],
    ["8–12 歲", "從故事想一想對錯與救恩", ["C011","C253"]],
    ["13–18 歲", "面對成績、人際和情緒起伏", ["C221","C187","C297"]],
    ["19–29 歲", "初入職場，適應生活的轉變", ["C298","C217","C269"]],
    ["30–39 歲", "夫妻磨合，兼顧工作與育兒", ["C266","C264","C182"]],
    ["40–49 歲", "孩子長大了，怎麼談心、怎麼放手？", ["C203","C153","C288"]],
    ["50 歲以上", "回看人生轉折，陪伴親友，傳承信仰", ["C293","C002","C296"]]
  ];
  let age = null;
  const ageControls = [];
  for (const host of [$("guideList"), $("library")]) {
    const row = make("label","ageRow");
    const select = make("select","ageSelect");
    select.add(new Option("不限年齡",""));
    ages.forEach(([range],i)=>select.add(new Option(range,String(i))));
    ageControls.push(select);
    row.append(make("span","","建議閱讀年齡"),select);
    if(host === $("library")) {
      row.append(make("span","ageHint"));
      $("shelf").before(row);
    } else host.append(row);
    select.onchange = () => {
      age = ages[select.value] || null;
      if(host === $("guideList")) {
        fit();
        setMode("shelf");
        ageControls[1].focus({preventScroll:true});
      } else {
        state.filter = "";
        renderShelf();
      }
    };
  }
  const shelfCards = [];
  for (const q of ["", ...order]) {
    const name = q ? zones[q].name : "全部";
    const filter = btn("filter " + q.toLowerCase(), name);
    filter.dataset.filter = q;
    filter.textContent = name;
    filter.onclick = () => {
      state.filter = state.filter === q ? "" : q;
      renderShelf();
    };
    $("shelfFilters").append(filter);
  }
  function renderShelf(resetScroll = true) {
    if (!shelfCards.length) {
      for (const v of books) {
        const card = btn("book", v.b.title);
        card.dataset.code = v.code;
        card.append(covers(v.b, "covers", shelfWatch), make("span", "name", v.b.label));
        card.onclick = () => openBook(v, card);
        $("shelf").append(card);
        shelfCards.push(card);
      }
    }
    for (const f of all(".filter"))
      f.setAttribute("aria-pressed", String(f.dataset.filter === state.filter));
    for (const control of ageControls) control.value = age ? String(ages.indexOf(age)) : "";
    $("shelf").classList.toggle("agePicks", !!age);
    document.querySelector(".ageHint").textContent = age ? age[1] : "";
    let count = 0;
    for (const v of books) {
      const card = shelfCards[v.id];
      card.hidden = (age && !age[2].includes(v.code)) || !v.match || (!!state.filter && v.q !== state.filter);
      if (!card.hidden && age && !card.querySelector(".ageQuestion")) {
        card.append(make("span", "ageQuestion", v.b.question));
      }
      if (!card.hidden) {
        if (count < 18)
          animate(
            card,
            [
              { opacity: 0.1, transform: "translateY(13px)" },
              { opacity: 1, transform: "none" },
            ],
            300,
            (count % 8) * 19,
          );
        count++;
      }
    }
    if (resetScroll) $("library").scrollTop = 0;
    $("shelfCount").textContent = count + " 本";
    $("empty").hidden = count > 0;
    $("empty").textContent =
      age ? "這組條件沒有符合的書，請換個分區或選「不限年齡」。" : state.filter && matches.length
        ? "這一區沒有符合的書，選「全部」可查看其他結果。"
        : "找不到這本書，換個關鍵字試試。";
  }
  function setMode(mode) {
    endHover();
    closeGuide();
    dismissReader();
    $("resultPane").hidden = true;
    const shelf = mode === "shelf";
    state.mode = mode;
    $("library").hidden = !shelf;
    $("atlas").hidden = shelf;
    const title = shelf ? "地圖" : "書架";
    $("mode").setAttribute("aria-label", title);
    $("mode").innerHTML = icons(shelf ? "map" : "stack") + "<span>" + title + "</span>";
    if (shelf) {
      state.filter = state.term ? "" : state.focus;
      renderShelf();
    } else {
      age = null;
      for (const control of ageControls) control.value = "";
      if (!state.term) target(state.filter);
      syncGuide();
      update(true);
      animate(
        field,
        [
          { opacity: 0.1, transform: "scale(.988)" },
          { opacity: 1, transform: "none" },
        ],
        305,
      );
    }
  }
  $("mode").onclick = () => setMode(state.mode === "map" ? "shelf" : "map");

  const detail = $("detail"),
    scroll = $("bookScroll");
  let trail = [],
    returnTo = null,
    flight = null,
    closing = false;
  const distance = (u, v) => Math.hypot(u.b.x - v.b.x, u.b.y - v.b.y);
  function neighbors(v) {
    const cost = (u) =>
      distance(v, u) + (u.q === v.q ? 0 : 3) - (v.b.series && u.b.series === v.b.series ? 5 : 0);
    return books
      .filter((u) => u !== v)
      .sort((a, b) => cost(a) - cost(b) || a.id - b.id)
      .slice(0, 3);
  }
  function projectedFlight(source, target, offsetX = 0, offsetY = 0) {
    if (flight) {
      flight.remove();
      flight = null;
    }
    if (!source || !target || motion.matches || source.width < 1 || source.height < 1) return;
    const dest = target.getBoundingClientRect();
    if (!dest.width || dest.top < 0) return;
    const img = target.cloneNode();
    img.alt = "";
    img.className = "flight";
    requestOriginal(img, true);
    const box = detail.getBoundingClientRect();
    Object.assign(img.style, {
      left: dest.left - box.left + "px",
      top: dest.top - box.top + "px",
      width: dest.width + "px",
      height: dest.height + "px",
    });
    detail.append(img);
    flight = img;
    const dx = source.left + source.width / 2 - dest.left - dest.width / 2 - offsetX;
    const dy = source.top + source.height / 2 - dest.top - dest.height / 2 - offsetY;
    const scale = Math.min(source.width / dest.width, source.height / dest.height);
    const duration = clamp(Math.hypot(dx, dy) * 0.09 + 317, 335, 427);
    const angle = dx > 0 ? 1.4 : -1.4;
    const anim = animate(
      img,
      [
        { transform: "translate(" + dx + "px," + dy + "px) scale(" + scale + ")", opacity: 0.78 },
        {
          transform:
            "translate(" +
            dx * 0.4 +
            "px," +
            (dy * 0.39 - 15) +
            "px) scale(" +
            mix(scale, 1, 0.62) +
            ") rotate(" +
            angle +
            "deg)",
          opacity: 1,
          offset: 0.56,
        },
        { transform: "none", opacity: 1 },
      ],
      duration,
      0,
      "cubic-bezier(.28,.07,.18,1)",
    );
    animate(target, [{ opacity: 0 }, { opacity: 0, offset: 0.94 }, { opacity: 1 }], duration, 0, "linear");
    if (anim)
      anim.onfinish = () => {
        img.remove();
        if (flight === img) flight = null;
      };
    else img.remove();
  }
  const purchaseTemplate = $("product").cloneNode(true);
  const volumeNames = {C268:"青心吐義 1", C278:"青心吐義 2", C223:"迦密甘霖 2", C235:"迦密甘霖 3", C236:"迦密甘霖 4"};
  function renderPurchase(book) {
    const group = $("buy");
    const links = book.codes.map((code, index) => {
      const link = purchaseTemplate.cloneNode(true);
      if (index) link.removeAttribute("id");
      link.dataset.sku = code;
      link.href = book.product_url || "https://www.pbooks.com.tw/products/" + code.toLowerCase();
      if (code === "C102" || code === "C200") {
        const subject = "詢購 " + code + "《" + book.title + "》";
        link.href = "mailto:philemon@tjc.org.tw?subject=" + encodeURIComponent(subject);
        link.firstChild.textContent = "向書房詢購（電子郵件）";
        link.setAttribute("aria-label", subject + "（開啟電子郵件）");
        return link;
      }
      if (code === "C021") {
        link.firstChild.textContent = "查看商品與庫存";
        link.setAttribute("aria-label", "查看《" + book.title + "》商品與庫存（另開分頁）");
        return link;
      }
      const volume = volumeNames[code];
      if (volume) link.firstChild.textContent = "購買第 " + volume.split(" ")[1] + " 冊";
      link.setAttribute("aria-label", "前往購買《" + (volume || book.title) + "》（另開分頁）");
      return link;
    });
    group.replaceChildren(...links);
    group.hidden = false;
  }

  function drawBook(v, source = null, reverse = false, deferCover = false) {
    const b = v.b;
    state.selected = v;
    detail.className = v.q.toLowerCase();
    $("bookMeta").textContent = zones[v.q].name + "　/　" + b.code;
    $("backBook").hidden = !trail.length;
    const main = $("bookMain");
    const hero = covers(b, "covers hero");
    const title = make("h2", "", b.title);
    title.id = "detailTitle";
    const split = b.title.indexOf("：");
    if (split > 0) {
      title.replaceChildren(
        b.title.slice(0, split + 1),
        make("span", "subtitle", b.title.slice(split + 1)),
      );
    }
    const author = make("p", "byline", [b.author, b.series].filter(Boolean).join("　·　"));
    const intro = make("p", "question", b.question);
    const scores = make("div", "scores");
    const reveal = source || deferCover ? 210 : 70;
    for (const [name, value] of [
      ["經文解說比重", b.x],
      ["信仰背景門檻", b.y],
    ]) {
      const score = make("div", "score");
      const line = make("span", "track");
      const fill = make("span");
      fill.style.width = value + "%";
      line.append(fill);
      score.append(make("span", "", name), make("b", "", value), line);
      scores.append(score);
      animate(fill, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], 350, reveal + 20);
    }
    const description = make("div", "description");
    description.append(title, author, intro, scores);
    main.replaceChildren(hero, description);
    const nearby = $("nearby");
    nearby.replaceChildren();
    for (const [i, n] of neighbors(v).entries()) {
      const item = btn("neighbor", n.b.title);
      item.dataset.code = n.code;
      item.append(covers(n.b), make("span", "", n.b.label));
      item.onclick = () => {
        const from = item.querySelector("img").getBoundingClientRect();
        trail.push(state.selected);
        drawBook(n, from);
        $("backBook").focus({ preventScroll: true });
      };
      nearby.append(item);
      animate(
        item,
        [
          { opacity: 0.2, transform: "translateY(9px)" },
          { opacity: 1, transform: "none" },
        ],
        270,
        115 + i * 38,
      );
    }
    renderPurchase(b);
    scroll.scrollTop = 0;
    if (source) projectedFlight(source, hero.querySelector("img"));
    else if (!deferCover)
      animate(
        hero,
        [
          { opacity: 0.28, transform: "translateY(13px) scale(.94)" },
          { opacity: 1, transform: "none" },
        ],
        345,
        40,
      );
    // Let the cover clear the description before fading in the new copy.
    animate(
      description,
      [
        { opacity: 0, transform: "translateX(" + (reverse ? -9 : 9) + "px)" },
        { opacity: 1, transform: "none" },
      ],
      225,
      reveal,
    );
  }
  function openBook(v, el) {
    if (detail.open || closing) return;
    const source =
      !motion.matches && v.b.codes.length === 1 ? el?.querySelector("img")?.getBoundingClientRect() : null;
    endHover();
    closeGuide();
    returnTo = el;
    trail = [];
    drawBook(v, null, false, !!source);
    detail.showModal();
    const dx = bottomSheet.matches ? 0 : 64,
      dy = bottomSheet.matches ? 52 : 0;
    if (source) projectedFlight(source, detail.querySelector(".hero img"), dx, dy);
    const transform = "translate(" + dx + "px," + dy + "px)";
    animate(
      detail,
      [
        { opacity: 0.35, transform },
        { opacity: 1, transform: "none" },
      ],
      310,
    );
    try {
      history.pushState({ atlasBook: v.code }, "");
    } catch {}
  }
  function closeBook(back = false) {
    if (!detail.open || closing) return;
    closing = true;
    if (flight) {
      flight.remove();
      flight = null;
    }
    const finish = () => {
      detail.close();
      detail.classList.remove("out");
      closing = false;
      state.selected = null;
      if (returnTo?.closest("#results") && state.term) {
        $("resultPane").hidden = false;
      }
      if (returnTo?.isConnected && returnTo.offsetWidth) returnTo.focus({ preventScroll: true });
      else if (!$("searchBox").hidden) search.focus({ preventScroll: true });
      returnTo = null;
      project(state.preview);
    };
    detail.classList.add("out");
    const transform = bottomSheet.matches ? "translateY(44px)" : "translateX(55px)";
    const start = detail.style.transform || "none";
    const end = start === "none" ? transform : start + " " + transform;
    const a = animate(
      detail,
      [
        { opacity: 1, transform: start },
        { opacity: 0, transform: end },
      ],
      180,
    );
    if (a) a.onfinish = a.oncancel = finish;
    else finish();
    if (!back && history.state?.atlasBook) history.back();
  }
  $("backBook").onclick = () => {
    if (!trail.length) return;
    const prev = trail.pop();
    const node = $("nearby").querySelector('[data-code="' + prev.code + '"] img');
    drawBook(prev, node?.getBoundingClientRect(), true);
    if (!trail.length) $("close").focus({ preventScroll: true });
  };
  $("close").onclick = () => closeBook();
  detail.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeBook();
  });
  window.addEventListener("popstate", () => {
    if (detail.open) closeBook(true);
  });
  let downOnHandle = null;
  const handle = $("handle");
  handle.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0 || e.target.closest("button") || closing) return;
    const axis = bottomSheet.matches ? "Y" : "X";
    downOnHandle = { axis, start: e["client" + axis], id: e.pointerId };
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener("pointermove", (e) => {
    if (downOnHandle?.id !== e.pointerId || motion.matches) return;
    const { axis, start } = downOnHandle;
    detail.style.transform = "translate" + axis + "(" + Math.max(0, e["client" + axis] - start) + "px)";
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    handle.addEventListener(event, (e) => {
      if (downOnHandle?.id !== e.pointerId) return;
      const { axis, start } = downOnHandle;
      const offset = e["client" + axis] - start;
      downOnHandle = null;
      if (offset > 60 && event === "pointerup") closeBook();
      else if (offset > 0)
        animate(
          detail,
          [{ transform: "translate" + axis + "(" + offset + "px)" }, { transform: "none" }],
          240,
        );
      detail.style.transform = "";
    });
  for (const dlg of [detail, $("help")])
    dlg.addEventListener("click", (e) => {
      if (e.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        if (dlg === detail) closeBook();
        else dlg.close();
      }
    });
  $("about").onclick = () => {
    $("gestures").textContent =
      small.matches || coarse.matches
        ? "手指在書封間滑動就能預覽，放開後可左右滑動下方書卡，點一下看詳情。也能從書架逐本瀏覽。"
        : "移到封面上可預覽，按一下開啟詳情。鍵盤可用方向鍵移動選書，按 / 找書，按 Esc 回到全圖。";
    $("help").showModal();
  };
  $("closeHelp").onclick = () => $("help").close();
  document.addEventListener("keydown", (e) => {
    if (detail.open || $("help").open || e.metaKey || e.ctrlKey || e.altKey || e.target === search) return;
    if (e.key === "Escape") {
      if (!$("guideList").hidden) {
        closeGuide();
        $("guide").focus();
      } else if (!$("searchBox").hidden) closeSearch(true, true);
      else if (state.preview) {
        dismissReader();
        update();
      } else if (state.mode === "shelf") setMode("map");
      else fit();
    }
    if (e.key === "/") {
      e.preventDefault();
      openSearch();
    }
    if (state.mode === "map") {
      if (e.key === "+" || e.key === "=") zoom(1);
      if (e.key === "-") zoom(-1);
      if (e.key === "0") fit();
      if (state.preview && e.target.closest("#reader") && ["ArrowRight", "ArrowLeft"].includes(e.key))
        stepReader(e.key === "ArrowRight" ? 1 : -1);
    }
  });
  new ResizeObserver(() => {
    if (state.mode !== "map" || drag) return;
    if (layout && field.clientWidth === layout.w && field.clientHeight === layout.h) return;
    endHover();
    const widthChanged = !layout || field.clientWidth !== layout.w;
    update(widthChanged);
  }).observe(field);
  motion.addEventListener?.("change", () => {
    if (!motion.matches) return;
    for (const animation of document.getAnimations()) {
      if (animation.playState === "running") animation.finish();
    }
    if (!drag) update(true);
  });
  syncGuide();
  update();
  loadThumbnails("coverLead", "atlasThumbsLead", true);
  loadThumbnails("coverShelf", "atlasThumbsShelf", false);
})();
