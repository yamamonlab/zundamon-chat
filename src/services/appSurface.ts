export function resolveAppSurface(isNative: boolean, search: string): 'web' | 'companion' {
  return isNative || new URLSearchParams(search).get('view') === 'companion' ? 'companion' : 'web'
}
