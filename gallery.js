const carousel = document.querySelector('.carousel')
const shots = [...document.querySelectorAll('.shot')]
if (carousel && shots.length > 1) {
  const strip = carousel.querySelector('.strip')
  const status = carousel.querySelector('.slide-status')
  const previous = carousel.querySelector('.slide-prev')
  const next = carousel.querySelector('.slide-next')
  let destination = null

  // Count quick clicks from the pending destination while a slide is in progress.
  function step(direction) {
    const stride = shots[1].offsetLeft - shots[0].offsetLeft
    const last = Math.round((strip.scrollWidth - strip.clientWidth) / stride)
    const first = destination ?? Math.round(strip.scrollLeft / stride)
    const index = (first + direction + last + 1) % (last + 1)
    if ('onscrollend' in strip) destination = index
    strip.scrollTo({left: shots[index].offsetLeft - shots[0].offsetLeft})
    status.textContent = shots.slice(index, index + shots.length - last)
      .map(shot => shot.querySelector('span').textContent).join(' · ')
  }
  function reset() { destination = null }
  strip.addEventListener('scrollend', reset)
  strip.addEventListener('pointerdown', reset)
  strip.addEventListener('wheel', reset, {passive: true})
  window.addEventListener('resize', reset)
  previous.addEventListener('click', () => step(-1))
  next.addEventListener('click', () => step(1))
  previous.hidden = next.hidden = false
  carousel.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!direction) return
    event.preventDefault()
    const index = shots.indexOf(event.target)
    if (index < 0) return step(direction)
    reset()
    const shot = shots[(index + direction + shots.length) % shots.length]
    shot.focus({preventScroll: true})
    shot.scrollIntoView({block: 'nearest', inline: 'nearest'})
  })
}

const viewer = document.querySelector('dialog')
if (viewer?.showModal) {
  const preview = viewer.querySelector('img')
  const caption = viewer.querySelector('strong')
  let current = 0
  function show(index) {
    current = (index + shots.length) % shots.length
    const shot = shots[current]
    caption.textContent = shot.querySelector('span').textContent
    preview.alt = shot.querySelector('img').alt
    preview.src = shot.href
  }
  shots.forEach((shot, index) => shot.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    show(index)
    viewer.showModal()
  }))
  viewer.querySelector('[data-close]').onclick = () => viewer.close()
  viewer.querySelector('[data-prev]').onclick = () => show(current - 1)
  viewer.querySelector('[data-next]').onclick = () => show(current + 1)
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close()
  })
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(current - 1)
    if (event.key === 'ArrowRight') show(current + 1)
  })
}
