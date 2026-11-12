import {DECISIONS, SOURCE_LABELS, REVIEW_SCHEMA, selectCases, filterCases, normalizeReview, countReviews, exportRows, parseReviews, mergeOriginalEvidence} from './model.mjs';
import {annotationHtml, nativeHtml, speechLines} from './presentation.mjs';

const APP = document.querySelector('#review');
const STORAGE_KEY = 'ltl-ui-nonduplicate-manual-reviews-v1';
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/gu, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
})[character]);
const json = value => escapeHtml(JSON.stringify(value, null, 2));
const assetUrl = path => '../ltl-ui-combined-error-review/' + path;
const percent = value => value === null ? '—' : (100 * value).toFixed(1) + '%';
let cases = [];
let reviews = {};
let filtered = [];
let currentId = null;
let evidenceSupplement = {};
const filters = {website: '', dataset: '', property: '', replay: '', status: '', search: '', capture: '', native: '', sourceDecision: ''};

function toast(message, error = false) {
  document.querySelector('.toast')?.remove();
  const node = document.createElement('div');
  node.className = 'toast' + (error ? ' error' : '');
  node.setAttribute('role', 'status');
  node.textContent = message;
  document.body.append(node);
  setTimeout(() => node.remove(), 4500);
}

function loadReviews() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const known = new Set(cases.map(row => row.id));
    for (const [id, value] of Object.entries(saved)) {
      const review = normalizeReview(value);
      if (known.has(id) && review) reviews[id] = review;
    }
  } catch { toast('无法读取浏览器标注；本页将从未标注状态开始。', true); }
}

function saveReviews() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews)); }
  catch { toast('浏览器未能保存标注，请立即导出 JSONL 保存当前进度。', true); }
}

function updateReview(id, patch) {
  const value = normalizeReview({...reviews[id], ...patch, updatedAt: new Date().toISOString()});
  if (value) reviews[id] = value;
  else delete reviews[id];
  saveReviews();
}

function choices(values, selected) {
  return [...new Set(values)].sort().map(value =>
    '<option value="' + escapeHtml(value) + '"' + (value === selected ? ' selected' : '') + '>' + escapeHtml(value) + '</option>').join('');
}

function focusLabel(focus) {
  if (!focus) return '未记录 DOM 焦点';
  if (!focus.element) return '焦点类型：' + (focus.kind || '未记录');
  return [focus.element.tag, focus.element.role, focus.element.name].filter(Boolean).join(' · ');
}

function screenshot(title, path, focus, row, evidence) {
  if (!path) return '<section class="evidence-card"><h3>' + title + '</h3><p>未打包此截图。</p></section>';
  const box = focus?.focusBox;
  const overlay = box ? '<span class="focus-box" style="left:' + Number(box.x) + '%;top:' + Number(box.y) + '%;width:' + Number(box.width) + '%;height:' + Number(box.height) + '%"></span>' : '';
  const url = escapeHtml(assetUrl(path));
  return '<section class="evidence-card"><h3>' + title + '</h3><a href="' + url + '" target="_blank" rel="noopener"><div class="shot"><img loading="lazy" src="' + url + '" alt="' + escapeHtml(row.id + ' ' + evidence.replay + ' ' + title) + '">' + overlay + '</div></a><p class="focus-label">' + escapeHtml(focusLabel(focus)) + '</p></section>';
}

function evidenceHtml(row) {
  return (row.evidence || []).map(evidence => {
    const position = evidence.actionIndex ?? evidence.interactionEventId;
    const meta = [evidence.replay, evidence.actionLabel, position !== undefined ? 'action / event ' + position : '', evidence.attemptId || evidence.attempt].filter(Boolean).join(' · ');
    return '<section class="analysis-card"><h3>动作前后证据 · ' + escapeHtml(evidence.replay) + '</h3><p class="evidence-meta">' + escapeHtml(meta) + '</p><div class="evidence-grid">'
      + screenshot('动作前', evidence.beforeImage, evidence.beforeFocus, row, evidence)
      + screenshot('动作后', evidence.afterImage, evidence.afterFocus, row, evidence)
      + '</div><div class="action-arrow">Before → ' + escapeHtml(evidence.actionLabel) + ' → After</div>'
      + (evidence.propertySnapshots?.length ? '<details><summary>LTL property 触发快照</summary><pre class="transcript">' + json(evidence.propertySnapshots) + '</pre></details>' : '')
      + (evidence.beforeFocus || evidence.afterFocus ? '<details><summary>DOM 焦点原始记录</summary><pre class="transcript">' + json({before: evidence.beforeFocus, after: evidence.afterFocus}) + '</pre></details>' : '')
      + '</section>';
  }).join('');
}

