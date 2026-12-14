// 独立视口让对话框、媒体查询、Canvas 和触控坐标使用同一方向。
const key = "sanguo.layout";
const resumeKey = "sanguo.resumeOnce";

export function layout() {
  const value = localStorage.getItem(key);
  return ["landscape", "portrait"].includes(value) ? value : "auto";
}

function gameFrame() {
  return window.frameElement?.id === "game-viewport" ? window.frameElement : null;
}

export function setLayout(value, profileId) {
  const frame = gameFrame();
  if (frame) {
    localStorage.setItem(key, value);
    frame.dataset.layout = value;
  } else if (value !== layout()) {
    // 第一次固定方向时进入独立视口，仅本次重载恢复当前档。
    sessionStorage.setItem(resumeKey, profileId);
    localStorage.setItem(key, value);
    location.reload();
  }
}

export function startViewport(select) {
  let direction;
  try { direction = layout(); }
  catch { select(null); return; }
  if (!gameFrame() && direction !== "auto") {
    const frame = document.createElement("iframe");
    frame.id = "game-viewport";
    frame.title = "三国主副将";
    frame.dataset.layout = direction;
    const url = new URL(location.href);
    url.searchParams.set("viewport", "1");
    frame.src = url.href;
    document.body.replaceChildren(frame);
    return;
  }
  let resume;
  try {
    resume = sessionStorage.getItem(resumeKey);
    sessionStorage.removeItem(resumeKey);
  } catch { /* 仍可手动选档 */ }
  select(resume);
}
