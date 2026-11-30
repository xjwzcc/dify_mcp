'use strict';
// 课程数据与评分规则统一由 public/curriculum.js 提供，离线版和联网版共用。
const curriculum = require('./public/curriculum.js');
module.exports = { seed: curriculum.seed, upgrade: curriculum.upgrade, evaluate: curriculum.evaluate };
