// A reproducible, uncompressed ZIP. Fixed timestamps and UTF-8 filenames.
const fs = require('node:fs')
const { crc32 } = require('node:zlib')
const { createHash } = require('node:crypto')
const manifest = require('./Sada/manifest.json')
const version = manifest.version
if (!/^\d+\.\d+\.\d+$/.test(version) || manifest.name !== 'صدى | Sada') throw Error('Unexpected manifest')
const paths = fs
  .readdirSync('Sada', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) =>
    require('node:path')
      .relative('Sada', require('node:path').join(entry.parentPath, entry.name))
      .replaceAll('\\', '/'),
  )
  .sort()
for (const file of [
  manifest.action.default_popup,
  manifest.background.service_worker,
  manifest.options_ui.page,
  manifest.side_panel.default_path,
  ...Object.values(manifest.icons),
]) {
  if (!paths.includes(file)) throw Error('Missing ' + file)
}
const local = [],
  central = []
let offset = 0
for (const file of paths) {
  if (
    !/^(?:[a-z]+\.(?:js|css|html)|manifest\.json|_locales\/(?:ar|en)\/messages\.json|icons\/(?:icon\d+\.png|sada\.svg))$/.test(
      file,
    )
  )
    throw Error('Unexpected ' + file)
  const raw = fs.readFileSync('Sada/' + file),
    name = Buffer.from(file)
  const data = file.endsWith('.png') ? raw : Buffer.from(raw.toString('utf8').replaceAll('\r\n', '\n'))
  const header = Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50)
  header.writeUInt16LE(20, 4)
  header.writeUInt16LE(0x800, 6)
  header.writeUInt16LE(33, 12)
  header.writeUInt32LE(crc32(data), 14)
  header.writeUInt32LE(data.length, 18)
  header.writeUInt32LE(data.length, 22)
  header.writeUInt16LE(name.length, 26)
  const item = Buffer.alloc(46)
  item.writeUInt32LE(0x02014b50)
  item.writeUInt16LE(20, 4)
  header.copy(item, 6, 4)
  item.writeUInt32LE(offset, 42)
  local.push(header, name, data)
  central.push(item, name)
  offset += header.length + name.length + data.length
}
const directory = Buffer.concat(central),
  end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50)
end.writeUInt16LE(paths.length, 8)
end.writeUInt16LE(paths.length, 10)
end.writeUInt32LE(directory.length, 12)
end.writeUInt32LE(offset, 16)
const zip = Buffer.concat([...local, directory, end])
const name = 'Sada-' + version + '.zip'
const sha = createHash('sha256').update(zip).digest('hex')
fs.mkdirSync('dist', { recursive: true })
fs.writeFileSync('dist/' + name, zip)
fs.writeFileSync('dist/' + name + '.sha256', sha + '  ' + name + '\n')
console.log(name, paths.length, 'files', sha)
