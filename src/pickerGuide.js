// One hand of the 5500 guide, in the same millimetre pattern as the
// clamp weldment. Reach is positive from the heel towards the tips.
export const lip = { x:102, reach:246, radius:4.8, length:81 }
const inner = 70, outer = 197, tip = 279
export const guideWidth = (outer - inner)*.001, guideCentre = (outer + inner)*.0005, guideDepth = tip*.001
// Tangent to the rolled edge at 45 degrees: reach - x = intercept.
const intercept = lip.reach - lip.x + Math.SQRT2 * lip.radius
const cut = tip - inner - intercept
const throat = tip - cut, mouth = inner + cut
// A straight section, a blunt outside toe, and a diagonal shoe. The
// sloping face runs from (inner, throat) to (mouth, tip). The other
// faces of the diagonal box are buried in the straight sections.
export const guideSections = [
  [(inner + outer)/2, throat/2, outer - inner, throat, 0],
  [(mouth + outer)/2, tip - cut/2, outer - mouth, cut, 0],
  [inner + .75*cut, tip - .75*cut, Math.SQRT2*cut, cut/Math.SQRT2, Math.PI/4],
].map(([x,z,w,d,angle]) => ({x:x*.001 - guideCentre, z:guideDepth/2 - z*.001, w:w*.001, d:d*.001, angle}))
