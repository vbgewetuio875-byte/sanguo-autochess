import { AFFECTION_HERO_IDS } from "../core/affection.js";
import { HEROES, HERO_MAP } from "../core/heroes.js";
import { EUNUCH_ATTENDANT, HAN_GUARD, MAGE, PALACE_GUARD, PATROL, STRONGMAN, resolveTwoStarUnit } from "../core/prologue.js";

export const PORTRAIT_HERO_IDS = Object.freeze(HEROES.map(h => h.id));
export const PORTRAIT_MAP = Object.freeze(
  Object.assign(
    Object.create(null),
    Object.fromEntries(PORTRAIT_HERO_IDS.map((id) => [id, `assets/portraits/${id}.png`]))
  )
);

export const FACTION_THEMES = Object.freeze({
  群: Object.freeze({
    key: "qun", label: "群", primary: "#785092", metal: "#ebcffd", metalDark: "#553966",
    glow: "rgba(180, 120, 220, .5)", bgTop: "#321c42", bgBottom: "#160c20"
  }),
  蜀: Object.freeze({
    key: "shu",
    label: "蜀",
    primary: "#228B62",
    metal: "#EAC66B",
    metalDark: "#8B6914",
    glow: "rgba(34, 139, 98, 0.45)",
    bgTop: "#0e2920",
    bgBottom: "#091713"
  }),
  魏: Object.freeze({
    key: "wei",
    label: "魏",
    primary: "#285698",
    metal: "#D9D4BF",
    metalDark: "#5A677D",
    glow: "rgba(40, 86, 152, 0.5)",
    bgTop: "#11213d",
    bgBottom: "#0a1222"
  }),
  吴: Object.freeze({
    key: "wu",
    label: "吴",
    primary: "#B83B32",
    metal: "#F0B658",
    metalDark: "#8C3219",
    glow: "rgba(184, 59, 50, 0.48)",
    bgTop: "#331214",
    bgBottom: "#1a0a0c"
  })
});

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function getFactionTheme(faction) {
  if (typeof faction === "string" && Object.prototype.hasOwnProperty.call(FACTION_THEMES, faction)) {
    return FACTION_THEMES[faction];
  }
  return FACTION_THEMES["蜀"];
}

const isStrongman = id => id === STRONGMAN.id || id === "yellow_strong_b";
const isMage = id => id === MAGE.id || id === "yellow_mage_b";
const isHanGuard = id => id === HAN_GUARD.id || id === "han_guard_b";
const isPalaceGuard = id => id === PALACE_GUARD.id || id === "palace_guard_b";
const isAttendant = id => id === EUNUCH_ATTENDANT.id || id === "eunuch_attendant_b";
const baseHeroId = id => (typeof id === "string" && id.endsWith("_b") && Object.prototype.hasOwnProperty.call(PORTRAIT_MAP, id.slice(0, -2))) ? id.slice(0, -2) : id;
const activePortraitTiers = Object.create(null);

export function setAffectionPortraitTiers(tierMap) {
  for (const key of Object.keys(activePortraitTiers)) delete activePortraitTiers[key];
  if (!tierMap || typeof tierMap !== "object") return;
  for (const id of AFFECTION_HERO_IDS) {
    const tier = tierMap[id];
    if (Number.isInteger(tier) && tier >= 1 && tier <= 4) activePortraitTiers[id] = tier;
  }
}

function resolvedAffectionTier(heroId, resolved, explicitTier) {
  const mirrored = typeof heroId === "string" && heroId.endsWith("_b");
  if (explicitTier === 0 || (explicitTier == null && mirrored)) return 0;
  if (explicitTier == null) return activePortraitTiers[resolved] || 0;
  if (Number.isInteger(explicitTier) && explicitTier >= 1 && explicitTier <= 4 && AFFECTION_HERO_IDS.includes(resolved)) {
    return explicitTier;
  }
  return 0;
}

