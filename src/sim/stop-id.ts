export function nextStopId(stops: { id: string }[]): string {
  const used = stops.map((s) => /^NEW(\d+)$/.exec(s.id)).map((m) => (m ? Number(m[1]) : 0));
  return `NEW${Math.max(0, ...used) + 1}`;
}
