import { cp, mkdir } from 'node:fs/promises';

await mkdir('dist/assets/vendor', { recursive: true });
await mkdir('dist/assets/vendor/icons', { recursive: true });
await mkdir('dist/assets/vendor/flags', { recursive: true });
await cp('index.html', 'dist/index.html');
await cp('src', 'dist/assets', { recursive: true });

const vendorFiles = {
  'react/umd/react.production.min.js': 'react.js',
  'react/LICENSE': 'react-license.txt',
  'react-dom/umd/react-dom.production.min.js': 'react-dom.js',
  'react-dom/LICENSE': 'react-dom-license.txt',
  'leaflet/dist/leaflet.js': 'leaflet.js',
  'leaflet/dist/leaflet.css': 'leaflet.css',
  'leaflet/dist/images': 'images',
  'leaflet/LICENSE': 'leaflet-license.txt',
  'bootstrap-icons/LICENSE': 'bootstrap-icons-license.txt',
  'flag-icons/LICENSE': 'flag-icons-license.txt',
  'flag-icons/flags/4x3/br.svg': 'flags/br.svg',
  'flag-icons/flags/4x3/us.svg': 'flags/us.svg',
  '@rapideditor/country-coder/dist/country-coder.iife.js': 'country-coder.js',
  '@rapideditor/country-coder/LICENSE.md': 'country-coder-license.txt',
};
for (const [source, target] of Object.entries(vendorFiles)) {
  await cp(`node_modules/${source}`, `dist/assets/vendor/${target}`, { recursive: true });
}

const mapIcons = [
  'arrows-fullscreen', 'fullscreen-exit', 'geo-alt', 'bookmark',
  'star', 'share', 'send', 'speedometer2', 'tools', 'dash-lg', 'layers',
  'chevron-left', 'chevron-right', 'chevron-up', 'chevron-down',
  'water', 'globe2', 'info-circle', 'exclamation-triangle', 'telephone-fill',
  'newspaper', 'heart-fill', 'box-arrow-up-right',
];
for (const icon of mapIcons) {
  await cp(`node_modules/bootstrap-icons/icons/${icon}.svg`, `dist/assets/vendor/icons/${icon}.svg`);
}
