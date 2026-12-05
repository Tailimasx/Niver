// Gera cópias otimizadas em public/img. Os originais em images/ não são alterados.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

// recorte quadrado [x, y, lado] em pixels do original
const CROPS = {
  0: [40, 40, 600], 1: [108, 30, 520], 2: [125, 185, 480], 3: [110, 40, 480], 4: [0, 200, 736],
  5: [230, 255, 500], 6: [190, 130, 520], 7: [70, 20, 420], 8: [55, 55, 250], 9: [90, 70, 570],
  10: [130, 20, 480], 11: [70, 40, 640], 12: [60, 40, 450],
};

mkdirSync('public/img', { recursive: true });

for (const [id, [left, top, side]] of Object.entries(CROPS)) {
  const name = id === '0' ? 'meu-perfil' : `perfil${id}`;
  await sharp(`images/${name}.jpg`)
    .rotate()
    .extract({ left, top, width: side, height: side })
    .resize(384, 384)
    .webp({ quality: 85 })
    .toFile(`public/img/avatar-${id}.webp`);
}

for (const name of ['fundo-principal', 'imagem-convite']) {
  await sharp(`images/${name}.jpg`).rotate().webp({ quality: 88 }).toFile(`public/img/${name}.webp`);
}
