import { bustExpressionManifest as face, resolveBustExpression } from '../services/bustExpression'

export function BustExpressionLayer({ pose }: { pose: ReturnType<typeof resolveBustExpression> }) {
  return (
    <svg data-testid="expression-layer" x={face.anchor.x} y={face.anchor.y}
      width={face.cellWidth} height={face.cellHeight}
      viewBox={`${pose.x} ${pose.y} ${face.cellWidth} ${face.cellHeight}`} overflow="hidden">
      <image href={face.image} width={face.width} height={face.height} />
    </svg>
  )
}
