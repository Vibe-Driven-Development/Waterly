export const factors = {
  combined: { name: 'Cooling + electricity', liters: 0.01197, note: '0.00097 L onsite plus 0.011 L for U.S. electricity generation, including hydropower evaporation.' },
  low: { name: 'Exclude hydropower', liters: 0.00667, note: '0.00097 L onsite plus 0.0057 L for U.S. electricity generation, excluding hydropower evaporation.' },
  direct: { name: 'Onsite only', liters: 0.00097, note: 'Water consumed onsite at data centers. This excludes electricity generation.' },
}
export type Scope = keyof typeof factors

export const vessels = [
  { key: 'cup', name: 'Cup', plural: 'cups', liters: .25, capacity: '0.25 L' },
  { key: 'bottle', name: 'Bottle', plural: 'bottles', liters: .5, capacity: '0.5 L' },
  { key: 'jug', name: 'Jug', plural: 'jugs', liters: 2, capacity: '2 L' },
  { key: 'bath', name: 'Bathtub', plural: 'bathtubs', liters: 150, capacity: '150 L' },
  { key: 'pool', name: 'Swimming pool', plural: 'swimming pools', liters: 2.5e6, capacity: '2.5M L' },
] as const
export type Kind = typeof vessels[number]['key']
export function volume(liters: number) {
  if (liters>0 && liters<.00001) return liters.toExponential(2)
  const digits = liters < .01 ? 5 : liters < .1 ? 4 : liters < 1 ? 3 : 2
  return liters.toLocaleString('en-US', { maximumFractionDigits: digits })
}
export function ratio(n: number) {
  if (n>=1e9) return n.toLocaleString('en-US',{notation:'scientific',maximumSignificantDigits:3})
  if (n > 0 && n < .0001) {
    const [base, power] = n.toExponential(2).split('e-')
    return base + ' × 10⁻' + [...power].map(digit => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(digit)]).join('')
  }
  return n.toLocaleString('en-US', n < 1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 2 })
}

// A small share of a pool is easier to picture as a fraction.
export function equivalent(n:number, vessel:typeof vessels[number]){
  if(n>0 && n<.01 && 1/n<1e9){
    const denominator=(1/n).toLocaleString('en-US',{maximumSignificantDigits:3})
    return '1/'+denominator+' of a '+(vessel.key==='pool'?'pool':vessel.name.toLowerCase())
  }
  const count=ratio(n)
  return count+' '+(count==='1'?vessel.name.toLowerCase():vessel.plural)
}

export type Comparison = ReturnType<typeof compare>
export function compare(liters: number, vessel: typeof vessels[number]) {
  const count = liters / vessel.liters
  const whole = Math.floor(count)
  // The smallest measured increment here is 0.00001 L. Remove binary rounding
  // residue in liters before dividing, including for very large references.
  const left = liters - whole * vessel.liters
  const rest = whole===0 ? liters : Math.round(left * 1e10) / 1e10
  const full = whole + Number(rest >= vessel.liters)
  const fraction = rest >= vessel.liters ? 0 : rest / vessel.liters
  const units = full + Number(fraction > 0)
  let detail = ''
  if (units && fraction) {
    const percent = fraction > .999 ? '>99.9' : fraction < .01 ? ratio(fraction * 100) :
      (fraction * 100).toLocaleString('en-US',{maximumFractionDigits:1})
    detail = full ? ratio(full)+' full + '+percent+'% of '+(vessel.key==='pool'?'a pool':'a '+vessel.name.toLowerCase()) : percent+'% full'
  } else if (units) detail = ratio(full)+' full '+(full===1?vessel.name.toLowerCase():vessel.plural)
  return { kind:vessel.key, count, full, fraction, units, detail }
}

// Scale every point on the weather curve by the same calendar duration.
export function lagoonThresholds(months:number) {
  return { clear:5*months, hazy:25*months, storm:50*months }
}
export type LagoonThresholds = ReturnType<typeof lagoonThresholds>
export function lagoonMood(liters:number, {clear,storm}:LagoonThresholds) {
  const t=Math.max(0,Math.min(1,(liters-clear)/(storm-clear)))
  // A gentle onset, then more pronounced changes at high consumption.
  return t*(.55+.45*t)
}