export function getPortraitUrl(heroId, basePath = "./", explicitTier = null) {
  if (typeof heroId !== "string" || !heroId) return null;
  const prefix = typeof basePath === "string" ? basePath : "./";
  if (isStrongman(heroId)) return prefix + "assets/story/strong.png";
  if (isMage(heroId)) return prefix + "assets/story/mage.png";
  if (heroId === "yellow_a" || heroId === "yellow_b") return prefix + "assets/story/yellow.png";
  if (isHanGuard(heroId)) return prefix + "assets/story/hanguard.png";
  if (isPalaceGuard(heroId)) return prefix + "assets/story/palaceguard.png";
  if (isAttendant(heroId)) return prefix + "assets/story/attendant.png";
  const resolved = baseHeroId(heroId);
  if (!Object.prototype.hasOwnProperty.call(PORTRAIT_MAP, resolved)) return null;
  const tier = resolvedAffectionTier(heroId, resolved, explicitTier);
  if (tier >= 1) return `${prefix}assets/portraits/${resolved}_affection_${tier}.png`;
  return `${prefix}${PORTRAIT_MAP[resolved]}`;
}

const preloadCache = new Map();

export function preloadPortraits(heroIds = PORTRAIT_HERO_IDS, options = {}) {
  const { basePath = "./", ImageCtor = globalThis.Image } = options;
  if (typeof ImageCtor !== "function") {
    return { scheduled: 0, urls: [] };
  }
  const urls = [];
  for (const id of heroIds) {
    const url = getPortraitUrl(id, basePath);
    if (!url) continue;
    urls.push(url);
    if (preloadCache.has(url)) continue;
    try {
      const img = new ImageCtor();
      img.decoding = "async";
      img.src = url;
      preloadCache.set(url, img);
    } catch {
      // 安全降级，绝不阻塞游戏启动
    }
  }
  return { scheduled: urls.length, urls };
}

/**
 * 渲染带安全降级槽的立绘 HTML：正常显示透明 Q 版 PNG，加载失败或未知 ID 自动切换文字纹章。
 */
export function renderPortraitMarkup({
  heroId,
  name = "",
  emblem = "将",
  color = "#334155",
  className = "",
  mirror = false,
  basePath = "./",
  slotToken = "",
  explicitTier = null
}) {
  const resolvedId = baseHeroId(heroId);
  const stars = (HERO_MAP[resolvedId] || resolveTwoStarUnit(heroId))?.stars;
  const url = getPortraitUrl(heroId, basePath, explicitTier);
  const mirrorCls = mirror ? "is-mirrored" : "";
  const safeName = escapeHtml(name || heroId || "武将");
  const safeEmblem = escapeHtml(emblem || safeName.slice(0, 1) || "将");
  const safeColor = escapeHtml(color || "#334155");
  const safeToken = escapeHtml(slotToken);

  if (!url) {
    return `
      <span data-quality="${stars || 0}" class="portrait-box ${className} is-fallback" data-portrait-hero="${escapeHtml(heroId || "")}" data-portrait-token="${safeToken}" data-fallback-emblem="${safeEmblem}" data-fallback-color="${safeColor}">
        <span class="portrait-fallback-emblem" style="background:${safeColor}" aria-label="${safeName}">${safeEmblem}</span>
      </span>
    `;
  }

  // [P2-01] 正常显示时不向画框 DOM 注入任何隐藏文字节点；仅在加载失败时按需动态创建降级文字纹章
  return `
    <span data-quality="${stars || 0}" class="portrait-box ${className}" data-portrait-hero="${escapeHtml(heroId)}" data-portrait-token="${safeToken}" data-fallback-emblem="${safeEmblem}" data-fallback-color="${safeColor}">
      <img
        class="hero-portrait-img ${mirrorCls}"
        src="${escapeHtml(url)}"
        alt="${safeName}"
        decoding="async"
        draggable="false"
        data-portrait-img="1"
        data-portrait-hero="${escapeHtml(heroId)}"
        data-portrait-token="${safeToken}"
      />
    </span>
  `;
}

/**
 * 统一绑定单次安全的图片错误/加载降级处理（防递归 onerror、防后备替换后的异步串位、按需创建降级纹章）。
 */
