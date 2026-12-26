// Keep UI and physics independent of the 3D pixel budget. Auto starts
// near 1080p on a 1440p screen. Resize only on sustained frame pressure.
const levels=[.625,.6875,.75,.8125,.875,.9375,1]
export class HDResolution {
  configure(width,height,mode) {
    this.mode=mode
    const pixels=width*height
    this.min=levels.findIndex(s=>pixels*s*s>=1280*720)
    if(this.min<0)this.min=levels.length-1
    this.index=levels.length-1
    if(mode==='auto')while(this.index>this.min && pixels*levels[this.index]**2>2100000)this.index--
    this.cooldown=0
    this.quick=0
    this.reset()
  }
  get scale(){return this.mode==='75' ? .75 : levels[this.index]}
  reset(){this.elapsed=this.count=this.slow=0}
  observe(ms,active){
    if(!active || this.mode!=='auto'||ms<=0||ms>500){
      this.reset()
      this.quick=0
      return false
    }
    if(this.cooldown>0){this.cooldown-=ms;return false}
    this.count++
    this.elapsed+=ms
    if(ms>21)this.slow++
    if(this.elapsed<1100 || this.count<8)return false
    const avg=this.elapsed/this.count
    // A stable 48–50 FPS stream can stay entirely below 21 ms.
    const behind=avg>19.5 || (avg>18.6 && this.slow/this.count>.10)
    const headroom=avg<17.1 && this.slow/this.count<.035
    this.reset()
    const before=this.index
    this.quick=headroom ? this.quick+1 : Math.min(0,this.quick)
    if(behind && before>this.min){
      this.index=Math.max(this.min,before-(avg>26 ? 2:1))
      // Do not immediately climb back to a level that just struggled.
      this.cooldown=2200
      this.quick=-3
    }else if(this.quick>=3 && before<levels.length-1){
      this.index++
      this.quick=0
      this.cooldown=900
    }
    return this.index!==before
  }
}
