import request from '~/api/request';

const HOME_ANNOUNCEMENT_URL = '/api/announcements/home';
const NOTIFICATION_LIST_URL = '/api/notifications';
const NOTIFICATION_UNREAD_COUNT_URL = '/api/notifications/unread_count';
const NOTICE_CACHE_STORAGE_KEY = 'notice_center_cached_items';
const NOTIFICATION_CACHE_STORAGE_KEY = 'notice_center_cached_notifications';
const NOTICE_SELECTED_STORAGE_KEY = 'notice_center_selected_notice';
const HOME_ANNOUNCEMENT_PARAMS = {
  popup_limit: 1,
  carousel_limit: 5,
};

const NOTICE_CATEGORIES = [
  { value: 'all', label: '全部' },
  { value: 'update', label: '系统更新' },
  { value: 'system', label: '系统通知' },
  { value: 'creation', label: '个人制作' },
  { value: 'other', label: '其他' },
];

const TYPE_CATEGORY_MAP = {
  system_update: 'update',
  update: 'update',
  system_notice: 'system',
  system_notification: 'system',
  notification: 'system',
  notice: 'system',
  personal_creation: 'creation',
  creation: 'creation',
  production: 'creation',
  task: 'creation',
  other: 'other',
};

const CATEGORY_ICON_MAP = {
  update: 'refresh',
  system: 'notification',
  creation: 'video',
  other: 'info-circle',
};

const CATEGORY_COLOR_MAP = {
  update: '#0aa86f',
  system: '#4466f2',
  creation: '#d99119',
  other: '#7b5cff',
};

const NOTICE_ITEMS = [
  {
    id: 'update-20260719',
    category: 'update',
    title: '系统更新：创作链路升级',
    summary: '热点、文案、数字人和成片入口已完成梳理，常用能力更容易从首页进入。',
    content:
      '本次更新围绕首页创作链路做了入口优化：热点捕捉、智能助手、AI 资产和成片制作可以更快串联起来。后续系统更新会在这里以文章形式沉淀，方便团队统一查看。',
    time: '2026-07-19 09:30',
    icon: 'refresh',
    color: '#0aa86f',
    article: true,
    pinned: true,
  },
  {
    id: 'system-trial-benefit',
    category: 'system',
    title: '新用户登录送 100 积分',
    summary: '新用户登录即送 100 积分，大约可制作 10 首音乐、3 条 30 秒视频或 50 张图片。',
    content: '新用户完成登录后，100 积分将自动到账，可直接前往积分中心查看并开始首次 AI 创作。',
    time: '2026-07-19 08:20',
    icon: 'notification',
    color: '#4466f2',
  },
  {
    id: 'other-service-note',
    category: 'other',
    title: '服务咨询入口说明',
    summary: '套餐、交付、团队协作等非系统类提醒会归入其他消息。',
    content: '其他消息用于收纳运营说明、服务提醒和暂不属于系统更新或制作进度的内容。',
    time: '2026-07-18 10:00',
    icon: 'info-circle',
    color: '#7b5cff',
  },
];

const CATEGORY_META = NOTICE_CATEGORIES.reduce((result, item) => {
  result[item.value] = item;
  return result;
}, {});

const cloneNotice = (item) => ({
  ...item,
  id: `${item.id}`,
  categoryLabel: (CATEGORY_META[item.category] || {}).label || '其他',
});

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const unwrapPayload = (response = {}) => {
  const responseData = response.data || response;
  const payload = responseData.data || responseData;

  return payload && typeof payload === 'object' ? payload : {};
};

const getCacheItems = () => {
  try {
    const items = wx.getStorageSync(NOTICE_CACHE_STORAGE_KEY);

    return Array.isArray(items) ? items.map(cloneNotice) : [];
  } catch (err) {
    return [];
  }
};

const setCacheItems = (items = []) => {
  try {
    wx.setStorageSync(NOTICE_CACHE_STORAGE_KEY, items.map(cloneNotice));
  } catch (err) {
    // 缓存失败不影响公告展示。
  }
};

const getNotificationCacheItems = () => {
  try {
    const items = wx.getStorageSync(NOTIFICATION_CACHE_STORAGE_KEY);

    return Array.isArray(items) ? items.map(cloneNotice) : [];
  } catch (err) {
    return [];
  }
};

const setNotificationCacheItems = (items = []) => {
  try {
    wx.setStorageSync(NOTIFICATION_CACHE_STORAGE_KEY, items.map(cloneNotice));
  } catch (err) {
    // 缓存失败不影响个人消息展示。
  }
};

const mergeNoticeItems = (...groups) => {
  const seen = {};
  const merged = [];

  groups.forEach((group = []) => {
    group.forEach((item) => {
      const notice = cloneNotice(item);
      const id = getText(notice.id);

      if (!id || seen[id]) return;

      seen[id] = true;
      merged.push(notice);
    });
  });

  return merged;
};

const getCategory = (raw = {}) => {
  const type = getText(raw.announcement_type || raw.type || raw.category).toLowerCase();

  return TYPE_CATEGORY_MAP[type] || 'other';
};

const normalizeAnnouncement = (raw = {}, options = {}) => {
  const category = getCategory(raw);
  const id = getText(raw.id || raw.announcement_id || raw.announcementId || raw.uuid);

  if (!id) return null;

  return cloneNotice({
    id,
    rawId: raw.id,
    category,
    title: getText(raw.title) || (CATEGORY_META[category] || {}).label || '公告',
    summary: getText(raw.summary || raw.description || raw.desc || raw.content),
    content: getText(raw.content || raw.summary || raw.description || raw.desc),
    articleUrl: getText(raw.article_url || raw.articleUrl || raw.url || raw.link),
    coverUrl: getText(raw.cover_url || raw.coverUrl || raw.image_url || raw.imageUrl),
    time: getText(raw.start_at || raw.created_at || raw.updated_at || raw.createdAt),
    icon: CATEGORY_ICON_MAP[category],
    color: CATEGORY_COLOR_MAP[category],
    article: Boolean(raw.article_url || raw.articleUrl || raw.content),
    pinned: Boolean(raw.popup_enabled || options.pinned),
    priority: Number(raw.priority) || 0,
    raw,
  });
};

