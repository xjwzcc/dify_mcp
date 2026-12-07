'use strict';
// 招聘管理六环节评分汇总：学生端、教师端与服务器共用同一份口径。
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RecruitScore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  const STAGES = [
    { key: 'job', label: '招聘需求', short: '需求' },
    { key: 'channels', label: '招聘渠道', short: '渠道' },
    { key: 'screening', label: '简历筛选', short: '筛选' },
    { key: 'measurements', label: '测评管理', short: '测评' },
    { key: 'selection', label: '甄选与录用', short: '甄选' },
    { key: 'reports', label: '数据报表', short: '报表' }
  ];
  const STAGE_HINTS = {
    job: '回到“招聘需求”，按基础信息、职责描述、任职资格、薪酬与应聘、合规性五维补齐岗位说明书，重点写清职责条目、工作动作与可判定的任职条件。',
    channels: '回到“招聘渠道”，在 3000 元预算内说明渠道组合、到岗周期与人群供给依据，避免只勾选渠道不写方案说明。',
    screening: '回到“简历筛选”，逐份给出 A/B/C 结论、选择理由与不少于 8 字的依据，重点核对经验、班次、薪资与岗位要求的对应关系。',
    measurements: '回到“测评管理”，为 A 类候选人发送邀约并完成 MBTI 与贝尔宾两份问卷，再写清结果解读与面试追问问题，避免把倾向分当作录用结论。',
    selection: '回到“甄选与录用”，补齐面试时间、面试官、方式、到面状态与四项评分，按案例证据作初试、复试与录用建议，并核对 Offer、回复、到岗与转正的一致性。',
    reports: '回到“数据报表”，按批次人数逐项计算七项比率（保留一位或两位小数），指出相对流失最高的环节，并给出可执行的改进措施与跟踪方式。'
  };
  const DIM_HINTS = {
    '基础信息': '职位名称、部门、汇报对象、招聘人数与工作地点要与用人申请一致。',
    '职责描述': '职责按条目写，覆盖入住退房、预订交接、宾客服务三类任务，并多用“办理、核对、处理”等动作词。',
    '任职资格': '写清学历、1 年相关经验、语言与 PMS 操作、轮班条件，避免“形象气质佳”等笼统或与岗位无关的表述。',
    '薪酬与应聘': '薪酬区间对齐 4500—5500 元，补全福利、投递方式与 12 月 10 日前的截止日期。',
    '合规性': '删除性别、婚育、户籍、年龄、身高等与岗位无关的限制。',
    '预算控制': '渠道费用合计不要超过 3000 元，并说明费用结构。',
    '到岗时效': '按 11 月 29 日至 12 月 10 日的窗口核对渠道周期，超窗口渠道要说明分批或储备安排。',
    '人群与供给': '说明渠道覆盖的酒店前台人群与有效简历供给量，避免只看曝光量。',
    '决策依据': '方案说明写足预算、周期、组合取舍三类依据，不少于 30 字。',
    '处理完整性': '10 份简历都要保存结论，草稿不计入完成。',
    '岗位匹配判断': '按履历证据判断 A/B/C：经验不足、班次冲突、薪资超预算、信息缺失都应落到不通过或备选。',
    '筛选依据': '每份记录的选择理由要与该候选人的关键缺口对应，并补充具体文字依据。',
    '记录一致性': '备选与不通过必须写理由，通过也要留下判断依据。',
    '邀约与分配': 'A 类候选人要逐一发送邀约，填写时间、面试官、方式与地点。',
    '问卷完成记录': 'MBTI 20 题与贝尔宾 18 题都要完成，可让候选人作答或接收模拟回执。',
    '结果解读': '解读不少于 20 字，并说明倾向结果只作参考、需结合面试证据核实。',
    '面试核验': '针对测评结果写岗位相关追问，要求具体行为或经历证据。',
    '流程记录': '每位候选人的面试时间、面试官、方式与到面状态要完整。',
    '面试评价': '四项评分要与面试实录对应，未到面者不得填写实际评分。',
    '甄选结论': '初试、复试与录用建议要一致：未通过初试不应直接给录用建议。',
    '录用流程一致性': '发 Offer 前完成两轮面试，薪资在 4500—5500 元，回复与到岗日期要先后合理。',
    '评价依据': '评价依据不少于 20 字，写清候选人的回答与行为证据。',
    '指标计算': '七项比率的分子分母不要错位，邀约率分母是合格简历数，入职率分母是接受 Offer 人数。',
    '数据判断': '指出七项比率中最低的环节，并引用本批次人数或比率作为依据。',
    '改进措施': '措施要指向简历获取与初筛，写清动作、责任与验证方式。'
  };
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const round1 = v => Math.round(v * 10) / 10;

  function dimsOf(r) {
    if (!r || !Array.isArray(r.dims)) return [];
    return r.dims.map(d => ({ key: d.key, label: d.label, score: num(d.score) || 0, max: num(d.max) || 0 }));
  }
  function stageScore(v4, key) {
    if (key === 'job') return v4 && v4.assessment && num(v4.assessment.total) !== null ? v4.assessment.total : null;
    const r = v4 && v4.moduleAssessments && v4.moduleAssessments[key];
    return r && num(r.total) !== null ? r.total : null;
  }
  function stageDims(v4, key) {
    if (key === 'job') return dimsOf(v4 && v4.assessment);
    const r = v4 && v4.moduleAssessments && v4.moduleAssessments[key];
    return dimsOf(r);
  }
  function stageAt(v4, key) {
    if (key === 'job') return (v4 && v4.assessment && v4.assessment.scoredAt) || null;
    const r = v4 && v4.moduleAssessments && v4.moduleAssessments[key];
    return (r && r.scoredAt) || null;
  }
  function counts(v4) {
    const v = v4 || {};
    const screening = v.screening || {};
    const decisions = Object.values(screening).map(x => x && x.decision).filter(Boolean);
    const record = x => x && /^[ABC]$/.test(x);
    const measurements = v.measurements || {};
    const done = Object.values(measurements).filter(m => m && m.mbti && m.belbin && m.mbti.status === 'completed' && m.belbin.status === 'completed').length;
    const records = v.selectionRecords || {};
    const offers = Object.values(records).filter(r => r && ['sent', 'accepted', 'declined', 'onboarded'].includes(r.offerStatus)).length;
    const onboarded = Object.values(records).filter(r => r && r.offerStatus === 'onboarded').length;
    return {
      screeningTotal: 10,
      screeningDecided: decisions.filter(record).length,
      screeningA: decisions.filter(d => d === 'A').length,
      screeningB: decisions.filter(d => d === 'B').length,
      screeningC: decisions.filter(d => d === 'C').length,
      invitations: Object.keys(v.invitations || {}).length,
      measurementsDone: done,
      selectionSaved: Object.keys(records).length,
      offers,
      onboarded,
      reportSubmitted: !!(v.moduleAssessments && v.moduleAssessments.reports)
    };
  }
  function build(v4) {
    const stages = STAGES.map(st => {
      const score = stageScore(v4, st.key);
      return {
        key: st.key, label: st.label, short: st.short,
        score: score === null ? null : Math.round(score),
        submitted: score !== null,
        dims: stageDims(v4, st.key),
        scoredAt: stageAt(v4, st.key)
      };
    });
    const done = stages.filter(s => s.submitted);
    const overall = done.length ? Math.round(done.reduce((a, s) => a + s.score, 0) / done.length) : null;
    const updated = done.map(s => s.scoredAt).filter(Boolean).sort().pop() || null;
    return { started: !!v4, stages, overall, submitted: done.length, counts: counts(v4), updated };
  }
  // 服务器教师列表使用精简版，避免把整份作答数据带进列表接口。
  function summary(v4) {
    const b = build(v4);
    return {
      started: b.started, overall: b.overall, submitted: b.submitted, counts: b.counts, updated: b.updated,
      stages: b.stages.map(s => ({ key: s.key, label: s.label, short: s.short, score: s.score, submitted: s.submitted, dims: s.dims }))
    };
  }
  function band(overall) {
    if (overall === null) return { label: '未开始', tone: 'warn' };
    if (overall >= 90) return { label: '优秀', tone: 'ok' };
    if (overall >= 80) return { label: '良好', tone: 'ok' };
    if (overall >= 70) return { label: '合格', tone: 'tip' };
    return { label: '需重点辅导', tone: 'warn' };
  }
  // 分析建议：先看完成度，再看最弱环节与最弱维度，最后给总体判断。
  function advice(board, options) {
    const opts = options || {};
    const list = [];
    if (!board || !board.started || !board.submitted) {
      list.push({ tone: 'warn', title: '尚未提交任何环节', text: '六个环节按“需求 → 渠道 → 筛选 → 测评 → 甄选 → 报表”顺序推进，每完成一个环节先提交评分，教师端才能看到过程数据。' });
      return list;
    }
    const missing = board.stages.filter(s => !s.submitted);
    if (missing.length) list.push({ tone: 'tip', title: `还有 ${missing.length} 个环节未提交评分`, text: missing.map(s => s.label).join('、') + '。未提交的环节不计入总分，建议按顺序补齐。' });
    const done = board.stages.filter(s => s.submitted).sort((a, b) => a.score - b.score);
    const weak = done[0];
    if (weak && weak.score < 85) {
      const dim = (weak.dims || []).slice().sort((a, b) => (a.max ? a.score / a.max : 0) - (b.max ? b.score / b.max : 0))[0];
      list.push({
        tone: weak.score < 70 ? 'warn' : 'tip',
        title: `最薄弱环节：${weak.label} ${weak.score} 分`,
        text: (dim && DIM_HINTS[dim.label] ? `「${dim.label}」得分 ${dim.score}/${dim.max}，是主要失分点。` : '') + (STAGE_HINTS[weak.key] || '')
      });
    } else if (weak) {
      const scope = missing.length ? `已提交的 ${done.length} 个环节` : '六个环节';
      list.push({ tone: 'ok', title: `${scope}均达到较好水平`, text: missing.length ? '已提交部分证据较完整，建议按顺序补齐剩余环节后再做整体复盘。' : '继续保持证据化记录：筛选结论、面试评价与报表改进措施都要能追溯到具体人选与数据。' });
    }
    const c = board.counts || {};
    if (!opts.skipCounts) {
      if (c.screeningDecided < 10) list.push({ tone: 'tip', title: `简历筛选完成 ${c.screeningDecided}/10 份`, text: '未保存的草稿不计入完成度，建议逐份保存结论与依据。' });
      if (c.screeningDecided && c.screeningA && !c.invitations) list.push({ tone: 'tip', title: 'A 类候选人尚未发送邀约', text: 'A 类筛选保存后，需要在“测评管理”发送面试邀约，系统才会自动分配两份问卷。' });
      if (c.invitations && c.measurementsDone < c.invitations) list.push({ tone: 'tip', title: `测评完成 ${c.measurementsDone}/${c.invitations} 人`, text: '可让候选人作答或接收模拟回执，两份问卷都完成后才计入测评成绩。' });
      if (c.selectionSaved === 0 && c.screeningDecided > 0) list.push({ tone: 'tip', title: '甄选与录用尚未留下记录', text: '至少完成一名候选人的面试安排、四项评分与甄选结论，形成完整证据链。' });
      if (!c.reportSubmitted) list.push({ tone: 'tip', title: '数据报表尚未提交', text: '用独立批次 RPT-202610 的七项比率练习计算与诊断，它是招聘闭环的最后一环。' });
    }
    const b = band(board.overall);
    list.push({ tone: b.tone, title: `${missing.length ? '已提交环节均分' : '总体水平'}：${b.label}（${board.overall} 分）`, text: missing.length ? `当前完成 ${board.submitted}/6 个环节，补齐后教师端会给出完整诊断。` : board.overall >= 80 ? '过程记录完整，可进一步要求说明判断依据与边界条件。' : board.overall >= 70 ? '基本流程已走通，建议针对最弱环节做一次复盘重做。' : '建议回到最薄弱环节，按评分明细逐项修正后重新提交。' });
    return list;
  }
  function bandInfo(overall) { return band(overall); }
  return { STAGES, STAGE_HINTS, DIM_HINTS, build, summary, advice, band: bandInfo };
});