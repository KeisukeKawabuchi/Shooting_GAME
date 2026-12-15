// Package the Vite output for local play without a network connection.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (path) => readFileSync('dist/' + path, 'utf8')
const inline = (path, mime) => 'data:' + mime + ';base64,' + readFileSync('dist/' + path).toString('base64')
let html = read('index.html')
const js = read(html.match(/src="\/([^"]+\.js)"/)[1])
const css = read(html.match(/href="\/([^"]+\.css)"/)[1]).replace(
  /url\(\/?(assets\/[^)]+|orbit\.webp)\)/g,
  (_, name) =>
    'url(' + inline(name, name.endsWith('webp') ? 'image/webp' : 'font/' + name.split('.').pop()) + ')',
)
const sky = ['orbit', 'nebula']
  .map(
    (name) =>
      '.offline #sky[data-sky="' +
      name +
      '"]{background-image:url(' +
      inline(name + '.webp', 'image/webp') +
      ') !important}',
  )
  .join('')
html = html
  .replace('<body>', '<body class="offline">')
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + sky + '</style>')
html = html.replace(
  '</body>',
  () => '<script type="module">' + js.replaceAll('</script', '<\\/script') + '</script></body>',
)
writeFileSync('dist/ASTRAL-VANGUARD.html', html + '\n<!--\n' + read('licenses.txt') + '\n-->')
