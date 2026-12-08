import { focusStyles } from '@open-pencil/theme'
export default {
  slots: {
    accountRow: 'flex items-center px-3 py-3',
    accountButton: [
      'flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-surface hover:bg-hover',
      focusStyles.ringInset
    ],
    teamSection: 'border-t border-border px-2 py-3',
    projectNav: 'flex flex-col gap-0.5 border-t border-border px-2 py-4 max-md:hidden',
    viewButton: [
      'flex size-7 items-center justify-center rounded text-muted data-[active=true]:bg-panel data-[active=true]:text-surface data-[active=true]:shadow-sm',
      focusStyles.ringInset
    ],
    projectGrid: 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,17.5rem),1fr))] gap-6',
    projectCard: [
      'flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-panel p-4 text-start',
      focusStyles.ringInset
    ],
    projectPreviews: 'flex w-full gap-2',
    projectPreview:
      'relative block aspect-[16/10] min-w-0 flex-1 overflow-hidden rounded-lg bg-panel-secondary data-[empty]:border data-[empty]:border-dashed data-[empty]:border-border data-[empty]:bg-panel',
    root: 'flex min-h-screen bg-panel text-surface max-md:flex-col',
    sidebar:
      'sticky top-0 flex h-screen w-60 shrink-0 flex-col overflow-y-auto border-e border-border bg-panel max-md:static max-md:h-auto max-md:w-full max-md:border-e-0 max-md:border-b',
    brand: 'flex items-center gap-2 px-2 py-1 text-lg font-semibold',
    section: 'flex flex-col gap-0.5 px-2 py-2 max-md:flex-row max-md:flex-wrap',
    caption: 'text-2xs font-medium text-muted',
    nav: [
      'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-xs hover:bg-hover data-[active=true]:bg-panel-selected-muted data-[active=true]:text-surface',
      focusStyles.ringInset
    ],
    footer: 'mt-auto flex flex-col gap-0.5 border-t border-border p-2 max-md:hidden',
    main: 'flex min-w-0 flex-1 flex-col',
    toolbar:
      'flex flex-wrap items-center justify-between gap-3 border-b border-border bg-panel px-8 py-3 max-md:px-4',
    content: 'flex flex-1 flex-col gap-6 p-8 max-md:p-4',
    titleRow: 'flex flex-wrap items-start justify-between gap-3',
    title: 'truncate text-2xl font-semibold',
    description: 'mt-1 max-w-2xl text-xs leading-relaxed text-muted',
    grid: 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,17.5rem),1fr))] gap-5',
    card: 'group overflow-hidden rounded-xl border border-border bg-panel',
    preview: [
      'relative flex aspect-[16/10] w-full items-center justify-center bg-panel-secondary text-muted group-hover:text-accent',
      focusStyles.ringInset
    ],
    file: 'flex items-start justify-between gap-2 border-t border-border p-4',
    fileName: [
      'block truncate text-start text-sm font-medium hover:text-accent',
      focusStyles.ringInset
    ],
    meta: 'mt-2 flex items-center gap-2 text-2xs text-muted',
    skeleton: 'aspect-[16/12] rounded-xl bg-panel',
    empty: 'min-h-72 rounded-xl border border-dashed border-border',
    row: 'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3',
    identity: 'min-w-0 flex-1',
    label: 'truncate text-xs font-medium',
    detail: 'truncate text-2xs text-muted',
    list: 'flex flex-col gap-2',
    dialogSection: 'flex flex-col gap-3',
    sectionHeading: 'text-xs font-semibold',
    invitation:
      'flex flex-wrap items-center gap-3 rounded-lg border border-border bg-panel-selected-muted p-3',
    settings: 'flex flex-col gap-3 border-t border-border pt-4'
  },
  variants: {
    view: {
      grid: {},
      list: {
        projectGrid: 'grid-cols-1',
        projectCard: 'flex-row items-center',
        projectPreviews: 'w-48 shrink-0',
        grid: 'grid-cols-1',
        card: 'flex flex-wrap items-center',
        preview: 'w-48 shrink-0',
        file: 'min-w-0 flex-1 border-t-0'
      }
    }
  }
}
