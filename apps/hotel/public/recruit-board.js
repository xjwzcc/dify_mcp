'use strict';
// 教师端“招聘评分”：把招聘管理五环节的评分数据画成图表，并生成分析建议。
(function(){
  const RS = () => window.RecruitScore;
  const style = document.createElement('style');
  style.textContent = `
  .rb-grid{display:grid;grid-template-columns:1.1fr .9fr;gap:14px;margin-bottom:14px}
  @media(max-width:1000px){.rb-grid{grid-template-columns:1fr}}
  .rb-bars{display:flex;flex-direction:column;gap:11px;margin-top:6px}
  .rb-row{display:grid;grid-template-columns:96px 1fr 46px 58px;align-items:center;gap:10px;font-size:14px}
  .rb-row>span{color:#41545e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rb-track{height:14px;border-radius:7px;background:#edf2f3;overflow:hidden}
  .rb-track i{display:block;height:100%;border-radius:7px;background:linear-gradient(90deg,#1a8d7c,#12796c);transition:width .4s}
  .rb-row b{font-size:15px;color:#203541;text-align:right;font-variant-numeric:tabular-nums}
  .rb-row small{font-size:13px;color:#8a9aa2;text-align:right}
  .rb-radar{width:100%;max-width:330px;display:block;margin:0 auto}
  .rb-radar .grid{fill:none;stroke:#e4ebed}
  .rb-radar .axis{stroke:#e4ebed}
  .rb-radar .shape{fill:#12796c22;stroke:#12796c;stroke-width:2}
  .rb-radar text{font-size:12.5px;fill:#5c6f79}
  .rb-radar .val{font-weight:700;fill:#12796c}
  .rb-stat{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:14px}
  @media(max-width:900px){.rb-stat{grid-template-columns:repeat(2,1fr)}}
  .rb-stat .card{padding:16px 18px}
  .rb-stat .metric{font-size:29px;margin-top:4px}
  .rb-score{font-weight:700;font-variant-numeric:tabular-nums}
  .rb-good{color:#12796c}.rb-mid{color:#94600f}.rb-low{color:#ba4750}.rb-none{color:#a7b4ba;font-weight:400}
  .rb-advice{display:flex;flex-direction:column;gap:9px;margin-top:4px}
  .rb-advice div{display:flex;gap:9px;padding:11px 13px;border-radius:8px;background:#f5f8f9;font-size:14px;line-height:1.7;color:#3c5059}
  .rb-advice div:before{content:'';width:3px;border-radius:2px;background:#12796c;flex:none}
  .rb-advice div.warn{background:#fdf3f1}.rb-advice div.warn:before{background:#ba4750}
  .rb-advice div.tip{background:#fdf8ee}.rb-advice div.tip:before{background:#d5aa61}
  .rb-advice b{color:#203541;display:block;font-size:14px}
  .rb-advice p{margin:2px 0 0;font-size:13.5px;color:#5c6f79;line-height:1.7}
  .rb-dims{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:6px}
  .rb-dim{background:#f7fafb;border-radius:9px;padding:12px 14px}
  .rb-dim h4{margin:0 0 8px;font-size:14px;color:#203541;display:flex;justify-content:space-between;gap:8px}
  .rb-dim h4 b{font-size:14.5px}
  .rb-dimrow{display:grid;grid-template-columns:1fr auto;gap:6px 8px;align-items:center;font-size:13px;color:#5c6f79;margin:7px 0}
  .rb-dimrow .rb-track{grid-column:1/-1;height:7px;border-radius:4px}
  .rb-dimrow .rb-track i{border-radius:4px}
  .rb-dimrow span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rb-dimrow em{font-style:normal;text-align:right;font-variant-numeric:tabular-nums}
  .rb-total{display:flex;align-items:baseline;gap:10px;margin:2px 0 10px}
  .rb-total b{font-size:40px;line-height:1.1;color:#12796c}
  .rb-total span{font-size:13px;color:#72838b}
  .rb-total i{font-style:normal;margin-left:auto;font-size:13px;color:#72838b}
  .rb-hint{font-size:13px;color:#8a9aa2;margin-top:10px}
  .rb-mini{display:flex;gap:3px}
  .rb-mini i{flex:1;height:5px;border-radius:3px;background:#e6edee}
  .rb-mini i.on{background:#12796c}
  `;
  document.head.append(style);

  const pct = v => (typeof v === 'number' ? Math.round(v) : null);
  const cls = v => v === null || v === undefined ? 'rb-none' : v >= 85 ? 'rb-good' : v >= 70 ? 'rb-mid' : 'rb-low';
  function ensure(row) {
    if (!row.recruit && typeof db !== 'undefined' && db.students && db.students[row.id] && db.students[row.id].state) {
      row.recruit = RS().summary(db.students[row.id].state.recruitmentV4);
    }
    return row.recruit;
  }
  function rows() {
    const list = typeof ranking === 'function' ? ranking() : [];
    list.forEach(ensure);
    return list;
  }
  function stageStats(list) {
    return RS().STAGES.map(st => {
      const vals = [];
      const dims = new Map();
      list.forEach(r => {
        const s = r.recruit && r.recruit.stages.find(x => x.key === st.key);
        if (!s) return;
        if (typeof s.score === 'number') vals.push(s.score);
        (s.dims || []).forEach(d => {
          const item = dims.get(d.label) || { label: d.label, sum: 0, max: 0, n: 0 };
          item.sum += d.score; item.max += d.max; item.n++;
          dims.set(d.label, item);
        });
      });
      return {
        key: st.key, label: st.label, short: st.short,
        avg: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null,
        count: vals.length,
        dims: [...dims.values()].map(d => ({ label: d.label, score: Math.round(d.sum / d.n), max: Math.round(d.max / d.n) }))
      };
    });
  }
  function classBoard(list) {
    const stages = stageStats(list);
    const overalls = list.map(r => r.recruit && r.recruit.overall).filter(v => typeof v === 'number');
    const done = stages.filter(s => s.avg !== null);
    return {
      started: done.length > 0,
      overall: overalls.length ? Math.round(overalls.reduce((a, b) => a + b, 0) / overalls.length) : null,
      submitted: done.length,
      counts: {},
      stages: stages.map(s => ({ ...s, score: s.avg, submitted: s.avg !== null }))
    };
  }
  function radar(stages, size = 300) {
    const cx = size / 2, cy = size / 2 + 4, R = size / 2 - 46, step = Math.PI * 2 / Math.max(1, stages.length);
    const pt = (i, v) => {
      const a = -Math.PI / 2 + i * step;
      return [cx + Math.cos(a) * R * Math.max(0, Math.min(100, v)) / 100, cy + Math.sin(a) * R * Math.max(0, Math.min(100, v)) / 100];
    };
    const rings = [25, 50, 75, 100].map(v => `<polygon class="grid" points="${stages.map((_, i) => pt(i, v).join(',')).join(' ')}"/>`).join('');
    const axes = stages.map((_, i) => {
      const [x, y] = pt(i, 100);
      return `<line class="axis" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`;
    }).join('');
    const points = stages.map((s, i) => pt(i, s.score || 0).join(',')).join(' ');
    const dots = stages.map((s, i) => {
      const [x, y] = pt(i, s.score || 0);
      return `<circle cx="${x}" cy="${y}" r="3" fill="#12796c"/>`;
    }).join('');
    const labels = stages.map((s, i) => {
      const a = -Math.PI / 2 + i * step;
      const x = cx + Math.cos(a) * (R + 26), y = cy + Math.sin(a) * (R + 22);
      const anchor = Math.abs(Math.cos(a)) < 0.2 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
      return `<text x="${x}" y="${y}" text-anchor="${anchor}">${s.short}<tspan class="val" dx="4">${Number.isFinite(s.score) ? s.score : '—'}</tspan></text>`;
    }).join('');
    return `<svg class="rb-radar" viewBox="0 0 ${size} ${size}" role="img" aria-label="五环节评分雷达图">${rings}${axes}<polygon class="shape" points="${points}"/>${dots}${labels}</svg>`;
  }
  function adviceList(list) {
    return `<div class="rb-advice">${list.map(a => `<div class="${a.tone || ''}"><div><b>${esc(a.title)}</b><p>${esc(a.text)}</p></div></div>`).join('')}</div>`;
  }
  function dimsHtml(stages) {
    const filled = stages.filter(s => s.dims && s.dims.length);
    if (!filled.length) return '<p class="rb-hint">尚未提交评分，提交后显示各维度得分。</p>';
    return `<div class="rb-dims">${filled.map(s => `<div class="rb-dim"><h4><span>${s.label}</span><b class="${cls(typeof s.score === 'number' ? s.score : s.avg)}">${typeof s.score === 'number' ? s.score : (s.avg ?? '—')}</b></h4>${s.dims.map(d => `<div class="rb-dimrow"><span title="${esc(d.label)}">${esc(d.label)}</span><em class="${cls(d.max ? d.score / d.max * 100 : 0)}">${d.score}/${d.max}</em><div class="rb-track"><i style="width:${d.max ? d.score / d.max * 100 : 0}%"></i></div></div>`).join('')}</div>`).join('')}</div>`;
  }
  function bars(stages) {
    return `<div class="rb-bars">${stages.map(s => `<div class="rb-row"><span>${s.label}</span><div class="rb-track"><i style="width:${s.avg ?? 0}%"></i></div><b class="${cls(s.avg)}">${s.avg ?? '—'}</b><small>${s.count ? s.count + '人' : '未提交'}</small></div>`).join('')}</div>`;
  }
  function countsLine(board) {
    const c = board.counts;
    if (!c || !c.screeningDecided && !c.invitations && !c.selectionSaved) return '';
    return `<p class="rb-hint">过程数据：简历筛选 ${c.screeningDecided}/10（A ${c.screeningA} · B ${c.screeningB} · C ${c.screeningC}） · 邀约 ${c.invitations} 人 · 两份问卷完成 ${c.measurementsDone} 人 · 甄选记录 ${c.selectionSaved} 条 · Offer ${c.offers} 人 · 到岗 ${c.onboarded} 人</p>`;
  }
  function panel(board, opts) {
    const o = opts || {};
    const band = RS().band(board.overall);
    const advice = RS().advice(board, { skipCounts: !!o.classView });
    return `<div class="rb-total"><b>${board.overall === null ? '—' : board.overall}</b><span>总分 / 100 · ${band.label}</span><i>已提交 ${board.submitted}/5 个环节</i></div>
      <div class="rb-grid"><section class="card"><h3>五环节得分</h3>${bars(board.stages.map(s => ({ ...s, avg: (Number.isFinite(s.score) ? s.score : (Number.isFinite(s.avg) ? s.avg : null)) })))}${countsLine(board)}</section><section class="card"><h3>能力雷达</h3>${radar(board.stages.map(s => ({ ...s, score: (Number.isFinite(s.score) ? s.score : (Number.isFinite(s.avg) ? s.avg : null)) })))}</section></div>
      <section class="card"><h3>分析建议</h3>${adviceList(advice)}</section>
      <section class="card"><h3>评分维度明细</h3>${dimsHtml(board.stages.map(s => ({ ...s, score: (Number.isFinite(s.score) ? s.score : (Number.isFinite(s.avg) ? s.avg : null)) })))}</section>`;
  }
  window.recruitViewerHtml = function(s) {
    const board = RS().build(s.recruitmentV4);
    return `<div class="rb-view">${panel(board)}</div>`;
  };
  window.openRecruitDetail = function(id) {
    const row = rows().find(r => r.id === id);
    if (!row || !row.recruit || !row.recruit.started) { toast('该学生尚未开始招聘实训'); return; }
    const board = { ...row.recruit, stages: row.recruit.stages.map(s => ({ ...s, score: s.score })) };
    modal('招聘评分 · ' + row.name, panel(board), null, '关闭', { wide: true });
  };
  window.exportRecruitScores = function() {
    const list = rows();
    const head = ['学号', '姓名', ...RS().STAGES.map(s => s.label), '总分', '提交环节', '筛选完成', '邀约人数', '测评完成', '甄选记录', 'Offer', '到岗'];
    const body = list.map(r => {
      const b = r.recruit || {};
      const c = b.counts || {};
      return [r.id, r.name, ...RS().STAGES.map(st => (b.stages || []).find(x => x.key === st.key)?.score ?? ''), b.overall ?? '', b.submitted ?? 0, c.screeningDecided ?? 0, c.invitations ?? 0, c.measurementsDone ?? 0, c.selectionSaved ?? 0, c.offers ?? 0, c.onboarded ?? 0];
    });
    download('吴山苑酒店_招聘评分明细.csv', '\ufeff' + [head, ...body].map(row => row.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  };
  window.renderRecruitBoard = function() {
    if (!session || !session.teacher) { go('dashboard'); return; }
    const list = rows();
    const board = classBoard(list);
    const band = RS().band(board.overall);
    const doneStudents = list.filter(r => r.recruit && r.recruit.overall !== null).length;
    const weak = board.stages.filter(s => s.avg !== null).sort((a, b) => a.avg - b.avg)[0];
    const advice = RS().advice(board, { skipCounts: true });
    const common = [];
    board.stages.forEach(st => (st.dims || []).forEach(d => { if (d.max && d.score / d.max < 0.7) common.push({ stage: st.label, ...d }); }));
    common.sort((a, b) => a.score / a.max - b.score / b.max);
    const commonHtml = common.length
      ? `<div class="rb-advice">${common.slice(0, 3).map(d => `<div class="tip"><div><b>共性问题：${d.stage} · ${esc(d.label)}</b><p>班级均分 ${d.score}/${d.max}。${esc((RS().DIM_HINTS[d.label] || '建议在课堂上集中讲评该维度的评分要求。'))}</p></div></div>`).join('')}</div>`
      : '<p class="rb-hint">各维度均分未见明显短板，可把课堂时间放在个体差异与证据质量上。</p>';
    $('#content').innerHTML = title('招聘管理', '', '<button class="secondary" onclick="exportRecruitScores()">导出评分明细</button>') +
      `<div class="rb-stat">${[
        ['参与学生', doneStudents + ' / ' + list.length, '已产生招聘评分 / 已注册'],
        ['班级平均分', board.overall === null ? '—' : board.overall, band.label + ' · 五环节均分'],
        ['环节完成度', board.submitted + ' / 5', '班级层面已产生评分的环节'],
        ['最弱环节', weak ? weak.label : '—', weak ? '均分 ' + weak.avg + '，建议课堂重点讲评' : '尚无数据']
      ].map(([l, v, h]) => `<div class="card"><div class="label">${l}</div><div class="metric">${v}</div><div class="muted smalltext">${h}</div></div>`).join('')}</div>` +
      `<div class="rb-grid"><section class="card"><h3>五环节班级平均分</h3>${bars(board.stages)}<p class="rb-hint">每环节满分 100，按已提交该环节评分的学生取平均；右侧为提交人数。</p></section><section class="card"><h3>班级能力雷达</h3>${radar(board.stages)}<p class="rb-hint">雷达形状越接近正五边形，说明五环节发展越均衡。</p></section></div>` +
      `<section class="card"><h3>班级分析建议</h3>${adviceList(advice)}${commonHtml}</section>` +
      `<section class="card"><h3>学生评分明细</h3><div class="tablewrap"><table><thead><tr><th>学生</th>${RS().STAGES.map(s => `<th>${s.label}</th>`).join('')}<th>总分</th><th>水平</th><th>操作</th></tr></thead><tbody>${list.length ? list.map(r => {
        const b = r.recruit;
        return `<tr><td>${esc(r.name)}<br><span class="muted smalltext">${esc(r.id)}</span></td>${RS().STAGES.map(st => { const v = b && b.stages ? b.stages.find(x => x.key === st.key)?.score : null; return `<td class="rb-score ${cls(v)}">${v ?? '—'}</td>`; }).join('')}<td class="rb-score ${cls(b && b.overall)}">${b && b.overall !== null ? b.overall : '—'}</td><td>${b && b.overall !== null ? RS().band(b.overall).label : '未开始'}</td><td><button class="small secondary" onclick="openRecruitDetail('${esc(r.id)}')">查看图表</button></td></tr>`;
      }).join('') : '<tr><td colspan="9" class="empty">尚无学生记录</td></tr>'}</tbody></table></div></section>` +
      `<section class="card"><div class="row between"><div><h3>学生操作明细</h3><p class="muted smalltext">每个招聘环节的得分和学生实际完成的业务操作；用于课堂讲评与个体辅导。</p></div><button class="small secondary" onclick="go('teacher')">课堂管理</button></div>${window.recruitOverviewHtml ? window.recruitOverviewHtml(list) : '<p class="muted">招聘操作明细尚未加载。</p>'}</section>`;
    if (typeof addTeachingFooter === 'function') addTeachingFooter();
  };
})();
