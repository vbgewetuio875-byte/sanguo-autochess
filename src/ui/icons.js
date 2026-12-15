const icons = new URL("../../assets/icons/", import.meta.url);

// 同款的所有副本共用模板图标。
export function icon(entry) {
  const id = entry.template || entry.id;
  return `<img class="game-icon" src="${icons}${id}.webp" alt="" draggable="false">`;
}