export function bindPortraitFallbacks(rootEl) {
  if (!rootEl || typeof rootEl.addEventListener !== "function") return () => {};

  const onError = (event) => {
    const img = event?.target;
    if (!img || !img.dataset || img.dataset.portraitImg !== "1") return;
    if (img.dataset.fallbackApplied === "1") return;
    const box = typeof img.closest === "function" ? img.closest(".portrait-box") : null;
    if (!box) return;
    if (
      box.dataset.portraitHero !== img.dataset.portraitHero ||
      box.dataset.portraitToken !== img.dataset.portraitToken
    ) {
      return;
    }
    img.dataset.fallbackApplied = "1";
    img.removeAttribute("src");
    if (!box.querySelector(".portrait-fallback-emblem") && typeof globalThis.document?.createElement === "function") {
      const span = globalThis.document.createElement("span");
      span.className = "portrait-fallback-emblem";
      span.style.background = box.dataset.fallbackColor || "#334155";
      span.textContent = box.dataset.fallbackEmblem || "将";
      box.appendChild(span);
    }
    box.classList.add("is-fallback");
  };

  const onLoad = (event) => {
    const img = event?.target;
    if (!img || !img.dataset || img.dataset.portraitImg !== "1") return;
    const box = typeof img.closest === "function" ? img.closest(".portrait-box") : null;
    if (!box) return;
    if (
      box.dataset.portraitHero !== img.dataset.portraitHero ||
      box.dataset.portraitToken !== img.dataset.portraitToken
    ) {
      return;
    }
    box.classList.add("is-loaded");
    box.classList.remove("is-fallback");
  };

  rootEl.addEventListener("error", onError, true);
  rootEl.addEventListener("load", onLoad, true);
  return () => {
    rootEl.removeEventListener("error", onError, true);
    rootEl.removeEventListener("load", onLoad, true);
  };
}

// 品质决定金属与星数，阵营只决定角标和底色。
const palettes = {
  2: ["#803e24", "#f5b57d", "#ad5c32", "#ffd1a0", "#9c482c"],
  3: ["#68829f", "#ffffff", "#99b3cf", "#effaff", "#809ab9"],
  4: ["#c1700c", "#fff7ab", "#ffb41e", "#fff8b5", "#df8b09"],
  5: ["#ff77ae", "#ffdb74", "#70ffd0", "#55daff", "#ad8aff", "#ff8ece"]
};
let svgGradSeq = 0;

export function renderQualityFrameSvg(stars) {
  const colors = palettes[stars];
  const rim = "rim-" + ++svgGradSeq;
  const glint = "glint-" + svgGradSeq;
  const width = 18 * stars + 10;
  return `<svg class="ornate-frame-svg quality-${stars}" data-stars="${stars}" viewBox="0 0 160 160" preserveAspectRatio="none" role="img" aria-label="${stars}星">
    <defs>
      <linearGradient id="${rim}" x2="100%" y2="70%">
        ${colors.map((c,i) => `<stop offset="${100*i/(colors.length-1)}%" stop-color="${c}"/>`).join("")}
      </linearGradient>
      <linearGradient id="${glint}" x2="0%" y2="100%">
        <stop stop-color="#fffbd4"/><stop offset="1" stop-color="${colors[1]}"/>
      </linearGradient>
    </defs>
    <rect x="5" y="5" width="150" height="150" rx="12" fill="none" stroke="#110e1d" stroke-width="9"/>
    <rect x="5" y="5" width="150" height="150" rx="12" fill="none" stroke="url(#${rim})" stroke-width="6"/>
    <rect x="10" y="10" width="140" height="140" rx="8" fill="none" stroke="url(#${rim})" stroke-width="1.4"/>
    ${[0,90,180,270].map(a=>`<path transform="rotate(${a} 80 80)" d="M2 35V13L13 2H35L26 10H16L10 16V26Z" fill="url(#${rim})" stroke="#332339" stroke-width="1"/>`).join("")}
    <rect x="${80-width/2}" y="137" width="${width}" height="22" rx="9" fill="#151323" stroke="url(#${rim})" stroke-width="2"/>
    ${Array.from({length:stars},(_,i)=>`<path transform="translate(${80+(i-(stars-1)/2)*18} 148)" fill="url(#${glint})" d="M0 -8L2.4 -2.5L8 -2L3.6 1.8L5 7L0 4L-5 7L-3.6 1.8L-8 -2L-2.4 -2.5Z"/>`).join("")}
  </svg>`;
}
