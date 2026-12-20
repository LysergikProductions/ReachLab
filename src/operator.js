// The visible reach-truck grip owns all of its switches. Avoid maintaining
// a second low-detail lever that can disagree with the active LOD.
import { makeHandle } from './handle.js'
import { reachFloor, updateReachFloor } from './reachFloor.js'
export function operatorConsole(deck) {
  reachFloor(deck)
  deck.reachHandle = makeHandle(deck.root)
  deck.control = deck.reachHandle.grip
}
export function updateConsole(deck,s,horn) {
  deck.reachHandle(s,horn)
  updateReachFloor(deck,s)
}
