// A known flaw for the comparison run. The force, crack growth and break
// time are still determined by ordinary pallet contact and steel response.
export const demoDepthMM=1.8
export const crackPreset=cfg=>cfg.spawn==='pick' && !!cfg.testSide && cfg.attachment==='forks' &&
  Number.isFinite(cfg.crackMM) && cfg.crackMM>0

export const tipComparison={
  truck:'4250',spawn:'pick',kind:'cartons',attachment:'forks',mass:3200,
  depth:.20,cargoY:.60,lateral:-.27,testSide:'right',testInsertion:.02,
  extension:0,tilt:0,shift:0,height:.12,drumStack:false,drumSide:false
}
