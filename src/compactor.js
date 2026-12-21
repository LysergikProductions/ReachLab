// Dock 12 has a stationary through-wall compactor. Only the hopper and
// its guards are accessible from the warehouse. The packer is stowed.
import { Quaternion, Vector3 } from 'three'
import { depot } from './spec.js'

export const compactor = Object.freeze({ centre:depot.docks[11], face:-16.14 })
const {centre,face}=compactor
// Local x is measured from the face, increasing toward the operator.
// Use the same steel envelope for the contact solver and the drawing.
// [part, rear, front, bottom, top, right, left], metres.
export const envelopes = [
  ['plinth', -1.72, 0, 0, .57, -1.22, 1.22],
  ['press', -1.72, -1.42, .57, 2.16, -.84, .84],
  ['sill', -.055, .085, .57, .98, -.84, .84],
  ['hood', -1.72, .085, 2.16, 2.71, -1.22, 1.22],
  ['flashing', -1.817, -1.277, 2.71, 2.84, -1.27, 1.27],
  // The art uses the actual cylinders for the exposed hardware.
  ['controls', 0, .162, 1.13, 1.76, -1.183, -.877],
  ['stop', .162, .258, 1.218, 1.356, -1.099, -.961],
  ['ram', 0, .191, .723, 1.782, .923, 1.127],
  ['lamp', 0, .136, 1.946, 2.121, -1.125, -.935],
]
for(const side of [-1,1]) {
  function pair(id,x0,x1,y0,y1,z,r) {
    envelopes.push([id,x0,x1,y0,y1,z*side-r,z*side+r])
  }
  pair('tower', -1.72, 0, .57, 2.16, 1.03, .19)
  pair('post', -.61, -.49, 0, 1.09, 1.56, .06)
  pair('post', .71, .83, 0, 1.09, 1.56, .06)
  pair('rail', -.49, .71, 1.01, 1.09, 1.56, .04)
  pair('rail', -.49, .71, .505, .575, 1.56, .035)
}

export function addCompactor(out,obb) {
  const q=new Quaternion()
  for(const [part,x0,x1,y0,y1,z0,z1] of envelopes){
    const p=new Vector3(face+(x0+x1)/2,(y0+y1)/2,centre+(z0+z1)/2)
    const block=obb(p,q,x1-x0,y1-y0,z1-z0,'compactor')
    block.part=part
    out.push(block)
  }
}
