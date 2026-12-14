// 12 武将 Q 版透明立绘映射、预加载、异常降级与蜀/魏/吴华丽国别 SVG 边框组件

export const PORTRAIT_HERO_IDS = Object.freeze([
  "guanyu",
  "zhangfei",
  "zhaoyun",
  "zhugeliang",
  "guojia",
  "zhouyu",
  "xiahoudun",
  "dianwei",
  "huanggai",
  "caocao",
  "liubei",
  "sunquan"
]);

export const PORTRAIT_MAP = Object.freeze(
  Object.assign(
    Object.create(null),
    Object.fromEntries(PORTRAIT_HERO_IDS.map((id) => [id, `assets/portraits/${id}.png`]))
  )
);

export const FACTION_THEMES = Object.freeze({
  黄: Object.freeze({
    key: "yellow", label: "黄", primary: "#bf851d", metal: "#ffdc83",
    metalDark: "#895a14", glow: "rgba(247, 182, 40, .5)", bgTop: "#49310a", bgBottom: "#221809"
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

export function getPortraitUrl(heroId, basePath = "./") {
  if (typeof heroId !== "string" || !heroId) return null;
  if (heroId === "yellow_a" || heroId === "yellow_b") return basePath + "assets/story/yellow.png";
  if (!Object.prototype.hasOwnProperty.call(PORTRAIT_MAP, heroId)) return null;
  const prefix = typeof basePath === "string" ? basePath : "./";
  return `${prefix}${PORTRAIT_MAP[heroId]}`;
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
  slotToken = ""
}) {
  const url = getPortraitUrl(heroId, basePath);
  const mirrorCls = mirror ? "is-mirrored" : "";
  const safeName = escapeHtml(name || heroId || "武将");
  const safeEmblem = escapeHtml(emblem || safeName.slice(0, 1) || "将");
  const safeColor = escapeHtml(color || "#334155");
  const safeToken = escapeHtml(slotToken);

  if (!url) {
    return `
      <span class="portrait-box ${className} is-fallback" data-portrait-hero="${escapeHtml(heroId || "")}" data-portrait-token="${safeToken}" data-fallback-emblem="${safeEmblem}" data-fallback-color="${safeColor}">
        <span class="portrait-fallback-emblem" style="background:${safeColor}" aria-label="${safeName}">${safeEmblem}</span>
      </span>
    `;
  }

  // [P2-01] 正常显示时不向画框 DOM 注入任何隐藏文字节点；仅在加载失败时按需动态创建降级文字纹章
  return `
    <span class="portrait-box ${className}" data-portrait-hero="${escapeHtml(heroId)}" data-portrait-token="${safeToken}" data-fallback-emblem="${safeEmblem}" data-fallback-color="${safeColor}">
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

/**
 * 渲染蜀/魏/吴三款原创华丽国别内联 SVG 雕花边框叠加层（零外部图片依赖）：
 * - 蜀：翡翠玉金龙角纹 + 祥云雕花
 * - 魏：深靛银金玄铁盾纹 + 重甲铆钉回纹
 * - 吴：朱砂赤金凤羽饰件 + 江涛火焰卷纹
 */
let svgGradSeq = 0;

export function renderFactionFrameSvg(faction) {
  svgGradSeq += 1;
  const uid = svgGradSeq;
  const theme = getFactionTheme(faction);
  if (theme.key === "shu") {
    const g1 = `shuGoldGrad-${uid}`;
    const g2 = `shuJadeGrad-${uid}`;
    return `
      <svg class="ornate-frame-svg frame-shu" viewBox="0 0 160 160" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="${g1}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFF2B2"/>
            <stop offset="45%" stop-color="#EAC66B"/>
            <stop offset="100%" stop-color="#9A7218"/>
          </linearGradient>
          <linearGradient id="${g2}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#34D399"/>
            <stop offset="100%" stop-color="#14533B"/>
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="154" height="154" rx="12" fill="none" stroke="#081410" stroke-width="5"/>
        <rect x="4" y="4" width="152" height="152" rx="11" fill="none" stroke="url(#${g1})" stroke-width="3.2"/>
        <rect x="9" y="9" width="142" height="142" rx="8" fill="none" stroke="url(#${g2})" stroke-width="2"/>
        <path d="M58 4 C66 1, 74 7, 80 3 C86 7, 94 1, 102 4" fill="none" stroke="#FFF2B2" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M58 156 C66 159, 74 153, 80 157 C86 153, 94 159, 102 156" fill="none" stroke="#EAC66B" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M4 28 L4 10 Q4 4 10 4 L28 4 L22 10 L10 10 L10 22 Z" fill="url(#${g1})" stroke="#4A3408" stroke-width="0.9"/>
        <path d="M132 4 L150 4 Q156 4 156 10 L156 28 L150 22 L150 10 L138 10 Z" fill="url(#${g1})" stroke="#4A3408" stroke-width="0.9"/>
        <path d="M4 132 L4 150 Q4 156 10 156 L28 156 L22 150 L10 150 L10 138 Z" fill="url(#${g1})" stroke="#4A3408" stroke-width="0.9"/>
        <path d="M156 132 L156 150 Q156 156 150 156 L132 156 L138 150 L150 150 L150 138 Z" fill="url(#${g1})" stroke="#4A3408" stroke-width="0.9"/>
        <circle cx="148" cy="12" r="3" fill="#34D399" stroke="#FFF2B2" stroke-width="1"/>
        <circle cx="12" cy="148" r="3" fill="#34D399" stroke="#FFF2B2" stroke-width="1"/>
        <circle cx="148" cy="148" r="3" fill="#34D399" stroke="#FFF2B2" stroke-width="1"/>
      </svg>
    `;
  }
  if (theme.key === "wei") {
    const g1 = `weiSilverGrad-${uid}`;
    const g2 = `weiBlueGrad-${uid}`;
    return `
      <svg class="ornate-frame-svg frame-wei" viewBox="0 0 160 160" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="${g1}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#F8FAFC"/>
            <stop offset="50%" stop-color="#C9C5B4"/>
            <stop offset="100%" stop-color="#526078"/>
          </linearGradient>
          <linearGradient id="${g2}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#60A5FA"/>
            <stop offset="100%" stop-color="#1E3A8A"/>
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="154" height="154" rx="10" fill="none" stroke="#070D1A" stroke-width="5"/>
        <rect x="4" y="4" width="152" height="152" rx="9" fill="none" stroke="url(#${g1})" stroke-width="3.4"/>
        <rect x="9" y="9" width="142" height="142" rx="6" fill="none" stroke="url(#${g2})" stroke-width="2"/>
        <path d="M56 4 L62 8 L98 8 L104 4" fill="none" stroke="#E2E8F0" stroke-width="2"/>
        <path d="M56 156 L62 152 L98 152 L104 156" fill="none" stroke="#C9C5B4" stroke-width="2"/>
        <polygon points="3,26 3,3 26,3 26,10 10,10 10,26" fill="url(#${g1})" stroke="#1E293B" stroke-width="1"/>
        <polygon points="134,3 157,3 157,26 150,26 150,10 134,10" fill="url(#${g1})" stroke="#1E293B" stroke-width="1"/>
        <polygon points="3,134 10,134 10,150 26,150 26,157 3,157" fill="url(#${g1})" stroke="#1E293B" stroke-width="1"/>
        <polygon points="150,134 157,134 157,157 134,157 134,150 150,150" fill="url(#${g1})" stroke="#1E293B" stroke-width="1"/>
        <rect x="145" y="9" width="5" height="5" transform="rotate(45 147.5 11.5)" fill="#93C5FD" stroke="#F8FAFC" stroke-width="0.9"/>
        <rect x="9" y="145" width="5" height="5" transform="rotate(45 11.5 147.5)" fill="#93C5FD" stroke="#F8FAFC" stroke-width="0.9"/>
        <rect x="145" y="145" width="5" height="5" transform="rotate(45 147.5 147.5)" fill="#93C5FD" stroke="#F8FAFC" stroke-width="0.9"/>
      </svg>
    `;
  }
  const g1 = `wuGoldGrad-${uid}`;
  const g2 = `wuFlameGrad-${uid}`;
  return `
    <svg class="ornate-frame-svg frame-wu" viewBox="0 0 160 160" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="${g1}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFE8A3"/>
          <stop offset="50%" stop-color="#F0B658"/>
          <stop offset="100%" stop-color="#9A3412"/>
        </linearGradient>
        <linearGradient id="${g2}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#F87171"/>
          <stop offset="100%" stop-color="#991B1B"/>
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="154" height="154" rx="12" fill="none" stroke="#1A0708" stroke-width="5"/>
      <rect x="4" y="4" width="152" height="152" rx="11" fill="none" stroke="url(#${g1})" stroke-width="3.2"/>
      <rect x="9" y="9" width="142" height="142" rx="8" fill="none" stroke="url(#${g2})" stroke-width="2"/>
      <path d="M54 5 Q67 0 80 5 Q93 0 106 5" fill="none" stroke="#FFE8A3" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M54 155 Q67 160 80 155 Q93 160 106 155" fill="none" stroke="#F0B658" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M4 30 C4 12, 8 4, 30 4 L20 11 C12 11, 11 13, 11 20 Z" fill="url(#${g1})" stroke="#5C1909" stroke-width="0.9"/>
      <path d="M130 4 C152 4, 156 12, 156 30 L149 20 C149 13, 148 11, 140 11 Z" fill="url(#${g1})" stroke="#5C1909" stroke-width="0.9"/>
      <path d="M4 130 C4 148, 8 156, 30 156 L20 149 C12 149, 11 147, 11 140 Z" fill="url(#${g1})" stroke="#5C1909" stroke-width="0.9"/>
      <path d="M156 130 C156 148, 152 156, 130 156 L140 149 C148 149, 149 147, 149 140 Z" fill="url(#${g1})" stroke="#5C1909" stroke-width="0.9"/>
      <circle cx="148" cy="12" r="3" fill="#EF4444" stroke="#FFE8A3" stroke-width="1"/>
      <circle cx="12" cy="148" r="3" fill="#EF4444" stroke="#FFE8A3" stroke-width="1"/>
      <circle cx="148" cy="148" r="3" fill="#EF4444" stroke="#FFE8A3" stroke-width="1"/>
    </svg>
  `;
}
