#!/usr/bin/env node
/* A portable HTML build with no network or packages required. */
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const data = (file, mime) =>
  'data:' + mime + ';base64,' + fs.readFileSync(path.join(root, file)).toString('base64');
function bundle() {
  const pics = Object.fromEntries(
    ['dusk', 'rain', 'sky'].map((k) => [k, data('art/' + k + '.webp', 'image/webp')]),
  );
  // Store each image just once, even when it is used in both CSS and JS.
  const assets =
    '<script>window.embeddedMusic=' +
    JSON.stringify(data('art/orbit.mp3', 'audio/mpeg')) +
    ';window.embeddedArt=' +
    JSON.stringify(pics) +
    ';for(const [k,v] of Object.entries(embeddedArt))document.documentElement.style.setProperty("--scene-"+k,"url("+v+")")</script>';
  return read('index.html')
    .replace('<!doctype html>', () => '<!doctype html>\n<!--\n' + read('LICENSE') + '\n-->')
    .replace(/<meta\s+property="og:[^>]+>/g, '')
    .replace(/<link rel="manifest"[^>]+>/g, '')
    .replace(/<link rel="apple-touch-icon"[^>]+>/g, '')
    .replace('art/bot.svg', data('art/bot.svg', 'image/svg+xml'))
    .replace('</title>', () => '</title>' + assets)
    .replace(/<link rel="stylesheet" href="([^"]+)"[^>]*>/g, (_, file) => {
      const css = read(file).replace(
        /url\(['"]?\.\.\/art\/(dusk|rain|sky)\.webp['"]?\)/g,
        (_, k) => 'var(--scene-' + k + ')',
      );
      return '<style>\n' + css + '\n</style>';
    })
    .replace(/<script src="([^"]+)"[^>]*><\/script>/g, (_, file) => {
      if (file === 'js/install.js') return '';
      if (!/^js\/(?:vendor\/)?[\w-]+\.js$/.test(file)) throw new Error(file);
      return '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '\n</script>';
    });
}
if (require.main === module) {
  const output = path.resolve(process.argv[2] || path.join(root, 'dist/flip-lab.html'));
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, bundle());
  console.log('Built', output);
}
module.exports = { bundle };
