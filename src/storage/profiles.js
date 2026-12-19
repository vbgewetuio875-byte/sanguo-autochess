import { normalizeTraining } from "../core/training.js";
import { loadFormation, STORAGE_KEY, LEGACY_STORAGE_KEY } from "./save.js";
import { TRAINING_KEY } from "./training.js";

export const MAX_BACKUP_BYTES = 1024 * 1024;
const format = "sanguo-autochess";
const invalid = "存档文件损坏或内容不完整，请重新导出。";
const object = value => value && typeof value === "object" && !Array.isArray(value);

// 检测传输中发生的内容变化，不用于防作弊。
function checksum(payload) {
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode(JSON.stringify(payload))) {
    hash = Math.imul(hash ^ byte, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8,"0");
}

function parse(text) {
  try { return JSON.parse(text); }
  catch { throw new Error(invalid); }
}

// 在内存中迁移 v1 编队，避免预览改写来源存档。
function formationOf(values) {
  if (values[STORAGE_KEY] == null && values[LEGACY_STORAGE_KEY] == null) return null;
  const copy = {...values};
  const storage = { getItem:key=>copy[key] ?? null, setItem:(key,value)=>{copy[key]=value;} };
  if (!loadFormation({storage}).restored) throw new Error("编队数据损坏或版本不兼容。");
  return parse(copy[STORAGE_KEY]);
}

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

  function inspect(text) {
    if (typeof text !== "string" || new TextEncoder().encode(text).length > MAX_BACKUP_BYTES)
      throw new Error("请选择不超过 1 MB 的存档文件。");
    const file = parse(text);
    if (file?.format !== format) throw new Error("请选择本游戏导出的 JSON 存档。");
    if (file.version !== 1) throw new Error("存档版本不兼容，请更新游戏后重试。");
    const p = file.payload;
    if (!object(p) || typeof p.name !== "string" || typeof p.avatar !== "string" ||
        !object(p.training) || !Array.isArray(p.training.owned) || !object(p.training.gear) ||
        !(p.formation === null || object(p.formation)) || !Number.isFinite(new Date(p.exportedAt).getTime()))
      throw new Error(invalid);
    if (checksum(p) !== file.checksum) throw new Error(invalid);
    const training = normalizeTraining(p.training);
    if (training.owned.length !== p.training.owned.length ||
        Object.keys(training.gear).length !== Object.keys(p.training.gear).length ||
        (p.avatar && !training.owned.includes(p.avatar))) throw new Error(invalid);
    const values = {[TRAINING_KEY]:JSON.stringify(training)};
    if (p.formation) {
      values[STORAGE_KEY] = JSON.stringify(p.formation);
      formationOf(values);
    }
    return {name:validate(p.name), avatar:p.avatar, exportedAt:p.exportedAt, training, values};
  }

  return {
    exportFile(index,id) {
      const slot = current(index,id);
      const raw = slot.values[TRAINING_KEY];
      const source = raw == null ? null : parse(raw);
      if (raw != null && !object(source)) throw new Error(invalid);
      const training = normalizeTraining(source);
      const payload = {name:slot.name, avatar:slot.avatar || "", exportedAt:new Date().toISOString(),
        training, formation:formationOf(slot.values)};
      const text = JSON.stringify({format,version:1,payload,checksum:checksum(payload)});
      inspect(text);
      return text;
    },
    inspect,
    importFile(index,text) {
      const {name,avatar,values} = inspect(text);
      if (read(index)) throw new Error("该存档位已被使用，请选择其他空位。");
      const id = crypto.getRandomValues(new Uint32Array(4)).join("-");
      store.setItem(keys[index],JSON.stringify({id,name,avatar,values}));
      return {id,name};
    },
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
      store.setItem(keys[index], JSON.stringify({ id, name, values: { [TRAINING_KEY]: JSON.stringify({ owned: [], gear: {}, guide: "first", homeHero: "luzhi" }) } }));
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
