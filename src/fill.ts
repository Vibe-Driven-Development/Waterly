import * as T from 'three'

export type Ring = [radius: number, height: number]

// Each segment is a frustum. Solve for the height that contains the requested
// share of the vessel's volume, even for a narrow neck or a sloping base.
export function waterline(bowl: Ring[], fraction: number): Ring {
  // The common cross-sectional constant cancels when computing the ratio.
  const segments = bowl.slice(1).map(([r,y], i) => {
    const [r0,y0] = bowl[i]
    const volume = (t: number) => {
      const rt = T.MathUtils.lerp(r0, r, t)
      return t * (y-y0) * (r0*r0 + r0*rt + rt*rt) / 3
    }
    return { r, y, r0, y0, volume }
  })
  let left = fraction * segments.reduce((sum, s) => sum + s.volume(1), 0)
  for (const { r, y, r0, y0, volume } of segments) {
    if (left > volume(1)) { left -= volume(1); continue }
    let a = 0, b = 1
    for (let i = 0; i < 40; i++) {
      const mid = (a+b)/2
      if (volume(mid) < left) a = mid
      else b = mid
    }
    return [T.MathUtils.lerp(r0,r,b), T.MathUtils.lerp(y0,y,b)]
  }
  return bowl[bowl.length - 1]
}

