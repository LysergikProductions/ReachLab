// Side elevation, with the dock on the left. Exaggerate vertical travel so
// millimetre changes stay visible at the size of the header's popover.
export function bedProfile(svg) {
  svg.innerHTML = `
    <path fill="#283846" d="M1 18H44V40H1Z"/>
    <path stroke="#556978" d="M2 31L13 20M10 39L29 20M26 39L42 23M40 40L44 36"/>
    <path stroke="#657987" stroke-dasharray="4 4" d="M48 18H299"/>
    <path stroke="#acbfcd" stroke-width="3" d="M1 18H44"/>
    <path class="bedPlate" stroke="var(--gold)" stroke-width="3" fill="none"/>
    <circle cx="46" cy="18" r="2.5" fill="var(--gold)"/>
    <g class="bedDeck">
      <path fill="#254546" d="M107 0H299V5H107Z"/>
      <path d="M107 0H299" stroke="var(--teal)" stroke-width="3"/>
      <path d="M273 5V14M268 14H278M133 5H159" stroke="#90a6b7" stroke-width="2"/>
      <g fill="#202c38" stroke="#90a6b7" stroke-width="1.5"><circle cx="140" cy="10" r="5"/><circle cx="153" cy="10" r="5"/></g>
    </g>`
  const plate = svg.querySelector('.bedPlate'), deck = svg.querySelector('.bedDeck')
  const y = mm => 18 - mm * 0.055
  let lastDoor, lastNose
  return (doorMM, noseMM) => {
    if (doorMM === lastDoor && noseMM === lastNose) return
    lastDoor = doorMM
    lastNose = noseMM
    const door = y(doorMM), slope = (y(noseMM) - door) / 192
    plate.setAttribute('d', 'M46 18L105 ' + door)
    deck.setAttribute('transform', 'matrix(1 ' + slope + ' 0 1 0 ' + (door - 107 * slope) + ')')
  }
}
