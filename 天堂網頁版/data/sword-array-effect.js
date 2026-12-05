// 寂滅劍訣：飛劍升空、法陣展開、落劍與元素衝擊。
(() => {
  const size = 336, columns = 8, frameCount = 64;
  const atlas = '../skill-effects/annihilation-sword-array-v1.webp';
  NPC_EFFECT_DATA[20232] = {
    attribute: 0,
    parts: [],
    directions: {
      'd0/idle': Array.from({length: frameCount}, (_, i) => [
        atlas, -178, -265, size, size, 1000 / 18,
        (i % columns) * size, Math.floor(i / columns) * size
      ])
    }
  };
})();
