'use strict';
// 酒店人力资源实训课程数据与服务器评分规则。浏览器与 Node 共用同一份课程定义。
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HotelCurriculum = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  const TODAY = '2026-10-20';
  const MONTH = '2026-10';
  const RECRUIT_DEPTS = ['前厅部', '客房部', '餐饮部'];
  const LEVELS = ['员工', '主管', '经理'];

  const job = (id, dept, title, level, count) => ({
    id, dept, title, level, count, published: false, curriculum: 'v2',
    duties: '', qualifications: '', skills: '', experience: '', education: '',
    salary: '', hours: '', questions: '', designedAt: ''
  });

  const JOBS = [
    job('J-FD-E', '前厅部', '前台接待员', '员工', 3),
    job('J-FD-S', '前厅部', '前台主管', '主管', 1),
    job('J-FD-M', '前厅部', '前厅经理', '经理', 1),
    job('J-HK-E', '客房部', '客房服务员', '员工', 4),
    job('J-HK-S', '客房部', '客房主管', '主管', 1),
    job('J-HK-M', '客房部', '客房经理', '经理', 1),
    job('J-RS-E', '餐饮部', '餐厅服务员', '员工', 3),
    job('J-RS-S', '餐饮部', '餐饮主管', '主管', 1),
    job('J-RS-M', '餐饮部', '餐饮经理', '经理', 1)
  ];

  const resume = (summary, education, work, service, certificates, skills, motivation, availability, expectedSalary, strengths, gaps) => ({
    summary, education, work, service, certificates, skills, motivation, availability, expectedSalary, strengths, gaps
  });

  const CANDIDATES = [
    {
      id: 'C-FD-E-01', name: '林悦', job: 'J-FD-E', exp: 2, skill: 86, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '酒店管理大专毕业，两年前台接待经验，熟悉入住退房、房态核对和基础账务。',
        '苏州旅游职业学院 · 酒店管理 · 大专 · 2021.09—2024.06',
        [{ period: '2024.07—2026.09', company: '湖畔假日酒店', role: '前台接待', duties: '独立办理入住退房，核对预订与房态，处理押金、发票和简单账务差异。', achievement: '高峰期单班接待42组客人，账务差异当月为零；获季度服务之星。' }],
        '参与中秋客房满房应急接待，负责分流等候客人、协调行李与客房清扫进度。',
        ['普通话二级甲等', '红十字急救证', '酒店英语初级'],
        ['PMS/Opera 基础操作', '入住退房流程', '客诉初筛与升级', '基础英语接待'],
        '希望在前厅岗位继续积累国际连锁酒店经验，未来向前台主管发展。',
        '一周内到岗，可接受轮班和夜班。',
        '4800—5200元/月',
        '接待流程完整，能说明账务差异的核对步骤；有满房应急经历。',
        '对复杂投诉授权边界理解一般，需要在面试中追问。'
      )
    },
    {
      id: 'C-FD-E-02', name: '顾辰', job: 'J-FD-E', exp: 1, skill: 70, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '旅游管理本科毕业，有一年民宿前台和一年客服中心经历，服务意识较好，PMS熟练度一般。',
        '江南应用技术学院 · 旅游管理 · 本科 · 2020.09—2024.06',
        [{ period: '2023.07—2024.05', company: '苏州市政务热线', role: '客服坐席', duties: '接听咨询、记录工单、按权限转办并回访。', achievement: '月均处理260通来电，满意度92%。' }, { period: '2024.08—2025.08', company: '平江路·栖溪民宿', role: '前台兼管家', duties: '办理入住、介绍周边、处理房间需求与简单投诉。', achievement: '协助门店将线上差评率从8%降至4%。' }],
        '负责过民宿节假日的房间调配与早餐供应协调，熟悉小规模团队协作。',
        ['普通话二级乙等', '茶艺师初级'],
        ['基础收银', '客诉沟通', '办公软件', 'PMS 入门'],
        '希望进入规范化酒店体系，系统学习前厅标准流程。',
        '两周内到岗，可轮班；夜班需提前一周排定。',
        '4500—4800元/月',
        '沟通耐心，有客服工单闭环意识；民宿经历能证明独立值班。',
        '大型酒店PMS和账务核对经验不足，需要岗位带教。'
      )
    },
    {
      id: 'C-FD-S-01', name: '周婉清', job: 'J-FD-S', exp: 6, skill: 88, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '六年前厅经验，从接待晋升主管，带过12人班组，熟悉排班、投诉升级和跨部门协调。',
        '苏州职业大学 · 酒店管理 · 大专 · 2016.09—2019.06',
        [{ period: '2019.07—2022.03', company: '金鸡湖君澜酒店', role: '前台接待/资深接待', duties: '贵宾接待、账务复核、带教新人。', achievement: '连续12个月账务零差错，带教5名新员工。' }, { period: '2022.04—2026.09', company: '金鸡湖君澜酒店', role: '前台主管', duties: '负责12人排班、现场督导、投诉升级、日报与跨部门协调。', achievement: '旺季客诉闭环时长由48小时降至24小时；班组流失率下降。' }],
        '主导过演唱会散场高峰的分流方案，协调安保、客房和行李房。',
        ['普通话二级甲等', '劳动关系协调员四级', '红十字急救证'],
        ['排班与现场督导', '投诉升级处理', 'PMS报表', '基础英语', '跨部门协调'],
        '希望在前厅主管岗位承担更大的服务质量管理责任。',
        '一个月内到岗，可接受轮班。',
        '6800—7500元/月',
        '有带班和排班实绩，能说明投诉升级的边界与记录方式。',
        '预算和人力成本分析经验较少，需在经理岗培养。'
      )
    },
    {
      id: 'C-FD-S-02', name: '何嘉树', job: 'J-FD-S', exp: 4, skill: 78, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '四年礼宾与前台经历，服务动作规范，团队管理经验有限。',
        '南京旅游职业学院 · 酒店管理 · 大专 · 2018.09—2021.06',
        [{ period: '2021.07—2023.08', company: '金陵汇酒店', role: '礼宾员', duties: '行李、问询、接送机协调与贵宾动线服务。', achievement: '建立行李房交接清单，遗失物投诉下降。' }, { period: '2023.09—2026.09', company: '金陵汇酒店', role: '前台资深接待', duties: '独立值班、带教2名新人、处理夜间突发。', achievement: '夜间入住异常处理获客人书面表扬。' }],
        '参与过大型会议团队接待，负责行李与房卡集中办理。',
        ['普通话二级甲等', '导游证', '急救证'],
        ['贵宾接待', '行李与动线协调', '夜间值班', '基础英语'],
        '希望从资深接待晋升主管，补足排班和绩效管理能力。',
        '两周内到岗，可轮班。',
        '6200—6800元/月',
        '服务细节和夜间独立处置能力较强。',
        '缺少正式排班、绩效面谈和投诉升级决策记录。'
      )
    },
    {
      id: 'C-FD-M-01', name: '沈立群', job: 'J-FD-M', exp: 12, skill: 92, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '十二年酒店前厅经验，历任主管、副经理，负责预算、服务标准和跨部门项目。',
        '浙江大学 · 旅游管理 · 本科 · 2008.09—2012.06',
        [{ period: '2012.07—2017.05', company: '杭州西溪喜来登', role: '前台主管', duties: '排班、现场督导、投诉处理与培训。', achievement: '建立交接班清单，账务差错率下降60%。' }, { period: '2017.06—2026.09', company: '苏州湾华邑酒店', role: '前厅副经理', duties: '管理35人团队，负责预算、人力成本、服务标准和系统升级。', achievement: '将前台平均等候时间从11分钟降至6分钟；年度预算偏差控制在3%以内。' }],
        '牵头过PMS切换、节假日客流预测和跨部门服务恢复演练。',
        ['普通话二级甲等', '英语CET-6', '劳动关系协调员三级'],
        ['前厅预算', '服务标准设计', '排班与人效', 'PMS项目', '客诉治理', '英语商务沟通'],
        '希望在完整服务型酒店负责前厅整体经营与服务品质。',
        '一个月内到岗，可接受轮班与节假日值班。',
        '11000—13000元/月',
        '有预算、人效和系统项目实绩，能从经营视角说明前厅管理。',
        '对本地市场渠道需要短期适应。'
      )
    },
    {
      id: 'C-FD-M-02', name: '唐雪', job: 'J-FD-M', exp: 9, skill: 84, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '九年前厅经验，主管岗位五年，擅长现场服务和投诉处理，预算经验较少。',
        '扬州大学 · 旅游管理 · 大专 · 2013.09—2016.06',
        [{ period: '2016.07—2021.03', company: '无锡太湖饭店', role: '前台接待/主管', duties: '接待、账务、排班和现场督导。', achievement: '连续三年获服务标兵，带教8名新人。' }, { period: '2021.04—2026.09', company: '无锡太湖饭店', role: '前厅主管', duties: '负责18人班组，处理投诉升级、服务检查和培训。', achievement: '客诉满意度提升至96%，但预算管理由经理负责。' }],
        '负责过节假日客流预案和贵宾接待，未独立编制年度预算。',
        ['普通话二级甲等', '英语CET-4', '急救证'],
        ['现场督导', '投诉处理', '排班', '服务培训', 'PMS报表'],
        '希望承担前厅经理职责，愿意补足财务和经营分析能力。',
        '三周内到岗，可轮班。',
        '9800—11000元/月',
        '现场管理和客诉治理扎实，团队口碑较好。',
        '缺少独立预算、人力成本和人效分析经验。'
      )
    },
    {
      id: 'C-HK-E-01', name: '陈秀兰', job: 'J-HK-E', exp: 5, skill: 82, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '五年客房服务经验，熟悉清扫SOP、布草管理和客人物品处理。',
        '苏州商业学校 · 酒店服务 · 中专 · 2018.09—2021.06',
        [{ period: '2021.07—2026.09', company: '吴江宾馆', role: '客房服务员', duties: '负责14间客房日常清扫、布草更换、遗失物登记和报修。', achievement: '月度质检平均96分；两次发现客人遗留贵重物品并规范归还。' }],
        '参与过会议团队集中退房后的抢房，按优先级完成房态更新。',
        ['客房服务员初级', '消防设施操作员（初级）'],
        ['客房清扫SOP', '布草与化学品安全', '遗失物处理', '报修流程'],
        '希望在稳定酒店长期工作，学习客房质检和带班。',
        '一周内到岗，可轮班。',
        '4000—4500元/月',
        'SOP熟练，有遗失物和抢房实绩。',
        '不熟悉客房报表和简单英语沟通。'
      )
    },
    {
      id: 'C-HK-E-02', name: '王乐乐', job: 'J-HK-E', exp: 1, skill: 66, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '酒店管理大专毕业，一年客房实习与服务经历，动作规范但速度不足。',
        '苏州旅游职业学院 · 酒店管理 · 大专 · 2022.09—2025.06',
        [{ period: '2024.07—2025.06', company: '同里湖度假村', role: '客房实习生', duties: '协助清扫、补货、布草分类和报修登记。', achievement: '实习末期可独立完成10间客房，质检合格率88%。' }],
        '参与过暑期旺季抢房，主要负责布草补充和公共区域整理。',
        ['普通话二级乙等', '红十字急救证'],
        ['基础清扫', '布草分类', '礼貌沟通'],
        '希望获得系统带教，尽快达到独立上岗标准。',
        '随时到岗，可轮班。',
        '3800—4200元/月',
        '态度踏实，能承认速度短板并说明改进方法。',
        '独立清扫速度和质检稳定性不足，需试用期训练。'
      )
    },
    {
      id: 'C-HK-S-01', name: '赵海燕', job: 'J-HK-S', exp: 8, skill: 87, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '八年客房经验，五年领班，熟悉质检、排班、布草盘点和跨部门报修。',
        '苏州职业大学 · 酒店管理 · 大专 · 2014.09—2017.06',
        [{ period: '2017.07—2020.12', company: '苏州会议中心酒店', role: '客房服务员/领班', duties: '清扫、质检、带教新人。', achievement: '带教12名新人，质检通过率提升至95%。' }, { period: '2021.01—2026.09', company: '苏州会议中心酒店', role: '客房主管', duties: '负责28人排班、日质检、布草盘点、报修协调和客诉处理。', achievement: '把重复报修率下降30%，月度布草损耗控制在预算内。' }],
        '参与过大型会议集中退房和房态紧张时的跨楼层支援。',
        ['客房服务员中级', '劳动关系协调员四级', '消防设施操作员'],
        ['客房质检', '排班与带教', '布草盘点', '报修协调', '客诉处理'],
        '希望在客房主管岗位继续提升质检体系和团队稳定。',
        '两周内到岗，可轮班。',
        '6500—7200元/月',
        '有质检、排班和损耗控制实绩，能说明跨部门报修闭环。',
        '英语沟通和数据分析需要继续提升。'
      )
    },
    {
      id: 'C-HK-S-02', name: '刘敏', job: 'J-HK-S', exp: 5, skill: 74, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '五年客房领班经验，现场执行强，库存和数据分析经验不足。',
        '苏州商业学校 · 酒店服务 · 中专 · 2016.09—2019.06',
        [{ period: '2019.07—2021.12', company: '常熟虞山饭店', role: '客房服务员', duties: '清扫、补货、报修。', achievement: '月度质检稳定在92分以上。' }, { period: '2022.01—2026.09', company: '常熟虞山饭店', role: '客房领班', duties: '带8人班组、检查房间、登记布草和耗材。', achievement: '在人员紧张时顶岗，保障会议团队房态。' }],
        '负责过楼层开荒和节前深度清洁。',
        ['客房服务员中级', '消防设施操作员'],
        ['现场带班', '客房质检', '耗材登记', '基础排班'],
        '希望晋升主管，学习库存、成本和绩效管理。',
        '一个月内到岗，可轮班。',
        '5800—6400元/月',
        '现场执行和顶岗能力强。',
        '缺少布草盘点、成本分析和绩效面谈记录。'
      )
    },
    {
      id: 'C-HK-M-01', name: '孙志远', job: 'J-HK-M', exp: 13, skill: 90, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '十三年客房管理经验，负责过开荒、预算、外包和质检体系。',
        '扬州大学 · 旅游管理 · 本科 · 2007.09—2011.06',
        [{ period: '2011.07—2016.12', company: '南京钟山宾馆', role: '客房主管', duties: '排班、质检、布草和培训。', achievement: '建立楼层质检表，客诉率下降25%。' }, { period: '2017.01—2026.09', company: '苏州湾华邑酒店', role: '客房经理', duties: '管理60人团队与外包清洁，负责预算、开荒、质检和资产盘点。', achievement: '年度人力成本偏差2.8%，客房质检稳定在97分。' }],
        '主导过新店客房开荒、布草系统上线和外包服务招标。',
        ['普通话二级甲等', '劳动关系协调员三级', '消防设施操作员'],
        ['客房预算', '质检体系', '外包管理', '排班与人效', '资产盘点', '培训体系'],
        '希望在大型全服务酒店负责客房整体运营。',
        '一个月内到岗。',
        '12000—14000元/月',
        '经营和质检体系完整，能说明外包与正式员工的协作边界。',
        '对本地供应链需要适应。'
      )
    },
    {
      id: 'C-HK-M-02', name: '吴丹', job: 'J-HK-M', exp: 8, skill: 82, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '八年客房管理经验，主管四年，擅长质检和培训，预算参与有限。',
        '苏州职业大学 · 酒店管理 · 大专 · 2015.09—2018.06',
        [{ period: '2018.07—2022.03', company: '吴江盛泽酒店', role: '客房领班/主管', duties: '排班、质检、培训和布草管理。', achievement: '带教20名新人，质检合格率提升至93%。' }, { period: '2022.04—2026.09', company: '吴江盛泽酒店', role: '客房主管', duties: '负责35人楼层管理、客诉、盘点和培训。', achievement: '连续两年质检排名前三。' }],
        '参与预算编制但未独立负责；主导过客房服务技能比赛。',
        ['客房服务员中级', '劳动关系协调员四级'],
        ['客房质检', '培训', '排班', '客诉处理', '布草盘点'],
        '希望晋升客房经理，补足预算和外包管理经验。',
        '三周内到岗。',
        '9500—11000元/月',
        '质检和培训扎实，团队稳定。',
        '预算、外包和资产投资分析经验有限。'
      )
    },
    {
      id: 'C-RS-E-01', name: '李佳怡', job: 'J-RS-E', exp: 1, skill: 80, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '餐饮管理大专毕业，一年餐厅服务经验，熟悉点单、摆台和基础酒水。',
        '苏州旅游职业学院 · 餐饮管理 · 大专 · 2022.09—2025.06',
        [{ period: '2024.07—2025.06', company: '李公堤·松鹤楼', role: '餐厅实习生/服务员', duties: '迎宾、点单、传菜、台面整理和结账。', achievement: '旺季单班负责8桌，未出现漏单；获实习优秀学员。' }],
        '参与过婚宴和商务宴请服务，负责酒水与分餐。',
        ['普通话二级甲等', '食品安全培训合格证', '餐饮服务员初级'],
        ['中餐服务流程', '点单与传菜', '摆台', '基础酒水', '结账'],
        '希望在餐饮岗位积累宴会和贵宾服务经验。',
        '一周内到岗，可轮班。',
        '4200—4600元/月',
        '服务动作规范，能说明漏单预防方法。',
        '处理过敏原和复杂投诉的经验不足。'
      )
    },
    {
      id: 'C-RS-E-02', name: '黄子豪', job: 'J-RS-E', exp: 3, skill: 72, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '三年宴会服务经验，能吃苦，普通话和英语表达一般。',
        '苏州商业学校 · 烹饪与餐饮服务 · 中专 · 2019.09—2022.06',
        [{ period: '2022.07—2026.09', company: '相城会议中心', role: '宴会服务员', duties: '宴会摆台、传菜、分餐、撤场和物资清点。', achievement: '连续完成30场大型宴会，未发生食品安全事件。' }],
        '熟悉宴会翻台和物资清点，参与过千人会议供餐。',
        ['食品安全培训合格证', '消防设施操作员（初级）'],
        ['宴会摆台', '传菜', '翻台', '物资清点', '食品安全基础'],
        '希望进入管理规范的酒店，学习更多餐饮服务技能。',
        '随时到岗，可轮班。',
        '4000—4400元/月',
        '宴会执行和食品安全意识较好。',
        '点单系统、酒水和英语服务经验不足。'
      )
    },
    {
      id: 'C-RS-S-01', name: '郑晓峰', job: 'J-RS-S', exp: 7, skill: 86, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '七年餐饮经验，主管三年，熟悉排班、宴会统筹、食品安全和客诉。',
        '苏州职业大学 · 餐饮管理 · 大专 · 2016.09—2019.06',
        [{ period: '2019.07—2022.12', company: '苏州会议中心酒店', role: '餐厅服务员/领班', duties: '中餐服务、宴会执行、带教新人。', achievement: '宴会服务获客户书面表扬，带教6名新人。' }, { period: '2023.01—2026.09', company: '苏州会议中心酒店', role: '餐饮主管', duties: '负责22人排班、宴会统筹、食品安全检查和客诉处理。', achievement: '宴会翻台效率提升20%，食品安全检查零扣分。' }],
        '统筹过500人婚宴和商务会议茶歇，协调厨房、宴会和工程。',
        ['食品安全管理员', '餐饮服务员中级', '劳动关系协调员四级'],
        ['餐饮排班', '宴会统筹', '食品安全', '客诉处理', '成本控制'],
        '希望在餐饮主管岗位提升宴会产品和人效管理。',
        '两周内到岗，可轮班。',
        '6800—7600元/月',
        '宴会统筹和食品安全实绩清楚，能说明跨部门分工。',
        '酒水营销和英语服务需要提升。'
      )
    },
    {
      id: 'C-RS-S-02', name: '冯静', job: 'J-RS-S', exp: 4, skill: 78, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '四年餐饮服务经验，西餐和咖啡基础较好，团队管理经验有限。',
        '上海旅游高等专科学校 · 餐饮管理 · 大专 · 2018.09—2021.06',
        [{ period: '2021.07—2024.03', company: '苏州久光百货·蓝蛙', role: '西餐服务员', duties: '点单、酒水推荐、餐中服务和结账。', achievement: '月度销售目标达成率115%。' }, { period: '2024.04—2026.09', company: '苏州久光百货·蓝蛙', role: '资深服务员/代班', duties: '带教3人、代班排班、处理客诉。', achievement: '建立过敏原提示卡，客诉下降。' }],
        '负责过商场活动的餐饮保障和临时人员带教。',
        ['普通话二级甲等', '食品安全培训合格证', '咖啡师初级'],
        ['西餐服务', '酒水推荐', '过敏原沟通', '代班带教', '基础英语'],
        '希望转向中餐宴会管理，补足排班和成本能力。',
        '三周内到岗，可轮班。',
        '6000—6600元/月',
        '过敏原沟通和销售能力较强。',
        '中餐宴会统筹、正式排班和成本管理经验不足。'
      )
    },
    {
      id: 'C-RS-M-01', name: '马国栋', job: 'J-RS-M', exp: 15, skill: 93, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '十五年餐饮管理经验，负责过中餐、宴会和酒吧，擅长预算、产品和团队建设。',
        '扬州大学 · 烹饪与营养教育 · 本科 · 2005.09—2009.06',
        [{ period: '2009.07—2015.12', company: '南京金陵饭店', role: '餐厅主管', duties: '中餐服务、排班、培训和成本控制。', achievement: '餐厅毛利率提升3个百分点。' }, { period: '2016.01—2026.09', company: '苏州湾华邑酒店', role: '餐饮经理', duties: '管理80人团队，负责中餐、宴会、酒吧预算、菜单和食品安全。', achievement: '年度餐饮收入增长12%，人力成本率下降2.5个百分点；食品安全零事故。' }],
        '主导过菜单改版、宴会产品设计和餐饮外包评估。',
        ['食品安全管理员', '劳动关系协调员三级', '英语CET-6'],
        ['餐饮预算', '菜单与产品', '宴会统筹', '食品安全体系', '团队建设', '成本控制'],
        '希望在大型酒店负责餐饮整体经营和品牌建设。',
        '一个月内到岗。',
        '14000—16000元/月',
        '经营结果和食品安全体系完整，能说明产品与成本联动。',
        '对本地宴会客户结构需要短期调研。'
      )
    },
    {
      id: 'C-RS-M-02', name: '罗琳', job: 'J-RS-M', exp: 9, skill: 85, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '九年餐饮经验，主管五年，擅长宴会和客诉，预算参与有限。',
        '苏州职业大学 · 餐饮管理 · 大专 · 2014.09—2017.06',
        [{ period: '2017.07—2021.03', company: '吴江宾馆', role: '餐厅领班/主管', duties: '中餐服务、宴会执行、排班和培训。', achievement: '宴会客户复购率提升，客诉闭环及时。' }, { period: '2021.04—2026.09', company: '吴江宾馆', role: '餐饮主管', duties: '负责30人排班、宴会统筹、食品安全和成本登记。', achievement: '连续两年宴会满意度95%以上。' }],
        '参与年度预算编制，负责宴会成本登记但未独立决策。',
        ['食品安全管理员', '餐饮服务员中级', '劳动关系协调员四级'],
        ['宴会统筹', '排班', '客诉处理', '食品安全', '成本登记'],
        '希望晋升餐饮经理，补足预算、菜单和产品能力。',
        '三周内到岗。',
        '10500—12000元/月',
        '宴会和团队管理稳定，客诉处理有记录。',
        '独立预算、菜单设计和经营分析经验不足。'
      )
    }
  ];

  // 每个岗位再增加一名差异化候选人：有人履历亮眼但岗位年限不足，有人技能达标但求职动机或班次存在风险。
  CANDIDATES.push(
    {
      id: 'C-FD-E-03', name: '郑一鸣', job: 'J-FD-E', exp: 1, skill: 74, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '酒店管理大专毕业，一年前台实习与行李服务经历，服务态度稳定，但独立夜班和复杂账务经验不足。',
        '苏州旅游职业学院 · 酒店管理 · 大专 · 2021.09—2024.06',
        [{ period: '2024.07—2025.06', company: '苏州平江路·观前客栈', role: '前台实习生', duties: '办理入住登记、发放房卡、回答周边咨询、协助行李寄存。', achievement: '实习期独立完成日班入住接待，客人投诉记录为零。' }, { period: '2025.07—2026.09', company: '苏州平江路·观前客栈', role: '前台接待', duties: '日班入住退房、接听电话、登记维修和交接班。', achievement: '整理常见问题清单，缩短新同事上手时间。' }],
        '参与过国庆满房时的排队分流和行李寄存，但未独立处理夜班突发。',
        ['普通话二级乙等', '红十字急救证'],
        ['入住登记', '基础收银', '客诉倾听', '行李服务'],
        '希望进入连锁酒店学习标准前台流程，愿意从基层班次做起。',
        '一周内到岗，可轮班；夜班需师傅带教两周。',
        '4300—4600元/月',
        '服务意识好，表达清楚，能承认夜班经验不足。',
        'PMS独立操作、账务差异和复杂投诉授权经验不足；技能测评74分，低于岗位基准75分。'
      )
    },
    {
      id: 'C-FD-S-03', name: '梁欣', job: 'J-FD-S', exp: 6, skill: 81, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '六年前厅经验，三年带班，擅长排班和现场分流；有投诉升级实绩，但预算和数据分析经验较少。',
        '南京旅游职业学院 · 酒店管理 · 大专 · 2015.09—2018.06',
        [{ period: '2018.07—2021.06', company: '南京夫子庙国际酒店', role: '前台接待', duties: '入住退房、账务核对、英语接待和交接班。', achievement: '连续12个月账务零差错。' }, { period: '2021.07—2026.09', company: '南京夫子庙国际酒店', role: '前台领班/主管', duties: '负责10人排班、现场督导、投诉升级和日报。', achievement: '旺季平均等候时间由12分钟降至8分钟，带教4名新人。' }],
        '负责过节假日大客流分流、会议团队集中入住和跨部门房态协调。',
        ['普通话二级甲等', '英语CET-4', '劳动关系协调员四级'],
        ['排班', '现场督导', '投诉升级', 'PMS报表', '基础英语'],
        '希望在前厅主管岗位承担服务质量管理，未来向值班经理发展。',
        '两周内到岗，可轮班。',
        '6500—7200元/月',
        '排班和现场分流经验扎实，能说明投诉闭环。',
        '预算、人效分析和复杂系统故障处理经验不足；对本地市场需要短期适应。'
      )
    },
    {
      id: 'C-FD-M-03', name: '程远', job: 'J-FD-M', exp: 10, skill: 89, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '十年前厅管理经验，做过值班经理和副经理，擅长服务标准、客诉治理和系统项目；期望薪酬偏高。',
        '安徽大学 · 旅游管理 · 本科 · 2009.09—2013.06',
        [{ period: '2013.07—2018.05', company: '合肥天鹅湖大酒店', role: '前台主管', duties: '排班、督导、投诉处理和培训。', achievement: '建立交接班检查表，账务差错率下降。' }, { period: '2018.06—2026.09', company: '合肥天鹅湖大酒店', role: '前厅副经理', duties: '管理28人，负责服务标准、预算执行、客诉和PMS升级。', achievement: '客诉闭环时长缩短40%，年度预算偏差控制在4%以内。' }],
        '牵头过PMS升级、节假日客流预案和贵宾接待流程再造。',
        ['普通话二级甲等', '英语CET-6', '劳动关系协调员三级'],
        ['前厅预算', '服务标准', '客诉治理', 'PMS项目', '排班与人效'],
        '希望在苏州定居并负责完整前厅经营。',
        '一个月内到岗。',
        '12000—13500元/月',
        '经营和服务体系完整，能说明预算与客诉联动。',
        '期望薪酬高于岗位区间上限；对本地渠道和客源结构需要调研。'
      )
    },
    {
      id: 'C-HK-E-03', name: '罗小梅', job: 'J-HK-E', exp: 4, skill: 79, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '四年客房服务经验，熟悉清扫SOP、布草和遗失物处理；速度稳定，但不会使用客房报表。',
        '苏州商业学校 · 酒店服务 · 中专 · 2016.09—2019.06',
        [{ period: '2019.07—2023.06', company: '昆山花桥宾馆', role: '客房服务员', duties: '负责12—14间客房清扫、补货、布草更换和报修登记。', achievement: '月度质检平均94分，两次发现客人遗留物品并归还。' }, { period: '2023.07—2026.09', company: '昆山花桥宾馆', role: '客房服务员/带教', duties: '清扫、带教2名新人、协助布草盘点和公共区域检查。', achievement: '带教新人两周内达到独立清扫标准。' }],
        '参与过会议团队退房后的抢房和节前深度清洁。',
        ['客房服务员初级', '消防设施操作员（初级）'],
        ['客房清扫SOP', '布草分类', '遗失物处理', '基础报修'],
        '希望进入管理规范的酒店长期做客房服务。',
        '随时到岗，可轮班。',
        '3900—4300元/月',
        'SOP熟练，质量稳定，愿意带新人。',
        '不熟悉客房报表和简单英语；复杂客诉和跨部门协调经验较少。'
      )
    },
    {
      id: 'C-HK-S-03', name: '蒋丽', job: 'J-HK-S', exp: 3, skill: 81, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '三年客房领班经验，质检和带教表现好，技能测评81分；但正式主管年限不足四年，预算和绩效面谈经验有限。',
        '无锡商业职业技术学院 · 酒店管理 · 大专 · 2018.09—2021.06',
        [{ period: '2021.07—2023.06', company: '无锡太湖饭店', role: '客房服务员', duties: '清扫、补货、报修和布草分类。', achievement: '月度质检稳定在95分以上。' }, { period: '2023.07—2026.09', company: '无锡太湖饭店', role: '客房领班', duties: '带8人班组、日质检、布草盘点和新人带教。', achievement: '班组质检合格率提升至96%，带教3名新人。' }],
        '参与过大型会议集中退房和跨楼层支援。',
        ['客房服务员中级', '消防设施操作员'],
        ['客房质检', '带教', '布草盘点', '基础排班'],
        '希望晋升客房主管，补足绩效面谈和成本分析能力。',
        '三周内到岗，可轮班。',
        '6200—6800元/月',
        '质检和带教有实绩，现场执行强。',
        '主管岗位经验只有三年，低于岗位基准四年；绩效面谈、预算和数据分析证据不足。'
      )
    },
    {
      id: 'C-HK-M-03', name: '魏强', job: 'J-HK-M', exp: 11, skill: 88, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '十一年客房管理经验，做过客房经理，熟悉预算、外包和开荒；但最近两年缺少一线质检记录。',
        '扬州大学 · 旅游管理 · 本科 · 2007.09—2011.06',
        [{ period: '2011.07—2016.12', company: '镇江金山宾馆', role: '客房主管', duties: '排班、质检、布草和培训。', achievement: '建立楼层质检表，客诉率下降。' }, { period: '2017.01—2026.09', company: '常州新城酒店', role: '客房经理', duties: '管理45人及外包清洁，负责预算、开荒、资产盘点和质检体系。', achievement: '年度人力成本偏差3%，完成两次新楼层开荒。' }],
        '主导过外包清洁招标、布草系统更换和开荒验收。',
        ['劳动关系协调员三级', '消防设施操作员'],
        ['客房预算', '外包管理', '开荒验收', '资产盘点', '质检体系'],
        '希望在苏州长期负责客房运营。',
        '一个月内到岗。',
        '12500—14000元/月',
        '预算、外包和开荒经验完整。',
        '最近两年偏重项目管理，日质检记录较少；期望薪酬高于区间上限。'
      )
    },
    {
      id: 'C-RS-E-03', name: '孙浩', job: 'J-RS-E', exp: 2, skill: 69, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '两年餐饮服务经验，宴会传菜和翻台熟练，但点单、酒水和食品安全知识薄弱，技能测评69分。',
        '苏州商业学校 · 烹饪与餐饮服务 · 中专 · 2019.09—2022.06',
        [{ period: '2022.07—2024.06', company: '常熟会议中心', role: '宴会服务员', duties: '摆台、传菜、分餐、撤场和物资清点。', achievement: '连续完成20场宴会，未发生食品安全事件。' }, { period: '2024.07—2026.09', company: '常熟会议中心', role: '餐厅服务员', duties: '散客点单、传菜、台面整理和简单结账。', achievement: '旺季单班负责6桌，漏单次数较少。' }],
        '参与过婚宴和商务会议供餐，熟悉翻台节奏。',
        ['食品安全培训合格证'],
        ['宴会摆台', '传菜', '翻台', '物资清点'],
        '希望进入酒店餐饮部，学习规范点单和酒水服务。',
        '一周内到岗，可轮班。',
        '3900—4200元/月',
        '能吃苦，宴会执行熟练。',
        '点单系统、酒水推荐、过敏原沟通和复杂客诉经验不足；技能测评69分，低于岗位基准75分。'
      )
    },
    {
      id: 'C-RS-S-03', name: '唐薇', job: 'J-RS-S', exp: 6, skill: 83, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '六年餐饮经验，三年主管，擅长宴会统筹、排班和客诉；食品安全管理员证书已过期，需要限期补证。',
        '苏州职业大学 · 餐饮管理 · 大专 · 2015.09—2018.06',
        [{ period: '2018.07—2021.12', company: '苏州会议中心酒店', role: '餐厅领班', duties: '宴会执行、带教、排班协助和客诉初筛。', achievement: '宴会服务获客户书面表扬。' }, { period: '2022.01—2026.09', company: '苏州会议中心酒店', role: '餐饮主管', duties: '负责20人排班、宴会统筹、食品安全检查和成本登记。', achievement: '宴会满意度95%以上，食品安全检查零扣分。' }],
        '统筹过300人婚宴和商务会议茶歇，协调厨房、宴会和工程。',
        ['食品安全管理员（2026-08到期，待复审）', '餐饮服务员中级'],
        ['宴会统筹', '排班', '客诉处理', '食品安全检查', '成本登记'],
        '希望在餐饮主管岗位继续提升宴会产品和人效管理。',
        '两周内到岗，可轮班。',
        '6800—7500元/月',
        '宴会统筹和排班经验扎实。',
        '食品安全管理员证书已过期，需在入职前完成复审；预算和菜单设计经验有限。'
      )
    },
    {
      id: 'C-RS-M-03', name: '梁志远', job: 'J-RS-M', exp: 14, skill: 91, score: 0, stage: '待筛选', date: '', note: '', probe: '', interviewRecords: [], interviewRatings: null, employeeId: '', curriculum: 'v2',
      resume: resume(
        '十四年餐饮管理经验，负责过多店预算和宴会产品，经营结果清楚；但对本地早餐和社区客群需要调研。',
        '广东海洋大学 · 烹饪与营养教育 · 本科 · 2006.09—2010.06',
        [{ period: '2010.07—2016.12', company: '广州珠江宾馆', role: '餐厅主管', duties: '中餐服务、排班、培训和成本控制。', achievement: '餐厅毛利率提升2个百分点。' }, { period: '2017.01—2026.09', company: '深圳湾商务酒店', role: '餐饮经理', duties: '管理70人，负责中餐、宴会、早餐预算、菜单和食品安全。', achievement: '餐饮收入增长15%，人力成本率下降2个百分点；食品安全零事故。' }],
        '主导过菜单改版、宴会产品设计和餐饮外包评估。',
        ['食品安全管理员', '劳动关系协调员三级', '英语CET-6'],
        ['餐饮预算', '菜单设计', '宴会统筹', '食品安全体系', '团队建设'],
        '希望在苏州负责餐饮整体经营和品牌建设。',
        '一个月内到岗。',
        '14000—16000元/月',
        '经营结果和食品安全体系完整，能说明预算、菜单与人力联动。',
        '对苏州本地早餐、社区客群和供应链需要调研；期望薪酬高于岗位区间上限。'
      )
    }
  );

  const PROFESSIONAL_QUESTIONS = {
    'J-FD-E': ['客人到店发现预订房型已满且情绪激动，你会如何核实、安置、记录并升级？', '夜班发现系统房态与客人入住信息不一致，你会按什么顺序核对和报告？', '客人要求开具与实际消费不符的发票，你如何处理并留下记录？', '交接班发现备用金短款，你会如何保护现场、核对并上报？'],
    'J-FD-S': ['旺季前台排队超过15分钟，你如何调整班次、分流并保持服务标准？', '客诉同时涉及前台和客房责任，你如何组织事实核对和跨部门复盘？', '员工连续夜班后状态下降，你如何排班、辅导并控制工时风险？', '遇到超出房价授权范围的预订，你如何审核、审批和留痕？'],
    'J-FD-M': ['你如何用入住率、渠道结构、人效和人力成本编制前厅预算？', '客诉率上升但满意度未下降，你会拆解哪些指标并采取什么动作？', '你如何设计前厅服务标准、培训体系和质检闭环？', 'PMS切换导致入住效率下降，你如何做风险预案和恢复方案？'],
    'J-HK-E': ['清扫时发现客人遗留的贵重物品，你会如何登记、保管和归还？', '发现清洁剂混用可能产生危险，你会如何停止操作、报告和处置？', '房间报修后客人即将入住，你如何跟进维修和房态确认？', '布草数量与交接记录不一致，你会如何盘点并说明差异？'],
    'J-HK-S': ['客房质检分数下降但投诉没有增加，你如何抽查、校准并判断真实原因？', '员工清扫速度和质量发生冲突，你如何培训、跟踪和调整标准？', '会议团队集中退房，你如何排班、跨楼层支援并保证房态？', '布草损耗连续超标，你会从哪些环节分析并控制成本？'],
    'J-HK-M': ['你如何测算客房预算、外包清洁成本和正式员工人效？', '你会如何搭建客房质检体系、抽样规则和整改闭环？', '客房人力成本率上升但入住率持平，你如何分析并制定方案？', '新楼层开荒项目，你如何排期、验收和协调供应商？'],
    'J-RS-E': ['客人询问过敏原，你如何确认菜品成分并向厨房和客人复述？', '发现点单漏单且客人已等待较久，你如何补救和记录？', '宴会翻台时间被压缩，你如何与传菜、厨房和领班协作？', '发现冷菜温度异常，你会如何处理并报告食品安全风险？'],
    'J-RS-S': ['宴会和散客高峰冲突，你如何排班、调人和设置服务优先级？', '客诉涉及厨房出品和餐厅服务，你如何组织复盘和责任划分？', '食品安全检查被扣分，你如何做原因分析、整改和复查？', '班组服务标准不一致，你如何培训、观察和纠正？'],
    'J-RS-M': ['你如何把餐饮预算、菜单结构、人力成本和宴会收入联动起来？', '宴会收入增长但毛利率下降，你会拆解哪些成本和定价因素？', '你如何搭建食品安全体系、检查表和危机处置流程？', '外包团队与正式员工协作边界不清，你会如何设计责任和考核？']
  };

  const COURSES = [
    { id: 'T1', title: '前厅服务与投诉处理', date: '2026-10-23', hours: 3, capacity: 40, teacher: '前厅经理', members: [], ratings: {} },
    { id: 'T2', title: '客房清洁与安全操作', date: '2026-10-25', hours: 4, capacity: 50, teacher: '客房经理', members: [], ratings: {} },
    { id: 'T3', title: '劳动合同与用工合规', date: '2026-10-28', hours: 2, capacity: 30, teacher: '人事主管', members: [], ratings: {} },
    { id: 'T4', title: '餐饮服务与食品安全', date: '2026-10-29', hours: 3, capacity: 40, teacher: '餐饮经理', members: [], ratings: {} },
    { id: 'T5', title: '主管督导、排班与绩效面谈', date: '2026-11-02', hours: 4, capacity: 30, teacher: '人力资源经理', members: [], ratings: {} },
    { id: 'T6', title: '经理级预算、人力成本与领导力', date: '2026-11-05', hours: 6, capacity: 20, teacher: '酒店副总经理', members: [], ratings: {} }
  ];

  const TRAINING_CATALOG = [
    { id: 'TR01', title: '新员工入职与酒店服务规范', dept: 'all', level: '员工', hours: 8, focus: '企业文化、服务礼仪、保密与安全底线' },
    { id: 'TR02', title: '服务沟通与投诉初筛', dept: 'all', level: '员工', hours: 4, focus: '倾听、复述、权限边界与升级记录' },
    { id: 'TR03', title: '前厅PMS、房态与账务核对', dept: '前厅部', level: '员工', hours: 6, focus: '入住退房、房态、押金与账务差异' },
    { id: 'TR04', title: '客房清扫SOP与布草安全', dept: '客房部', level: '员工', hours: 6, focus: '清扫顺序、化学品、遗失物与报修' },
    { id: 'TR05', title: '餐饮服务、点单与食品安全', dept: '餐饮部', level: '员工', hours: 6, focus: '摆台、点单、过敏原、食品安全' },
    { id: 'TR06', title: '排班管理、现场督导与交接', dept: 'all', level: '主管', hours: 6, focus: '客流预测、排班、工时与现场督导' },
    { id: 'TR07', title: '绩效面谈与改进辅导', dept: 'all', level: '主管', hours: 6, focus: '证据、KPI、反馈与改进计划' },
    { id: 'TR08', title: '服务质检与客诉升级', dept: 'all', level: '主管', hours: 4, focus: '质检标准、投诉分级、跨部门闭环' },
    { id: 'TR09', title: '部门预算与人力成本', dept: 'all', level: '经理', hours: 8, focus: '预算、人效、加班与外包成本' },
    { id: 'TR10', title: '领导力与团队建设', dept: 'all', level: '经理', hours: 8, focus: '目标、授权、反馈与人才梯队' },
    { id: 'TR11', title: '劳动关系与用工合规', dept: 'all', level: '主管', hours: 4, focus: '合同、调岗、违纪、申诉与离职' },
    { id: 'TR12', title: '消防安全与应急处置', dept: 'all', level: '员工', hours: 4, focus: '消防、疏散、突发事件与报告' }
  ];

  const REQUIRED_TRAINING = {
    '前厅部-员工': ['TR01', 'TR02', 'TR03', 'TR12'],
    '前厅部-主管': ['TR06', 'TR07', 'TR08', 'TR11'],
    '前厅部-经理': ['TR08', 'TR09', 'TR10', 'TR11'],
    '客房部-员工': ['TR01', 'TR02', 'TR04', 'TR12'],
    '客房部-主管': ['TR06', 'TR07', 'TR08', 'TR11'],
    '客房部-经理': ['TR08', 'TR09', 'TR10', 'TR11'],
    '餐饮部-员工': ['TR01', 'TR02', 'TR05', 'TR12'],
    '餐饮部-主管': ['TR06', 'TR07', 'TR08', 'TR11'],
    '餐饮部-经理': ['TR08', 'TR09', 'TR10', 'TR11']
  };

  const PAY_POLICY = {
    monthlyDays: 21.75, dailyHours: 8, weekdayOtRate: 1.5, restDayOtRate: 2,
    nightRate: 60, performanceBase: 800, insuranceRate: 0.105, housingFundRate: 0.07,
    taxThreshold: 5000, taxRate: 0.03
  };

  const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  function payrollExpected(c) {
    const daily = c.base / PAY_POLICY.monthlyDays;
    const hourly = c.base / (PAY_POLICY.monthlyDays * PAY_POLICY.dailyHours);
    const absenceDeduction = daily * c.absenceDays;
    const overtimePay = hourly * PAY_POLICY.weekdayOtRate * c.weekdayOtHours + hourly * PAY_POLICY.restDayOtRate * c.restDayOtHours;
    const nightPay = c.nightShifts * PAY_POLICY.nightRate;
    const performancePay = PAY_POLICY.performanceBase * c.performanceCoefficient;
    const gross = c.base - absenceDeduction + overtimePay + nightPay + performancePay;
    const insurance = c.base * PAY_POLICY.insuranceRate;
    const housingFund = c.base * PAY_POLICY.housingFundRate;
    const taxable = Math.max(0, gross - insurance - housingFund - PAY_POLICY.taxThreshold - c.specialDeduction);
    const tax = taxable * PAY_POLICY.taxRate;
    const net = gross - insurance - housingFund - tax;
    return { daily, hourly, absenceDeduction: round2(absenceDeduction), overtimePay: round2(overtimePay), nightPay: round2(nightPay), performancePay: round2(performancePay), gross: round2(gross), insurance: round2(insurance), housingFund: round2(housingFund), tax: round2(tax), net: round2(net) };
  }

  const PAYROLL_CASES = [
    { employeeId: 'E0001', name: '陈嘉宁', dept: '前厅部', role: '前台接待员', base: 4300, standardDays: 21.75, actualDays: 20.75, paidLeaveDays: 0, absenceDays: 1, lateCount: 2, weekdayOtHours: 8, restDayOtHours: 0, nightShifts: 3, performanceCoefficient: 0.9, specialDeduction: 0, note: '10月迟到2次已按考勤制度记录；3个夜班有排班与审批；8小时平日延时加班已核实。' },
    { employeeId: 'E0007', name: '张敏', dept: '客房部', role: '客房主管', base: 5800, standardDays: 21.75, actualDays: 21.75, paidLeaveDays: 0, absenceDays: 0, lateCount: 0, weekdayOtHours: 4, restDayOtHours: 8, nightShifts: 1, performanceCoefficient: 1.1, specialDeduction: 200, note: '休息日8小时加班未安排调休，应按休息日标准计付；专项附加扣除200元已由员工申报。' },
    { employeeId: 'E0013', name: '赵欣', dept: '餐饮部', role: '餐饮主管', base: 6000, standardDays: 21.75, actualDays: 20.25, paidLeaveDays: 0, absenceDays: 1.5, lateCount: 0, weekdayOtHours: 6, restDayOtHours: 4, nightShifts: 2, performanceCoefficient: 0.75, specialDeduction: 0, note: '缺勤1.5天已核实；平日延时6小时、休息日4小时均有审批；绩效系数0.75。' }
  ].map(x => ({ ...x, expected: payrollExpected(x) }));

  function relationCases() {
    return {
      transfer: { employeeId: 'E0004', name: '赵欣', fromDept: '前厅部', fromRole: '预订员', toDept: '客房部', toRole: '客房协调员', reason: '酒店组织调整，预订与房态协调合并；员工原岗位取消。', consultation: '', effectiveDate: '', salaryProtection: '', trainingPlan: '', status: '待办理' },
      discipline: { employeeId: 'E0030', name: '冯佳', issue: '一个月内迟到4次，其中2次由同事代打卡；此前已有一次口头提醒。', facts: '', priorWarnings: '', hearing: '', decision: '', appeal: '', status: '待办理' },
      grievance: { employeeId: 'E0040', name: '彭晨', issue: '员工申诉：连续三个周末被安排夜班，认为排班不公且影响家庭照护。', investigation: '', finding: '', remedy: '', prevention: '', status: '待办理' }
    };
  }

  function seed() {
    const names = ['陈嘉宁', '王晓雨', '李晨', '赵欣', '周静', '刘芳', '张敏', '吴佳', '孙悦', '何洁', '郑涛', '黄磊', '林峰', '徐凯', '朱倩', '马宁', '胡晓', '罗文', '高婷', '梁悦', '宋雨', '唐佳', '许明', '韩旭', '冯佳', '邓强', '曹辉', '彭晨', '谢雯', '蒋宁'];
    const specs = [['前厅部', '前台接待员', 4300], ['前厅部', '礼宾员', 3900], ['前厅部', '前台主管', 6200], ['前厅部', '预订员', 4200], ['客房部', '客房服务员', 3800], ['客房部', '客房服务员', 3800], ['客房部', '客房主管', 5800], ['客房部', '公共区域保洁', 3400], ['客房部', '客房服务员', 3800], ['客房部', '洗衣房员工', 3500], ['餐饮部', '餐厅服务员', 3700], ['餐饮部', '宴会服务员', 3800], ['餐饮部', '餐饮主管', 6000], ['厨房部', '厨师', 6500], ['财务部', '出纳', 4800], ['安保部', '安保员', 4100], ['工程部', '维修技工', 5300], ['工程部', '工程主管', 7000], ['人力资源部', '招聘专员', 5000], ['人力资源部', '人事主管', 6800]];
    const employees = Array.from({ length: 250 }, (_, i) => {
      const s = specs[i % 20];
      return {
        id: 'E' + String(i + 1).padStart(4, '0'), name: i < 30 ? names[i] : names[i % 30] + String(Math.floor(i / 30)),
        dept: s[0], role: s[1], base: s[2], join: `${2020 + i % 6}-${String(i % 12 + 1).padStart(2, '0')}-08`,
        status: i === 1 ? '请假' : '在职', contract: i < 6 ? '2026-11-15' : '2028-06-30',
        phone: '1380000' + String(i + 1).padStart(4, '0'), score: i === 4 ? 62 : 75 + i % 21,
        interview: '', ot: i % 5 * 2, night: i % 4, attendance: i % 17 === 0 ? '迟到' : i % 29 === 0 ? '漏打卡' : '正常',
        attNote: '', exitStep: 0
      };
    });
    return {
      employees, jobs: JOBS.map(j => ({ ...j })), candidates: CANDIDATES.map(c => ({ ...c, resume: { ...c.resume }, interviewRecords: [], interviewMode: '', interviewRound: '', interviewer: '' })),
      shifts: {}, pay: { performance: 800, otRate: 1.5, nightRate: 60, monthlyHours: 174, insurance: 0.105, taxFree: 5000 },
      performance: {}, performanceCalibration: {},
      courses: COURSES.map(c => ({ ...c, members: [], ratings: {} })), trainingPlan: {}, trainingCatalog: TRAINING_CATALOG.map(x => ({ ...x })), requiredTraining: { ...REQUIRED_TRAINING },
      payrollCases: PAYROLL_CASES.map(x => ({ ...x, expected: { ...x.expected } })), payrollReviews: {},
      contractReviews: employees.slice(0, 6).map(e => ({ employeeId: e.id, name: e.name, dept: e.dept, role: e.role, contract: e.contract, decision: '', reason: '', newStart: '', newEnd: '' })),
      relationCases: relationCases(),
      effects: { quality: 0, turnover: 0, service: 0 }, taskResults: {}, decisions: {}, events: []
    };
  }

  function isV2Job(j) { return j && (j.curriculum === 'v2' || String(j.id).startsWith('J-')); }
  function v2Jobs(s) { return (s.jobs || []).filter(isV2Job); }
  function jobById(s, id) { return (s.jobs || []).find(j => j.id === id); }
  function candidateJob(s, c) { return jobById(s, c.job); }
  function designed(j) {
    return !!(j && j.designedAt && String(j.duties || '').trim().length >= 30 && String(j.qualifications || '').trim().length >= 20 && String(j.skills || '').trim().length >= 8 && String(j.salary || '').trim() && String(j.questions || '').trim().split('\n').filter(x => x.trim().length >= 5).length >= 3);
  }
  function benchmark(j) {
    if (!j) return { exp: 1, skill: 75 };
    if (j.level === '主管') return { exp: 4, skill: 80 };
    if (j.level === '经理') return { exp: 8, skill: 85 };
    return { exp: 1, skill: 75 };
  }
  function qualified(s, c) { const j = candidateJob(s, c), b = benchmark(j); return !!(j && c.skill >= b.skill && c.exp >= b.exp); }
  function professionalQuestions(jobId) { return (PROFESSIONAL_QUESTIONS[jobId] || []).slice(0, 3); }
  function interviewQuestions(job) {
    const own = String(job && job.questions || '').split('\n').map(x => x.trim()).filter(x => x.length >= 5).slice(0, 3);
    while (own.length < 3) own.push('请补充一道与岗位关键能力相关的行为面试题');
    return [...own, ...professionalQuestions(job && job.id)];
  }
  function interviewDone(c) {
    const need = c.interviewMode === 'professional' ? 6 : 3;
    return Array.isArray(c.interviewRecords) && c.interviewRecords.length >= need && c.interviewRecords.every(r => r && String(r.question || '').trim() && String(r.answer || '').trim().length >= 8 && Number.isFinite(r.score));
  }

  function scheduleShift(s, id, date) { return s.shifts && s.shifts[date + '_' + id]; }
  function coverValid(s, e) {
    const a = scheduleShift(s, e.id, '2026-10-19');
    if (!a || a[1] !== '夜班') return false;
    if (a.every(x => x === '休')) return false;
    if (a.some((x, i) => i > 0 && a[i - 1] === '夜班' && x === '早班')) return false;
    return true;
  }

  function taskProgress(s, id) {
    if (id === 'task1') {
      const jobs = v2Jobs(s), ds = jobs.filter(designed).length;
      const pub = new Set(jobs.filter(j => j.published).map(j => j.dept)).size;
      const cs = (s.candidates || []).filter(c => isV2Job(candidateJob(s, c)));
      const screened = cs.filter(c => Number(c.score) > 0 && String(c.note || '').trim().length >= 20).length;
      const interviewed = cs.filter(interviewDone).length;
      const hired = cs.filter(c => c.stage === '已录用');
      const qualifiedDepts = new Set(hired.filter(c => qualified(s, c)).map(c => candidateJob(s, c).dept));
      const hiredDepts = new Set(hired.map(c => candidateJob(s, c).dept));
      const allQualified = hired.length > 0 && hired.every(c => qualified(s, c));
      return {
        checks: [ds >= 9, pub >= 3, screened >= 12, interviewed >= 3, hiredDepts.size >= 3 && allQualified],
        score: Math.min(100, 20 + Math.min(9, ds) * 3 + Math.min(3, pub) * 4 + Math.min(12, screened) * 2 + Math.min(3, interviewed) * 5 + Math.min(3, qualifiedDepts.size) * 7)
      };
    }
    if (id === 'task2') {
      const e = (s.employees || []).find(x => x.id === 'E0002');
      const a = scheduleShift(s, 'E0002', '2026-10-19');
      const front = (s.employees || []).filter(x => x.dept === '前厅部' && x.status === '在职');
      const cover = front.filter(x => coverValid(s, x));
      const policy = s.schedulePolicies && s.schedulePolicies['2026-10-19_前厅部'];
      const policyOk = !!(policy && Number(policy.occupancy) >= 0 && Number(policy.occupancy) <= 100 && ['early', 'middle', 'night', 'maxHours'].every(k => Number.isFinite(Number(policy[k])) && Number(policy[k]) > 0));
      return {
        checks: [!!e && !!a && a.every(x => x === '休'), cover.length > 0, policyOk, cover.some(x => x.ot >= 8 && String(x.otReason || '').trim().length >= 5)],
        score: 100
      };
    }
    if (id === 'task3') {
      const r = s.performance && s.performance.E0005;
      const c = s.performanceCalibration && s.performanceCalibration.客房部;
      const evidence = r ? Math.max(0, 1 - (Math.abs(r.kpis[0].score - 76) + Math.abs(r.kpis[1].score - 70) + Math.abs(r.kpis[2].score - 80)) / 100) : 0;
      return {
        checks: [!!r && r.kpis.reduce((a, k) => a + k.weight, 0) === 100, !!r && String(r.cause || '').length >= 8 && String(r.action || '').length >= 10 && String(r.note || '').length >= 15 && r.review > TODAY, !!c && String(c.rationale || '').length >= 20 && Number(c.a) + Number(c.b) + Number(c.c) + Number(c.d) + Number(c.e) === 10],
        score: Math.round(70 + 30 * evidence)
      };
    }
    if (id === 'task4') {
      const cr = s.contractReviews || [], rc = s.relationCases || {};
      const contracts = cr.length >= 6 && cr.every(x => x.decision && String(x.reason || '').length >= 20 && x.newStart && x.newEnd);
      const transfer = !!(rc.transfer && rc.transfer.status === '已办理' && String(rc.transfer.consultation || '').length >= 20 && String(rc.transfer.salaryProtection || '').length >= 10 && rc.transfer.effectiveDate);
      const discipline = !!(rc.discipline && rc.discipline.status === '已办理' && String(rc.discipline.facts || '').length >= 20 && String(rc.discipline.priorWarnings || '').length >= 10 && String(rc.discipline.hearing || '').length >= 20 && rc.discipline.decision && String(rc.discipline.appeal || '').length >= 10);
      const grievance = !!(rc.grievance && rc.grievance.status === '已办理' && String(rc.grievance.investigation || '').length >= 20 && String(rc.grievance.finding || '').length >= 15 && String(rc.grievance.remedy || '').length >= 15 && String(rc.grievance.prevention || '').length >= 15);
      const e = (s.employees || []).find(x => x.id === 'E0011'), disputed = s.decisions && s.decisions.dispute;
      const exit = !!(e && e.exitStep === 4 && disputed);
      const fair = !!(rc.discipline && ['书面警告并安排改进', '停职调查后按制度处理'].includes(rc.discipline.decision) && disputed && disputed.choice === 'B');
      return { checks: [!!contracts, transfer, discipline, grievance, exit], score: fair && contracts && transfer && grievance && exit ? 100 : 70 };
    }
    if (id === 'task5') {
      const cases = s.payrollCases || [], reviews = s.payrollReviews || {};
      const rs = cases.map(c => ({ c, r: reviews[c.employeeId] }));
      const keys = ['gross', 'absenceDeduction', 'overtimePay', 'nightPay', 'performancePay', 'insurance', 'housingFund', 'tax', 'net'];
      const all = rs.every(x => x.r && keys.every(k => x.r[k] !== '' && x.r[k] !== null && x.r[k] !== undefined));
      const grossOk = rs.every(x => x.r && Math.abs(Number(x.r.gross) - x.c.expected.gross) <= 1);
      const deductionOk = rs.every(x => x.r && Math.abs((Number(x.r.insurance || 0) + Number(x.r.housingFund || 0) + Number(x.r.tax || 0)) - (x.c.expected.insurance + x.c.expected.housingFund + x.c.expected.tax)) <= 1);
      const netOk = rs.every(x => x.r && Math.abs(Number(x.r.net) - x.c.expected.net) <= 1);
      const notes = rs.every(x => x.r && String(x.r.note || '').length >= 20);
      const exact = rs.filter(x => x.r && keys.every(k => Math.abs(Number(x.r[k]) - Number(x.c.expected[k])) <= 1)).length;
      return { checks: [all, grossOk, deductionOk, netOk, notes], score: all && notes ? (exact === 3 ? 100 : 60 + exact * 13) : 50 };
    }
    if (id === 'task6') {
      const plan = s.trainingPlan || {}, groups = Object.keys(REQUIRED_TRAINING);
      const configured = groups.filter(k => Array.isArray(plan[k]) && plan[k].length >= 3);
      const empOk = ['前厅部-员工', '客房部-员工', '餐饮部-员工'].every(k => (plan[k] || []).includes('TR01') && (plan[k] || []).includes('TR02') && (plan[k] || []).includes('TR12') && (REQUIRED_TRAINING[k].filter(x => x.startsWith('TR0') && !['TR01', 'TR02', 'TR12'].includes(x))).every(x => (plan[k] || []).includes(x)));
      const supOk = ['前厅部-主管', '客房部-主管', '餐饮部-主管'].every(k => ['TR06', 'TR07', 'TR11'].every(x => (plan[k] || []).includes(x)));
      const mgrOk = ['前厅部-经理', '客房部-经理', '餐饮部-经理'].every(k => ['TR09', 'TR10', 'TR11'].every(x => (plan[k] || []).includes(x)));
      const enrolled = (s.courses || []).filter(c => c.members.length >= 2).length;
      const matched = groups.filter(k => (plan[k] || []).length && REQUIRED_TRAINING[k].every(x => plan[k].includes(x))).length;
      return { checks: [configured.length === 9, empOk, supOk, mgrOk, enrolled >= 3], score: Math.min(100, 50 + matched * 4 + Math.min(3, enrolled) * 5) };
    }
    return { checks: [], score: 0 };
  }

  const TASK_DEFS = [
    { id: 'task1', title: '岗位体系设计与旺季招聘', sub: '前厅、客房、餐饮三个部门同时补充员工、主管、经理岗位，完成从岗位说明书到录用的完整链条。', steps: ['完成9个岗位的职责、任职资格、薪酬范围与3道面试问题设计', '每个部门至少发布1个岗位', '至少筛选12份简历，记录匹配证据与追问问题', '至少完成3场结构化面试，每场6题（3道岗位题+3道专业题），逐题记录回答与评分', '每个部门至少录用1人，录用者达到岗位经验与技能基准'], pages: ['recruit'], knowledge: '岗位说明书是筛选、面试和录用的一致依据；招聘质量会同时影响服务、绩效和流失。', module: 'recruit' },
    { id: 'task2', title: '旺季排班与缺岗协调', sub: '王晓雨请假，前厅部周二夜班空缺；同时要核对客流需求、周工时和加班补偿。', steps: ['设置本周前厅客流与早中夜班最低人数', '将王晓雨本周排班全部调整为休', '安排在职同事补足周二夜班且无夜转早冲突', '为替班员工登记至少8小时加班及审批依据'], pages: ['schedule', 'payroll'], knowledge: '请假替班要同时核对覆盖人数、休息间隔、周工时与工资补偿，不能以排班代替加班审批。', module: 'schedule' },
    { id: 'task3', title: '客房绩效评价与改进面谈', sub: '周静（E0005）客房抽检由92分降至76分、投诉2次、技能测试80分，需要完成考核与部门校准。', steps: ['设置3项KPI且权重合计100%', '依据抽检76、服务70、技能80分完成评价', '记录原因、改进措施、复盘日期与面谈纪要', '完成客房部绩效校准，说明A—E分布与依据'], pages: ['performance'], knowledge: '绩效评价要以事实和标准为基础；校准用于减少宽严不一，面谈要形成可执行的改进计划。', module: 'performance' },
    { id: 'task4', title: '员工关系综合处置', sub: '合同续签、组织调岗、违纪处理、排班申诉和离职争议同时发生，需要逐项留下程序证据。', steps: ['完成6名合同到期员工的续签/终止评估', '完成预订员调岗的协商、薪酬保护与生效记录', '完成迟到代打卡违纪的事实、听证、处理和申诉记录', '完成排班不公申诉的调查、补救与预防记录', '完成郑涛离职流程并合规处理20小时加班争议'], pages: ['relations'], knowledge: '员工关系处理要区分事实、制度、程序和员工权益；调岗、违纪、申诉和离职都不能只用一句“已处理”。', module: 'relations' },
    { id: 'task5', title: '月度工资复核', sub: '根据考勤、加班、夜班、绩效系数、社保公积金和专项扣除，逐人复核10月工资。', steps: ['核对3名案例员工的出勤、加班与夜班数据', '按工资政策计算应发、社保公积金、个税与实发', '在工资复核表中填写计算过程与差异说明', '确保应发、扣项、实发与系统测算一致'], pages: ['payroll'], knowledge: '工资核算要把考勤事实、加班审批、绩效系数和法定扣缴分开核对；不能用“大概正确”替代逐项复核。', module: 'payroll' },
    { id: 'task6', title: '岗位—职级培训矩阵', sub: '为前厅、客房、餐饮三个部门的员工、主管、经理配置差异化培训，并落实到课程报名与评估。', steps: ['为9个岗位—职级组合配置至少3门培训', '员工级覆盖入职、服务沟通、岗位SOP与消防安全', '主管级覆盖排班督导、绩效面谈与用工合规', '经理级覆盖预算人效、领导力与用工合规', '至少3门课程各有2名以上员工报名并完成评估'], pages: ['training'], knowledge: '培训需求要跟岗位任务和职级责任匹配；只做“全员同一套课”无法支撑能力梯队。', module: 'training' }
  ];

  function upgrade(s) {
    if (!s || typeof s !== 'object') return false;
    let changed = false;
    if (!Array.isArray(s.jobs)) { s.jobs = []; changed = true; }
    for (const j of JOBS) {
      if (!s.jobs.some(x => x && x.id === j.id)) {
        s.jobs.push({ ...j });
        changed = true;
      }
    }
    if (!Array.isArray(s.candidates)) { s.candidates = []; changed = true; }
    for (const c of CANDIDATES) {
      if (!s.candidates.some(x => x && x.id === c.id)) {
        s.candidates.push({ ...c, resume: { ...c.resume }, interviewRecords: [] });
        changed = true;
      }
    }
    if (!Array.isArray(s.courses)) { s.courses = []; changed = true; }
    for (const c of COURSES) {
      if (!s.courses.some(x => x && x.id === c.id)) {
        s.courses.push({ ...c, members: [], ratings: {} });
        changed = true;
      }
    }
    if (!s.payrollCases || !Array.isArray(s.payrollCases)) {
      s.payrollCases = PAYROLL_CASES.map(x => ({ ...x, expected: { ...x.expected } }));
      changed = true;
    }
    if (!s.payrollReviews || typeof s.payrollReviews !== 'object' || Array.isArray(s.payrollReviews)) { s.payrollReviews = {}; changed = true; }
    if (!s.trainingPlan || typeof s.trainingPlan !== 'object' || Array.isArray(s.trainingPlan)) { s.trainingPlan = {}; changed = true; }
    if (!s.trainingCatalog || !Array.isArray(s.trainingCatalog)) { s.trainingCatalog = TRAINING_CATALOG.map(x => ({ ...x })); changed = true; }
    if (!s.requiredTraining || typeof s.requiredTraining !== 'object') { s.requiredTraining = { ...REQUIRED_TRAINING }; changed = true; }
    if (!Array.isArray(s.contractReviews) || s.contractReviews.length < 6) {
      s.contractReviews = (s.employees || []).slice(0, 6).map(e => ({ employeeId: e.id, name: e.name, dept: e.dept, role: e.role, contract: e.contract, decision: '', reason: '', newStart: '', newEnd: '' }));
      changed = true;
    }
    if (!s.relationCases || typeof s.relationCases !== 'object') { s.relationCases = relationCases(); changed = true; }
    if (!s.performanceCalibration || typeof s.performanceCalibration !== 'object') { s.performanceCalibration = {}; changed = true; }
    if (!s.decisions || typeof s.decisions !== 'object') { s.decisions = {}; changed = true; }
    if (!s.taskResults || typeof s.taskResults !== 'object') { s.taskResults = {}; changed = true; }
    if (!s.events || !Array.isArray(s.events)) { s.events = []; changed = true; }
    return changed;
  }

  return {
    TODAY, MONTH, RECRUIT_DEPTS, LEVELS, JOBS, CANDIDATES, COURSES, TRAINING_CATALOG, REQUIRED_TRAINING,
    PAY_POLICY, PAYROLL_CASES, PROFESSIONAL_QUESTIONS, TASK_DEFS, seed, upgrade, evaluate: taskProgress, taskProgress, taskDefs: () => TASK_DEFS.map(x => ({ ...x })), v2Jobs, jobById, designed, benchmark, qualified, interviewDone, professionalQuestions, interviewQuestions, payrollExpected, relationCases
  };
});
