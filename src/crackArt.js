// A severed piece uses the instantaneous profile saved by the rigid-body
// solver. Rebase both the swept skin and the exposed steel on its mass
// centre so the scene can apply the simulated pose directly.
import * as T from 'three'
import { ForkSteel } from './forkSteel.js'
import { forkGeometry } from './forkmesh.js'
import { showFracture } from './fractureSurface.js'

export function fragmentMesh({blade,centre}) {
  const geo=forkGeometry(!!blade.extended,!!blade.dock,true,!!blade.picker,blade.forkSide)
  geo.userData.bend(blade)
  const piece=new T.Mesh(geo,new ForkSteel().setFinish(blade))
  piece.name='Detached fork blade'
  piece.castShadow=piece.receiveShadow=true
  showFracture(piece,blade,true)
  for(const part of [piece,...piece.children]){
    part.geometry.translate(-centre.x,-centre.y,-centre.z)
    part.geometry.computeBoundingSphere()
  }
  // The released steel is rigid. It no longer needs the bend caches.
  geo.userData={}
  return piece
}
