import { focusStyles } from '@open-pencil/theme'
export default {
  slots: {
    root: 'flex min-h-screen bg-panel text-surface',
    sidebar: 'flex w-64 shrink-0 flex-col gap-6 border-e border-border bg-panel p-4 max-md:w-52',
    brand: 'flex items-center gap-2 px-2 py-1 text-lg font-semibold',
    section: 'flex flex-col gap-1',
    caption: 'px-3 text-2xs font-medium text-muted',
    nav: [
      'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-xs hover:bg-hover data-[active=true]:bg-panel-selected-muted data-[active=true]:text-surface',
      focusStyles.ringInset
    ],
    footer: 'mt-auto flex flex-col gap-1 border-t border-border pt-4',
    main: 'flex min-w-0 flex-1 flex-col',
    toolbar:
      'flex flex-wrap items-center justify-between gap-4 border-b border-border bg-panel px-8 py-4',
    content: 'flex flex-1 flex-col gap-6 p-8 max-md:p-4',
    titleRow: 'flex flex-wrap items-start justify-between gap-3',
    title: 'text-xl font-semibold',
    description: 'mt-1 max-w-2xl text-xs leading-relaxed text-muted',
    grid: 'grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-5',
    card: 'group overflow-hidden rounded-xl border border-border bg-panel transition-colors hover:border-muted',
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
  }
}