function speechPanel(title, text) {
  const content = speechLines(text).join('\n') || '此阶段窗口为空；请结合本条记录的其他播报窗口。';
  return '<section><h4>' + title + '</h4><pre class="transcript">' + escapeHtml(content) + '</pre></section>';
}

function replayHtml(row) {
  const supplement = evidenceSupplement[row.id];
  const hasSpeech = entry => speechLines(entry.beforeSpeech).length || speechLines(entry.afterSpeech).length || speechLines(entry.contextSpeech).length || speechLines(entry.sessionSpeech).length;
  const recorded = supplement?.replayEvidence || [];
  const entries = recorded.filter(hasSpeech);
  if (!entries.length) return speechLines(supplement?.native?.speech).length ? '' : '<section class="analysis-card"><h3>Screen reader transcript</h3><p>现有归档中未找到本案例的非空读屏文字。</p><p class="evidence-meta">' + (supplement?.native?.status === 'NOT_RUN' ? '当前原生回放尚未运行。' : '') + '缺失记录不表示屏幕阅读器没有播报。</p></section>';
  return entries.map(entry => '<section class="analysis-card legacy-evidence"><h3>旧补充 Orca 重放 · ' + escapeHtml(entry.recordedAt || '') + '</h3>'
    + '<p><strong>' + escapeHtml(entry.status) + '</strong> · ' + escapeHtml(entry.matchDescription || '状态匹配程度未确认') + '</p>'
    + '<p class="evidence-meta">原始历史运行未采集读屏；这是旧 CDP / 焦点修复路径的补充文字，不能替代当前原生轨迹验证。选取已有可用记录中的一次。' + escapeHtml(entry.limitation || '') + '</p>'
    + (speechLines(entry.contextSpeech).length ? speechPanel('目标动作前的最近播报 · 旧补充上下文', entry.contextSpeech) + '<p class="evidence-meta">来自同次旧补充重放的目标前采集记录，未逐动作关联。</p>' : '')
    + (speechLines(entry.sessionSpeech).length ? speechPanel('同次采集最近 5 条播报 · 时间归属未确定', entry.sessionSpeech) + '<p class="evidence-meta">此记录未提供目标按键时间分界；这些文字可能包含启动、前缀或后续播报，不作为目标动作已执行的证据。</p>' : '')
    + '<div class="transcript-grid">' + (speechLines(entry.beforeSpeech).length ? speechPanel('动作前 transcript', entry.beforeSpeech) : '') + speechPanel('目标动作后 transcript', entry.afterSpeech) + '</div>'
    + '<div class="transcript-grid"><section><h4>重放动作前 focus</h4><pre class="transcript">' + json(entry.beforeFocus || null) + '</pre></section><section><h4>重放动作后 focus</h4><pre class="transcript">' + json(entry.afterFocus || null) + '</pre></section></div>'
    + (entry.beforeImage && entry.afterImage ? '<div class="replay-images"><a href="' + escapeHtml(entry.beforeImage) + '" target="_blank" rel="noopener">重放动作前截图 ↗</a> · <a href="' + escapeHtml(entry.afterImage) + '" target="_blank" rel="noopener">重放动作后截图 ↗</a></div>' : '')
    + (entry.details ? '<details><summary>状态匹配与重建记录</summary><pre class="transcript">' + json(entry.details) + '</pre></details>' : '') + '</section>').join('');
}

