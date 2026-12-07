'use strict';

const { required, interpolate, WorkflowError } = require('./workflow-nodes.cjs');
const { destination } = require('./workflow-http.cjs');

const weatherNames = {
  0: '晴', 1: '晴间多云', 2: '多云', 3: '阴', 45: '雾', 48: '雾凇', 51: '小毛毛雨', 53: '毛毛雨', 55: '大毛毛雨',
  56: '轻微冻毛毛雨', 57: '冻毛毛雨', 61: '小雨', 63: '中雨', 65: '大雨', 66: '小冻雨', 67: '大冻雨',
  71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒', 80: '小阵雨', 81: '中阵雨', 82: '强阵雨',
  85: '小阵雪', 86: '强阵雪', 95: '雷阵雨', 96: '雷阵雨伴冰雹', 99: '强雷阵雨伴冰雹',
};
const dayConfig = { today: [0, '今天'], tomorrow: [1, '明天'], later: [2, '后天'] };

function label(value, vars, field, minimum = 0) {
  const result = interpolate(value, vars).trim();
  required(result.length >= minimum && result.length <= 80, field + '须为 ' + minimum + ' 到 80 字。');
  return result;
}

function cityName(value) {
  return String(value || '').trim().toLowerCase().replace(/(?:特别行政区|自治区|省|市)$/, '');
}

function customerTools(request) {
  async function get(url, vars, signal, credential = '') {
    const response = await request({ method: 'GET', headers: '{}', url, credential }, vars, signal);
    if (response.status < 200 || response.status >= 300) {
      throw new WorkflowError('工具服务返回 HTTP ' + response.status + '。', 502);
    }
    return response.body;
  }

  return {
    async weather(config, vars, signal) {
      const city = label(config.city, vars, '城市', 2);
      const region = label(config.region, vars, '地区限定');
      const name = cityName(city);
      const params = new URLSearchParams({ name: region ? name + ', ' + region : name, count: '10', language: 'zh' });
      const located = await get('https://geocoding-api.open-meteo.com/v1/search?' + params, {}, signal);
      const exact = (located?.results || []).filter(place => cityName(place.name) === name &&
        Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
      const capitals = exact.filter(place => ['PPLC', 'PPLA'].includes(place.feature_code));
      const places = capitals.length ? capitals : exact;
      const [place] = places;
      required(places.length === 1, '无法唯一定位城市，请检查城市名或填写省份、国家。');
      const forecast = new URLSearchParams({ latitude: place.latitude, longitude: place.longitude, timezone: 'auto',
        forecast_days: '3', daily: 'weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max' });
      const body = await get('https://api.open-meteo.com/v1/forecast?' + forecast, {}, signal);
      const [day, when] = dayConfig[config.day];
      const daily = body?.daily;
      const date = daily?.time?.[day], low = daily?.temperature_2m_min?.[day], high = daily?.temperature_2m_max?.[day];
      const rain = daily?.precipitation_probability_max?.[day] ?? null;
      required(typeof date === 'string' && Number.isFinite(low) && Number.isFinite(high), '天气服务未返回这一天的数据。', 502);
      const weather = weatherNames[daily.weather_code?.[day]] || '天气状况暂无';
      return { city: place.name, date, weather, low, high, rain,
        text: place.name + when + '（' + date + '）' + weather + '，' + low + '～' + high + '℃。' +
          (Number.isFinite(rain) ? '最高降水概率 ' + rain + '%。' : '') + '数据来源 Open-Meteo。' };
    },
    map(config, vars) {
      const place = label(config.place, vars, '地点关键词', 1);
      const city = label(config.city, vars, '限制城市');
      const params = new URLSearchParams({ keyword: place, view: 'map', callnative: '0', src: 'VoiceCare' });
      if (city) params.set('city', city);
      const url = 'https://uri.amap.com/search?' + params;
      return { place, city, url, text: '在高德地图查看「' + place + '」：' + url };
    },
    handoff(config, vars) {
      const url = destination(config.url.trim(), {}).href;
      const message = interpolate(config.message, vars).trim();
      return { url, text: [message, url].filter(Boolean).join('\n') };
    },
    async queue(config, _vars, signal) {
      const site = destination(config.url.trim(), {});
      required(site.pathname === '/' && !site.search, '请输入 Chatwoot 站点根地址。');
      const account = config.account.trim(), inbox = config.inbox.trim();
      required(/^\d{1,12}$/.test(account) && (!inbox || /^\d{1,12}$/.test(inbox)), '请输入数字账户 ID 和可选的数字收件箱 ID。');
      required(!!config.credential, '请选择绑定 Chatwoot 域名的连接凭据。');
      const endpoint = new URL('/api/v1/accounts/' + account + '/conversations/meta', site.origin);
      endpoint.searchParams.set('status', 'open');
      if (inbox) endpoint.searchParams.set('inbox_id', inbox);
      const { meta } = await get(endpoint.href, {}, signal, config.credential) || {};
      const unassigned = meta?.unassigned_count, assigned = meta?.assigned_count, total = meta?.all_count;
      required([unassigned, assigned, total].every(Number.isSafeInteger), 'Chatwoot 未返回有效的会话统计。', 502);
      return { unassigned, assigned, total, text: '待分配 ' + unassigned + '，已分配 ' + assigned + '，当前开放会话 ' + total + '。' };
    },
  };
}

module.exports = { customerTools };
