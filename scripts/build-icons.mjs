// アプリアイコン: 地の上に 3 段の台とみかん色のねこ。  node scripts/build-icons.mjs
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('sharp');

const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
<rect width="100" height="100" fill="#f6f5ef"/>
<rect x="22" y="72" width="56" height="14" rx="5" fill="#f0a8c0"/>
<rect x="27" y="58" width="48" height="14" rx="5" fill="#a9c8f0"/>
<rect x="30" y="44" width="40" height="14" rx="5" fill="#b9e0a8"/>
<g transform="translate(50 44)">
<path d="M13 -3 C26 -3 26 -22 19 -22" fill="none" stroke="#dc8c3e" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="0" cy="-10" rx="14" ry="10" fill="#f4a95c"/>
<ellipse cx="-5" cy="-3" rx="3.5" ry="3" fill="#f4a95c"/><ellipse cx="5" cy="-3" rx="3.5" ry="3" fill="#f4a95c"/>
<path d="M-13 -24 L-11 -37 L-3 -32 Z M13 -24 L11 -37 L3 -32 Z" fill="#dc8c3e"/>
<ellipse cx="0" cy="-23" rx="14" ry="11" fill="#f4a95c"/>
<path d="M-8 -26 q2 -3 4 0 M4 -26 q2 -3 4 0" fill="none" stroke="#3b2f33" stroke-width="1.8" stroke-linecap="round"/>
<path d="M-1.5 -21 h3 l-1.5 2 z" fill="#e88b9a"/>
</g></svg>`;
for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png'], [64, 'favicon.png']]) {
  await sharp(Buffer.from(svg(size))).png({ compressionLevel: 9 }).toFile(`public/${name}`);
}
console.log('icons done');
