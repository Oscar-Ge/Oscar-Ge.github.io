const esc = value => String(value ?? '').replace(/[&<>"']/gu, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#039;'}[c]));
const json = value => esc(JSON.stringify(value, null, 2));

export const speechLines = values => (values || []).filter(value => typeof value === 'string' && value.trim());

function actionLabel(action) {
  if (typeof action === 'string') return action;
  if (action?.PressKey) {
    const {code, modifiers = {}} = action.PressKey;
    return [...['ctrl', 'alt', 'shift', 'meta'].filter(key => modifiers[key]).map(key => key[0].toUpperCase() + key.slice(1)),
      ({9:'Tab', 13:'Enter', 27:'Escape', 32:'Space'}[code] || 'Key ' + code)].join('+');
  }
  return JSON.stringify(action);
}

export function speechContextHtml(native) {
  const preceding = (native.steps || []).slice(0, -1);
  const recent = preceding.slice(-5);
  const hasRecentSpeech = recent.some(step => speechLines(step.speech).length);
  const earlier = hasRecentSpeech ? null : preceding.slice(0, -5).findLast(step => speechLines(step.speech).length);
  const stepHtml = step => '<li><h5>目标前 ' + (preceding.length - preceding.indexOf(step)) + ' 步 · entry '
    + esc(step.entryIndex) + ' · ' + esc(actionLabel(step.action)) + '</h5><pre class="transcript">'
    + esc(speechLines(step.speech).join('\n') || '（本步采集窗口为空）') + '</pre></li>';
  const available = speechLines(native.speech);
  return '<section class="speech-context"><h4>目标动作前 5 步 · action / transcript</h4>'
    + (earlier ? '<p class="evidence-meta">最近 5 步窗口为空，以下同时展示更早最近一次有文字的步骤。</p><ol>' + stepHtml(earlier) + '</ol>' : '')
    + (!hasRecentSpeech && !earlier && available.length ? '<p class="evidence-meta">逐步窗口未包含文字，以下为本次已采集的播报；具体时间归属请参见完整记录。</p><pre class="transcript">' + esc(available.join('\n')) + '</pre>' : '')
    + (recent.length ? '<ol>' + recent.map(stepHtml).join('') + '</ol>' : '') + '</section>';
}

export function annotationHtml(row) {
  const origin = row.humanConfirmed ? '含人工确认记录' : row.dataset === 'R' ? '已有 AI 标注 · 未经人工确认' : '历史标记 · 逐条 reviewer / origin 未记录';
  return '<section class="analysis-card ai-annotation"><h3>原有标记：' + (row.decision === 'correct' ? 'TP' : 'FP') + '</h3><p class="evidence-meta">' + esc(origin) + '</p>'
    + '<h4>原始原因</h4><p class="annotation-note">' + esc(row.note || '原始原因未记录。') + '</p>'
    + (row.supplement?.finding ? '<h4>后续 AI 机制复核</h4><p class="annotation-note">' + esc(row.supplement.finding) + '</p><p class="evidence-meta">' + esc(row.supplement.reviewer || 'reviewer 未记录') + '</p>' : '')
    + '<details><summary>标记来源</summary><pre class="transcript">' + json({reviewer:row.reviewer, origin:row.annotationOrigin, humanConfirmed:row.humanConfirmed || false, references:row.supplement?.sourceReferences || []}) + '</pre></details></section>';
}

export function nativeHtml(native) {
  if (!native || native.status === 'NOT_RUN') return '';
  const after = speechLines(native.afterSpeech);
  const available = speechLines(native.speech);
  return '<section class="analysis-card native-evidence"><h3>Screen reader transcript · 当前原生回放 · ' + esc(native.status) + '</h3>'
    + '<p>harness 已完成 · 轨迹 ' + esc(native.trajectory.status) + ' · 按键投递 ' + esc(native.keyboard.status) + '</p>'
    + '<p class="annotation-note">' + esc(native.issue || '原生执行历史动作前缀，Orca 旁路采集；状态匹配不代表原 TP/FP 已验证。') + '</p>'
    + '<div class="action-arrow">目标动作：' + esc(native.actionLabel) + '</div>'
    + speechContextHtml(native)
    + '<section class="target-speech"><h4>目标动作时间窗口</h4><pre class="transcript">'
    + esc(after.join('\n') || (available.length ? '此目标窗口为空；请结合上方前序播报及下方完整 transcript。' : '本次现有采集记录没有非空 transcript；不能据此判断屏幕阅读器没有播报。')) + '</pre></section>'
    + '<p class="evidence-meta">按采集时间窗口关联；Orca 排队播报可能跨动作，不保证动作级因果归属。CDP 按键不经过 Orca 快捷键处理。不录音。</p>'
    + '<div class="transcript-grid"><section><h4>原生动作前 focus</h4><pre class="transcript">' + json(native.beforeFocus) + '</pre></section><section><h4>原生动作后 focus</h4><pre class="transcript">' + json(native.afterFocus) + '</pre></section></div>'
    + (available.length ? '<details><summary>本次完整 transcript（' + available.length + ' 条）</summary><pre class="transcript">' + esc(available.join('\n')) + '</pre></details>' : '')
    + '<details><summary>逐步 action / transcript 与轨迹</summary><pre class="transcript">' + json({trajectory:native.trajectory, keyboard:native.keyboard, steps:native.steps}) + '</pre></details></section>';
}
