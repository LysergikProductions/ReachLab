import { SightTester, bestSightline } from './sightSolver.js'

const tester = new SightTester()
self.onmessage = ({ data }) => {
  self.postMessage(bestSightline(tester.load(data.scene), data))
}
