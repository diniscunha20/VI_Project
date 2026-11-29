import * as d3 from 'd3'
import { useEffect, useRef } from 'react'
import { one, transition, useWidth } from '../chart'

/** A thin D3 meter: a track and a filled part for `value` of `max` (shelf capacity, similarity %). */
export function Meter({ value, max, height, className }: { value: number; max: number; height: number; className?: string }) {
  const [wrapRef, width] = useWidth<HTMLSpanElement>()
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!width || !svgRef.current) {
      return
    }
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)
    const x = d3.scaleLinear().domain([0, max]).range([0, width]).clamp(true)
    const r = height / 2
    one(svg, 'rect', 'meter-track').attr('width', width).attr('height', height).attr('rx', r)
    one(svg, 'rect', 'meter-fill')
      .attr('height', height)
      .attr('rx', r)
      .transition(transition(svg, 400))
      .attr('width', x(value))
  }, [width, value, max, height])

  return (
    <span className={`meter ${className ?? ''}`} ref={wrapRef}>
      <svg ref={svgRef} className="chart" aria-hidden="true" />
    </span>
  )
}
