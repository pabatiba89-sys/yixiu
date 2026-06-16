import request from '~/api/request';

const CONFIG_URL = '/api/user/subscribe-message/config';
const MAX_TEMPLATE_COUNT = 1;
const COMPLETE_TEMPLATE_KEY = 'ai_complete';
const TEMPLATE_ID_FIX_MAP = {
  HXqFznxpcU3Hg0BuaJcMCsTVOqzUzbqvnFI4k3AG69s: 'HXqFznxpcU3Hg0BuaJcMCsTVOqzUzbqvnFl4k3AG69s',
};
const COMPLETE_KEYWORDS = ['complete', 'completed', 'finish', 'finished', 'success', 'succeed', 'done', '完成', '成功'];
const STORAGE_KEY = 'subscribe_message_complete_tmpl_ids';
const templateCache = {};
const loadingCache = {};

const getText = (value) => (value === undefined || value === null ? '' : `${value}`.trim());

const getPayload = (response = {}) => {
  let payload = response.data || response;
  let depth = 0;

  while (payload && payload.data && typeof payload.data === 'object' && depth < 4) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

const pushTemplateId = (result, value) => {
  const rawTemplateId = getText(value);
  const templateId = TEMPLATE_ID_FIX_MAP[rawTemplateId] || rawTemplateId;

  if (templateId && result.indexOf(templateId) === -1) result.push(templateId);
};

const getTemplateId = (item = {}) =>
  getText(item.tmpl_id || item.tmplId || item.template_id || item.templateId || item.template);

const isCompleteTemplate = (item = {}, key = '') => {
  const text = [
    key,
    item.scene,
    item.title,
    item.name,
    item.label,
    item.desc,
    item.description,
    item.key,
    item.type,
    item.code,
  ]
    .map(getText)
    .join(' ')
    .toLowerCase();

  return COMPLETE_KEYWORDS.some((keyword) => text.indexOf(keyword) > -1);
};

const getTemplateList = (payload = {}) => {
  const templates = payload.templates || payload.template || payload.config || {};

  if (Array.isArray(templates)) return templates;
  if (templates && typeof templates === 'object') {
    return Object.keys(templates).map((key) => ({
      ...templates[key],
      key,
    }));
  }

  return [];
};

const pickCompleteTemplateIds = (payload = {}) => {
  const result = [];
  const templates = payload.templates || payload.template || {};
  const completeTemplate = templates && templates[COMPLETE_TEMPLATE_KEY];

  pushTemplateId(result, getTemplateId(completeTemplate || {}));

  getTemplateList(payload).forEach((item) => {
    if (isCompleteTemplate(item, item.key)) pushTemplateId(result, getTemplateId(item));
  });

  if (!result.length && Array.isArray(payload.tmpl_ids)) {
    payload.tmpl_ids.forEach((item) => pushTemplateId(result, item));
  }
  if (!result.length && Array.isArray(payload.tmplIds)) {
    payload.tmplIds.forEach((item) => pushTemplateId(result, item));
  }
  if (!result.length) {
    pushTemplateId(result, payload.tmpl_id || payload.tmplId || payload.template_id || payload.templateId);
  }

  return result.slice(0, MAX_TEMPLATE_COUNT);
};

const getCacheKey = (type = '') => getText(type) || 'default';

const normalizeTemplateIds = (templateIds = []) =>
  (Array.isArray(templateIds) ? templateIds : [])
    .map(getText)
    .filter(Boolean)
    .slice(0, MAX_TEMPLATE_COUNT);

const setTemplateCache = (cacheKey, templateIds = []) => {
  const ids = normalizeTemplateIds(templateIds);

  templateCache[cacheKey] = ids;
  if (ids.length) {
    templateCache.default = ids;
    wx.setStorageSync(STORAGE_KEY, ids);
  }

  return ids;
};

const getCachedTemplateIds = (cacheKey) => {
  const ids = normalizeTemplateIds(templateCache[cacheKey]);

  if (ids.length) return ids;

  const defaultIds = normalizeTemplateIds(templateCache.default);

  if (defaultIds.length) return defaultIds;

  try {
    const storageIds = normalizeTemplateIds(wx.getStorageSync(STORAGE_KEY));

    if (storageIds.length) {
      templateCache.default = storageIds;
      return storageIds;
    }
  } catch (err) {
    return [];
  }

  return [];
};

export const preloadSubscribeMessageTemplates = ({ type = '', title = '' } = {}) => {
  const cacheKey = getCacheKey(type);

  if (templateCache[cacheKey]) return Promise.resolve(getCachedTemplateIds(cacheKey));
  if (loadingCache[cacheKey]) return loadingCache[cacheKey];

  loadingCache[cacheKey] = request(CONFIG_URL, 'GET', {
    type,
    scene: type,
    title,
  })
    .then((response) => {
      const templateIds = pickCompleteTemplateIds(getPayload(response));

      console.warn('消息订阅模板 ID 已预加载', templateIds);
      return setTemplateCache(cacheKey, templateIds);
    })
    .catch((err) => {
      console.warn('消息订阅模板配置读取失败', err);
      templateCache[cacheKey] = [];
      return [];
    })
    .finally(() => {
      loadingCache[cacheKey] = null;
    });

  return loadingCache[cacheKey];
};

export const requestSubscribeMessageOnce = ({ type = '', title = '' } = {}) => {
  if (!wx.requestSubscribeMessage) return Promise.resolve(null);

  const cacheKey = getCacheKey(type);
  const tmplIds = getCachedTemplateIds(cacheKey);

  if (!tmplIds.length) {
    preloadSubscribeMessageTemplates({ type, title });
    console.warn('消息订阅模板 ID 未预加载，已跳过订阅弹窗');
    return Promise.resolve(null);
  }

  console.warn('调用消息订阅弹窗', tmplIds);
  return new Promise((resolve) => {
    wx.requestSubscribeMessage({
      tmplIds,
      success: resolve,
      fail: (err) => {
        console.warn('消息订阅弹窗调用失败', err);
        resolve(err);
      },
    });
  });
};