function summaryTable() {
  const groups = [['全部待复核案例', cases], ['当前筛选', filtered]];
  return '<div class="analysis-wrap"><table><caption>本次人工复核统计</caption><thead><tr><th>范围</th><th>总数</th><th>TP</th><th>FP</th><th>Duplicate</th><th>Unsure</th><th>未标注</th><th>TP / (TP + FP)</th><th>完成率</th></tr></thead><tbody>'
    + groups.map(([label, rows]) => {
      const count = countReviews(rows, reviews);
      return '<tr><th>' + label + '</th><td>' + count.total + '</td><td>' + count.correct + '</td><td>' + count['false-positive'] + '</td><td>' + count.duplicate + '</td><td>' + count.unsure + '</td><td>' + count.unreviewed + '</td><td>' + percent(count.correct + count['false-positive'] ? count.correct / (count.correct + count['false-positive']) : null) + '</td><td>' + percent(count.total ? (count.total - count.unreviewed) / count.total : null) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}

function render() {
  const selected = filtered.find(item => item.id === currentId) || filtered[0];
  const row = selected ? mergeOriginalEvidence(selected, evidenceSupplement[selected.id]) : null;
  currentId = row?.id || null;
  if (currentId) history.replaceState(null, '', '#' + encodeURIComponent(currentId));
  const count = countReviews(cases, reviews);
  const reviewed = count.total - count.unreviewed;
  const saved = reviews[currentId] || {};
  const position = filtered.findIndex(item => item.id === currentId);
  const sidebar = '<aside class="sidebar"><div class="progress-track" role="progressbar" aria-label="人工复核完成进度" aria-valuemin="0" aria-valuemax="' + cases.length + '" aria-valuenow="' + reviewed + '"><div class="progress-fill" style="width:' + 100 * reviewed / cases.length + '%"></div></div><div class="summary"><strong>' + reviewed + '/' + cases.length + ' 已复核</strong><span>' + filtered.length + ' 条显示</span></div><div class="filters">'
    + '<label>搜索<input type="search" data-filter="search" value="' + escapeHtml(filters.search) + '" placeholder="ID、路径、元素、notes…"></label>'
    + '<label>网站<select data-filter="website"><option value="">全部网站</option>' + choices(cases.map(item => item.website), filters.website) + '</select></label>'
    + '<label>数据来源<select data-filter="dataset"><option value="">全部来源</option><option value="R">最新 FP-fix rerun · 250 条</option><option value="H">历史 cross-replay · 243 条</option></select></label>'
    + '<label>原有标记<select data-filter="sourceDecision"><option value="">全部标记</option><option value="correct">TP · 424 条</option><option value="false-positive">FP · 69 条</option></select></label>'
    + '<label>当前原生回放<select data-filter="native"><option value="">全部状态</option><option value="REPLAYED_STATE_MATCHED">匹配 · 29 条</option><option value="STATE_DIVERGED">偏离 · 2 条</option><option value="NOT_RUN">未运行 · 462 条</option></select></label>'
    + '<label>LTL property<select data-filter="property"><option value="">全部 properties</option>' + choices(cases.map(item => item.property), filters.property) + '</select></label>'
    + '<label>Replay<select data-filter="replay"><option value="">全部 replays</option>' + choices(cases.flatMap(item => item.replays), filters.replay) + '</select></label>'
    + '<label>旧补充读屏证据<select data-filter="capture"><option value="">全部案例</option><option value="transcript">有旧 transcript</option><option value="completed">旧 harness 已完成</option><option value="attempted">已尝试旧补充重放</option><option value="missing">尚无旧 transcript</option></select></label>'
    + '<label>本次复核状态<select data-filter="status"><option value="">全部状态</option><option value="unreviewed">未标注</option>' + Object.entries(DECISIONS).map(([value, label]) => '<option value="' + value + '">' + label + '</option>').join('') + '</select></label>'
    + '</div><div class="filter-actions"><p class="progress-count">快捷键：1–4 标注 · ← → 切换</p><button type="button" data-reset>重置筛选</button></div><ul class="case-list" aria-label="案例列表">'
    + filtered.map(item => '<li><button type="button" data-case="' + escapeHtml(item.id) + '" aria-current="' + (item.id === currentId) + '"><span class="case-id">' + escapeHtml(item.id) + '<span class="status-dot ' + (reviews[item.id]?.decision || '') + '" aria-label="' + escapeHtml(DECISIONS[reviews[item.id]?.decision] || '未标注') + '">●</span></span><span class="case-sub">' + escapeHtml(item.website + ' · ' + item.property) + '</span><span class="case-sub">' + escapeHtml(item.route) + '</span></button></li>').join('')
    + '</ul></aside>';
  let detail = '<section class="content" id="case-detail" tabindex="-1">';
  if (!row) detail += '<div class="empty"><h2>没有符合筛选条件的案例</h2><p>可在左侧重置筛选，或切换网站、property 与复核状态。</p></div>';
  else {
    detail += '<header class="case-header"><h2>' + escapeHtml(row.id + ' · ' + row.website) + '</h2><div class="chips"><span class="chip">' + escapeHtml(row.property) + '</span><span class="chip">' + (row.dataset === 'R' ? '最新 FP-fix rerun' : '历史 cross-replay') + '</span>' + row.replays.map(replay => '<span class="chip">' + escapeHtml(replay) + '</span>').join('') + '</div><p class="task">' + escapeHtml(row.route) + '</p><p class="identity">' + escapeHtml(row.identity) + '</p></header>'
      + '<section class="review-card"><p class="manual-summary">本次人工复核：' + escapeHtml(DECISIONS[saved.decision] || '未标注') + '。下方选择不会修改原始 LTL 标注。</p><div class="decision-row">' + Object.entries(DECISIONS).map(([value, label], index) => '<button type="button" data-decision="' + value + '" aria-pressed="' + (saved.decision === value) + '">' + (index + 1) + '. ' + label + '</button>').join('') + '</div><label class="note-label">人工复核备注<textarea data-note placeholder="记录判定理由、重复项 ID 或待确认的证据…">' + escapeHtml(saved.note) + '</textarea></label><div class="navigation"><button type="button" data-nav="previous">← 上一条</button><span>' + (position + 1) + ' / ' + filtered.length + '</span><button type="button" data-nav="next">下一条 →</button></div><button type="button" data-clear>清除本条复核</button></section>'
      + annotationHtml(row)
      + evidenceHtml(row)
      + nativeHtml(evidenceSupplement[row.id]?.native)
      + replayHtml(row)
      + '<section class="analysis-card"><h3>原有判定与说明</h3><details><summary>展开原有标签与 notes（独立于本次人工复核）</summary><p><strong>原有标签：' + escapeHtml(SOURCE_LABELS[row.decision]) + '</strong></p><p class="annotation-note">' + escapeHtml(row.note || '历史文件未附原始 note。') + '</p><p class="evidence-meta">' + escapeHtml(row.humanConfirmed ? '此案例含用户人工确认记录。' : row.dataset === 'R' ? '已有 AI 标注，尚非人工确认的 ground truth。' : '历史文件未逐条记录 reviewer / origin。') + '</p>' + (row.humanConfirmed ? '<pre class="transcript">' + json({humanConfirmed: row.humanConfirmed, reviewer: row.reviewer, annotationOrigin: row.annotationOrigin, updatedAt: row.updatedAt}) + '</pre>' : '') + '</details>'
      + (row.supplement ? '<details><summary>已有 AI 机制复核说明</summary><p><strong>' + escapeHtml(row.supplement.categoryLabel) + '</strong></p><p class="annotation-note">' + escapeHtml(row.supplement.finding) + '</p><pre class="transcript">' + json(row.supplement.sourceReferences || []) + '</pre></details>' : '')
      + '<details><summary>触发定位与源码依据</summary><pre class="transcript">' + json({triggerReferences: row.triggerReferences || [], source: row.source || null, identity: row.identity, sourceFile: row.sourceFile, updatedAt: row.updatedAt}) + '</pre></details><p class="evidence-meta">截图展示视觉状态；DOM 焦点不等于读屏阅读位置。此页不将截图当作屏幕阅读器播报证据。</p></section>';
  }
  APP.innerHTML = '<div class="review-shell">' + sidebar + detail + '</section></div>' + summaryTable();
  for (const field of ['dataset', 'replay', 'status', 'capture', 'native', 'sourceDecision']) APP.querySelector('[data-filter="' + field + '"]').value = filters[field];
  for (const input of APP.querySelectorAll('[data-filter]')) {
    input.addEventListener('change', () => { filters[input.dataset.filter] = input.value; applyFilters(); });
    if (input.type === 'search') input.addEventListener('search', () => { filters.search = input.value; applyFilters(); });
  }
  APP.querySelector('[data-reset]').addEventListener('click', () => {
    Object.keys(filters).forEach(key => { filters[key] = ''; });
    applyFilters();
  });
  for (const button of APP.querySelectorAll('[data-case]')) button.addEventListener('click', () => {
    currentId = button.dataset.case;
    render();
    APP.querySelector('#case-detail').focus();
  });
  if (!row) return;
  for (const button of APP.querySelectorAll('[data-decision]')) button.addEventListener('click', () => decide(button.dataset.decision));
  APP.querySelector('[data-note]').addEventListener('input', event => updateReview(row.id, {note: event.target.value}));
  for (const button of APP.querySelectorAll('[data-nav]')) button.addEventListener('click', () => move(button.dataset.nav === 'next' ? 1 : -1));
  APP.querySelector('[data-clear]').addEventListener('click', () => { delete reviews[row.id]; saveReviews(); applyFilters(); });
}

function applyFilters() {
  filtered = filterCases(cases, filters, reviews).filter(row => {
    if (filters.native && evidenceSupplement[row.id]?.native?.status !== filters.native) return false;
    const entries = evidenceSupplement[row.id]?.replayEvidence || [];
    const transcript = entries.some(entry => speechLines(entry.beforeSpeech).length || speechLines(entry.afterSpeech).length || speechLines(entry.contextSpeech).length || speechLines(entry.sessionSpeech).length);
    return !filters.capture || (filters.capture === 'transcript' ? transcript : filters.capture === 'completed' ? entries.some(entry => entry.harnessSuccessful === true) : filters.capture === 'attempted' ? entries.length > 0 : !transcript);
  });
  render();
}

function move(delta) {
  if (!filtered.length) return;
  const index = filtered.findIndex(row => row.id === currentId);
  currentId = filtered[(index + delta + filtered.length) % filtered.length].id;
  render();
}

function decide(decision) {
  if (!currentId) return;
  updateReview(currentId, {decision, note: APP.querySelector('[data-note]').value});
  applyFilters();
}

function exportReviews() {
  const lines = exportRows(cases, reviews).map(row => JSON.stringify(row)).join('\n') + '\n';
  const blob = new Blob([lines], {type: 'application/x-ndjson'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ltl-ui-nonduplicate-review-' + new Date().toISOString().slice(0, 10) + '.jsonl';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('已导出 ' + (cases.length - countReviews(cases, reviews).unreviewed) + '/' + cases.length + ' 条已复核案例。');
}

async function start() {
  const response = await fetch('cases.json');
  if (!response.ok) throw new Error('读取 LTL 数据失败：HTTP ' + response.status);
  const data = await response.json();
  const evidenceResponse = await fetch('evidence.json');
  if (!evidenceResponse.ok) throw new Error('读取 focus / 语音证据索引失败：HTTP ' + evidenceResponse.status);
  const evidenceData = await evidenceResponse.json();
  if (evidenceData.schemaVersion !== 'ltl-ui-nonduplicate-evidence/1') throw new Error('focus / 语音证据格式不匹配。');
  evidenceSupplement = evidenceData.cases;
  cases = selectCases(data);
  if (!cases.length) throw new Error('没有可供复核的非 Duplicate 案例。');
  loadReviews();
  const requested = decodeURIComponent(location.hash.slice(1));
  currentId = cases.some(row => row.id === requested) ? requested : cases[0].id;
  const originalCounts = cases.reduce((count, row) => { count[row.decision] = (count[row.decision] || 0) + 1; return count; }, {});
  document.querySelector('#scope').textContent = data.totalSource.toLocaleString('en-US') + ' 条候选 → 排除 ' + data.excludedDuplicate.toLocaleString('en-US') + ' 条已有 Duplicate → ' + cases.length + ' 条待复核（原标签 ' + (originalCounts.correct || 0) + ' TP · ' + (originalCounts['false-positive'] || 0) + ' FP）';
  const coverage = document.createElement('p');
  coverage.className = 'scope-note';
  const summary = evidenceData.summary;
  coverage.textContent = '原始前后 focus：' + summary.casesWithFocusPair + '/' + cases.length + '。当前原生：31 条完成且有文字，29 匹配 / 2 偏离 / 462 未运行。旧补充流程：' + summary.casesWithSuccessfulHarness + ' 条完成，' + summary.casesWithTranscript + ' 条有采集文字（含前序或同次采集上下文）。两类统计分开；有文字或完成不等于目标动作复现或 TP/FP 已确认。';
  document.querySelector('#scope').after(coverage);
  document.querySelector('#export').disabled = false;
  document.querySelector('#export').addEventListener('click', exportReviews);
  document.querySelector('#import').addEventListener('click', () => document.querySelector('#review-file').click());
  document.querySelector('#review-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const imported = parseReviews(await file.text(), cases);
      Object.assign(reviews, imported);
      saveReviews(); applyFilters();
      toast('已导入 ' + Object.keys(imported).length + ' 条标注。');
    } catch (error) { toast('导入失败：' + error.message, true); }
    event.target.value = '';
  });
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.matches('textarea,input,select,[contenteditable="true"]')) return;
    if (['1', '2', '3', '4'].includes(event.key) && currentId) { event.preventDefault(); decide(Object.keys(DECISIONS)[Number(event.key) - 1]); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); move(event.key === 'ArrowRight' ? 1 : -1); }
  });
  addEventListener('hashchange', () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!cases.some(row => row.id === id)) return;
    Object.keys(filters).forEach(key => { filters[key] = ''; });
    currentId = id; applyFilters();
  });
  applyFilters();
  document.body.dataset.ready = 'true';
}

start().catch(error => {
  APP.innerHTML = '<div class="empty" role="alert"><h2>案例加载失败</h2><p>' + escapeHtml(error.message) + '</p><a href="../ltl-ui-combined-error-review/">打开原始 LTL 合集</a></div>';
  document.body.dataset.error = 'true';
});
