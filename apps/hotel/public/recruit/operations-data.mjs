// 根据用户提供的本地参考系统整理；所有记录均为模拟。
export const DATA={
  "demand": {
    "no": "RQ-2026-1128-014",
    "title": "前台接待用人申请单",
    "applicant": "王敏",
    "applicantTitle": "前厅部经理",
    "applyDate": "2026-11-28",
    "reason": "旺季接待量上升，1 名员工离职，另 1 名调岗至预订部",
    "post": "前台接待",
    "headcount": 2,
    "approved": 12,
    "onJob": 10,
    "gap": 2,
    "arriveBy": "2026-12-10",
    "urgency": "紧急",
    "type": "全职",
    "shift": "三班倒（早/中/夜），含周末轮班",
    "salary": "4500—5500 元/月（含全勤与夜班补贴）",
    "welfare": "五险一金、员工餐、员工宿舍（4 人间）、带薪年假、节日福利",
    "edu": "大专及以上，酒店管理、旅游管理相关专业优先",
    "exp": "1 年以上酒店前台经验；优秀应届生可放宽",
    "skill": "普通话标准；基础英语口语；熟练使用 Opera 或同类 PMS",
    "extra": "需办理健康证；接受轮班；仪容符合酒店标准",
    "approval": [
      {
        "role": "用人部门",
        "who": "王敏",
        "state": "已同意",
        "time": "11-28 16:20"
      },
      {
        "role": "人力资源部",
        "who": "李静",
        "state": "已核准",
        "time": "11-29 09:05"
      },
      {
        "role": "总经理",
        "who": "周立",
        "state": "已批准",
        "time": "11-29 14:40"
      }
    ],
    "hotel": "吴山苑酒店"
  },
  "blank": {
    "title": "",
    "dept": "",
    "reportsTo": "",
    "headcount": "",
    "location": "",
    "duties": "",
    "requirements": "",
    "salaryMin": "",
    "salaryMax": "",
    "welfare": "",
    "shift": "",
    "applyMethod": "",
    "deadline": ""
  },
  "resumes": [
    {
      "id": "r01",
      "name": "陈静",
      "gender": "女",
      "age": 26,
      "edu": "大专",
      "school": "苏州旅游与财经高等职业技术学校",
      "major": "酒店管理",
      "expYears": 3,
      "phone": "138****6721",
      "email": "chenjing@example.com",
      "expectSalary": "5000",
      "shift": "可接受三班倒",
      "english": "CET-4（口语可日常接待）",
      "certs": [
        "普通话二级甲等",
        "前厅服务员（中级）",
        "健康证（有效）"
      ],
      "experiences": [
        {
          "org": "苏州金鸡湖某四星级酒店",
          "role": "前台接待",
          "period": "2022.07 — 2025.06",
          "desc": "独立负责入住登记、退房结算、预订处理与投诉首接，日均办理入住约 60 间夜；连续两年获季度服务之星。"
        }
      ],
      "selfEval": "熟悉 Opera 系统，能独立处理超售、换房、延住等常见情况；习惯与客房、餐饮对班。",
      "tags": []
    },
    {
      "id": "r02",
      "name": "郑小雨",
      "gender": "女",
      "age": 22,
      "edu": "大专",
      "school": "苏州旅游职业学院",
      "major": "酒店管理与数字化运营",
      "expYears": 1,
      "phone": "159****3308",
      "email": "zhengxy@example.com",
      "expectSalary": "4500",
      "shift": "可接受三班倒",
      "english": "英语 A 级（能完成入住问询）",
      "certs": [
        "普通话二级乙等",
        "健康证（有效）"
      ],
      "experiences": [
        {
          "org": "吴山苑酒店（实习）",
          "role": "前台接待实习生",
          "period": "2025.07 — 2026.06",
          "desc": "跟随带班师傅完成入住、退房、行李寄存与电话问询，独立顶岗约 4 个月；熟悉本店 PMS 与交接班流程。"
        }
      ],
      "selfEval": "本校实习留用意愿强，熟悉酒店动线；外语口语还需练，遇到外宾会紧张。",
      "tags": []
    },
    {
      "id": "r03",
      "name": "李婉婷",
      "gender": "女",
      "age": 24,
      "edu": "本科",
      "school": "南京财经大学",
      "major": "旅游管理",
      "expYears": 2,
      "phone": "137****9942",
      "email": "liwt@example.com",
      "expectSalary": "5500",
      "shift": "可接受三班倒",
      "english": "CET-6（可接待外宾）",
      "certs": [
        "普通话二级甲等",
        "健康证（有效）"
      ],
      "experiences": [
        {
          "org": "莫干山某精品民宿",
          "role": "前台管家",
          "period": "2023.06 — 2024.12",
          "desc": "负责入住接待、行程安排、客诉处理，兼做小红书内容运营，复购率提升明显。"
        },
        {
          "org": "杭州某国际连锁酒店",
          "role": "预订员",
          "period": "2025.01 — 2026.09",
          "desc": "处理 OTA 与直客预订，日均接听 60 通电话，熟悉房态与收益基础逻辑。"
        }
      ],
      "selfEval": "英文沟通顺畅，能处理外宾入住与简单投诉；期望月薪5500元。",
      "tags": []
    },
    {
      "id": "r04",
      "name": "刘思远",
      "gender": "男",
      "age": 23,
      "edu": "大专",
      "school": "无锡商业职业技术学院",
      "major": "酒店管理",
      "expYears": 1,
      "phone": "186****1174",
      "email": "liusy@example.com",
      "expectSalary": "4800",
      "shift": "可接受三班倒",
      "english": "未提供英语等级",
      "certs": [
        "健康证（有效）"
      ],
      "experiences": [
        {
          "org": "无锡某快捷酒店",
          "role": "前台",
          "period": "2025.03 — 2026.08",
          "desc": "负责入住登记、收银、简单客房调度；门店无外语接待需求。"
        }
      ],
      "selfEval": "能吃苦、接受夜班；英语基本忘光了，遇到外宾需要用翻译软件。",
      "tags": []
    },
    {
      "id": "r05",
      "name": "周佳",
      "gender": "女",
      "age": 29,
      "edu": "高中",
      "school": "苏州某职业高中",
      "major": "—",
      "expYears": 5,
      "phone": "135****6620",
      "email": "zhouj@example.com",
      "expectSalary": "4600",
      "shift": "可接受三班倒",
      "english": "无",
      "certs": [
        "健康证（有效）"
      ],
      "experiences": [
        {
          "org": "吴山苑酒店",
          "role": "客房服务员",
          "period": "2021.04 — 至今",
          "desc": "负责楼层客房清洁与客需响应，连续 3 年满勤；熟悉酒店内部流程与对讲调度。"
        }
      ],
      "selfEval": "想转前台，愿意从头学；电脑操作慢一些，打字不快。",
      "tags": []
    },
    {
      "id": "r06",
      "name": "王海涛",
      "gender": "男",
      "age": 27,
      "edu": "大专",
      "school": "常州信息职业技术学院",
      "major": "市场营销",
      "expYears": 3,
      "phone": "139****2287",
      "email": "wanght@example.com",
      "expectSalary": "6000",
      "shift": "可接受三班倒",
      "english": "无",
      "certs": [],
      "experiences": [
        {
          "org": "苏州某房地产经纪公司",
          "role": "置业顾问",
          "period": "2023.02 — 2026.10",
          "desc": "负责二手房带看与成交，年成交额约 2000 万；擅长沟通与逼单。"
        }
      ],
      "selfEval": "沟通能力强，抗压；没有酒店经验，愿意学。",
      "tags": []
    },
    {
      "id": "r07",
      "name": "张雨欣",
      "gender": "女",
      "age": 21,
      "edu": "中专",
      "school": "苏州某中专",
      "major": "学前教育",
      "expYears": 1,
      "phone": "188****4415",
      "email": "zhangyx@example.com",
      "expectSalary": "4200",
      "shift": "只能上白班（需照顾家中老人）",
      "english": "无",
      "certs": [
        "健康证（有效）"
      ],
      "experiences": [
        {
          "org": "某连锁奶茶店",
          "role": "店员",
          "period": "2025.09 — 2026.09",
          "desc": "负责点单、制作、收银与门店卫生。"
        }
      ],
      "selfEval": "性格温和、有耐心；家里有老人要照顾，夜班排不了。",
      "tags": []
    },
    {
      "id": "r08",
      "name": "赵鹏",
      "gender": "男",
      "age": 31,
      "edu": "本科",
      "school": "苏州大学",
      "major": "英语",
      "expYears": 6,
      "phone": "136****7789",
      "email": "zhaop@example.com",
      "expectSalary": "7000",
      "shift": "可接受三班倒",
      "english": "专业八级（口译流利）",
      "certs": [
        "英语专业八级"
      ],
      "experiences": [
        {
          "org": "苏州某外贸公司",
          "role": "外贸业务员",
          "period": "2020.03 — 2026.09",
          "desc": "负责欧美客户开发与订单跟进，年均出差 4 次，独立完成商务谈判。"
        }
      ],
      "selfEval": "英语是强项，希望转行做涉外酒店；没有前台操作经验，薪资期望较高。",
      "tags": []
    },
    {
      "id": "r09",
      "name": "孙梦",
      "gender": "女",
      "age": 24,
      "edu": "大专",
      "school": "盐城某职业技术学院",
      "major": "酒店管理",
      "expYears": null,
      "phone": "",
      "email": "",
      "expectSalary": "",
      "shift": "",
      "english": "",
      "certs": [],
      "experiences": [],
      "selfEval": "",
      "tags": []
    },
    {
      "id": "r10",
      "name": "吴磊",
      "gender": "男",
      "age": 28,
      "edu": "本科",
      "school": "南京邮电大学",
      "major": "计算机科学与技术",
      "expYears": 4,
      "phone": "150****9903",
      "email": "wulei@example.com",
      "expectSalary": "9000",
      "shift": "不接受倒班",
      "english": "CET-4",
      "certs": [],
      "experiences": [
        {
          "org": "苏州某软件公司",
          "role": "Java 开发工程师",
          "period": "2022.07 — 2026.09",
          "desc": "负责后端接口开发与系统维护，参与 3 个中台项目。"
        }
      ],
      "selfEval": "想换个环境，对酒店行业感兴趣。",
      "tags": []
    }
  ],
  "reasons": [
    "学历不达标",
    "经验不足",
    "无相关经验",
    "班次不符",
    "外语不达标",
    "信息不完整",
    "岗位不匹配",
    "薪资超预算",
    "稳定性存疑",
    "可培养"
  ],
  "questions": [
    {
      "dim": "能不能干",
      "type": "情景题",
      "q": "客人凌晨到店，发现预订被超售、房间已满，客人情绪激动。你会怎么处理？"
    },
    {
      "dim": "愿不愿干",
      "type": "班次题",
      "q": "岗位包含早、中、夜班及周末轮班。请说明你的可用班次、到岗时间，以及如何完成夜班交接。"
    },
    {
      "dim": "合不合得来",
      "type": "协作题",
      "q": "客房部说房间已打扫完，你带客人进房却发现没整理，客房说“系统没刷新”。你怎么办？"
    }
  ]
};
