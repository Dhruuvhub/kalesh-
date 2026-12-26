import { useEffect, useRef, type ReactNode } from 'react'

function fingers(touches: TouchList) {
  const [a, b] = touches
  return {
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
    distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  }
}

export function BoardViewport({
  size,
  focus,
  children,
}: {
  size: number
  focus?: number
  children: ReactNode
}) {
  const scroll = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const view = scroll.current!
    let pinch: ((touches: TouchList) => void) | undefined
    function start(event: TouchEvent) {
      if (event.touches.length !== 2 || !view.contains(event.touches[0].target as Node)) return
      event.preventDefault()
      const initial = fingers(event.touches)
      const board = view.firstElementChild!
      const rect = board.getBoundingClientRect()
      const bounds = view.getBoundingClientRect()
      const fit = Math.min(bounds.width, bounds.height)
      const max = Math.max(fit * 2, size * 64)
      // Keep the point under the fingers stationary without re-rendering every tile.
      pinch = (touches) => {
        const { distance, x, y } = fingers(touches)
        const width = Math.min(max, Math.max(fit, rect.width * (distance / initial.distance)))
        view.style.setProperty('--board-width', 'calc(var(--fit) * ' + width / fit + ')')
        const next = board.getBoundingClientRect()
        const scale = next.width / rect.width
        view.scrollLeft += next.left + (initial.x - rect.left) * scale - x
        view.scrollTop += next.top + (initial.y - rect.top) * scale - y
      }
    }
    function move(event: TouchEvent) {
      if (!pinch || event.touches.length !== 2) return
      event.preventDefault()
      pinch(event.touches)
    }
    function end() {
      pinch = undefined
    }
    view.addEventListener('touchstart', start, { passive: false })
    view.addEventListener('touchmove', move, { passive: false })
    view.addEventListener('touchend', end)
    view.addEventListener('touchcancel', end)
    return () => {
      view.removeEventListener('touchstart', start)
      view.removeEventListener('touchmove', move)
      view.removeEventListener('touchend', end)
      view.removeEventListener('touchcancel', end)
    }
  }, [size])

  useEffect(() => {
    const view = scroll.current!
    const tile = focus === undefined ? null : view.firstElementChild?.children[focus]
    if (!tile) return
    const rect = tile.getBoundingClientRect()
    const bounds = view.getBoundingClientRect()
    if (rect.left < bounds.left || rect.right > bounds.left + view.clientWidth)
      view.scrollLeft += rect.left - bounds.left - (view.clientWidth - rect.width) / 2
    if (rect.top < bounds.top || rect.bottom > bounds.top + view.clientHeight)
      view.scrollTop += rect.top - bounds.top - (view.clientHeight - rect.height) / 2
  }, [focus])

  return (
    <div className="gridScroll" ref={scroll}>
      {children}
    </div>
  )
}
