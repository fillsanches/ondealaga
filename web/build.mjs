import { cp, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { compile } from 'sass';

await mkdir('dist/assets/vendor/flags', { recursive: true });
await cp('index.html', 'dist/index.html');
await cp('src', 'dist/assets', {
  recursive: true,
  filter: source => !source.endsWith('.js') && !source.endsWith('carbon.css') && !source.endsWith('.scss'),
});

const vendorFiles = {
  'leaflet/dist/leaflet.js': 'leaflet.js',
  'leaflet/dist/leaflet.css': 'leaflet.css',
  'leaflet/dist/images': 'images',
  'leaflet/LICENSE': 'leaflet-license.txt',
  'flag-icons/LICENSE': 'flag-icons-license.txt',
  'flag-icons/flags/4x3/br.svg': 'flags/br.svg',
  'flag-icons/flags/4x3/us.svg': 'flags/us.svg',
  '@rapideditor/country-coder/dist/country-coder.iife.js': 'country-coder.js',
  '@rapideditor/country-coder/LICENSE.md': 'country-coder-license.txt',
  '@carbon/react/LICENSE': 'carbon-license.txt',
  '@fontsource/ibm-plex-sans/LICENSE': 'plex-license.txt',
  'react/LICENSE': 'react-license.txt',
  'react-dom/LICENSE': 'react-dom-license.txt',
};
for (const [source, target] of Object.entries(vendorFiles)) {
  await cp(`node_modules/${source}`, `dist/assets/vendor/${target}`, { recursive: true });
}

await build({
  entryPoints: { app: 'src/app.js', carbon: 'src/carbon.css' },
  outdir: 'dist/assets',
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  define: { 'process.env.NODE_ENV': '"production"' },
  assetNames: 'fonts/[name]',
  loader: { '.woff': 'file', '.woff2': 'file' },
  plugins: [{
    name: 'carbon-sass',
    setup(builder) {
      builder.onLoad({ filter: /carbon\.scss$/ }, ({ path }) => ({
        contents: compile(path, { loadPaths: ['node_modules'], quietDeps: true }).css,
        loader: 'css',
      }));
    },
  }],
});
