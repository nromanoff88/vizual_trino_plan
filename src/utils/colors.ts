export function getStateBadgeClass(state: string): string {
  switch (state.toUpperCase()) {
    case 'FINISHED':
      return 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60';
    case 'FAILED':
      return 'bg-rose-950/90 text-rose-300 border-rose-600/70';
    case 'ABORTED':
    case 'CANCELED':
      return 'bg-amber-950/80 text-amber-300 border-amber-700/60';
    case 'RUNNING':
      return 'bg-sky-950/80 text-sky-300 border-sky-700/60';
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700';
  }
}

export function getStateDotColor(state: string): string {
  switch (state.toUpperCase()) {
    case 'FINISHED':
      return '#10b981';
    case 'FAILED':
      return '#f43f5e';
    case 'ABORTED':
    case 'CANCELED':
      return '#f59e0b';
    case 'RUNNING':
      return '#38bdf8';
    default:
      return '#64748b';
  }
}
