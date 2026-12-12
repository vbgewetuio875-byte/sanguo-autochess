// 最小化环境自检模块（验证原生 ES Modules、视口自适应、点击/键盘交互与本地存档）

function renderViewportStatus(el) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const orientation = w >= h ? "横屏" : "竖屏";
  el.textContent = `${w} × ${h}（${orientation}）`;
  el.classList.add("ok");
}

function testLocalStorage(el) {
  const probeKey = `sanguo_autochess_smoke_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const payload = JSON.stringify({ ok: true, ts: Date.now() });
  try {
    window.localStorage.setItem(probeKey, payload);
    const readBack = window.localStorage.getItem(probeKey);
    if (readBack === payload) {
      el.textContent = "可用（读写一致）";
      el.classList.add("ok");
      return;
    }
  } catch {
    // 忽略隐私模式、配额限制或受限协议引发的存储异常
  } finally {
    try {
      window.localStorage.removeItem(probeKey);
    } catch {
      // 忽略清理异常
    }
  }
  el.textContent = "受限（请检查浏览器存储权限或以 127.0.0.1 打开）";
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
    btn.addEventListener("click", () => {
      count += 1;
      btn.textContent = `点击 / 触控交互测试（${count} 次）`;
    });
  }
}

bootstrap();
