'use strict';
// 课堂总览：把学生端五个招聘模块的成绩与具体操作放到同一张表里。
(function () {
  const style = document.createElement('style');
  style.textContent = `
  .ro-wrap{overflow:auto;border:1px solid var(--line);border-radius:10px}
  .ro-table{width:100%;min-width:1180px;border-collapse:separate;border-spacing:0;table-layout:fixed}
  .ro-table th{background:#eef4f4;color:#33505b;font-size:13.5px;font-weight:700;text-align:left;padding:13px 12px;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:1}
  .ro-table td{padding:13px 12px;border-bottom:1px solid #e8eef0;vertical-align:top;font-size:14px}
  .ro-table tr:last-child td{border-bottom:0}
  .ro-table tbody tr:hover td{background:#f8fbfb}
  .ro-name{width:132px}
  .ro-name b{display:block;font-size:15.5px;color:#203541}
  .ro-name span{display:block;margin-top:3px;font-size:12.5px;color:#8a9aa2}
  .ro-score{display:inline-flex;align-items:baseline;gap:5px;font-size:21px;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}
  .ro-score small{font-size:12px;font-weight:400;color:#8a9aa2}
  .ro-good{color:#12796c}.ro-mid{color:#94600f}.ro-low{color:#ba4750}.ro-none{color:#a7b4ba}
  .ro-op{margin:6px 0 0;font-size:12.8px;line-height:1.65;color:#5c6f79}
  .ro-op b{font-weight:600;color:#3c5059}
  .ro-empty{color:#a7b4ba;font-size:13px}
  .ro-total{width:96px}
  @media(max-width:900px){.ro-table{min-width:1080px}}
  `;
  document.head.append(style);

  const cls = v => (v === null || v === undefined ? 'ro-none' : v >= 85 ? 'ro-good' : v >= 70 ? 'ro-mid' : 'ro-low');
  const rateLabels = {
    screenRate: '简历合格率', invitationRate: '面试邀约率', attendanceRate: '面试到访率',
    interviewRate: '初试合格率', secondRate: '复试合格率', offerRate: 'Offer接受率', entryRate: '入职率'
  };
  function stage(row, key) {
    return (row.recruit && row.recruit.stages || []).find(s => s.key === key) || null;
  }
  function scoreHtml(row, key) {
    const s = stage(row, key);
    if (!s || !s.submitted) return '<span class="ro-empty">未提交评分</span>';
    return `<span class="ro-score ${cls(s.score)}">${s.score}<small>分</small></span>`;
  }
  function jobCell(row) {
    const o = row.recruitOps && row.recruitOps.job;
    if (!o || !o.title) return '<span class="ro-empty">未填写岗位</span>';
    const n = o.headcount ? `${o.headcount}人` : '人数待填';
    const s = stage(row, 'job');
    return scoreHtml(row, 'job') + `<p class="ro-op"><b>${esc(o.title)}</b> · ${esc(n)}<br>${o.published ? '已发布职位' : '岗位草稿'} · ${s && s.submitted ? '岗位说明书已评分' : '待提交评分'}</p>`;
  }
  function channelCell(row) {
    const o = row.recruitOps && row.recruitOps.channel;
    if (!o) return '<span class="ro-empty">未选择渠道</span>';
    const cost = o.submitted ? ` · 预算 ¥${o.cost}` : '';
    return scoreHtml(row, 'channels') + `<p class="ro-op"><b>${o.count} 个渠道</b>${esc(cost)}<br>${o.submitted ? '方案已提交' : '方案待提交'} · 说明 ${o.reasonLength} 字</p>`;
  }
  function screeningCell(row) {
    const o = row.recruitOps && row.recruitOps.screening;
    if (!o) return '<span class="ro-empty">未开始筛选</span>';
    return scoreHtml(row, 'screening') + `<p class="ro-op"><b>已处理 ${o.handled}/10 份</b><br>A ${o.A} · B ${o.B} · C ${o.C}</p>`;
  }
  function selectionCell(row) {
    const o = row.recruitOps && row.recruitOps.selection;
    if (!o) return '<span class="ro-empty">未进入甄选</span>';
    return scoreHtml(row, 'selection') + `<p class="ro-op"><b>邀约 ${o.invites} 人</b> · 双问卷完成 ${o.measured} 人<br>甄选记录 ${o.records} 条 · Offer ${o.offers} · 到岗 ${o.onboarded}</p>`;
  }
  function reportCell(row) {
    const o = row.recruitOps && row.recruitOps.report;
    if (!o) return '<span class="ro-empty">未填写报表</span>';
    const weakest = o.weakest ? (rateLabels[o.weakest] || o.weakest) : '未选择';
    return scoreHtml(row, 'reports') + `<p class="ro-op"><b>七项指标 ${o.filled}/7</b><br>最弱环节：${esc(weakest)}<br>${o.actionLength ? '已填写改进措施' : '改进措施待填'}</p>`;
  }
  function totalCell(row) {
    const b = row.recruit;
    if (!b || b.overall === null || b.overall === undefined) return '<span class="ro-empty">—</span>';
    return `<span class="ro-score ${cls(b.overall)}">${b.overall}<small>分</small></span><p class="ro-op">已提交 ${b.submitted}/5 个模块</p>`;
  }
  window.recruitOverviewHtml = function (rows) {
    const list = (rows || []).slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (!list.length) return '<p class="muted">当前班级还没有学生记录。</p>';
    return `<div class="ro-wrap"><table class="ro-table"><thead><tr><th class="ro-name">学生</th><th>招聘需求</th><th>招聘渠道</th><th>简历筛选</th><th>甄选与录用</th><th>数据报表</th><th class="ro-total">总分</th></tr></thead><tbody>${list.map(r =>
      `<tr><td class="ro-name"><b>${esc(r.name)}</b><span>${esc(r.id)}</span></td><td>${jobCell(r)}</td><td>${channelCell(r)}</td><td>${screeningCell(r)}</td><td>${selectionCell(r)}</td><td>${reportCell(r)}</td><td class="ro-total">${totalCell(r)}</td></tr>`
    ).join('')}</tbody></table></div>`;
  };
})();