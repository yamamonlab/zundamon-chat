import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'public/images/zundamon/generated')

const cellWidth = 320
const cellHeight = 360
const columns = 8
const labelWidth = 150
const imageSize = 300
const imageX = 10
const imageY = 24

const assets = {
  normal: { close: '../mouth_close.png', open: '../mouth_open.png' },
  happy: { close: '../happy_close.png', open: '../happy_open.png' },
  excited: { close: '../excited_close.png', open: '../excited_open.png' },
  thinking: { close: '../thinking_close.png', open: '../thinking_open.png' },
  sad: { close: '../sad_close.png', open: '../sad_open.png' },
  smug: { close: '../smug_close.png', open: '../smug_open.png' },
}

const rows = [
  { group: 'base', state: 'idle', row: 'idle', emotion: 'normal', pattern: ['close', 'close', 'close', 'open', 'close', 'close', 'close', 'close'] },
  { group: 'base', state: 'waiting', row: 'idle', emotion: 'normal', pattern: ['close', 'close', 'open', 'close', 'close', 'close', 'open', 'close'] },
  { group: 'base', state: 'listening', row: 'listen', emotion: 'happy', pattern: ['close', 'close', 'open', 'close', 'close', 'open', 'close', 'close'] },
  { group: 'base', state: 'thinking', row: 'think', emotion: 'thinking', pattern: ['close', 'close', 'open', 'close', 'close', 'open', 'close', 'close'] },
  { group: 'reaction', state: 'speaking', row: 'talk', emotion: 'happy', pattern: ['open', 'close', 'open', 'close', 'open', 'open', 'close', 'open'] },
  { group: 'reaction', state: 'failed', row: 'alert', emotion: 'sad', pattern: ['close', 'close', 'close', 'open', 'close', 'close', 'open', 'close'] },
  { group: 'reaction', state: 'waving', row: 'wave', emotion: 'happy', pattern: ['open', 'close', 'open', 'close', 'close', 'open', 'close', 'close'] },
  { group: 'reaction', state: 'jumping', row: 'jump', emotion: 'excited', pattern: ['open', 'close', 'open', 'close', 'open', 'close', 'close', 'close'] },
  { group: 'resident', state: 'running', row: 'run', emotion: 'excited', pattern: ['open', 'close', 'open', 'close', 'open', 'close', 'open', 'close'] },
  { group: 'resident', state: 'review', row: 'review', emotion: 'smug', pattern: ['close', 'close', 'close', 'open', 'close', 'close', 'open', 'close'] },
  { group: 'resident', state: 'dragging', row: 'drag', emotion: 'normal', pattern: ['close', 'open', 'close', 'close', 'open', 'close', 'close', 'close'] },
  { group: 'resident', state: 'minimized', row: 'mini', emotion: 'normal', pattern: ['close', 'close', 'close', 'close', 'open', 'close', 'close', 'close'] },
]

const groups = ['base', 'reaction', 'resident']

function frameImage(row, slot) {
  return assets[row.emotion][row.pattern[slot]]
}

function rowsForGroup(group) {
  return rows.filter((row) => row.group === group)
}

function atlasSvg(groupRows) {
  const width = cellWidth * columns
  const height = cellHeight * groupRows.length
  const images = groupRows.flatMap((row, rowIndex) => (
    Array.from({ length: columns }, (_, slot) => {
      const x = slot * cellWidth
      const y = rowIndex * cellHeight
      return [
        `<image href="${frameImage(row, slot)}" x="${x + imageX}" y="${y + imageY}" width="${imageSize}" height="${imageSize}" preserveAspectRatio="xMidYMid meet" />`,
      ].join('\n')
    })
  )).join('\n')

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    images,
    '</svg>',
    '',
  ].join('\n')
}

function contactSheetSvg(groupRows, group) {
  const width = labelWidth + cellWidth * columns
  const height = cellHeight * groupRows.length
  const cells = groupRows.flatMap((row, rowIndex) => {
    const y = rowIndex * cellHeight
    const label = [
      `<rect x="0" y="${y}" width="${labelWidth}" height="${cellHeight}" fill="#101827" />`,
      `<text x="16" y="${y + 56}" fill="#a7f35c" font-family="Arial, sans-serif" font-size="18" font-weight="700">${row.row}</text>`,
      `<text x="16" y="${y + 86}" fill="#e5f7ff" font-family="Arial, sans-serif" font-size="13">${row.state}</text>`,
      `<text x="16" y="${y + 112}" fill="#67e8f9" font-family="Arial, sans-serif" font-size="12">${group}</text>`,
    ].join('\n')

    const frames = Array.from({ length: columns }, (_, slot) => {
      const x = labelWidth + slot * cellWidth
      return [
        `<rect x="${x}" y="${y}" width="${cellWidth}" height="${cellHeight}" fill="${slot % 2 === 0 ? '#0b1220' : '#0e1728'}" stroke="#263855" />`,
        `<text x="${x + 12}" y="${y + 24}" fill="#8da2c0" font-family="Arial, sans-serif" font-size="12">slot ${slot}</text>`,
        `<image href="${frameImage(row, slot)}" x="${x + imageX}" y="${y + 44}" width="${imageSize}" height="${imageSize}" preserveAspectRatio="xMidYMid meet" />`,
      ].join('\n')
    }).join('\n')

    return `${label}\n${frames}`
  }).join('\n')

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="100%" height="100%" fill="#070b12" />`,
    cells,
    '</svg>',
    '',
  ].join('\n')
}

const manifest = {
  version: 1,
  generatedBy: 'scripts/generate-zundamon-preview-atlas.mjs',
  strategy: 'deterministic-existing-png-split-atlas',
  frameSize: { width: cellWidth, height: cellHeight },
  columns,
  groups,
  rows: rows.map((row, index) => ({
    index,
    group: row.group,
    groupRowIndex: rowsForGroup(row.group).findIndex((groupRow) => groupRow.state === row.state),
    state: row.state,
    motionRow: row.row,
    emotion: row.emotion,
    pattern: row.pattern,
  })),
  artifacts: Object.fromEntries(groups.map((group) => [group, {
    atlasSvg: `/images/zundamon/generated/zundamon-existing-png-${group}-atlas.svg`,
    atlasPng: `/images/zundamon/generated/zundamon-existing-png-${group}-atlas.png`,
    contactSheetSvg: `/images/zundamon/generated/zundamon-existing-png-${group}-contact-sheet.svg`,
    contactSheetPng: `/images/zundamon/generated/zundamon-existing-png-${group}-contact-sheet.png`,
  }])),
  qa: [
    'Atlas is generated from existing approved PNG files only.',
    'Cells are fixed at 320x360 with 8 columns.',
    'Motion rows are split into base, reaction, and resident groups to preserve Atlas scale and reduce repair scope.',
    'Atlas artifacts are the formal runtime default; approved PNG files remain an explicit fallback.',
    'Contact sheets are QA-only and are not runtime assets.',
  ],
}

await mkdir(outDir, { recursive: true })
for (const group of groups) {
  const groupRows = rowsForGroup(group)
  await writeFile(path.join(outDir, `zundamon-existing-png-${group}-atlas.svg`), atlasSvg(groupRows), 'utf8')
  await writeFile(path.join(outDir, `zundamon-existing-png-${group}-contact-sheet.svg`), contactSheetSvg(groupRows, group), 'utf8')
}
await writeFile(path.join(outDir, 'zundamon-preview-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

console.log(`Generated ${groups.length} groups / ${rows.length} rows x ${columns} columns in ${path.relative(root, outDir)}`)
