/** Upgrade Starlight's Mermaid fences, keeping the original code as a fallback. */
interface Diagram {
  container: HTMLElement
  viewport: HTMLElement
  source: string
  status: HTMLElement
}

const diagrams = new Map<HTMLElement, Diagram>()
let nextId = 0
let queue = Promise.resolve()

function discover(): void {
  for (const [container] of diagrams) {
    if (!container.isConnected) diagrams.delete(container)
  }
  document.querySelectorAll<HTMLElement>('pre[data-language="mermaid"]').forEach(pre => {
    const container = pre.closest<HTMLElement>('.expressive-code') ?? pre
    if (diagrams.has(container)) return
    // Expressive Code uses block-level line elements without text newlines.
    const lines = pre.querySelectorAll('.ec-line .code')
    const source = lines.length ? Array.from(lines, line => line.textContent ?? '').join('\n')
      : pre.querySelector('code')?.textContent ?? pre.textContent ?? ''
    const wrapper = document.createElement('figure')
    wrapper.className = 'mermaid-diagram'
    const viewport = document.createElement('div')
    viewport.className = 'mermaid-viewport'
    viewport.tabIndex = 0
    const status = document.createElement('p')
    status.setAttribute('role', 'status')
    status.hidden = true
    const details = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = 'Diagram source'
    container.before(wrapper)
    details.append(summary, container)
    wrapper.append(viewport, status, details)
    diagrams.set(container, { container, viewport, source, status })
  })
}

async function render(): Promise<void> {
  discover()
  if (!diagrams.size) return
  try {
    const { default: mermaid } = await import('mermaid')
    await document.fonts.ready
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default',
      flowchart: { htmlLabels: false },
      suppressErrorRendering: true,
    })
    for (const diagram of diagrams.values()) {
      if (!diagram.container.isConnected) continue
      try {
        const { svg } = await mermaid.render(`docs-mermaid-${nextId++}`, diagram.source)
        diagram.viewport.innerHTML = svg
        diagram.viewport.setAttribute('role', 'img')
        diagram.viewport.setAttribute('aria-label', diagram.viewport.querySelector('title')?.textContent ?? 'Mermaid diagram')
        diagram.status.hidden = true
        diagram.viewport.hidden = false
      } catch (error) {
        showError(diagram, error)
      }
    }
  } catch (error) {
    diagrams.forEach(diagram => showError(diagram, error))
  }
}

function showError(diagram: Diagram, error: unknown): void {
  diagram.viewport.hidden = true
  diagram.status.textContent = 'The diagram could not be rendered. Its source is shown below.'
  diagram.status.hidden = false
  diagram.container.closest('details')?.setAttribute('open', '')
  console.error('Mermaid diagram rendering failed', error)
}

function schedule(): void {
  queue = queue.then(render).catch(error => console.error('Mermaid rendering failed', error))
}

schedule()
document.addEventListener('astro:page-load', schedule)
new MutationObserver(schedule).observe(document.documentElement, {
  attributes: true, attributeFilter: ['data-theme'],
})
