// Genera le icone PWA (PNG) da un SVG. Eseguire con: npm run icons
import sharp from "sharp";
import fs from "node:fs";

const paw = (scale: number, cx: number, cy: number, fill: string) => `
  <g transform="translate(${cx} ${cy}) scale(${scale})" fill="${fill}">
    <ellipse cx="0" cy="38" rx="50" ry="42"/>
    <ellipse cx="-58" cy="-18" rx="20" ry="26" transform="rotate(-18 -58 -18)"/>
    <ellipse cx="-22" cy="-54" rx="20" ry="27" transform="rotate(-6 -22 -54)"/>
    <ellipse cx="22" cy="-54" rx="20" ry="27" transform="rotate(6 22 -54)"/>
    <ellipse cx="58" cy="-18" rx="20" ry="26" transform="rotate(18 58 -18)"/>
  </g>`;
const sparkle = (x: number, y: number, r: number, fill: string) =>
  `<path transform="translate(${x} ${y})" fill="${fill}" d="M0 ${-r} C${r * 0.15} ${-r * 0.15} ${r * 0.15} ${-r * 0.15} ${r} 0 C${r * 0.15} ${r * 0.15} ${r * 0.15} ${r * 0.15} 0 ${r} C${-r * 0.15} ${r * 0.15} ${-r * 0.15} ${r * 0.15} ${-r} 0 C${-r * 0.15} ${-r * 0.15} ${-r * 0.15} ${-r * 0.15} 0 ${-r}Z"/>`;

const svg = (maskable: boolean) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#93345F"/><stop offset="1" stop-color="#5E1F3D"/></linearGradient></defs>
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="url(#g)"/>
  ${paw(maskable ? 1.55 : 1.9, 256, 270, "#FBF6EF")}
  ${sparkle(maskable ? 360 : 380, maskable ? 150 : 128, maskable ? 26 : 32, "#E9B44C")}
</svg>`;

fs.mkdirSync("client/public/icons", { recursive: true });
fs.writeFileSync("client/public/icons/icon.svg", svg(false));
const jobs: [boolean, number, string][] = [
  [false, 192, "icon-192.png"], [false, 512, "icon-512.png"], [true, 512, "maskable-512.png"],
  [true, 180, "apple-touch-icon.png"], [false, 64, "favicon-64.png"],
];
for (const [m, size, name] of jobs) {
  await sharp(Buffer.from(svg(m))).resize(size, size).png().toFile(`client/public/icons/${name}`);
}
console.log("Icone generate.");
