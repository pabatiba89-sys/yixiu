import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';

const TEMPLATE_LIST_URL = '/api/shanjian/cover-templates';
const PAGE_SIZE = 50;

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const formatApiUrl = (url) => {
  const fileUrl = getText(url);

  if (fileUrl.indexOf('/') === 0) return buildApiUrl(fileUrl);
  return fileUrl;
};

const getPayload = (response = {}) => {
  let payload = response.data || response;
  let depth = 0;

  while (payload && !Array.isArray(payload) && payload.data && typeof payload.data === 'object' && depth < 5) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

const getApiList = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.cover_templates)) return payload.cover_templates;
  if (Array.isArray(payload.templates)) return payload.templates;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;
  if (Array.isArray(payload.data)) return payload.data;

  return [];
};

const getNextSid = (response = {}) => {
  const payload = getPayload(response);

  return getText(
    payload.sid || payload.next_cursor || payload.nextCursor || payload.start_cursor || payload.startCursor,
  );
};

const buildListParams = (sid = '') => {
  const params = {
    pageSize: PAGE_SIZE,
  };

  if (sid) params.sid = sid;

  return params;
};

const getTemplateId = (item = {}, index = 0) =>
  getText(item.template_id || item.templateId || item.cover_template_id || item.id || item.value || index);

const getPreviewUrl = (item = {}) =>
  formatApiUrl(
    item.cover_url ||
      item.coverUrl ||
      item.image_url ||
      item.imageUrl ||
      item.preview_url ||
      item.previewUrl ||
      item.thumbnail_url ||
      item.thumbnailUrl ||
      item.url ||
      item.filepath,
  );

const mapTemplateItem = (item, index) => {
  const template = item || {};

  return {
    id: getTemplateId(template, index),
    title: getText(template.name || template.title || template.label) || `封面包装 ${index + 1}`,
    typeName: getText(template.type || template.scene || template.category) || '封面包装',
    desc: getText(
      template.desc || template.description || template.remark || template.created_at || template.createdAt,
    ),
    value: getText(template.value || template.code || template.key || template.template_id || template.id),
    previewUrl: getPreviewUrl(template),
    raw: template,
  };
};

const getErrorMessage = (err, fallback) => {
  const data = err && err.data ? err.data : {};

  return data.message || data.msg || (err && err.message) || (err && err.errMsg) || fallback;
};

Page({
  data: {
    list: [],
    nextSid: '',
    hasMore: true,
    isLoading: false,
    isLoadingMore: false,
    errorText: '',
  },

  onLoad() {
    if (!requireLogin()) return;

    this.loadList();
  },

  onPullDownRefresh() {
    this.loadList({
      reset: true,
    })
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    this.loadNextPage();
  },

  loadNextPage() {
    if (this.data.isLoading || this.data.isLoadingMore || !this.data.hasMore || !this.data.nextSid) {
      return Promise.resolve();
    }

    return this.loadList({
      reset: false,
      sid: this.data.nextSid,
    });
  },

  async loadList({ sid = '', reset = true } = {}) {
    const loadingKey = reset ? 'isLoading' : 'isLoadingMore';

    this.setData({
      [loadingKey]: true,
      errorText: reset ? '' : this.data.errorText,
    });

    try {
      const response = await request(TEMPLATE_LIST_URL, 'GET', buildListParams(sid));
      const currentList = reset ? [] : this.data.list;
      const list = getApiList(response).map((item, index) => mapTemplateItem(item, currentList.length + index));
      const nextSid = getNextSid(response);

      this.setData({
        list: currentList.concat(list),
        nextSid,
        hasMore: Boolean(nextSid && nextSid !== sid && list.length),
        [loadingKey]: false,
      });
    } catch (err) {
      this.setData({
        list: reset ? [] : this.data.list,
        [loadingKey]: false,
        errorText: getErrorMessage(err, '封面包装模板获取失败'),
      });
    }
  },
});
