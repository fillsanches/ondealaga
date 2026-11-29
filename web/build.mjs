import { cp, mkdir } from 'node:fs/promises';

await mkdir('dist/assets/vendor', { recursive: true });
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
};
for (const [source, target] of Object.entries(vendorFiles)) {
  await cp(`node_modules/${source}`, `dist/assets/vendor/${target}`, { recursive: true });
}
