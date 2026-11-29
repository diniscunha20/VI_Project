/*
    D3 v7 (npm package "d3"): used for data binding, scales, axes, shapes, brushes and transitions.
    Imported as the module namespace `d3` in every chart file (no global object).
*/
import * as d3 from 'd3'
import { useLayoutEffect, useState } from 'react'

/** A callback ref that also exposes `.current`, so it works both as `ref={…}` and in effects/handlers. */
type ElementRef<T> = ((el: T | null) => void) & { current: T | null }

/**
 * Tracks the width of an element so D3 charts can redraw on resize.
 * The element may mount later or come and go (a chart that hides its svg when empty): it's observed whenever it's there.
 */
export function useWidth<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null)
  const [ref] = useState(() => {
    const r = ((node: T | null) => {
      r.current = node
      setEl(node)
    }) as ElementRef<T>
    r.current = null
    return r
  })
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    if (!el) {
      return
    }
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [ref, width] as const
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sel = d3.Selection<any, any, any, any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Trans = d3.Transition<any, any, any, any>

/** Transition on the svg; instant when the user asks for reduced motion. */
export function transition(svg: Sel, ms: number): Trans {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  return svg.transition().duration(reduce ? 0 : ms).ease(d3.easeCubicOut)
}

/** Get-or-create a single child element, e.g. one(root, 'g', 'axis x-axis'). */
export function one(parent: Sel, tag: string, cls: string): Sel {
  return parent
    .selectAll(`:scope > ${tag}.${cls.replace(/ /g, '.')}`)
      .data([null])
      .join(tag)
        .attr('class', cls)
}

export function showTip(tip: HTMLElement, wrap: HTMLElement, ev: MouseEvent, html: string) {
  tip.innerHTML = html
  tip.style.opacity = '1'
  const r = wrap.getBoundingClientRect()
  let left = ev.clientX - r.left + 14
  let top = ev.clientY - r.top + 14
  if (left + tip.offsetWidth > r.width) {
    left -= tip.offsetWidth + 28
  }
  if (top + tip.offsetHeight > r.height) {
    top = Math.max(0, top - tip.offsetHeight - 28)
  }
  tip.style.transform = `translate(${left}px, ${top}px)`
}

export function hideTip(tip: HTMLElement | null) {
  if (tip) {
    tip.style.opacity = '0'
  }
}

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** BGG player poll colours, sequential blues (not the orange accent); index = level 0 não / 1 rec. / 2 melhor. */
export const POLL_FILL = ['#dfe6ee', '#7ea6cf', '#1f4e79']

/** Diagonal hatch fill for "outside the box / no data" cells; returns the url() to use as fill. */
export function hatchPattern(svg: Sel, id: string, color = '#e6e9ed') {
  const p = one(one(svg, 'defs', 'defs'), 'pattern', `hatch-${id}`)
    .attr('id', `hatch-${id}`)
    .attr('width', 6)
    .attr('height', 6)
    .attr('patternUnits', 'userSpaceOnUse')
    .attr('patternTransform', 'rotate(45)')
  one(p, 'rect', 'hatch-line').attr('width', 1.2).attr('height', 6).attr('fill', color)
  return `url(#hatch-${id})`
}

/** Shortens a label to fit `px` (charPx ≈ average glyph width at the label's font size); '' when not even 2 chars fit. */
export function clip(s: string, px: number, charPx = 6.6) {
  const n = Math.floor(px / charPx)
  return n < 2 ? '' : s.length > n ? `${s.slice(0, n - 1)}…` : s
}

/**
 * Makes clickable chart marks keyboard buttons: Tab reaches them, Enter / Space does what a click does, and
 * `label` is what a screen reader announces.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function keyButton<D>(sel: d3.Selection<any, D, any, any>, label: (d: D) => string, act: (d: D) => void) {
  sel
    .attr('tabindex', 0)
    .attr('role', 'button')
    .attr('aria-label', label)
    .on('keydown', (ev: KeyboardEvent, d) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault()
        act(d)
      }
    })
}
