// Reach carriage geometry in chassis coordinates. The centre of the
// observed front cap lies above and behind the heel, outboard of the
// scissor head. CarriageLab-02.1 estimates, not survey dimensions.
// Angles are radians, zero at a level carriage.
export const pinHeight = 0.603, pinSetback = 0.138
export const heelRise = angle => pinHeight * (1 - Math.cos(angle)) + pinSetback * Math.sin(angle)
