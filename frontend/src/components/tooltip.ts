export function placeTip(tip: HTMLElement, wrap: HTMLElement, ev: MouseEvent) {
  const r = wrap.getBoundingClientRect()
  tip.style.opacity = '1'
  const tw = tip.offsetWidth
  const th = tip.offsetHeight
  let left = ev.clientX - r.left + 14
  let top = ev.clientY - r.top + 14
  if (left + tw > r.width) left = ev.clientX - r.left - tw - 14
  if (top + th > r.height) top = Math.max(0, ev.clientY - r.top - th - 14)
  tip.style.transform = `translate(${left}px, ${top}px)`
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}