const normalizeAnnouncements = (items = [], options = {}) =>
  (Array.isArray(items) ? items : []).map((item) => normalizeAnnouncement(item, options)).filter(Boolean);

const getNotificationTitle = (raw = {}) => getText(raw.title) || '制作任务通知';

const normalizeNotification = (raw = {}) => {
  const id = getText(raw.id || raw.notification_id || raw.notificationId || raw.unique_key);

  if (!id) return null;

  return cloneNotice({
    id: `notification-${id}`,
    rawId: raw.id,
    category: 'creation',
    source: 'notification',
    notificationType: getText(raw.notification_type || raw.type),
    status: getText(raw.status),
    title: getNotificationTitle(raw),
    summary: getText(raw.content || raw.summary || raw.message),
    content: getText(raw.content || raw.summary || raw.message),
    time: getText(raw.created_at || raw.updated_at || raw.createdAt),
    icon: CATEGORY_ICON_MAP.creation,
    color: CATEGORY_COLOR_MAP.creation,
    taskId: getText(raw.task_id || raw.taskId),
    taskType: getText(raw.task_type || raw.taskType),
    targetPath: getText(raw.target_path || raw.targetPath),
    isRead: Boolean(raw.is_read || raw.read_at),
    raw,
  });
};

const normalizeNotifications = (items = []) =>
  (Array.isArray(items) ? items : []).map((item) => normalizeNotification(item)).filter(Boolean);

const getAnnouncementsForList = () => mergeNoticeItems(getCacheItems(), NOTICE_ITEMS);

const getNotificationParams = (options = {}) => ({
  status: options.status || options.readStatus || 'all',
  read_status: options.status || options.readStatus || 'all',
  limit: options.limit || 20,
  offset: options.offset || 0,
  ...(options.type ? { type: options.type } : {}),
});

export function getNoticeCategories() {
  return NOTICE_CATEGORIES.map((item) => ({ ...item }));
}

export function getNoticeList(category = 'all') {
  return mergeNoticeItems(getAnnouncementsForList(), getNotificationCacheItems()).filter(
    (item) => category === 'all' || item.category === category,
  );
}

export function getSelectedNotice() {
  try {
    const notice = wx.getStorageSync(NOTICE_SELECTED_STORAGE_KEY);

    return notice && notice.id ? cloneNotice(notice) : null;
  } catch (err) {
    return null;
  }
}

export function getNoticeById(id) {
  const noticeId = getText(id);
  const selectedNotice = getSelectedNotice();

  if (selectedNotice && selectedNotice.id === noticeId) return selectedNotice;

  const item = getNoticeList().find((notice) => notice.id === noticeId);

  return item ? cloneNotice(item) : null;
}

export function setSelectedNotice(notice) {
  if (!notice || !notice.id) return;

  try {
    wx.setStorageSync(NOTICE_SELECTED_STORAGE_KEY, cloneNotice(notice));
  } catch (err) {
    // 缓存失败不影响页面跳转。
  }
}

export function getFallbackHomeNoticeData() {
  const notices = getAnnouncementsForList();

  return {
    carousel: notices.slice(0, 4),
    popup: notices.find((item) => item.pinned) || notices[0] || null,
  };
}

export async function getHomeNoticeData() {
  const response = await request(HOME_ANNOUNCEMENT_URL, 'GET', HOME_ANNOUNCEMENT_PARAMS, {
    authRequired: false,
    redirectOnUnauthorized: false,
  });
  const payload = unwrapPayload(response);
  const popupItems = normalizeAnnouncements(payload.popup_items || payload.popupItems, { pinned: true });
  const carouselItems = normalizeAnnouncements(payload.carousel_items || payload.carouselItems);
  const cachedItems = mergeNoticeItems(popupItems, carouselItems);

  setCacheItems(cachedItems);

  return {
    carousel: carouselItems,
    popup: popupItems[0] || null,
  };
}

export async function getNotificationUnreadCount() {
  const response = await request(NOTIFICATION_UNREAD_COUNT_URL, 'GET');
  const payload = unwrapPayload(response);

  return Number(payload.unread_count || payload.unreadCount) || 0;
}

export async function getNotificationList(options = {}) {
  const response = await request(NOTIFICATION_LIST_URL, 'GET', getNotificationParams(options));
  const payload = unwrapPayload(response);
  const items = normalizeNotifications(payload.items || payload.list || payload.records || []);

  setNotificationCacheItems(items);

  return {
    items,
    total: Number(payload.total) || items.length,
    unreadCount: Number(payload.unread_count || payload.unreadCount) || 0,
    limit: Number(payload.limit) || options.limit || 20,
    offset: Number(payload.offset) || options.offset || 0,
  };
}

export async function markNotificationRead(notice) {
  const rawId = notice && (notice.rawId || (notice.raw || {}).id);

  if (!rawId) return null;

  const response = await request(`${NOTIFICATION_LIST_URL}/${encodeURIComponent(rawId)}/read`, 'POST');
  const payload = unwrapPayload(response);

  return payload;
}

export async function markAllNotificationsRead() {
  const response = await request(`${NOTIFICATION_LIST_URL}/read_all`, 'POST');
  const payload = unwrapPayload(response);

  return payload;
}
