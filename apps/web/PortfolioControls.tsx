import { useLayoutEffect, useId, useRef, useState } from 'react'
import { identity } from '../../packages/shared'
import { ChevronDown } from '../../packages/ui/icons'
import portraits from './demo-portraits.json'

export function projectTitle(title: string) {
  return title.replace(/\b[a-z][a-z]*\b/g, (word, index) =>
    index > 0 && ['of', 'and', 'in', 'the', 'for', 'on', 'to'].includes(word)
      ? word
      : word[0].toUpperCase() + word.slice(1),
  )
}

export function Portrait({ id }: { id: string }) {
  const [failed, setFailed] = useState('')
  const person = identity(id)
  const photos: Record<string, {image:string}> = portraits
  const photo = (photos[id] ?? photos[person.name])?.image
  return (
    <span className="pf-avatar" aria-hidden="true">
      {photo && failed !== id ? (
        <img src={photo} alt="" onError={() => setFailed(id)} />
      ) : (
        person.name.split(' ')
          .slice(0, 2)
          .map((part) => part[0])
          .join('')
      )}
    </span>
  )
}

type Option = string | { value: string; label: string }
export function Choice({
  label,
  options,
  value,
  change,
  filter = false,
  people = false,
  id,
}: {
  label: string
  options: Option[]
  value: string
  change: (value: string) => void
  filter?: boolean
  people?: boolean
  id?: string
}) {
  const values = options.map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  )
  const current = values.find((o) => o.value === value)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useId()
  useLayoutEffect(() => {
    if (!open) return
    const rootNode = root.current
    const panel = rootNode?.querySelector<HTMLElement>('[role="listbox"]')
    if (!panel || !rootNode) return
    const floating = typeof panel.showPopover === 'function'
    if (floating) panel.showPopover()
    const container = floating ? null : rootNode.closest('.drawer-content')
    function positionMenu() {
      if (!rootNode || !panel) return
      const triggerBounds = rootNode.getBoundingClientRect()
      const edge = container?.getBoundingClientRect()
      const left = Math.max(0, edge?.left ?? 0) + 8
      const right = Math.min(document.documentElement.clientWidth, edge?.right ?? Infinity) - 8
      const below = Math.min(window.innerHeight, edge?.bottom ?? Infinity) - triggerBounds.bottom - 8
      const above = triggerBounds.top - Math.max(0, edge?.top ?? 0) - 8
      const flip = below < Math.min(260, panel.scrollHeight + 2) && above > below
      panel.style.maxWidth = Math.max(0, Math.min(320, right - left)) + 'px'
      panel.style.width = 'max-content'
      panel.style.minWidth = Math.min(200, Math.max(0, right-left)) + 'px'
      panel.style.maxHeight = Math.max(0, Math.min(260, flip ? above : below)) + 'px'
      const x = Math.max(left, Math.min(triggerBounds.left, right-panel.offsetWidth))
      const y = flip ? triggerBounds.top-panel.offsetHeight-4 : triggerBounds.bottom+4
      panel.style.position = floating ? 'fixed' : 'absolute'
      panel.style.left = (floating ? x : x-triggerBounds.left)+'px'
      panel.style.top = (floating ? y : y-triggerBounds.top)+'px'
      panel.style.bottom = panel.style.right = 'auto'
      panel.style.margin = '0'
    }
    positionMenu()
    window.addEventListener('resize', positionMenu)
    window.addEventListener('scroll', positionMenu, true)
    const selected =
      rootNode?.querySelector<HTMLButtonElement>('[aria-selected="true"]') ??
      rootNode?.querySelector<HTMLButtonElement>('[role="option"]')
    selected?.focus({ preventScroll: true })
    selected?.scrollIntoView({ block: 'nearest' })
    function close(e: PointerEvent) {
      if (!rootNode?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => {
      if (floating && panel.matches(':popover-open')) panel.hidePopover()
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('resize', positionMenu)
      window.removeEventListener('scroll', positionMenu, true)
    }
  }, [open])
  function choose(next: string) {
    change(next)
    setOpen(false)
    trigger.current?.focus()
  }
  return (
    <div
      className="pf-choice"
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault()
          e.stopPropagation()
          setOpen(false)
          trigger.current?.focus()
          return
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
        e.preventDefault()
        if (!open) {
          setOpen(true)
          return
        }
        const items = Array.from(
          root.current!.querySelectorAll<HTMLButtonElement>('[role="option"]'),
        )
        const at = items.indexOf(document.activeElement as HTMLButtonElement)
        items[
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? items.length - 1
              : (at + (e.key === 'ArrowUp' ? -1 : 1) + items.length) %
                items.length
        ]?.focus()
      }}
    >
      <button
        ref={trigger}
        id={id}
        type="button"
        className="pf-choice-trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-controls={open ? menu : undefined}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {people && value && <Portrait id={value} />}
        <span>
          {filter && label + ': '}
          {current?.label || (filter ? 'All' : 'Select…')}
        </span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <div
          id={menu}
          className="pf-choice-menu" popover="manual"
          role="listbox"
          aria-label={label}
        >
          {values.map((o) => (
            <button
              key={o.value}
              data-value={o.value}
              type="button"
              role="option"
              aria-selected={value === o.value}
              onClick={() => choose(o.value)}
            >
              {people && o.value && <Portrait id={o.value} />}
              <span>{o.label}</span>
              {o.value === value && <b aria-hidden="true">✓</b>}
            </button>
          ))}
          {filter && value && (
            <button
              type="button"
              role="option"
              aria-selected={false}
              className="pf-reset"
              onClick={() => choose('')}
            >
              Reset
            </button>
          )}
        </div>
      )}
    </div>
  )
}
