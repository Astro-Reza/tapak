
export function loadSurrogate(json, grid) {
  if (!json || json.version !== 1) throw new Error('surrogate: unknown version');
  if (json.rows !== grid.rows || json.cols !== grid.cols) throw new Error(`surrogate: grid ${json.rows}x${json.cols}, expected ${grid.rows}x${grid.cols}`);
  const n = grid.rows * grid.cols;
  const arr = (name, lo, hi) => {
    const a = json[name];
    if (!Array.isArray(a) || a.length !== n) throw new Error(`surrogate: ${name} must have ${n} values`);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = a[i];
      if (v === null) { out[i] = NaN; continue; }
      if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Error(`surrogate: ${name}[${i}] out of range`);
      out[i] = v;
    }
    return out;
  };
  const cot = arr('cot', 0, 1e6), pFall = arr('pFall', 0, 1);
  const median = (a) => { const v = Array.from(a).filter(Number.isFinite).sort((x, y) => x - y);
    if (!v.length) throw new Error('surrogate: no valid values'); return v[v.length >> 1]; };
  const cMed = median(cot) || 1, pMed = median(pFall);
  for (let i = 0; i < n; i++) { cot[i] = Number.isFinite(cot[i]) ? cot[i] / cMed : 1; if (!Number.isFinite(pFall[i])) pFall[i] = pMed; }
  return { cot, pFall, source: String(json.source ?? 'unknown').slice(0, 120) };
}
