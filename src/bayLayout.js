// Cabinet drawings, floor paint and flexible leads share a rack-local
// coordinate system. The bank runs parallel to the west dock wall, with
// the forks facing the receiving floor and a clear through lane to the east.
export const bayYaw = Math.PI / 2
const bank = {x:6.25,z:20}
const datum = {x:8.25,z:15.2}
export const bayPitch = 2.5
export const localBays = Array.from({length:5},(_,i)=>({x:datum.x + (i-2)*bayPitch,z:datum.z}))
export const bayWorld = (x,z) => ({x:bank.x+(z-datum.z),z:bank.z-(x-datum.x)})
export const bayLocal = (x,z) => ({x:datum.x-(z-bank.z),z:datum.z+(x-bank.x)})
export function bayPose(x,z,angle=0) {
  const p=bayWorld(x,z)
  return [p.x,p.z,angle+bayYaw]
}
export const cabinetCentre = bayWorld(datum.x,16.55)
export const bankLength = bayPitch*localBays.length
export const bankDepth = .9
