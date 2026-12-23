// Carton centres use the bottom of the pallet as their vertical datum.
// The vehicle's mass model instead uses the fork bearing surface.
import {palletPocket} from './spec.js'

export function weighCases(p, cases) {
  let mass=29, x=0, y=-.045*29, z=0, height=.15
  for(const c of cases) {
    mass+=c.kg
    x+=c.kg*c.x
    y+=c.kg*(c.y-palletPocket)
    z+=c.kg*c.z
    height=Math.max(height,c.y+c.h/2)
  }
  x/=mass; y/=mass; z/=mass
  // Equivalent dimensions preserve all three parallel-axis moments.
  let W=29*(1+12*x*x), H=29*(.15**2+12*(-.045-y)**2), D=29*(1.2**2+12*z*z)
  for(const c of cases){
    W+=c.kg*(c.w**2+12*(c.x-x)**2)
    H+=c.kg*(c.h**2+12*(c.y-palletPocket-y)**2)
    D+=c.kg*(c.d**2+12*(c.z-z)**2)
  }
  return Object.assign(p,{cases,mass,lateral:x,cargoY:y,depth:.6-z,height,
    inertiaW:Math.sqrt(W/mass),inertiaH:Math.sqrt(H/mass),inertiaD:Math.sqrt(D/mass)})
}
