'use strict';
// 酒店人力资源课程改造：统一情景任务、岗位设计、真实简历、结构化面试、薪酬复核、培训矩阵与复杂员工关系。
(function(){
  const HR = window.HotelCurriculum;
  if (!HR) return;
  const base = { payroll, training, performance, relations, teacher, viewStudent, exportClass, importReports, dashboard, schedule };
  seed = HR.seed;
  // 这些函数原先直接给未声明的全局变量赋值，严格模式会在场景 UI 加载中途抛错，
  // 导致后面的教师端改造完全没有执行。显式声明并在 IIFE 末尾挂到 window。
  let viewResume, reviewPayroll, editCalibration, configureTraining, editContractReview, editTransfer, editDiscipline, editGrievance;
  taskDefs = HR.taskDefs;
  taskProgress = HR.taskProgress;

  const style = document.createElement('style');
  style.textContent = `
  .hr-notice{background:#fff8e9;border-left:3px solid #d5aa61;padding:12px 15px;border-radius:6px;margin:14px 0}
  .hr-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
  .hr-table td{vertical-align:top}
  .hr-pill{display:inline-block;padding:3px 9px;border-radius:20px;background:#e4f3ee;color:#18705b;font-size:12px}
  .hr-pill.warn{background:#fff1d8;color:#94600f}.hr-pill.bad{background:#fce8e8;color:#ba4750}
  .resume-block{white-space:pre-wrap;line-height:1.75;background:#f6f8f9;border-radius:8px;padding:14px;max-height:52vh;overflow:auto}
  .matrix-table td{white-space:normal;min-width:150px}
  .viewertabs{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0}
  .viewertabs button{padding:6px 10px;font-size:12px}
  .viewerbody{max-height:62vh;overflow:auto}
  .viewerjobgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0 18px}
  .viewerjob{border:1px solid var(--line,#dfe6e2);border-radius:8px;padding:12px 14px;background:#fff;min-width:0}
  .viewerjob h3{margin:0;font-size:15px}
  .viewerjob .viewerjob-meta{display:grid;grid-template-columns:72px 1fr;gap:3px 8px;margin:10px 0 0;font-size:12px;line-height:1.6}
  .viewerjob .viewerjob-meta span{color:#78877e}
  .viewerjob .viewerjob-block{margin-top:10px;padding-top:9px;border-top:1px dashed #e5e9e7;font-size:13px;line-height:1.7}
  .viewerjob .viewerjob-block>b{display:block;margin-bottom:3px;color:#314b3f}
  .viewerjob .viewerjob-block div{white-space:pre-wrap;word-break:break-word}
  @media(max-width:900px){.viewerjobgrid{grid-template-columns:1fr}.hr-grid{grid-template-columns:1fr}}
  /* 教师演练页整页交给 iframe，避免外层导航、标题和按钮与演练台重复。 */
  body.demo-stage aside,body.demo-stage header{display:none!important}
  body.demo-stage main{margin-left:0;padding:0;max-width:none;width:100%;height:100vh;overflow:hidden}
  body.demo-stage #content{height:100vh;margin:0}
  `;
  document.head.append(style);

  function jobs(){ return HR.v2Jobs(state()); }
  function jobName(j){ return j ? `${j.title} · ${j.level}` : '未知岗位'; }
  function levelBase(j){
    const m = String(j.salary || '').match(/([0-9]{4,6})/);
    if (m) return Number(m[1]);
    return j.level === '经理' ? 11000 : j.level === '主管' ? 6500 : 4200;
  }
  function jobComplete(j){ return HR.designed(j); }
  function deptJobs(dept){ return jobs().filter(j => j.dept === dept); }
  function v2Candidates(){ return state().candidates.filter(c => jobs().some(j => j.id === c.job)); }

  // ---------- 情景任务 ----------
  function assignedScenarioHtml(){
    if (typeof learning === 'undefined' || !learning.orders) return '';
    const visible = learning.orders.filter(o => o.status !== '草稿' && !/^WO[1-6]$/.test(o.id) && (o.target === 'all' || (o.target || '').split(',').includes(session.id)));
    if (!visible.length) return '';
    return `<section class="card" style="margin-top:20px"><div class="row between"><h3>教师布置的情景任务</h3><span class="muted smalltext">与左侧任务统一计分，不另设“任务工单”入口</span></div>
    ${visible.map(o => {
      const s = (learning.submissions || []).find(x => x.orderId === o.id && x.studentId === session.id);
      return `<div class="hr-notice"><div class="row between"><b>${esc(o.title)}</b><span class="hr-pill">${esc(o.status)} · 满分${o.maxScore}</span></div>
      <p>${esc(o.objective)}</p><div class="resume-block">${esc(o.steps)}</div>
      <p class="smalltext muted">评分依据：${esc(o.rubric)}</p>
      ${s ? `<p>状态：<b>${esc(s.status)}</b>${s.score != null ? ' · ' + s.score + '分' : ''}<br>教师反馈：${esc(s.feedback || '等待批阅')}</p>` : '<p class="muted smalltext">尚未提交</p>'}
      <div class="row"><button class="secondary" onclick="go('${o.module}')">前往${({recruit:'招聘管理',schedule:'排班考勤',payroll:'薪酬核算',performance:'绩效管理',training:'培训管理',relations:'员工关系'})[o.module]}</button><button ${o.status !== '已发布' || (s && s.status !== '退回修改') ? 'disabled' : ''} onclick="submitWorkorder('${o.id}')">${s && s.status === '退回修改' ? '修改后重交' : s ? '已提交' : '提交成果'}</button></div></div>`;
    }).join('')}</section>`;
  }

  tasks = function(){
    const s = state(), defs = taskDefs(), total = defs.length * 100;
    $('#content').innerHTML = title('情景任务', '六个业务模块各一个综合情景 · 提交后按服务器保存的实际操作评分 · 每个情景仅计分一次',
      `<span class="badge">当前积分 ${totalScore(s)} / ${total}</span><button class="secondary" onclick="document.getElementById('migrateFile').click()">导入旧版完整存档</button><button class="secondary" onclick="exportFullBackup()">个人完整备份</button>`) +
      `<div class="grid">${defs.map((t, i) => {
        const p = taskProgress(t.id), r = s.taskResults[t.id], n = p.checks.filter(Boolean).length;
        return `<section class="card task"><div class="row between"><span class="tasknum">SCENARIO 0${i + 1}</span><span class="badge ${r ? '' : 'warn'}">${r ? r.score + '分 · 已结算' : n + '/' + p.checks.length + '步骤'}</span></div>
        <h2 style="margin:15px 0 8px">${t.title}</h2><p class="muted">${t.sub}</p>
        <ol class="steps">${t.steps.map((x, k) => `<li class="${p.checks[k] ? 'done' : ''}">${p.checks[k] ? '✓ ' : ''}${x}</li>`).join('')}</ol>
        <div class="bar" style="margin:20px 0"><span style="width:${n / p.checks.length * 100}%"></span></div>
        <div class="row">${t.pages.map(pg => `<button class="secondary" onclick="go('${pg}')">前往${NAV.find(n => n[0] === pg)[2]}</button>`).join('')}<button onclick="submitTask('${t.id}')">${r ? '查看评分' : '提交评分'}</button></div></section>`;
      }).join('')}</div>` + assignedScenarioHtml() +
      `<section class="card" style="margin-top:20px"><h3>评分口径</h3><p>招聘：五环节仿真（招聘需求、招聘渠道、简历筛选、甄选与录用、数据报表）各 100 分，其中测评结果并入“甄选与录用”；任务总分取五环节平均，并要求需求、渠道、10 份简历结论、测评与甄选、报表依次完成；排班：客流需求、请假清空、夜班覆盖、加班审批；绩效：KPI、证据、面谈与部门校准；员工关系：合同、调岗、违纪、申诉、离职争议五项程序；薪酬：3名员工的应发、扣项与实发逐项复核；培训：9个岗位—职级组合与课程报名。</p><p class="muted smalltext">任务只读取服务器已保存的业务状态，不通过点击按钮或前端声明授予分数。</p></section>` +
      `<input id="migrateFile" type="file" accept=".json" hidden onchange="migrateFile(this)">`;
  };

  // ---------- 数据看板 ----------
  dashboard = function(){
    const s = state(), m = metrics(), defs = taskDefs(), total = defs.length * 100, done = Object.keys(s.taskResults).length;
    $('#content').innerHTML = title('数据看板', '掌握酒店人力配置，观察业务决策带来的变化') +
      `<div class="cards">${[['人力成本率', m.cost.toFixed(1) + '%', '月工资 / 模拟营收 380万元'], ['本月流失率', m.turnover.toFixed(1) + '%', '月离职人数 / 月均人数'], ['人房比', m.ratio, '在册非离职员工 / 300间'], ['当前在岗', m.onsite + '人', '在职 ' + m.active + '人 · 扣除请假'], ['招聘完成率', (m.hired / Math.max(1, m.need) * 100).toFixed(0) + '%', m.hired + ' / ' + m.need + ' 个计划名额']].map(x => `<div class="card"><div class="label">${x[0]}</div><div class="metric">${x[1]}</div><div class="smalltext muted">${x[2]}</div></div>`).join('')}</div>
      <div class="grid" style="margin-top:20px"><section class="card"><h3>各部门人员配置</h3>${DEPTS.map(d => { const n = s.employees.filter(e => e.dept === d && e.status !== '离职').length; return `<div class="chartrow"><span>${d}</span><div class="bar"><span style="width:${Math.min(n / 80 * 100, 100)}%"></span></div><b>${n}人</b></div>`; }).join('')}</section>
      <section class="card"><h3>情景任务与决策影响</h3><div class="score">${totalScore(s)} <small style="font-size:14px">/ ${total} 分</small></div><p class="muted">完成 ${done} / ${defs.length} 个情景任务</p><div class="bar"><span style="width:${done / defs.length * 100}%"></span></div><p style="margin-top:20px">服务质量指数 <b>${Math.max(0, Math.min(100, 90 + s.effects.service))}</b> / 100</p><p class="smalltext muted">录用低匹配候选人会降低服务质量，并增加模拟流失风险；分数计入绩效。</p><button onclick="go('tasks')">查看情景任务 →</button><h3 style="margin-top:25px">教师任务通知</h3>${db.assignments.map(a => `<div class="notice smalltext">${esc(a.title)}<br><span class="muted">${esc(a.date)}</span></div>`).join('')}</section></div>
      <section class="card" style="margin-top:20px"><h3>业务动态</h3>${s.events.length ? s.events.slice(-6).reverse().map(x => `<p>· ${esc(x)}</p>`).join('') : '<p class="muted">暂无业务动态，开始完成情景任务吧。</p>'}</section><footer>统计口径：初始月初在册250人，前期模拟离职6人；工资为教学测算。</footer>`;
  };

  // ---------- 招聘 ----------
  recruit = function(){
    const s = state(), js = jobs(), cs = v2Candidates();
    $('#content').innerHTML = title('招聘管理', '岗位设计 → 发布职位 → 简历筛选 → 结构化面试 → 录用审批', '<button onclick="editJob()">＋ 新建职位</button>') +
      `<div class="hr-notice">本学期按前厅、客房、餐饮三个部门设置员工、主管、经理共9个岗位。岗位职责、任职资格、薪酬范围与面试问题均需学生自行填写；未完成设计不能发布。</div>` +
      `<div class="grid">${js.map(j => {
        const n = cs.filter(c => c.job === j.id && c.stage === '已录用').length, complete = jobComplete(j);
        return `<section class="card"><div class="row between"><h3>${esc(j.title)}</h3><span class="hr-pill ${complete ? '' : 'warn'}">${complete ? '岗位说明已完成' : '待设计'}</span></div>
        <p class="muted">${j.dept} · ${j.level}级 · 需求 ${j.count}人 · 已录用 ${n}人 · ${j.published ? '已发布' : '未发布'}</p>
        <p class="smalltext">职责：${esc(j.duties || '待填写')}<br>资格：${esc(j.qualifications || '待填写')}<br>薪酬：${esc(j.salary || '待填写')}</p>
        <div class="row"><button class="small" onclick="publishJob('${j.id}')">${j.published ? '暂停发布' : '发布职位'}</button><button class="small secondary" onclick="editJob('${j.id}')">${complete ? '编辑设计' : '填写岗位设计'}</button><button class="small secondary" onclick="viewJob('${j.id}')">查看说明书</button></div></section>`;
      }).join('')}</div>` +
      `<section class="card" style="margin-top:20px"><h3>候选人流程看板</h3><div class="notice smalltext">9个岗位各3名候选人，共27份模拟简历，包含教育、工作经历、服务案例、证书与求职意向；请核对岗位基准与简历证据后再筛选。</div>
      <div class="tablewrap"><table class="hr-table"><thead><tr><th>候选人</th><th>应聘岗位</th><th>经验 / 技能</th><th>筛选分</th><th>进度</th><th>面试时间</th><th>操作</th></tr></thead><tbody>${cs.map(c => {
        const j = jobs().find(x => x.id === c.job);
        return `<tr><td><b>${esc(c.name)}</b><br><small class="muted">${esc(c.resume.summary)}</small></td><td>${esc(jobName(j))}<br><small class="muted">${j.dept}</small></td><td>${c.exp}年 / ${c.skill}分</td><td>${c.score || '—'}</td><td><span class="hr-pill ${c.stage === '已淘汰' ? 'bad' : c.stage === '已录用' ? '' : 'warn'}">${c.stage}</span></td><td>${esc((c.date || '').replace('T', ' ') || '待安排')}</td><td><div class="row"><button class="small secondary" onclick="viewResume('${c.id}')">简历</button>${c.stage === '待筛选' ? `<button class="small" onclick="screenCandidate('${c.id}')">筛选</button>` : c.stage === '筛选通过' ? `<button class="small" onclick="arrangeInterview('${c.id}')">安排面试</button>` : c.stage === '待面试' ? `<button class="small" onclick="interviewResult('${c.id}')">记录面试</button>` : c.stage === '待录用审批' ? `<button class="small" onclick="hire('${c.id}')">录用</button>` : ''}</div></td></tr>`;
      }).join('')}</tbody></table></div></section>`;
  };

  function defaultJob(){ return { title: '', dept: '前厅部', level: '员工', count: 1, duties: '', qualifications: '', skills: '', experience: '', education: '', salary: '', hours: '', questions: '', published: false }; }
  editJob = function(id){
    const s = state(), existing = s.jobs.find(j => j.id === id), j = existing || defaultJob();
    modal(existing ? '岗位设计与招聘要求' : '新建职位', `<div class="formgrid">${field('职位名称', 'title', j.title, 'text', 'required maxlength="40"')}${selectField('部门', 'dept', HR.RECRUIT_DEPTS, j.dept)}${selectField('职级', 'level', HR.LEVELS, j.level)}${field('招聘人数', 'count', j.count, 'number', 'required min="1" max="30"')}${field('相关经验要求（年）', 'experience', j.experience, 'number', 'required min="0" max="15"')}${field('技能测评最低分', 'skillMin', j.skillMin, 'number', 'required min="0" max="100"')}</div>` +
      `<label class="field">岗位职责与工作产出（至少30字）<textarea name="duties" required minlength="30" maxlength="1500">${esc(j.duties)}</textarea></label>` +
      `<label class="field">任职资格：学历、经验、证书（至少20字）<textarea name="qualifications" required minlength="20" maxlength="1000">${esc(j.qualifications)}</textarea></label>` +
      field('核心能力要求（至少8字）', 'skills', j.skills, 'text', 'required minlength="8" maxlength="300"') +
      field('薪酬范围与构成', 'salary', j.salary, 'text', 'required maxlength="150" placeholder="例如：4300—5000元/月，含绩效与夜班补贴"') +
      field('工作时间、轮班与休息说明', 'hours', j.hours, 'text', 'required maxlength="300"') +
      `<label class="field">与岗位要求对应的面试问题（至少3行，每行1题）<textarea name="questions" required minlength="20" maxlength="1500">${esc(j.questions)}</textarea></label>` +
      `<p class="muted smalltext">岗位条件应与工作直接相关，不设置性别、婚育、籍贯等无关限制。保存后系统按职责完整性、资格、能力、薪酬与3道面试问题判断“已完成设计”。</p>`,
      async v => {
        const lines = String(v.questions || '').split('\n').filter(x => x.trim().length >= 5);
        if (v.duties.trim().length < 30 || v.qualifications.trim().length < 20 || v.skills.trim().length < 8 || !v.salary.trim() || lines.length < 3) { toast('请补全岗位职责、任职资格、核心能力、薪酬和至少3道面试问题'); return false; }
        const record = { ...v, count: +v.count, experience: +v.experience, skillMin: +v.skillMin, designedAt: new Date().toISOString(), curriculum: 'v2' };
        if (existing) Object.assign(existing, record); else s.jobs.push({ ...record, id: uid(), published: false, curriculum: 'v2' });
        log('岗位设计', v.title + ' / ' + v.dept + ' / ' + v.level); recruit(); toast('岗位说明书已保存');
      });
  };

  window.viewJob = function(id){
    const j = state().jobs.find(x => x.id === id); if (!j) return;
    modal('岗位说明书 · ' + j.title, `<div class="resume-block"><b>${esc(j.dept)} · ${esc(j.level)}级 · 招聘${j.count}人</b>\n\n岗位职责：${esc(j.duties || '待填写')}\n\n任职资格：${esc(j.qualifications || '待填写')}\n\n核心能力：${esc(j.skills || '待填写')}\n\n薪酬范围：${esc(j.salary || '待填写')}\n\n工作时间：${esc(j.hours || '待填写')}\n\n面试问题：\n${esc(j.questions || '待填写')}</div>`);
  };

  publishJob = async function(id){
    const j = state().jobs.find(x => x.id === id); if (!j) return;
    if (!HR.designed(j)) { toast('请先完成岗位说明书设计，再发布职位'); return editJob(id); }
    if (!await askConfirm((j.published ? '暂停' : '确认发布') + '职位：' + j.title + '？')) return;
    j.published = !j.published; log('职位发布', j.title + ' / ' + (j.published ? '发布' : '暂停')); recruit(); toast('职位状态已更新');
  };

  viewResume = function(id){
    const c = state().candidates.find(x => x.id === id), j = jobs().find(x => x.id === c.job), r = c.resume || {};
    const list = x => (Array.isArray(x) ? x.join('、') : x || '未填写');
    modal('候选人简历 · ' + c.name + '（模拟）', `<div class="resume-block"><b>${esc(c.name)}</b> · 应聘 ${esc(jobName(j))}\n\n求职意向：${esc(r.motivation || '')}\n期望薪酬：${esc(r.expectedSalary || '')}\n到岗与班次：${esc(r.availability || '')}\n\n教育背景：${esc(r.education || '')}\n\n工作经历：\n${(Array.isArray(r.work) ? r.work : []).map(w => `${w.period} ${w.company} · ${w.role}\n主要职责：${w.duties}\n工作成果：${w.achievement}`).join('\n\n')}\n\n服务/项目经历：${esc(r.service || '')}\n\n证书：${esc(list(r.certificates))}\n核心技能：${esc(list(r.skills))}\n\n优势：${esc(r.strengths || '')}\n待核实差距：${esc(r.gaps || '')}</div><p class="muted smalltext">简历为教学模拟，不对应真实个人；请结合岗位要求核对证据，不以外貌、性别、婚育等无关因素筛选。</p>`);
  };

  screenCandidate = function(id){
    const s = state(), c = s.candidates.find(x => x.id === id), j = jobs().find(x => x.id === c.job), r = c.resume;
    if (!j || !j.published) return toast('请先发布该招聘职位');
    modal('简历筛选 · ' + c.name, `<div class="hr-notice"><b>岗位要求：${esc(jobName(j))}</b><br>职责：${esc(j.duties)}<br>资格：${esc(j.qualifications)}<br>能力：${esc(j.skills)}；经验≥${j.experience || 0}年；技能≥${j.skillMin || 0}</div>` +
      `<div class="resume-block">教育：${esc(r.education)}\n经历：${(r.work || []).map(w => w.period + ' ' + w.company + ' · ' + w.role + '：' + w.achievement).join('\n')}\n案例：${esc(r.service)}\n优势：${esc(r.strengths)}\n差距：${esc(r.gaps)}</div>` +
      field('筛选评分（0—100）', 'score', 80, 'number', 'required min="0" max="100"') + selectField('筛选结论', 'decision', ['通过', '淘汰'], '通过') +
      `<label class="field">要求与证据对应分析（至少20字）<textarea name="note" required minlength="20" maxlength="1000"></textarea></label>` +
      `<label class="field">需在面试中追问的问题（至少15字）<textarea name="probe" required minlength="15" maxlength="1000"></textarea></label>`,
      async v => {
        Object.assign(c, { score: +v.score, stage: v.decision === '通过' ? '筛选通过' : '已淘汰', note: v.note, probe: v.probe });
        log('简历筛选', c.name + ' / ' + v.decision + ' / ' + v.score + '分 / ' + v.note); recruit(); toast('筛选结果已保存');
      });
  };

  arrangeInterview = function(id){
    const c = state().candidates.find(x => x.id === id), j = jobs().find(x => x.id === c.job);
    const qs = HR.interviewQuestions(j);
    modal('安排面试 · ' + c.name, `<div class="hr-notice"><b>岗位问题（3题）</b><br>${qs.slice(0, 3).map((q, i) => (i + 1) + '. ' + esc(q)).join('<br>')}</div>` +
      `<div class="hr-notice"><b>专业面试问题（3题）</b><br>${qs.slice(3).map((q, i) => (i + 4) + '. ' + esc(q)).join('<br>')}</div>` +
      selectField('面试轮次', 'round', ['初试（HR）', '专业复试（部门）', '终面（部门负责人）'], c.interviewRound || '专业复试（部门）') +
      field('面试时间', 'date', '2026-10-22T10:00', 'datetime-local', 'required min="2026-10-20T00:00"') +
      field('面试官 / 地点', 'note', c.interviewer || '前厅经理 / 酒店会议室', 'text', 'required maxlength="150"') +
      `<label class="field">候选人待追问问题<textarea name="probe" required minlength="8" maxlength="500">${esc(c.probe || '')}</textarea></label>`,
      async v => { Object.assign(c, v, { stage: '待面试', interviewRound: v.round, interviewer: v.note }); log('安排面试', c.name + ' / ' + v.round + ' / ' + v.date + ' / ' + v.note); recruit(); });
  };

  interviewResult = function(id){
    const c = state().candidates.find(x => x.id === id), j = jobs().find(x => x.id === c.job);
    const qs = HR.interviewQuestions(j);
    modal('结构化面试记录 · ' + c.name, `<p class="muted">本场共6题：3道岗位题 + 3道专业题。逐题记录回答要点与评分，再按沟通、岗位操作、专业判断、风险意识评分。</p>` +
      selectField('面试轮次', 'round', ['初试（HR）', '专业复试（部门）', '终面（部门负责人）'], c.interviewRound || '专业复试（部门）') +
      field('面试官 / 地点', 'interviewer', c.interviewer || '前厅经理 / 酒店会议室', 'text', 'required maxlength="150"') +
      qs.map((q, i) => `<div class="hr-notice"><b>${i < 3 ? '岗位题' : '专业题'} ${i + 1}：${esc(q)}</b><label class="field">回答要点与证据<textarea name="a${i}" required minlength="8" maxlength="600"></textarea></label>${field('本题评分（0—100）', 's' + i, c.skill, 'number', 'required min="0" max="100"')}</div>`).join('') +
      `<div class="formgrid">${field('服务沟通得分', 'communication', c.skill, 'number', 'required min="0" max="100"')}${field('岗位操作得分', 'operation', c.skill, 'number', 'required min="0" max="100"')}${field('专业判断得分', 'professional', c.skill, 'number', 'required min="0" max="100"')}${field('风险与安全意识得分', 'risk', 75, 'number', 'required min="0" max="100"')}</div>` +
      selectField('面试结论', 'result', ['通过，提交录用审批', '未通过，淘汰']) +
      `<label class="field">综合评价与录用建议（至少20字）<textarea name="note" required minlength="20" maxlength="1500"></textarea></label>`,
      async v => {
        c.interviewRecords = qs.map((q, i) => ({ question: q, answer: v['a' + i], score: +v['s' + i] }));
        c.interviewRatings = { communication: +v.communication, operation: +v.operation, professional: +v.professional, risk: +v.risk };
        c.interviewMode = 'professional'; c.interviewRound = v.round; c.interviewer = v.interviewer;
        c.stage = v.result.startsWith('通过') ? '待录用审批' : '已淘汰'; c.note = v.note;
        log('结构化面试', c.name + ' / ' + v.round + ' / ' + v.result + ' / 沟通' + v.communication + '、操作' + v.operation + '、专业' + v.professional + '、风险' + v.risk + ' / ' + v.note); recruit();
      });
  };

  hire = async function(id){
    const s = state(), c = s.candidates.find(x => x.id === id), j = jobs().find(x => x.id === c.job);
    if (c.stage !== '待录用审批') return;
    if (s.candidates.filter(x => x.job === j.id && x.stage === '已录用').length >= j.count) return toast('此职位录用人数已达到计划');
    if (!await askConfirm('审批通过并录用 ' + c.name + '？将生成员工档案并影响人力成本。')) return;
    const q = HR.qualified(s, c), eid = 'E' + uid().toUpperCase();
    c.stage = '已录用'; c.employeeId = eid;
    s.employees.push({ id: eid, name: c.name, dept: j.dept, role: j.title, base: levelBase(j), join: TODAY, status: '在职', contract: '2028-10-19', phone: '', score: q ? 85 : 55, interview: '', ot: 0, night: 0, attendance: '正常', attNote: '', exitStep: 0 });
    if (!q) { s.effects.service -= 5; s.effects.turnover += 1; event(c.name + ' 岗位匹配不足：试用期绩效55分，服务指数下降5，模拟流失风险增加1人。'); }
    else event(c.name + ' 录用成功，试用期初始绩效85分。');
    log('录用审批', c.name + ' / ' + (q ? '岗位匹配' : '匹配不足，产生连锁反应')); recruit(); toast(q ? '已录用并建立档案' : '已录用：匹配不足，指标已变化');
  };

  // ---------- 薪酬 ----------
  payroll = function(){
    base.payroll();
    $('#content .notice.smalltext')?.remove();
    const s = state(), cases = s.payrollCases || [], reviews = s.payrollReviews || {};
    const tl = $('#content .titleline'); if (!tl) return;
    tl.insertAdjacentHTML('afterend', `<section class="card"><div class="row between"><h3>10月工资复核 · 3个案例</h3><span class="hr-pill ${cases.every(c => reviews[c.employeeId]) ? '' : 'warn'}">${cases.filter(c => reviews[c.employeeId]).length}/${cases.length} 已复核</span></div>
    <div class="notice smalltext">任务5：对陈嘉宁、张敏、赵欣三名案例员工逐项复核应发、缺勤、加班、夜班、绩效、社保、公积金、个税与实发，并在复核说明中写清依据。上方参数器仅用于观察整体人力成本，不替代下方案例复核。</div>
    <div class="notice smalltext">复核口径：日工资=岗位工资÷21.75；平日延时加班×1.5，休息日加班×2，夜班60元/班，绩效=800×绩效系数；社保=岗位工资×10.5%，公积金×7%，个税=(应发−社保−公积金−5000−专项)×3%。缺勤按日工资扣减。金额四舍五入到分。</div>
    <div class="tablewrap"><table class="hr-table"><thead><tr><th>员工</th><th>考勤 / 加班 / 夜班</th><th>绩效系数</th><th>系统应发 / 实发</th><th>复核状态</th><th>操作</th></tr></thead><tbody>${cases.map(c => `<tr><td><b>${esc(c.name)}</b><br><small class="muted">${esc(c.dept)} · ${esc(c.role)} · ${esc(c.employeeId)}</small></td><td>出勤 ${c.actualDays}/${c.standardDays} 天 · 缺勤 ${c.absenceDays} 天 · 迟到 ${c.lateCount} 次<br>平日加班 ${c.weekdayOtHours}h · 休息日 ${c.restDayOtHours}h · 夜班 ${c.nightShifts} 次</td><td>${c.performanceCoefficient}</td><td>${reviews[c.employeeId] ? money(reviews[c.employeeId].gross) + ' / ' + money(reviews[c.employeeId].net) : '<span class="muted">待复核</span>'}</td><td>${reviews[c.employeeId] ? '<span class="hr-pill">已保存</span>' : '<span class="hr-pill warn">待复核</span>'}</td><td><button class="small" onclick="reviewPayroll('${c.employeeId}')">${reviews[c.employeeId] ? '查看/修改' : '开始复核'}</button></td></tr>`).join('')}</tbody></table></div></section>`);
  };

  reviewPayroll = function(employeeId){
    const c = state().payrollCases.find(x => x.employeeId === employeeId), r = state().payrollReviews[employeeId] || {};
    modal('工资复核 · ' + c.name, `<div class="hr-notice">${esc(c.note)}<br>岗位工资 ${money(c.base)} · 日工资 ${money(c.expected.daily)} · 小时工资 ${money(c.expected.hourly)}</div>` +
      `<div class="formgrid">${field('应发工资', 'gross', r.gross ?? '', 'number', 'required min="0" max="100000" step="0.01"')}${field('缺勤扣减', 'absenceDeduction', r.absenceDeduction ?? '', 'number', 'required min="0" max="50000" step="0.01"')}${field('加班费合计', 'overtimePay', r.overtimePay ?? '', 'number', 'required min="0" max="50000" step="0.01"')}${field('夜班补贴', 'nightPay', r.nightPay ?? '', 'number', 'required min="0" max="20000" step="0.01"')}${field('绩效奖金', 'performancePay', r.performancePay ?? '', 'number', 'required min="0" max="30000" step="0.01"')}${field('社保个人部分', 'insurance', r.insurance ?? '', 'number', 'required min="0" max="30000" step="0.01"')}${field('公积金个人部分', 'housingFund', r.housingFund ?? '', 'number', 'required min="0" max="30000" step="0.01"')}${field('个人所得税', 'tax', r.tax ?? '', 'number', 'required min="0" max="30000" step="0.01"')}${field('实发工资', 'net', r.net ?? '', 'number', 'required min="0" max="100000" step="0.01"')}</div>` +
      `<label class="field">复核说明与差异原因（至少20字）<textarea name="note" required minlength="20" maxlength="800">${esc(r.note || '')}</textarea></label>`,
      async v => {
        state().payrollReviews[employeeId] = Object.fromEntries(Object.entries(v).map(([k, val]) => [k, k === 'note' ? val : +val]));
        log('工资复核', c.name + ' / 应发' + v.gross + ' / 实发' + v.net + ' / ' + v.note); payroll(); toast('工资复核已保存');
      });
  };

  // ---------- 排班 ----------
  schedule = function(){
    base.schedule();
    const s = state(), k = filters.week + '_' + filters.shiftDept, p = s.schedulePolicies?.[k];
    const tl = $('#content .titleline'); if (!tl) return;
    tl.insertAdjacentHTML('afterend', `<section class="card"><div class="row between"><h3>${filters.shiftDept} · ${filters.week} 客流与班次需求</h3><span class="hr-pill ${p ? '' : 'warn'}">${p ? '已配置' : '待配置'}</span></div><p class="muted">先根据预订率、团队房和退房高峰设定最低覆盖人数与单周工时上限，再调整排班。系统会以这里的需求核对周二夜班覆盖。</p>${p ? `<p>预计入住率 ${p.occupancy}% · 早班 ${p.early} 人 · 中班 ${p.middle} 人 · 夜班 ${p.night} 人 · 周工时上限 ${p.maxHours} 小时</p>` : ''}<button class="small" onclick="editSchedulePolicy()">${p ? '修改需求配置' : '配置客流与班次需求'}</button></section>`);
  };

  editSchedulePolicy = function(){
    const s = state(), k = filters.week + '_' + filters.shiftDept, p = s.schedulePolicies?.[k] || { occupancy: 85, early: 4, middle: 4, night: 2, maxHours: 40 };
    modal(filters.shiftDept + ' · ' + filters.week + ' 需求配置', `<div class="formgrid">${field('预计入住率（%）', 'occupancy', p.occupancy, 'number', 'required min="0" max="100"')}${field('早班最低人数', 'early', p.early, 'number', 'required min="1" max="30"')}${field('中班最低人数', 'middle', p.middle, 'number', 'required min="1" max="30"')}${field('夜班最低人数', 'night', p.night, 'number', 'required min="1" max="20"')}${field('单人周工时上限', 'maxHours', p.maxHours, 'number', 'required min="20" max="60"')}</div><p class="muted smalltext">教学假设：班次人数按客流和退房高峰估算；配置后仍需检查请假、夜转早和连续上班冲突。</p>`,
      async v => {
        const values = Object.fromEntries(Object.entries(v).map(([key, val]) => [key, +val]));
        state().schedulePolicies ??= {}; state().schedulePolicies[k] = values;
        log('班次需求配置', filters.shiftDept + ' / ' + filters.week + ' / ' + JSON.stringify(values)); schedule();
      });
  };

  // ---------- 绩效 ----------
  performance = function(){
    base.performance();
    const s = state(), c = s.performanceCalibration && s.performanceCalibration['客房部'];
    const tl = $('#content .titleline'); if (!tl) return;
    tl.insertAdjacentHTML('afterend', `<section class="card"><div class="row between"><h3>客房部绩效校准</h3><span class="hr-pill ${c && Number(c.a) + Number(c.b) + Number(c.c) + Number(c.d) + Number(c.e) === 10 ? '' : 'warn'}">${c ? '已记录' : '待完成'}</span></div><p class="muted">校准用于减少不同主管的宽严差异。请按客房部实际考核结果填写A—E分布人数（合计10人），并说明评分依据、校准动作和后续改进。</p>${c ? `<p>A ${c.a || 0}人 · B ${c.b || 0}人 · C ${c.c || 0}人 · D ${c.d || 0}人 · E ${c.e || 0}人<br>${esc(c.rationale)}</p>` : ''}<button class="small" onclick="editCalibration()">${c ? '查看/修改校准' : '完成部门校准'}</button></section>`);
  };

  editCalibration = function(){
    const c = state().performanceCalibration?.['客房部'] || { a: 1, b: 3, c: 4, d: 1, e: 1, rationale: '' };
    modal('客房部绩效校准', `<div class="formgrid">${field('A 优秀人数', 'a', c.a, 'number', 'required min="0" max="10"')}${field('B 良好人数', 'b', c.b, 'number', 'required min="0" max="10"')}${field('C 合格人数', 'c', c.c, 'number', 'required min="0" max="10"')}${field('D 待改进人数', 'd', c.d, 'number', 'required min="0" max="10"')}${field('E 不合格人数', 'e', c.e, 'number', 'required min="0" max="10"')}</div><label class="field">校准依据与改进动作（至少20字）<textarea name="rationale" required minlength="20" maxlength="800">${esc(c.rationale)}</textarea></label><p class="muted smalltext">部门校准人数合计须为10人；这里只做教学推演，不代表真实员工评价结论。</p>`,
      async v => {
        const values = { a: +v.a, b: +v.b, c: +v.c, d: +v.d, e: +v.e, rationale: v.rationale };
        if (values.a + values.b + values.c + values.d + values.e !== 10) { toast('A—E人数合计必须为10人'); return false; }
        state().performanceCalibration ??= {}; state().performanceCalibration['客房部'] = values;
        log('绩效校准', '客房部 / A' + values.a + ' B' + values.b + ' C' + values.c + ' D' + values.d + ' E' + values.e + ' / ' + values.rationale); performance();
      });
  };

  // ---------- 培训 ----------
  training = function(){
    base.training();
    const s = state(), plan = s.trainingPlan || {}, catalog = s.trainingCatalog || HR.TRAINING_CATALOG;
    const tl = $('#content .titleline'); if (!tl) return;
    tl.insertAdjacentHTML('afterend', `<section class="card"><div class="row between"><h3>岗位—职级培训矩阵</h3><span class="hr-pill ${Object.keys(HR.REQUIRED_TRAINING).every(k => (plan[k] || []).length) ? '' : 'warn'}">${Object.keys(HR.REQUIRED_TRAINING).filter(k => (plan[k] || []).length).length}/9 组已配置</span></div>
    <p class="muted">员工级侧重入职、服务沟通、岗位SOP与消防；主管级侧重排班督导、绩效面谈与用工合规；经理级侧重预算人效、领导力与用工合规。</p>
    <div class="tablewrap"><table class="matrix-table"><thead><tr><th>部门 / 职级</th><th>已配置课程</th><th>操作</th></tr></thead><tbody>${Object.keys(HR.REQUIRED_TRAINING).map(k => `<tr><td>${esc(k)}</td><td>${(plan[k] || []).length ? plan[k].map(id => { const x = catalog.find(c => c.id === id); return esc(x ? x.title : id); }).join('<br>') : '<span class="muted">待配置</span>'}</td><td><button class="small secondary" onclick="configureTraining('${esc(k)}')">配置培训</button></td></tr>`).join('')}</tbody></table></div></section>`);
  };

  configureTraining = function(key){
    const s = state(), plan = s.trainingPlan || {}, selected = plan[key] || [], catalog = s.trainingCatalog || HR.TRAINING_CATALOG;
    const current = catalog.filter(c => selected.includes(c.id)).map(c => c.id).join('、');
    modal('培训配置 · ' + key, `<p class="muted">课程目录：${catalog.map(c => esc(c.id + ' ' + c.title + '（' + c.dept + '·' + c.level + '·' + c.hours + '学时）')).join('<br>')}</p><div class="formgrid">${catalog.map(c => `<label class="row"><input type="checkbox" name="c_${c.id}" ${selected.includes(c.id) ? 'checked' : ''}> ${esc(c.id + ' ' + c.title)}</label>`).join('')}</div><label class="field">配置依据（岗位任务与能力差距，至少20字）<textarea name="reason" required minlength="20" maxlength="500">${esc((plan[key + '_reason'] || ''))}</textarea></label>`,
      async v => {
        const chosen = catalog.filter(c => v['c_' + c.id] === 'on').map(c => c.id);
        if (chosen.length < 3) { toast('每个岗位—职级至少配置3门课程'); return false; }
        s.trainingPlan[key] = chosen; s.trainingPlan[key + '_reason'] = v.reason; log('培训矩阵配置', key + ' / ' + chosen.join('、') + ' / ' + v.reason); training();
      });
  };

  // ---------- 员工关系 ----------
  relations = function(){
    base.relations();
    const s = state(), rc = s.relationCases || {}, cr = s.contractReviews || [];
    const done = x => x && x.status === '已办理';
    const tl = $('#content .titleline'); if (!tl) return;
    tl.insertAdjacentHTML('afterend', `<section class="card"><div class="row between"><h3>员工关系综合案件</h3><span class="hr-pill ${cr.filter(x => x.decision).length >= 6 && done(rc.transfer) && done(rc.discipline) && done(rc.grievance) ? '' : 'warn'}">${cr.filter(x => x.decision).length}/6 合同 · 调岗${done(rc.transfer) ? '✓' : '待办'} · 违纪${done(rc.discipline) ? '✓' : '待办'} · 申诉${done(rc.grievance) ? '✓' : '待办'}</span></div>
    <div class="hr-grid">
      <section class="card"><h3>合同到期评估</h3><p class="muted">6名员工合同于2026-11-15到期。逐人判断续签类型或到期终止，并说明业务与法律依据。</p>${cr.map(x => `<div class="row between" style="border-bottom:1px solid var(--line);padding:9px 0"><span>${esc(x.name)} · ${esc(x.role)}<br><small class="muted">${esc(x.contract)} · ${esc(x.decision || '待评估')}</small></span><button class="small secondary" onclick="editContractReview('${x.employeeId}')">评估</button></div>`).join('')}</section>
      <section class="card"><h3>组织调岗 · ${esc(rc.transfer?.name || '')}</h3><p class="muted">${esc(rc.transfer?.reason || '')}</p><p class="smalltext">${esc(rc.transfer?.fromDept || '')} ${esc(rc.transfer?.fromRole || '')} → ${esc(rc.transfer?.toDept || '')} ${esc(rc.transfer?.toRole || '')}<br>状态：${esc(rc.transfer?.status || '待办理')}</p><button class="small" onclick="editTransfer()">${done(rc.transfer) ? '查看/修改' : '办理调岗'}</button></section>
      <section class="card"><h3>违纪处理 · ${esc(rc.discipline?.name || '')}</h3><p class="muted">${esc(rc.discipline?.issue || '')}</p><p class="smalltext">状态：${esc(rc.discipline?.status || '待办理')}</p><button class="small" onclick="editDiscipline()">${done(rc.discipline) ? '查看/修改' : '办理违纪'}</button></section>
      <section class="card"><h3>员工申诉 · ${esc(rc.grievance?.name || '')}</h3><p class="muted">${esc(rc.grievance?.issue || '')}</p><p class="smalltext">状态：${esc(rc.grievance?.status || '待办理')}</p><button class="small" onclick="editGrievance()">${done(rc.grievance) ? '查看/修改' : '调查与回复'}</button></section>
    </div></section>`);
  };

  editContractReview = function(employeeId){
    const s = state(), x = s.contractReviews.find(r => r.employeeId === employeeId);
    modal('合同续签评估 · ' + x.name, selectField('评估结论', 'decision', ['续签固定期限', '续签无固定期限', '到期终止'], x.decision || '续签固定期限') +
      field('新合同起始日', 'newStart', x.newStart || '2026-11-16', 'date', 'required') + field('新合同/关系截止日', 'newEnd', x.newEnd || '2029-11-15', 'date', 'required') +
      `<label class="field">业务需要与法律依据（至少20字）<textarea name="reason" required minlength="20" maxlength="800">${esc(x.reason || '')}</textarea></label>`,
      async v => { Object.assign(x, v); log('合同续签评估', x.name + ' / ' + v.decision + ' / ' + v.reason); relations(); });
  };

  editTransfer = function(){
    const t = state().relationCases.transfer;
    modal('组织调岗办理 · ' + t.name, `<div class="hr-notice">${esc(t.reason)}<br>${esc(t.fromDept)} ${esc(t.fromRole)} → ${esc(t.toDept)} ${esc(t.toRole)}</div>` +
      `<label class="field">与员工协商记录（至少20字）<textarea name="consultation" required minlength="20" maxlength="600">${esc(t.consultation)}</textarea></label>` +
      field('生效日期', 'effectiveDate', t.effectiveDate || '2026-11-01', 'date', 'required') +
      `<label class="field">薪酬保护/过渡安排（至少10字）<textarea name="salaryProtection" required minlength="10" maxlength="400">${esc(t.salaryProtection)}</textarea></label>` +
      `<label class="field">新岗位培训与试用安排（至少10字）<textarea name="trainingPlan" required minlength="10" maxlength="400">${esc(t.trainingPlan)}</textarea></label>`,
      async v => { Object.assign(t, v, { status: '已办理' }); log('组织调岗', t.name + ' / ' + v.consultation); relations(); });
  };

  editDiscipline = function(){
    const d = state().relationCases.discipline;
    modal('违纪处理 · ' + d.name, `<div class="hr-notice">${esc(d.issue)}</div>` +
      `<label class="field">核实的事实与证据（至少20字）<textarea name="facts" required minlength="20" maxlength="800">${esc(d.facts)}</textarea></label>` +
      `<label class="field">既往提醒/警告记录（至少10字）<textarea name="priorWarnings" required minlength="10" maxlength="400">${esc(d.priorWarnings)}</textarea></label>` +
      `<label class="field">员工陈述与听证记录（至少20字）<textarea name="hearing" required minlength="20" maxlength="600">${esc(d.hearing)}</textarea></label>` +
      selectField('处理决定', 'decision', ['口头提醒', '书面警告并安排改进', '停职调查后按制度处理', '解除劳动合同'], d.decision || '书面警告并安排改进') +
      `<label class="field">申诉渠道与后续改进（至少10字）<textarea name="appeal" required minlength="10" maxlength="500">${esc(d.appeal)}</textarea></label>`,
      async v => { Object.assign(d, v, { status: '已办理' }); log('违纪处理', d.name + ' / ' + v.decision); relations(); });
  };

  editGrievance = function(){
    const g = state().relationCases.grievance;
    modal('员工申诉调查 · ' + g.name, `<div class="hr-notice">${esc(g.issue)}</div>` +
      `<label class="field">调查过程与访谈记录（至少20字）<textarea name="investigation" required minlength="20" maxlength="800">${esc(g.investigation)}</textarea></label>` +
      `<label class="field">事实认定（至少15字）<textarea name="finding" required minlength="15" maxlength="600">${esc(g.finding)}</textarea></label>` +
      `<label class="field">补救措施（至少15字）<textarea name="remedy" required minlength="15" maxlength="600">${esc(g.remedy)}</textarea></label>` +
      `<label class="field">预防再发生的制度改进（至少15字）<textarea name="prevention" required minlength="15" maxlength="600">${esc(g.prevention)}</textarea></label>`,
      async v => { Object.assign(g, v, { status: '已办理' }); log('员工申诉', g.name + ' / ' + v.finding); relations(); });
  };

  // ---------- 教师端 ----------
  teacher = function(){
    if (!session.teacher) return;
    const rows = ranking(), defs = taskDefs(), logs = net.teacherLogs || [];
    const otherDefs = defs.filter(t => t.id !== 'task1');
    const classes = (typeof classroom !== 'undefined' && classroom.classes) || [];
    const pending = learning.submissions.filter(s => s.status === '待批阅');
    const reviewed = learning.submissions.filter(s => s.status === '已评价');
    const avg = rows.length ? (rows.reduce((a, r) => a + r.score, 0) / rows.length).toFixed(1) : '0';
    const classOf = id => (classes.find(c => c.id === id) || {}).name || '未分班';
    const latestFor = id => logs.find(l => l.student === id);
    const moduleName = key => (typeof classModules !== 'undefined' && classModules[key]) || moduleLabels[key] || key;
    $('#content').innerHTML = title(
      '课堂总览',
      '班级阶段、学生进度、个人状态与提交批阅集中管理；查看学生时不会改动其业务记录',
      '<button onclick="editClass()">＋ 新建教学班</button><button class="secondary" onclick="exportClass()">导出班级成绩</button><button class="secondary" onclick="backupDatabase()">备份数据库</button>'
    ) +
      `<div class="statgrid">${metricCard('当前学生', rows.length, '所选班级')}${metricCard('情景任务平均分', avg, '满分600；未提交按0计')}${metricCard('待批阅提交', pending.length, '情景任务成果')}${metricCard('已评价提交', reviewed.length, '已反馈学生端')}</div>` +
      `<section class="card"><div class="row between"><div><h3>招聘实训 · 模块明细</h3><p class="muted smalltext">与学生端五个模块一一对应：每个格子显示该模块得分和学生实际完成的业务操作。</p></div><button class="small secondary" onclick="go('recruitBoard')">打开评分图表</button></div>${window.recruitOverviewHtml ? window.recruitOverviewHtml(rows) : '<p class="muted">招聘模块明细尚未加载。</p>'}</section>` +
      `<section class="card"><div class="row between"><div><h3>班级与阶段控制</h3><p class="muted smalltext">入口、业务修改、工单提交和评分开关对已登录学生立即生效。</p></div><button class="small secondary" onclick="moveClassStudent()">调整学生归班</button></div>` +
      (classes.length ? `<div class="grid">${classes.map(c => `<section class="card" style="margin:0"><div class="row between"><h2>${esc(c.name)}</h2><span class="hr-pill ${c.entry ? '' : 'bad'}">${c.entry ? '入口开放' : '入口关闭'}</span></div><p>阶段：<b>${esc(c.stage)}</b> · 已注册 ${esc(c.students || 0)} 人</p><p class="smalltext">业务${c.write ? '可操作' : '只读'} · 提交${c.submit ? '开放' : '暂停'} · 评分${c.score ? '开放' : '暂停'} · 新生注册${c.enrollment ? '开放' : '关闭'}</p><p class="smalltext">开放模块：${c.modules.map(moduleName).join('、') || '无'}</p><div class="row"><button class="small" onclick="editClass('${c.id}')">配置阶段与开关</button><button class="small ${c.entry ? 'danger' : 'secondary'}" onclick="toggleClass('${c.id}')">${c.entry ? '关闭入口' : '开放入口'}</button><button class="small secondary" onclick="classroom.selected='${c.id}';renderPage()">只看本班</button></div></section>`).join('')}</div>` : '<div class="card empty">还没有教学班，请先新建教学班。</div>') +
      `<div class="notice smalltext">入口开关对已有登录立即生效；“新生注册”只影响首次建号。收卷只读保留查看、备份与师生交流。</div></section>` +
      `<section class="card"><div class="row between"><div><h3>其他模块进度与个人状态</h3><p class="muted smalltext">招聘管理已在上方按五个模块展开；这里保留其余业务模块的完成度与最近操作。</p></div><input aria-label="搜索学生" placeholder="姓名或学号" value="${esc(learning.search)}" onchange="learning.search=this.value;renderPage()"></div>` +
      `<div class="tablewrap"><table><thead><tr><th>学生 / 班级</th>${otherDefs.map(t => `<th>${esc(t.title.slice(0, 4))}</th>`).join('')}<th>情景任务</th><th>业务概况</th><th>最近操作</th><th>查看</th></tr></thead><tbody>${rows.map(r => {
        const ownSubs = learning.submissions.filter(s => s.studentId === r.id);
        const ownReviewed = ownSubs.filter(s => s.status === '已评价');
        const latest = latestFor(r.id);
        const attention = pending.some(s => s.studentId === r.id) ? '有待批阅提交' : Object.keys(r.results).length === 0 ? '尚未提交内置任务' : Object.values(r.results).some(v => v.score < 60) ? '决策质量需辅导' : '继续推进未完成项目';
        return `<tr><td><b>${esc(r.name)}</b><br><span class="muted smalltext">${esc(r.id)} · ${esc(classOf(r.classId))}</span></td>${otherDefs.map(t => {
          const p = (r.progress && r.progress[t.id]) || [];
          const result = r.results && r.results[t.id];
          return `<td>${result ? `<b>${esc(result.score)}分</b>` : `<span class="muted">${p.filter(Boolean).length}/${p.length}步</span>`}</td>`;
        }).join('')}<td>${ownSubs.length}份<br><span class="muted smalltext">已评${ownReviewed.length}</span></td><td>录用 ${esc(r.summary.hires)} · 绩效 ${esc(r.summary.performance)}<br><span class="muted smalltext">在册 ${esc(r.summary.employees)} · 操作 ${esc(r.logCount)}</span></td><td>${latest ? `${esc(latest.action)}<br><span class="muted smalltext">${esc(new Date(latest.time).toLocaleString('zh-CN'))}</span>` : '<span class="muted">暂无记录</span>'}<br><span class="hr-pill ${attention === '有待批阅提交' ? 'warn' : ''}">${esc(attention)}</span></td><td><button class="small secondary" onclick="viewStudent('${r.id}')">查看个人过程</button></td></tr>`;
      }).join('') || `<tr><td colspan="${otherDefs.length + 5}" class="empty">当前班级还没有学生记录。</td></tr>`}</tbody></table></div></section>` +
      `<section class="card" id="teacherReviews"><div class="row between"><div><h3>提交与批阅</h3><p class="muted smalltext">情景任务成果按状态集中在这里，不再单独占用一个教师导航项。</p></div><span class="hr-pill ${pending.length ? 'warn' : ''}">${pending.length} 份待批阅</span></div>` +
      `<div class="tablewrap"><table><thead><tr><th>学生</th><th>情景任务</th><th>提交时间</th><th>状态</th><th>成绩</th><th>修订</th><th>操作</th></tr></thead><tbody>${[...learning.submissions].sort((a, b) => (a.status === '待批阅' ? 0 : 1) - (b.status === '待批阅' ? 0 : 1) || String(b.submittedAt).localeCompare(String(a.submittedAt))).map(s => `<tr><td>${esc(s.name)} / ${esc(s.studentId)}</td><td>${esc((learning.orders.find(o => o.id === s.orderId) || {}).title || '情景任务')}</td><td>${esc(new Date(s.submittedAt).toLocaleString('zh-CN'))}</td><td><span class="hr-pill ${s.status === '待批阅' ? 'warn' : s.status === '退回修改' ? 'bad' : ''}">${esc(s.status)}</span></td><td>${s.score == null ? '待评' : esc(s.score)}</td><td>第${esc(s.attempt)}次</td><td><button class="small" onclick="reviewWorkorder('${s.orderId}','${s.studentId}')">查看与评价</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">暂无学生提交</td></tr>'}</tbody></table></div></section>`;
  };

  exportClass = function(){
    const defs = taskDefs(), rows = [['名次', '学号', '姓名', ...defs.map(t => t.title), '总分'], ...ranking().map((r, i) => [i + 1, r.id, r.name, ...defs.map(t => r.results[t.id]?.score ?? ''), r.score])];
    download('吴山苑酒店_班级成绩.csv', '\ufeff' + rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""').replace(/^[=+@-]/,"'") + '"').join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  };

  // ---------- 教师查看学生页面与教学展示 ----------
  let viewer = null;
  const viewerTabs = [['dashboard', '总览'], ['employees', '员工档案'], ['recruit', '招聘'], ['schedule', '排班'], ['payroll', '薪酬'], ['performance', '绩效'], ['training', '培训'], ['relations', '员工关系'], ['tasks', '情景任务']];
  // 这些按钮位于 modal 的 form 内，必须显式 type=button，否则点击会提交表单并离开当前页面。
  function viewerTable(rows, heads){
    return `<div class="tablewrap"><table class="hr-table"><thead><tr>${heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(v => `<td>${v}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${heads.length}" class="empty">暂无数据</td></tr>`}</tbody></table></div>`;
  }
  function viewerText(value, empty = '待填写') {
    const text = String(value ?? '').trim();
    return text ? esc(text).replace(/\n/g, '<br>') : `<span class="muted">${empty}</span>`;
  }
  function viewerJobCards(s) {
    const jobs = HR.v2Jobs(s);
    const saved = jobs.filter(j => HR.designed(j) || j.published || [j.duties, j.qualifications, j.skills, j.experience, j.education, j.salary, j.hours, j.questions].some(v => String(v || '').trim()));
    if (!saved.length) return '<p class="muted">该学生还没有填写岗位说明书；下方进度表可以看到哪些岗位尚未设计。</p>';
    return `<div class="viewerjobgrid">${saved.map(j => {
      const hired = (s.candidates || []).filter(c => c.job === j.id && c.stage === '已录用').length;
      const questions = String(j.questions || '').replace(/\r/g, '').split('\n').map(x => x.trim().replace(/^\s*(?:\d+[.、)]|[-•])\s*/, '')).filter(x => x.length >= 5);
      return `<section class="viewerjob">
        <div class="row between"><h3>${esc(j.title)}</h3><span class="hr-pill ${j.published ? '' : 'warn'}">${j.published ? '已发布' : '未发布'}</span></div>
        <p class="muted smalltext" style="margin:4px 0 0">${esc(j.dept)} · ${esc(j.level)} · 计划 ${esc(j.count)} 人 · 已录用 ${hired} 人 · ${HR.designed(j) ? '<span class="hr-pill">设计完整</span>' : '<span class="hr-pill warn">设计待完善</span>'}</p>
        <div class="viewerjob-meta">
          <span>经验要求</span><div>${viewerText(j.experience)}</div>
          <span>学历要求</span><div>${viewerText(j.education)}</div>
          <span>薪酬范围</span><div>${viewerText(j.salary)}</div>
          <span>工作时间</span><div>${viewerText(j.hours)}</div>
        </div>
        <div class="viewerjob-block"><b>岗位职责</b><div>${viewerText(j.duties)}</div></div>
        <div class="viewerjob-block"><b>任职资格</b><div>${viewerText(j.qualifications)}</div></div>
        <div class="viewerjob-block"><b>核心能力</b><div>${viewerText(j.skills)}</div></div>
        <div class="viewerjob-block"><b>结构化面试题</b>${questions.length ? `<ol style="margin:4px 0 0;padding-left:20px">${questions.map(q => `<li>${esc(q)}</li>`).join('')}</ol>` : '<div><span class="muted">待填写</span></div>'}</div>
        ${j.designedAt ? `<p class="smalltext muted" style="margin:8px 0 0">设计时间：${esc(new Date(j.designedAt).toLocaleString('zh-CN'))}</p>` : ''}
      </section>`;
    }).join('')}</div>`;
  }
  function viewerRelationCards(rc) {
    const t = rc.transfer || {}, d = rc.discipline || {}, g = rc.grievance || {};
    const cases = [
      { title: '调岗', name: t.name || '员工', sub: `${t.fromDept || '—'} ${t.fromRole || ''} → ${t.toDept || '—'} ${t.toRole || ''}`, status: t.status, fields: [['调岗原因', t.reason], ['员工沟通记录', t.consultation], ['薪酬保护安排', t.salaryProtection], ['生效日期', t.effectiveDate], ['培训计划', t.trainingPlan]] },
      { title: '违纪处理', name: d.name || '员工', sub: d.issue || '', status: d.status, fields: [['事实与证据', d.facts], ['既往提醒', d.priorWarnings], ['听取申辩', d.hearing], ['处理决定', d.decision], ['申诉渠道告知', d.appeal]] },
      { title: '员工申诉', name: g.name || '员工', sub: g.issue || '', status: g.status, fields: [['调查记录', g.investigation], ['调查结论', g.finding], ['补救措施', g.remedy], ['预防措施', g.prevention]] }
    ];
    return `<div class="viewerjobgrid">${cases.map(x => `<section class="viewerjob">
      <div class="row between"><h3>${esc(x.title)} · ${esc(x.name)}</h3><span class="hr-pill ${x.status === '已办理' ? '' : 'warn'}">${esc(x.status || '待办理')}</span></div>
      <p class="muted smalltext" style="margin:4px 0 0">${viewerText(x.sub)}</p>
      ${x.fields.map(([k, v]) => `<div class="viewerjob-block"><b>${esc(k)}</b><div>${viewerText(v)}</div></div>`).join('')}
    </section>`).join('')}</div>`;
  }
  function viewerBody(tab){
    const s = viewer.state, defs = taskDefs(), ownSubs = viewer.submissions || [];
    if (tab === 'dashboard') {
      const total = Object.values(s.taskResults || {}).reduce((a, x) => a + x.score, 0);
      const latest = (viewer.logs || [])[0];
      return `<div class="hr-grid"><div class="card"><div class="label">在册员工</div><div class="metric">${s.employees.filter(e => e.status !== '离职').length}</div></div><div class="card"><div class="label">情景任务分</div><div class="metric">${total}/${defs.length * 100}</div></div><div class="card"><div class="label">已录用</div><div class="metric">${s.candidates.filter(c => c.stage === '已录用').length}</div></div><div class="card"><div class="label">提交 / 待批阅</div><div class="metric">${ownSubs.length} / ${ownSubs.filter(x => x.status === '待批阅').length}</div></div></div><p class="muted smalltext">最近操作：${latest ? esc(new Date(latest.time).toLocaleString('zh-CN')) + ' · ' + esc(latest.action) : '暂无记录'}；成绩与业务记录均来自学生服务器存档。</p>`;
    }
    if (tab === 'employees') return viewerTable((s.employees || []).map(e => [esc(e.name), esc(e.dept), esc(e.role), `<span class="hr-pill ${e.status === '离职' ? 'bad' : e.status === '请假' ? 'warn' : ''}">${esc(e.status)}</span>`, money(e.base), esc(e.join), esc(e.contract), `${esc(e.ot || 0)}h`, e.nightQualified === false ? '<span class="hr-pill warn">夜班未训练</span>' : '已训练']), ['员工', '部门', '岗位', '状态', '月工资', '入职', '合同到期', '加班', '夜班']);
    if (tab === 'recruit') {
      const b = window.RecruitScore ? RecruitScore.build(s.recruitmentV4) : null;
      const head = `<h3>招聘管理五环节评分</h3><p class="smalltext muted">数据来自学生在“招聘管理”五个模块的提交评分（每环节 100 分），测评结果并入“甄选与录用”，图表与建议由教师端实时生成。</p>`;
      if (!b || !b.started) return head + '<p class="muted">该学生尚未在招聘管理仿真中提交任何环节。</p>';
      const c = b.counts;
      return head + (window.recruitViewerHtml ? window.recruitViewerHtml(s) : '') +
        `<h3 style="margin-top:18px">过程数据</h3>` +
        viewerTable([
          ['简历筛选', `${c.screeningDecided}/10 份已保存结论`, `A ${c.screeningA} · B ${c.screeningB} · C ${c.screeningC}`],
          ['面试邀约', `${c.invitations} 人`, c.screeningA ? `A 类 ${c.screeningA} 人中的 ${c.invitations} 人已发送` : '尚无 A 类候选人'],
          ['测评问卷', `${c.measurementsDone} 人完成两份`, 'MBTI 20 题 + 贝尔宾 18 题'],
          ['甄选与录用', `${c.selectionSaved} 条记录`, `Offer ${c.offers} 人 · 到岗 ${c.onboarded} 人`],
          ['数据报表', c.reportSubmitted ? '<span class="hr-pill">已提交</span>' : '<span class="hr-pill warn">未提交</span>', '七项比率 RPT-202610']
        ], ['环节', '完成情况', '说明']);
    }
    if (tab === 'schedule') return viewerTable(s.employees.filter(e => e.status !== '离职').slice(0, 80).map(e => { const a = s.shifts['2026-10-19_' + e.id] || []; return [esc(e.name) + '<br><small class="muted">' + esc(e.dept) + '</small>', esc(e.status), ...a, e.ot + 'h']; }), ['员工', '状态', '周一', '周二', '周三', '周四', '周五', '周六', '周日', '加班']) + '<p class="smalltext muted">仅展示保存的 2026-10-19 周班表，最多80人；与学生端排班页使用同一份周班表数据。</p>';
    if (tab === 'payroll') return viewerTable((s.payrollCases || []).map(c => { const r = (s.payrollReviews || {})[c.employeeId]; return [esc(c.name), esc(c.role), money(c.expected.gross), r ? money(r.gross) : '待复核', money(c.expected.net), r ? money(r.net) : '待复核', r ? '<span class="hr-pill">已复核</span>' : '<span class="hr-pill warn">待复核</span>']; }), ['员工', '岗位', '系统应发', '学生应发', '系统实发', '学生实发', '状态']);
    if (tab === 'performance') return viewerTable(Object.entries(s.performance).map(([id, r]) => [esc(s.employees.find(e => e.id === id)?.name || id), r.score, esc(r.kpis.map(k => k.name + ' ' + k.weight + '%/' + k.score).join('；')), esc(r.cause), esc(r.action), esc(r.review)]), ['员工', '综合分', 'KPI', '原因', '改进', '复盘']) + `<p class="smalltext muted">客房部校准：${esc(JSON.stringify(s.performanceCalibration?.客房部 || {}, null, 0))}</p>`;
    if (tab === 'training') return viewerTable(Object.keys(HR.REQUIRED_TRAINING).map(k => [esc(k), (s.trainingPlan?.[k] || []).map(id => { const x = (s.trainingCatalog || []).find(c => c.id === id); return x ? esc(x.title) + `<br><small class="muted">${esc(x.hours)}h · ${esc(x.focus)}</small>` : esc(id); }).join('<br>') || '<span class="muted">待配置</span>']), ['岗位—职级', '已配置课程']) + `<p class="smalltext muted">课程报名：${(s.courses || []).map(c => c.title + ' ' + c.members.length + '人').join('；')}</p>`;
    if (tab === 'relations') {
      const rc = s.relationCases || {};
      return `<h3>合同到期评估</h3>` + viewerTable((s.contractReviews || []).map(x => [esc(x.name), esc(x.role), esc(x.contract), esc(x.decision || '待评估'), esc(x.reason || '')]), ['员工', '岗位', '到期', '结论', '依据']) + `<h3 style="margin-top:18px">员工关系处理详情</h3>` + viewerRelationCards(rc) + `<p class="smalltext muted">离职办理：${esc(s.employees.find(e => e.id === 'E0011')?.exitStep ?? 0)}/4 步</p>`;
    }
    if (tab === 'tasks') {
      const rows = defs.map(t => { const p = HR.evaluate(s, t.id); const result = (s.taskResults || {})[t.id]; return [esc(t.title), `${p.checks.filter(Boolean).length}/${p.checks.length}步`, result ? `${esc(result.score)}分` : '未提交', p.checks.map((x, i) => `${x ? '✓' : '○'} ${esc(t.steps[i])}`).join('<br>')]; });
      return viewerTable(rows, ['情景任务', '步骤', '成绩', '步骤明细']) + `<h3 style="margin-top:16px">教师情景任务提交</h3>` + viewerTable(ownSubs.map(x => [esc((learning.orders.find(o => o.id === x.orderId) || {}).title || x.orderId), esc(x.status), x.score == null ? '待评' : esc(x.score), esc(x.feedback || '')]), ['任务', '状态', '分数', '教师反馈']);
    }
    return '';
  }
  window.studentViewerTab = function(tab){
    if (!viewer) return;
    viewer.tab = tab;
    const body = $('#studentViewerBody'); if (!body) return;
    body.innerHTML = viewerBody(tab);
    document.querySelectorAll('#studentViewerTabs button').forEach(b => b.className = b.dataset.tab === tab ? '' : 'secondary');
  };

  function studentViewerTabs(){
    return `<div class="viewertabs" id="studentViewerTabs">${viewerTabs.map(([k, n]) => `<button type="button" class="${viewer && viewer.tab === k ? '' : 'secondary'}" data-tab="${k}" onclick="studentViewerTab('${k}')">${n}</button>`).join('')}</div>`;
  }
  // ---------- 教师课堂演练台 ----------
  window.teacherDemoPage = function(){
    if (!session.teacher) return;
    // 外层教师页不再重复标题、导航和操作按钮，整页交给同源演练台；返回与重置在演练台头部完成。
    $('#content').innerHTML = `<iframe id="teacherDemoFrame" src="/hotel/demo?embed=1" title="教师教学演练台" style="display:block;width:100%;height:100vh;border:0;background:#fff"></iframe>`;
  };
  window.teacherDemoOpenNew = function(){ window.open('/hotel/demo?embed=1', '_blank', 'noopener'); };
  window.teacherDemoReset = async function(){
    if (!await askConfirm('重置教师演练存档？仅清除本演练台的操作记录并恢复初始数据，不会影响任何学生。')) return;
    try {
      await api('/hotel/api/teacher/demo/reset', { method: 'POST', body: '{}' });
      const frame = $('#teacherDemoFrame');
      if (frame) frame.src = '/hotel/demo?embed=1&t=' + Date.now();
      else location.reload();
      toast('教师演练存档已重置');
    } catch (e) { toast('重置失败：' + e.message); }
  };
  // 演练页自行保存和同步，不整页重绘，避免打断教师正在进行的操作。
  window.teacherDemoAutoRefresh = function(){};

  viewStudent = async function(id){
    const detailState = window.TeacherDetailState || (window.TeacherDetailState = { pending: 0 });
    detailState.pending++;
    // 先打开加载态，既给教师明确反馈，也让后台刷新立即让位，避免请求期间整页重绘。
    modal('正在打开学生过程…', '<p class="muted">正在从服务器读取该学生的业务记录，请稍候。</p>', null, '关闭', { wide: true });
    try{
      const r = await api('/hotel/api/teacher/student?id=' + encodeURIComponent(id));
      viewer = { student: r.student, state: r.student.state, logs: r.logs, tab: 'dashboard', submissions: learning.submissions.filter(s => s.studentId === id) };
      modal('学生工作台（只读） · ' + r.student.name + ' / ' + r.student.id, `<div class="row between"><span>版本 ${r.student.version} · ${esc(new Date(r.student.updated).toLocaleString('zh-CN'))}</span><span class="hr-pill">教师只读预览</span></div><div class="row" style="margin:10px 0"><span class="muted smalltext">学生个人展示只在课堂总览中查看；教学展示与演练已改为教师自己的实操台。</span></div>${studentViewerTabs()}<div class="viewerbody" id="studentViewerBody">${viewerBody('dashboard')}</div><details style="margin-top:18px"><summary>完整操作记录（${r.logs.length}条）</summary>${logTable(r.logs)}</details>`, null, '保存', {wide:true});
    }catch(e){
      const d = $('#modal'); if (d && d.open) d.close();
      toast(e.message);
    }finally{
      detailState.pending = Math.max(0, detailState.pending - 1);
    }
  };

  Object.assign(window, { viewResume, reviewPayroll, editCalibration, configureTraining, editContractReview, editTransfer, editDiscipline, editGrievance, teacherDemoPage: window.teacherDemoPage });
})();



