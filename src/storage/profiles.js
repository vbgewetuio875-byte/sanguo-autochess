import { STORAGE_KEY, LEGACY_STORAGE_KEY } from "./save.js";
import { TRAINING_KEY } from "./training.js";

const keys = [1, 2, 3].map(n => "sanguo.profile.v1." + n);

export function profiles(store) {
  // 已删除的第一格保留 null 标记，避免重新导入旧进度。
  if (store.getItem(keys[0]) === null) {
    const values = {};
    for (const key of [TRAINING_KEY, STORAGE_KEY, LEGACY_STORAGE_KEY]) {
      const raw = store.getItem(key);
      if (raw !== null) values[key] = raw;
    }
    if (Object.keys(values).length) {
      store.setItem(keys[0], JSON.stringify({ id: "legacy", name: "林川", values }));
    }
  }

  function read(index) {
    if (!Number.isInteger(index) || !keys[index]) throw new Error("无效存档位");
    const slot = JSON.parse(store.getItem(keys[index]));
    if (slot !== null && (!slot.id || typeof slot.name !== "string" || !slot.values)) {
      throw new Error("存档数据损坏");
    }
    return slot;
  }

  function current(index, id) {
    const slot = read(index);
    if (!slot || slot.id !== id) throw new Error("存档已变更，请重新选择");
    return slot;
  }

  function validate(input) {
    const name = input.trim();
    if (!name || [...name].length > 12) throw new Error("请输入 1 至 12 个字符的主角姓名");
    return name;
  }

  return {
    list: () => keys.map((_, i) => {
      try { return read(i); }
      catch (error) {
        if (error instanceof DOMException) throw error;
        return { damaged: true, name: "存档损坏" };
      }
    }),
    create(index, input) {
      const name = validate(input);
      if (read(index)) throw new Error("该位置已有存档，请先删除旧档");
      const id = crypto.getRandomValues(new Uint32Array(4)).join("-");
      store.setItem(keys[index], JSON.stringify({ id, name, values: { [TRAINING_KEY]: JSON.stringify({ owned: [], gear: {}, guide: "first" }) } }));
      return { id, name };
    },
    remove(index, id) {
      current(index, id);
      if (id === "legacy") {
        for (const key of [TRAINING_KEY, STORAGE_KEY, LEGACY_STORAGE_KEY]) store.removeItem(key);
      }
      store.setItem(keys[index], "null");
    },
    open(index, id) {
      current(index, id);
      function update(key, value) {
        const slot = current(index, id);
        if (value === null) delete slot.values[key];
        else slot.values[key] = value;
        store.setItem(keys[index], JSON.stringify(slot));
      }
      return {
        editProfile(input, avatar) {
          const slot = current(index, id);
          slot.name = validate(input);
          slot.avatar = avatar;
          store.setItem(keys[index], JSON.stringify(slot));
          return slot.name;
        },
        getItem: key => current(index, id).values[key] ?? null,
        setItem: update,
        removeItem: key => update(key, null)
      };
    }
  };
}
