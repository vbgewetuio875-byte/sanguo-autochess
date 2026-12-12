// 最小化环境自检模块（验证原生 ES Modules、视口自适应、Pointer 交互与本地存档）

const STORAGE_KEY = "sanguo_autochess_env_smoke_v1";

function renderViewportStatus(el) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const orientation = w >= h ? "横屏" : "竖屏";
  el.textContent = `${w} × ${h}（${orientation}）`;
  el.classList.add("ok");
}

function testLocalStorage(el) {
  try {
    const payload = JSON.stringify({ ok: true, ts: Date.now() });
    window.localStorage.setItem(STORAGE_KEY, payload);
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
    window.localStorage.removeItem(STORAGE_KEY);
    if (parsed.ok) {
      el.textContent = "可用（读写正常）";
      el.classList.add("ok");
      return;
    }
  } catch {
    // 忽略受限模式下的存储异常并回退提示
  }
  el.textContent = "受限（建议在 127.0.0.1 下预览）";
}

function bootstrap() {
  const esmEl = document.getElementById("esm-status");
  const viewportEl = document.getElementById("viewport-status");
  const storageEl = document.getElementById("storage-status");
  const btn = document.getElementById("ping-btn");

  if (esmEl) {
    esmEl.textContent = "正常（ES Modules 已运行）";
    esmEl.classList.add("ok");
  }
  if (viewportEl) {
    renderViewportStatus(viewportEl);
    window.addEventListener("resize", () => renderViewportStatus(viewportEl));
  }
  if (storageEl) {
    testLocalStorage(storageEl);
  }
  if (btn) {
    let count = 0;
    btn.addEventListener("pointerup", () => {
      count += 1;
      btn.textContent = `点击 / 触控交互测试（${count} 次）`;
    });
  }
}

bootstrap();
