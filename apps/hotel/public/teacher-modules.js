'use strict';
// 教师端六个业务模块：和学生端左侧模块一一对应。
// 招聘管理复用 recruit-board.js；其余五个模块共用这里的班级评分、步骤覆盖、个体明细与导出。
(function () {
  const MODULES = {
    schedule: {
      key: 'schedule',
      task: 'task2',
      title: '排班考勤',
      subtitle: '旺季客流、请假清空、夜班补位与加班审批',
      checks: [
        { i: 0, label: '王晓雨本周排班全部改为休', short: '请假清空', hint: '先核对已批准请假，再把对应日期的班次改为休，不能只做口头说明。' },
        { i: 1, label: '在职同事补足周二夜班', short: '夜班补位', hint: '补位要同时检查夜班技能、休息间隔和夜转早冲突。' },
        { i: 2, label: '设置客流与早中夜班最低人数', short: '需求设置', hint: '先根据入住率和服务标准设置早、中、夜班最低人数，再排班。' },
        { i: 3, label: '替班加班登记并填写审批依据', short: '加班审批', hint: '排班不等于加班审批；替班员工的实际加班要单独登记时数和依据。' }
      ],
      ops: ['排班', '请假', '加班', '考勤', '班次', '夜班'],
      summary: o => o ? `需求 ${o.policy ? `${o.policy.occupancy}%入住 / 早${o.policy.early}中${o.policy.middle}夜${o.policy.night}` : '未设置'} · 请假 ${o.leave || 0} 条 · 加班 ${o.overtime || 0} 小时` : ''
    },
    payroll: {
      key: 'payroll',
      task: 'task5',
      title: '薪酬核算',
      subtitle: '考勤、加班、夜班、绩效系数、社保公积金与个税逐项复核',
      checks: [
        { i: 0, label: '3名员工工资项目填写完整', short: '项目完整', hint: '应发、扣项、实发三组项目要逐人填全，不能只填最后实发数。' },
        { i: 1, label: '应发工资与标准一致', short: '应发核对', hint: '应发要拆开岗位工资、绩效、加班和夜班补贴，逐项对照案例条件。' },
        { i: 2, label: '社保、公积金、个税合计正确', short: '扣项核对', hint: '扣项要分别核对社保、公积金和模拟个税，注意计税基数。' },
        { i: 3, label: '实发工资与标准一致', short: '实发核对', hint: '实发 = 应发 − 扣项；差异要回到具体项目找原因。' },
        { i: 4, label: '填写计算过程与差异说明', short: '差异说明', hint: '用不少于20字说明计算过程、差异原因和复核结论。' }
      ],
      ops: ['工资', '复核', '薪酬', '加班', '绩效系数'],
      summary: o => o ? `已复核 ${o.reviewed || 0}/3 人 · 完全一致 ${o.exact || 0} 人 · 差异说明 ${o.notes || 0} 人` : ''
    },
    performance: {
      key: 'performance',
      task: 'task3',
      title: '绩效管理',
      subtitle: 'KPI设计、证据评价、改进面谈与部门校准',
      checks: [
        { i: 0, label: '3项KPI权重合计100%', short: 'KPI权重', hint: 'KPI要对应岗位关键产出，权重合计必须正好100%。' },
        { i: 1, label: '评价、原因、改进措施与面谈记录完整', short: '面谈记录', hint: '评价要引用抽检、投诉、技能测试等事实；改进措施和复盘日期要可执行。' },
        { i: 2, label: '完成客房部校准且A—E合计10人', short: '部门校准', hint: '校准要说明分布依据，A—E五档人数合计应为10人。' }
      ],
      ops: ['绩效', 'KPI', '校准', '面谈', '评价'],
      summary: o => o ? `KPI ${o.kpiCount || 0} 项 / 权重 ${o.weight || 0}% · 校准分布 ${o.calibration || '未完成'}` : ''
    },
    training: {
      key: 'training',
      task: 'task6',
      title: '培训管理',
      subtitle: '岗位—职级培训矩阵、课程报名与培训评估',
      checks: [
        { i: 0, label: '9个岗位—职级组合各配置至少3门培训', short: '矩阵配置', hint: '三个部门 × 员工/主管/经理共9组，每组至少3门课。' },
        { i: 1, label: '员工级覆盖入职、服务沟通、岗位SOP与消防安全', short: '员工级', hint: '员工级要覆盖入职、服务沟通、岗位SOP和消防安全。' },
        { i: 2, label: '主管级覆盖排班督导、绩效面谈与用工合规', short: '主管级', hint: '主管级要覆盖排班督导、绩效面谈和用工合规。' },
        { i: 3, label: '经理级覆盖预算人效、领导力与用工合规', short: '经理级', hint: '经理级要覆盖预算人效、领导力和用工合规。' },
        { i: 4, label: '至少3门课程各有2名以上员工报名并完成评估', short: '课程落地', hint: '培训计划要落到课程报名和评估，不能只停在矩阵表。' }
      ],
      ops: ['培训', '课程', '报名', '评估', '矩阵'],
      summary: o => o ? `培训矩阵 ${o.configured || 0}/9 组 · 已开班 ${o.enrolled || 0} 门` : ''
    },
    relations: {
      key: 'relations',
      task: 'task4',
      title: '员工关系',
      subtitle: '合同续签、调岗、违纪、申诉与离职争议的程序证据',
      checks: [
        { i: 0, label: '完成6名合同到期员工的续签/终止评估', short: '合同评估', hint: '合同评估要写清决策、依据和新合同起止日期。' },
        { i: 1, label: '完成调岗协商、薪酬保护与生效记录', short: '调岗记录', hint: '调岗要留下协商记录、薪酬保护和生效日期。' },
        { i: 2, label: '完成违纪事实、听证、处理与申诉记录', short: '违纪处理', hint: '违纪处理要区分事实、制度、听证、决定和申诉渠道。' },
        { i: 3, label: '完成申诉调查、补救与预防记录', short: '申诉调查', hint: '申诉处理要写调查过程、事实认定、补救和预防措施。' },
        { i: 4, label: '完成离职流程并处理20小时加班争议', short: '离职争议', hint: '离职流程要覆盖通知、交接、结算、证明，并单独处理争议。' }
      ],
      ops: ['合同', '调岗', '违纪', '申诉', '离职', '争议'],
      summary: o => o ? `合同 ${o.contracts || 0}/${o.contractTotal || 6} · 调岗${o.transfer || '待办理'} · 违纪${o.discipline || '待办理'} · 申诉${o.grievance || '待办理'} · 离职 ${o.exitStep || 0}/4` : ''
    }
  };

  const style = document.createElement('style');
  style.textContent = `
  .tm-stat{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:14px}
  @media(max-width:900px){.tm-stat{grid-template-columns:repeat(2,1fr)}}
  .tm-stat .card{padding:16px 18px}
  .tm-stat .metric{font-size:29px;margin-top:4px}
  .tm-grid{display:grid;grid-template-columns:1.1fr .9fr;gap:14px;margin-bottom:14px}
  @media(max-width:1000px){.tm-grid{grid-template-columns:1fr}}
  .tm-bars{display:flex;flex-direction:column;gap:11px;margin-top:6px}
  .tm-row{display:grid;grid-template-columns:minmax(170px,1.35fr) minmax(90px,1fr) 44px 48px;align-items:center;gap:10px;font-size:14px}
  .tm-row>span{color:#41545e;line-height:1.45;white-space:normal}
  .tm-track{height:14px;border-radius:7px;background:#edf2f3;overflow:hidden}
  .tm-track i{display:block;height:100%;border-radius:7px;background:linear-gradient(90deg,#1a8d7c,#12796c);transition:width .4s}
  .tm-row b{font-size:15px;color:#203541;text-align:right;font-variant-numeric:tabular-nums}
  .tm-row small{font-size:13px;color:#8a9aa2;text-align:right}
  .tm-radar{width:100%;max-width:330px;display:block;margin:0 auto}
  .tm-radar .grid{fill:none;stroke:#e4ebed}
  .tm-radar .axis{stroke:#e4ebed}
  .tm-radar .shape{fill:#12796c22;stroke:#12796c;stroke-width:2}
  .tm-radar text{font-size:12.5px;fill:#5c6f79}
  .tm-radar .val{font-weight:700;fill:#12796c}
  .tm-score{font-weight:700;font-variant-numeric:tabular-nums}
  .tm-good{color:#12796c}.tm-mid{color:#94600f}.tm-low{color:#ba4750}.tm-none{color:#a7b4ba;font-weight:400}
  .tm-advice{display:flex;flex-direction:column;gap:9px;margin-top:4px}
  .tm-advice>div{display:flex;gap:9px;padding:11px 13px;border-radius:8px;background:#f5f8f9;font-size:14px;line-height:1.7;color:#3c5059}
  .tm-advice>div:before{content:'';width:3px;border-radius:2px;background:#12796c;flex:none}
  .tm-advice>div.warn{background:#fdf3f1}.tm-advice>div.warn:before{background:#ba4750}
  .tm-advice>div.tip{background:#fdf8ee}.tm-advice>div.tip:before{background:#d5aa61}
  .tm-advice b{color:#203541;display:block;font-size:14px}
  .tm-advice p{margin:2px 0 0;font-size:13.5px;color:#5c6f79;line-height:1.7}
  .tm-total{display:flex;align-items:baseline;gap:10px;margin:2px 0 12px}
  .tm-total b{font-size:40px;line-height:1.1;color:#12796c}
  .tm-total span{font-size:13px;color:#72838b}
  .tm-total i{font-style:normal;margin-left:auto;font-size:13px;color:#72838b}
  .tm-checklist{display:flex;flex-direction:column;gap:8px;margin:8px 0 14px}
  .tm-check{display:grid;grid-template-columns:22px 1fr;gap:8px;padding:9px 11px;border-radius:8px;background:#f7fafb;font-size:13.5px;line-height:1.6}
  .tm-check.ok{background:#eef7f3;color:#215b4f}
  .tm-check b{font-size:15px;color:#12796c}
  .tm-summary{background:#f7fafb;border-radius:8px;padding:12px 14px;font-size:13.5px;line-height:1.8;color:#3c5059;margin:10px 0}
  .tm-log{font-size:13px;color:#5c6f79;line-height:1.8;margin:6px 0}
  .tm-log time{color:#95a4aa;margin-right:8px}
  .tm-hint{font-size:13px;color:#8a9aa2;margin-top:10px}
  .tm-table{table-layout:fixed;width:100%}
  .tm-table th:nth-child(1){width:20%}.tm-table th:nth-child(2){width:15%}.tm-table th:nth-child(3){width:16%}.tm-table th:nth-child(4){width:34%}.tm-table th:nth-child(5){width:15%}
  .tm-table td{overflow-wrap:anywhere;white-space:normal}
  .tm-table th{white-space:normal}
  `;
  document.head.append(style);

  const rows = () => (typeof ranking === 'function' ? ranking() : []);
  const pct = v => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  const cls = v => v === null || v === undefined ? 'tm-none' : v >= 85 ? 'tm-good' : v >= 70 ? 'tm-mid' : 'tm-low';
  const band = v => v === null || v === undefined ? '未提交' : v >= 85 ? '优秀' : v >= 70 ? '合格' : v >= 60 ? '待改进' : '需辅导';
  const cfgOf = key => MODULES[key] || null;
  const taskTitle = key => {
    const t = (typeof taskDefs === 'function' ? taskDefs() : []).find(x => x.id === MODULES[key]?.task);
    return t ? t.title : MODULES[key]?.title || key;
  };

  function checkStates(row, cfg) {
    const arr = (row && row.progress && row.progress[cfg.task]) || [];
    return cfg.checks.map(c => !!arr[c.i]);
  }
  function scoreOf(row, cfg) {
    const v = row && row.results && row.results[cfg.task] && row.results[cfg.task].score;
    return typeof v === 'number' ? v : null;
  }
  function doneCount(row, cfg) {
    return checkStates(row, cfg).filter(Boolean).length;
  }
  function participating(row, cfg) {
    return doneCount(row, cfg) > 0 || scoreOf(row, cfg) !== null;
  }
  function logsFor(row, cfg) {
    const all = (typeof net !== 'undefined' && Array.isArray(net.teacherLogs) && net.teacherLogs.length)
      ? net.teacherLogs
      : (Array.isArray(row.logs) ? row.logs : []);
    return all.filter(l => l && l.student === row.id && cfg.ops.some(k => String(l.action || '').includes(k)));
  }
  function latestFor(row, cfg) {
    const logs = logsFor(row, cfg);
    return logs[0] || null;
  }
  function summaryFor(row, cfg) {
    const o = row.moduleOps && row.moduleOps[cfg.key];
    return o ? cfg.summary(o) : '';
  }
  function stepStats(list, cfg) {
    const active = list.filter(r => participating(r, cfg));
    return cfg.checks.map((c, i) => {
      const n = active.filter(r => checkStates(r, cfg)[i]).length;
      return { label: c.label, short: c.short, hint: c.hint, n, total: active.length, pct: active.length ? pct(n / active.length * 100) : 0 };
    });
  }
  function classView(list, cfg) {
    const submitted = list.map(r => scoreOf(r, cfg)).filter(v => v !== null);
    const active = list.filter(r => participating(r, cfg));
    return {
      total: list.length,
      active: active.length,
      submitted: submitted.length,
      avg: submitted.length ? Math.round(submitted.reduce((a, b) => a + b, 0) / submitted.length) : null,
      steps: stepStats(list, cfg)
    };
  }
  function radar(steps, size = 300) {
    const cx = size / 2, cy = size / 2 + 4, R = size / 2 - 48, step = Math.PI * 2 / Math.max(1, steps.length);
    const pt = (i, v) => {
      const a = -Math.PI / 2 + i * step;
      return [cx + Math.cos(a) * R * Math.max(0, Math.min(100, v)) / 100, cy + Math.sin(a) * R * Math.max(0, Math.min(100, v)) / 100];
    };
    const rings = [25, 50, 75, 100].map(v => `<polygon class="grid" points="${steps.map((_, i) => pt(i, v).join(',')).join(' ')}"/>`).join('');
    const axes = steps.map((_, i) => {
      const [x, y] = pt(i, 100);
      return `<line class="axis" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`;
    }).join('');
    const points = steps.map((s, i) => pt(i, s.pct || 0).join(',')).join(' ');
    const dots = steps.map((s, i) => {
      const [x, y] = pt(i, s.pct || 0);
      return `<circle cx="${x}" cy="${y}" r="3" fill="#12796c"/>`;
    }).join('');
    const labels = steps.map((s, i) => {
      const a = -Math.PI / 2 + i * step;
      const x = cx + Math.cos(a) * (R + 28), y = cy + Math.sin(a) * (R + 22);
      const anchor = Math.abs(Math.cos(a)) < 0.2 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
      return `<text x="${x}" y="${y}" text-anchor="${anchor}">${s.short}<tspan class="val" dx="4">${s.pct}</tspan></text>`;
    }).join('');
    return `<svg class="tm-radar" viewBox="0 0 ${size} ${size}" role="img" aria-label="${steps.length}项步骤完成率雷达图">${rings}${axes}<polygon class="shape" points="${points}"/>${dots}${labels}</svg>`;
  }
  function bars(steps) {
    return `<div class="tm-bars">${steps.map(s => `<div class="tm-row"><span title="${esc(s.label)}">${esc(s.label)}</span><div class="tm-track"><i style="width:${s.pct}%"></i></div><b class="${cls(s.pct)}">${s.pct}%</b><small>${s.n}/${s.total || 0}人</small></div>`).join('')}</div>`;
  }
  function advice(cfg, board) {
    const out = [];
    if (!board.active) {
      out.push({ tone: 'tip', title: '还没有学生开始', text: `建议先布置${cfg.title}的任务，让学生完成第一步；提交评分后这里会显示班级均分和步骤覆盖。` });
      return out;
    }
    if (!board.submitted) {
      out.push({ tone: 'tip', title: `${board.active} 名学生已开始，尚未提交评分`, text: `当前完成度最高的步骤是“${[...board.steps].sort((a, b) => b.pct - a.pct)[0]?.label || '—'}”。提醒学生完成全部步骤后再提交，系统按业务状态结算。` });
    } else if (board.avg < 70) {
      out.push({ tone: 'warn', title: `班级平均分 ${board.avg}，低于合格线`, text: `建议先用一节课讲清${cfg.title}的评分证据要求，再让学生按步骤重做；不要只报最终结果。` });
    } else if (board.avg >= 85) {
      out.push({ title: `班级平均分 ${board.avg}，整体表现良好`, text: `可把课堂重点转向个体差异、证据质量和跨模块联动，例如让高分学生说明自己的判断依据。` });
    } else {
      out.push({ title: `班级平均分 ${board.avg}，基本达到合格要求`, text: `建议针对低分步骤做一次集中讲评，并抽取2—3份学生记录做证据对照。` });
    }
    const weak = [...board.steps].filter(s => s.total).sort((a, b) => a.pct - b.pct)[0];
    if (weak && weak.pct < 70) out.push({ tone: 'warn', title: `最薄弱步骤：${weak.label}`, text: `参与学生完成率 ${weak.pct}%（${weak.n}/${weak.total}）。${weak.hint}` });
    else if (weak) out.push({ tone: 'tip', title: `步骤覆盖较均衡，最低为${weak.label}`, text: `完成率 ${weak.pct}%；可继续关注未提交学生的卡点，而不是重复讲已经掌握的内容。` });
    const scores = rows().map(r => scoreOf(r, cfg)).filter(v => v !== null);
    if (scores.length >= 2) {
      const high = scores.filter(v => v >= 85).length, low = scores.filter(v => v < 70).length;
      if (high && low) out.push({ tone: 'tip', title: `个体差异明显：高分 ${high} 人 / 需辅导 ${low} 人`, text: '建议用同一条业务记录做对照讲评，让高分学生说明证据链，再给低分学生具体的补做清单。' });
    }
    if (board.active > board.submitted) out.push({ tone: 'tip', title: `${board.active - board.submitted} 人已开始但未提交`, text: '可在课堂管理里查看最近操作，判断是卡在业务步骤还是忘记提交评分。' });
    return out;
  }
  function adviceHtml(items) {
    return `<div class="tm-advice">${items.map(a => `<div class="${a.tone || ''}"><div><b>${esc(a.title)}</b><p>${esc(a.text)}</p></div></div>`).join('')}</div>`;
  }
  function page(key) {
    if (!session || !session.teacher) { go('dashboard'); return; }
    const cfg = cfgOf(key);
    if (!cfg) return;
    const list = rows();
    const board = classView(list, cfg);
    const weakest = [...board.steps].sort((a, b) => a.pct - b.pct)[0];
    const actions = `<button class="secondary" onclick="exportTeacherModule('${key}')">导出评分明细</button>`;
    $('#content').innerHTML = title(cfg.title, cfg.subtitle, actions) +
      `<div class="tm-stat">${[
        ['参与学生', `${board.active} / ${board.total}`, '已完成至少一个步骤 / 已注册'],
        ['班级平均分', board.avg === null ? '—' : board.avg, `${band(board.avg)} · 仅统计已提交评分`],
        ['已提交评分', `${board.submitted} 人`, `对应任务：${taskTitle(key)}`],
        ['最薄弱步骤', weakest ? weakest.short : '—', weakest ? `完成率 ${weakest.pct}% · ${weakest.label}` : '尚无数据']
      ].map(([l, v, h]) => `<div class="card"><div class="label">${l}</div><div class="metric">${v}</div><div class="muted smalltext">${h}</div></div>`).join('')}</div>` +
      `<div class="tm-grid"><section class="card"><h3>步骤完成率</h3>${bars(board.steps)}<p class="tm-hint">按已开始该模块的学生计算；每项为布尔步骤，不把操作次数直接当能力分。</p></section><section class="card"><h3>班级步骤雷达</h3>${radar(board.steps)}<p class="tm-hint">图形越接近满格外圈，说明该步骤在班级中覆盖越完整。</p></section></div>` +
      `<section class="card"><h3>班级分析建议</h3>${adviceHtml(advice(cfg, board))}</section>` +
      `<section class="card"><h3>学生评分与操作明细</h3><div class="tablewrap"><table class="tm-table"><thead><tr><th>学生</th><th>得分</th><th>步骤完成</th><th>业务摘要与最近操作</th><th>查看</th></tr></thead><tbody>${list.length ? list.map(r => {
        const score = scoreOf(r, cfg), done = doneCount(r, cfg), total = cfg.checks.length;
        const latest = latestFor(r, cfg), summary = summaryFor(r, cfg);
        return `<tr><td><b>${esc(r.name)}</b><br><span class="muted smalltext">${esc(r.id)}</span></td><td class="tm-score ${cls(score)}">${score ?? '—'}<br><span class="muted smalltext">${band(score)}</span></td><td>${done}/${total} 步<br><span class="muted smalltext">${score !== null ? '已结算' : done ? '进行中' : '未开始'}</span></td><td>${summary ? esc(summary) : '<span class="muted">暂无业务摘要</span>'}<br><span class="muted smalltext">${latest ? `最近：${esc(latest.action)} · ${esc(new Date(latest.time).toLocaleString('zh-CN'))}` : '最近：暂无本模块操作'}</span></td><td><button class="small secondary" onclick="openTeacherModuleDetail('${key}','${esc(r.id)}')">明细</button></td></tr>`;
      }).join('') : '<tr><td colspan="5" class="empty">尚无学生记录</td></tr>'}</tbody></table></div></section>`;
    if (typeof addTeachingFooter === 'function') addTeachingFooter();
  }

  window.openTeacherModuleDetail = function (key, id) {
    const cfg = cfgOf(key), row = rows().find(r => r.id === id);
    if (!cfg || !row) return;
    const score = scoreOf(row, cfg), done = doneCount(row, cfg), checks = checkStates(row, cfg);
    const summary = summaryFor(row, cfg);
    const logs = logsFor(row, cfg).slice(0, 6);
    const result = row.results && row.results[cfg.task];
    const body = `<div class="tm-total"><b>${score ?? '—'}</b><span>${cfg.title}得分 / 100 · ${band(score)}</span><i>${result?.date ? '结算于 ' + esc(new Date(result.date).toLocaleString('zh-CN')) : '尚未提交评分'}</i></div>
      <div class="tm-summary"><b>业务摘要：</b>${summary ? esc(summary) : '暂无可汇总的业务字段；可查看下方步骤与最近操作。'}</div>
      <h3>步骤核对（${done}/${cfg.checks.length}）</h3>
      <div class="tm-checklist">${cfg.checks.map((c, i) => `<div class="tm-check ${checks[i] ? 'ok' : ''}"><b>${checks[i] ? '✓' : '○'}</b><div><b>${esc(c.label)}</b><br><span class="muted">${checks[i] ? '已完成' : '未完成'} · ${esc(c.hint)}</span></div></div>`).join('')}</div>
      <h3>最近本模块操作</h3>
      ${logs.length ? logs.map(l => `<div class="tm-log"><time>${esc(new Date(l.time).toLocaleString('zh-CN'))}</time><b>${esc(l.action)}</b> · ${esc(l.detail)}</div>`).join('') : '<p class="muted">暂无本模块操作日志。</p>'}
      <div class="row" style="margin-top:16px"><button type="button" class="secondary" onclick="viewStudent('${esc(row.id)}')">查看个人完整过程</button></div>`;
    modal(`${cfg.title} · ${row.name}`, body, null, '关闭', { wide: true });
  };

  window.exportTeacherModule = function (key) {
    const cfg = cfgOf(key);
    if (!cfg) return;
    const list = rows();
    const head = ['学号', '姓名', '得分', '水平', '步骤完成', ...cfg.checks.map(c => c.label), '业务摘要', '最近操作'];
    const body = list.map(r => {
      const score = scoreOf(r, cfg), latest = latestFor(r, cfg);
      return [r.id, r.name, score ?? '', band(score), `${doneCount(r, cfg)}/${cfg.checks.length}`, ...checkStates(r, cfg).map(x => x ? '已完成' : '未完成'), summaryFor(r, cfg), latest ? `${latest.action} ${latest.detail}` : ''];
    });
    download(`吴山苑酒店_${cfg.title}_评分明细.csv`, '\ufeff' + [head, ...body].map(row => row.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  };

  window.renderTeacherModule = page;
})();