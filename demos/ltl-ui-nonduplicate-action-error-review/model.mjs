export const SOURCE_SCHEMA = 'ltl-ui-combined-error-review/1';
export const REVIEW_SCHEMA = 'ltl-ui-nonduplicate-review/1';
export const DECISIONS = {correct: 'TP · 真实问题', 'false-positive': 'FP · 误报', duplicate: 'Duplicate · 重复', unsure: 'Unsure · 不确定'};
export const SOURCE_LABELS = {correct: 'TP', 'false-positive': 'FP', duplicate: 'Duplicate', unsure: 'Unsure'};

export function selectCases(data) {
  if (data.schemaVersion !== SOURCE_SCHEMA || !Array.isArray(data.cases)) throw new Error('LTL 数据格式不匹配。');
  return data.cases.filter(row => row.decision !== 'duplicate').sort((a, b) =>
    a.website.localeCompare(b.website, 'en') || a.dataset.localeCompare(b.dataset) || a.errorId.localeCompare(b.errorId));
}

export function filterCases(rows, filters, reviews) {
  const query = filters.search.trim().toLocaleLowerCase();
  return rows.filter(row => (!filters.website || row.website === filters.website)
    && (!filters.dataset || row.dataset === filters.dataset)
    && (!filters.property || row.property === filters.property)
    && (!filters.replay || row.replays.includes(filters.replay))
    && (!filters.sourceDecision || row.decision === filters.sourceDecision)
    && (!filters.status || (filters.status === 'unreviewed' ? !reviews[row.id]?.decision : reviews[row.id]?.decision === filters.status))
    && (!query || [row.id, row.website, row.property, row.route, row.identity, row.note, row.supplement?.finding].filter(Boolean).join(' ').toLocaleLowerCase().includes(query)));
}

export function normalizeReview(row) {
  if (!row || typeof row !== 'object') return null;
  const decision = Object.hasOwn(DECISIONS, row.decision) ? row.decision : null;
  const note = typeof row.note === 'string' ? row.note : '';
  return decision || note ? {decision, note, updatedAt: row.updatedAt || null} : null;
}

export function countReviews(rows, reviews) {
  const counts = {total: rows.length, correct: 0, 'false-positive': 0, duplicate: 0, unsure: 0, unreviewed: 0};
  for (const row of rows) counts[reviews[row.id]?.decision || 'unreviewed']++;
  return counts;
}

export function exportRows(rows, reviews) {
  return rows.map(row => ({
    schemaVersion: REVIEW_SCHEMA, id: row.id, errorId: row.errorId, dataset: row.dataset,
    website: row.website, property: row.property, sourceDecision: row.decision,
    sourceNote: row.note || '', sourceSupplement: row.supplement?.finding || '',
    sourceReviewer: row.reviewer || null, sourceHumanConfirmed: row.humanConfirmed || false,
    decision: reviews[row.id]?.decision || null, note: reviews[row.id]?.note || '',
    updatedAt: reviews[row.id]?.updatedAt || null,
  }));
}

export function parseReviews(text, rows) {
  let values;
  try { const parsed = JSON.parse(text); values = Array.isArray(parsed) ? parsed : parsed.reviews || [parsed]; }
  catch { values = text.split(/\r?\n/u).filter(line => line.trim()).map(line => JSON.parse(line)); }
  if (!Array.isArray(values) || !values.length || values.some(row => row.schemaVersion !== REVIEW_SCHEMA)) {
    throw new Error('请选择此页面导出的 LTL 标注 JSONL 或 JSON；其他审核页的文件格式不同。');
  }
  const known = new Set(rows.map(row => row.id));
  const imported = {};
  for (const row of values) {
    if (!known.has(row.id)) continue;
    const value = normalizeReview(row);
    if (value) imported[row.id] = value;
  }
  return imported;
}

export function mergeOriginalEvidence(row, supplement) {
  return {...row, evidence: (row.evidence || []).map(evidence => {
    const recovered = supplement?.originalEvidence?.find(item => item.replay === evidence.replay
      && (evidence.traceEntryIndex === undefined || item.traceEntryIndex === evidence.traceEntryIndex));
    return recovered?.status === 'original-trace-entry-matched'
      ? {...evidence, beforeFocus: recovered.beforeFocus, afterFocus: recovered.afterFocus} : evidence;
  })};
}
