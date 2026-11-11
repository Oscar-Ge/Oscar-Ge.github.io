const esc = value => String(value ?? '').replace(/[&<>"']/gu, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#039;'}[c]));
const json = value => esc(JSON.stringify(value, null, 2));

export function annotationHtml(row) {
  const origin = row.humanConfirmed ? '含人工确认记录' : row.dataset === 'R' ? '已有 AI 标注 · 未经人工确认' : '历史标记 · 逐条 reviewer / origin 未记录';
  return '<section class="analysis-card ai-annotation"><h3>原有标记：' + (row.decision === 'correct' ? 'TP' : 'FP') + '</h3><p class="evidence-meta">' + esc(origin) + '</p>'
    + '<h4>原始原因</h4><p class="annotation-note">' + esc(row.note || '原始原因未记录。') + '</p>'
    + (row.supplement?.finding ? '<h4>后续 AI 机制复核</h4><p class="annotation-note">' + esc(row.supplement.finding) + '</p><p class="evidence-meta">' + esc(row.supplement.reviewer || 'reviewer 未记录') + '</p>' : '')
    + '<details><summary>标记来源</summary><pre class="transcript">' + json({reviewer:row.reviewer, origin:row.annotationOrigin, humanConfirmed:row.humanConfirmed || false, references:row.supplement?.sourceReferences || []}) + '</pre></details></section>';
}

export function nativeHtml(native) {
  if (!native || native.status === 'NOT_RUN') return '<section class="analysis-card native-evidence"><h3>当前原生回放 · NOT_RUN</h3><p>本案例尚未运行当前原生回放。下方若有读屏文字，属于旧补充重放。</p></section>';
  const panel = (title, speech) => '<section><h4>' + title + '</h4><pre class="transcript">' + esc(speech.length ? speech.join('\n') : '此时间窗口未采到文字，不能据此判断没有播报。') + '</pre></section>';
  return '<section class="analysis-card native-evidence"><h3>当前原生回放 · ' + esc(native.status) + '</h3>'
    + '<p>harness 已完成 · 轨迹 ' + esc(native.trajectory.status) + ' · 按键投递 ' + esc(native.keyboard.status) + '</p>'
    + '<p class="annotation-note">' + esc(native.issue || '原生执行历史动作前缀，Orca 旁路采集；状态匹配不代表原 TP/FP 已验证。') + '</p>'
    + '<div class="action-arrow">目标动作：' + esc(native.actionLabel) + '</div>'
    + '<div class="transcript-grid">' + panel('目标前一状态时间窗口', native.beforeSpeech) + panel('目标动作时间窗口', native.afterSpeech) + '</div>'
    + '<p class="evidence-meta">按采集时间窗口关联；Orca 排队播报可能跨动作，不保证动作级因果归属。CDP 按键不经过 Orca 快捷键处理。不录音。</p>'
    + '<div class="transcript-grid"><section><h4>原生动作前 focus</h4><pre class="transcript">' + json(native.beforeFocus) + '</pre></section><section><h4>原生动作后 focus</h4><pre class="transcript">' + json(native.afterFocus) + '</pre></section></div>'
    + '<details><summary>本次完整 transcript（' + native.speech.length + ' 条）</summary><pre class="transcript">' + esc(native.speech.join('\n')) + '</pre></details>'
    + '<details><summary>逐步 action / transcript 与轨迹</summary><pre class="transcript">' + json({trajectory:native.trajectory, keyboard:native.keyboard, steps:native.steps}) + '</pre></details></section>';
}
