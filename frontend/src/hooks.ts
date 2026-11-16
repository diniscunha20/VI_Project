import { useLayoutEffect, useRef, useState } from 'react'

/** Tracks the content width of an element so D3 charts can redraw on resize. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setWidth(Math.floor(el.getBoundingClientRect().width))
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    const raf = requestAnimationFrame(measure) // initial size, in case the observer is late
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [])
  return [ref, width] as const
}

/** Animation length for D3 transitions; 0 when the user asks for reduced motion. */
export function motion(ms: number) {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : ms
}
