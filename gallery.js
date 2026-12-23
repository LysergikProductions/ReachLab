const viewer = document.querySelector('dialog')
if (viewer?.showModal) {
  const shots = [...document.querySelectorAll('.shot')]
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
