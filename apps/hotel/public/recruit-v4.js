'use strict';
// 招聘管理：接入六环节仿真系统（同源 iframe），存档写入学生服务器状态，教师端据此出图表。
(function(){
  const TABS = [
    ['job', '招聘需求', '岗位说明书与五维评分'],
    ['channels', '招聘渠道', '渠道组合与预算'],
    ['candidates', '简历筛选', '10 份履历判断'],
    ['measurements', '测评管理', '邀约与两份问卷'],
    ['selection', '甄选与录用', '面试、Offer 与到岗'],
    ['reports', '数据报表', '七项比率与改进']
  ];
  let tab = 'job', ready = false, saveTimer = null, lastPushed = '';
  const style = document.createElement('style');
  style.textContent = `
  .rv4-steps{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin:0 0 14px;position:sticky;top:62px;z-index:6;background:var(--bg);padding:8px 0 10px}
  .rv4-step{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:10px 12px;border:1px solid var(--line);border-radius:9px;background:#fff;color:var(--ink);text-align:left;cursor:pointer;min-width:0;transition:.15s}
  .rv4-step b{font:600 11px/1.2 Georgia,serif;color:#9aa8af;letter-spacing:1px}
  .rv4-step span{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
  .rv4-step i{font-style:normal;font-size:11px;color:#8a9aa2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
  .rv4-step:hover{border-color:#b9cfcb}
  .rv4-step.active{background:#14333d;border-color:#14333d;color:#fff;box-shadow:0 4px 14px #14333d1f}
  .rv4-step.active b{color:#d5aa61}.rv4-step.active i{color:#a9c3c0}
  .rv4-step .rv4-score{font-style:normal;font-size:12px;font-weight:700;color:#12796c}
  .rv4-step.active .rv4-score{color:#f0d9a8}
  .rv4-summary{display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin:0 0 12px;font-size:12px;color:#647b86}
  .rv4-summary b{font-size:15px;color:#203541}
  .rv4-frame{border:1px solid var(--line);border-radius:12px;background:#f3f6f7;overflow:hidden;box-shadow:0 6px 20px #2035410a}
  .rv4-frame iframe{display:block;width:100%;height:calc(100vh - 322px);min-height:640px;border:0;background:#f3f6f7}
  @media(max-width:1100px){.rv4-steps{grid-template-columns:repeat(3,minmax(0,1fr))}.rv4-frame iframe{height:calc(100vh - 420px)}}
  @media(max-width:700px){.rv4-steps{grid-template-columns:repeat(2,minmax(0,1fr))}.rv4-frame iframe{height:calc(100vh - 470px);min-height:560px}}
  `;
  document.head.append(style);

  const frame = () => document.getElementById('recruitFrame');
  function buildSummary() {
    const RS = window.RecruitScore;
    const s = (typeof state === 'function' && session && !session.teacher) ? state() : null;
    return RS && s ? RS.build(s.recruitmentV4) : null;
  }
  function post(message) {
    const f = frame();
    if (!f || !f.contentWindow) return;
    try { f.contentWindow.postMessage(message, location.origin); } catch (e) { /* 同源失败时留待下次重试 */ }
  }
  function initFrame() {
    post({ type: 'hr-recruit:init', state: (state().recruitmentV4) || null, nav: tab });
  }
  function paintSteps() {
    const board = buildSummary();
    document.querySelectorAll('[data-rv4tab]').forEach(btn => {
      const key = btn.dataset.rv4tab;
      btn.className = 'rv4-step' + (key === tab ? ' active' : '');
      const stage = board && board.stages.find(st => st.key === key);
      const note = btn.querySelector('i');
      if (note) note.innerHTML = stage && stage.submitted ? `<em class="rv4-score">${stage.score} 分</em>` : (stage ? '待提交评分' : TABS.find(t => t[0] === key)[2]);
    });
    const total = document.getElementById('rv4Total');
    if (total && board) total.innerHTML = board.submitted
      ? `<b>${board.overall}</b> 分 · 已提交 ${board.submitted}/6 个环节`
      : '尚未提交评分 · 六环节各 100 分';
  }
  function onState(v4) {
    if (!v4 || typeof v4 !== 'object') return;
    const s = state();
    s.recruitmentV4 = v4;
    paintSteps();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = null; save(); }, 1200);
  }
  window.addEventListener('message', event => {
    if (event.origin !== location.origin) return;
    const data = event.data || {};
    if (data.type === 'hr-recruit:ready') { ready = true; initFrame(); return; }
    if (data.type === 'hr-recruit:state') { onState(data.state); return; }
    if (data.type === 'hr-recruit:height' && data.height) {
      const frame = $('#recruitFrame');
      if (frame) frame.style.height = Math.max(560, Math.min(8000, Math.round(data.height))) + 'px';
      return;
    }
    if (data.type === 'hr-recruit:nav' && data.nav && TABS.some(t => t[0] === data.nav)) { tab = data.nav; paintSteps(); }
  });
  window.recruitV4Tab = function (key) {
    if (!TABS.some(t => t[0] === key)) return;
    tab = key; paintSteps(); post({ type: 'hr-recruit:nav', nav: key });
  };
  window.addEventListener('beforeunload', () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; save(); } });

  recruit = function () {
    const board = buildSummary();
    $('#content').innerHTML = title('招聘管理', '六环节仿真：需求 → 渠道 → 筛选 → 测评 → 甄选录用 → 数据报表 · 每环节独立评分', '') +
      `<div class="rv4-steps">${TABS.map(([k, n, d], i) => {
        const stage = board && board.stages.find(st => st.key === k);
        return `<button type="button" class="rv4-step${k === tab ? ' active' : ''}" data-rv4tab="${k}" onclick="recruitV4Tab('${k}')"><b>0${i + 1}</b><span>${n}</span><i>${stage && stage.submitted ? `<em class="rv4-score">${stage.score} 分</em>` : d}</i></button>`;
      }).join('')}</div>` +
      `<div class="rv4-summary"><span id="rv4Total">${board && board.submitted ? `<b>${board.overall}</b> 分 · 已提交 ${board.submitted}/6 个环节` : '尚未提交评分 · 六环节各 100 分'}</span><span>·</span><span>操作自动保存到服务器存档，教师端按环节生成评分图表</span><span>·</span><span>模拟数据，用于课堂实训</span></div>` +
      `<div class="rv4-frame"><iframe id="recruitFrame" title="招聘管理六环节仿真" src="/hotel/recruit/index.html?embed=1"></iframe></div>`;
    ready = false; lastPushed = '';
    const f = frame();
    if (f) f.addEventListener('load', () => { if (ready) initFrame(); else setTimeout(() => { if (ready) initFrame(); }, 400); });
  };
})();