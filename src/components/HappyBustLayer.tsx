import bust from '../assets/happy-bust-manifest.json'

export function HappyBustLayer({ eyes, mouth }: {
  eyes: 'open' | 'closed'
  mouth: 'open' | 'closed'
}) {
  const column = Number(eyes === 'closed') * 2 + Number(mouth === 'open')
  return (
    <svg data-testid="happy-bust-layer" width={bust.cellWidth} height={bust.cellHeight}
      viewBox={`${column * bust.cellWidth} 0 ${bust.cellWidth} ${bust.cellHeight}`} overflow="hidden">
      <image href={bust.image} width={bust.width} height={bust.height} />
    </svg>
  )
}
