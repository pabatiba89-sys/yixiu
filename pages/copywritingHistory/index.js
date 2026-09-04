import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import { getInstructionSetTypeMeta, normalizeInstructionSetType } from '~/utils/instructionSetTypes';

const CONVERSATION_LIST_URL = '/api/chat/conversations';
const PAGE_SIZE = 20;
const AGENT_CONTEXT_STORAGE_KEY = 'video_chat_agent_context';

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const pickText = (...values) => values.map((item) => getText(item)).find(Boolean) || '';

const getPayload = (response = {}) => {
  const payload = response.data || response;

  return payload.data || payload;
};

const getApiList = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;

  return [];
};

const getErrorMessage = (error, fallback) => {
  const payload = error && (error.data || error);
  const nested = payload && payload.data;

  return pickText(
    nested && (nested.msg || nested.message || nested.error),
    payload && (payload.msg || payload.message || payload.error || payload.errMsg),
    fallback,
  );
};

const parseDate = (value) => {
  const text = getText(value);

  if (!text) return null;

  const date = new Date(text.replace(/-/g, '/'));

  return Number.isNaN(date.getTime()) ? null : date;
};

const padTime = (value) => `${value}`.padStart(2, '0');

const formatDateTime = (value) => {
  const date = parseDate(value);

  if (!date) return '时间待同步';

  const now = new Date();
  const dateText = `${padTime(date.getMonth() + 1)}月${padTime(date.getDate())}日`;
  const timeText = `${padTime(date.getHours())}:${padTime(date.getMinutes())}`;

  if (date.getFullYear() === now.getFullYear()) return `${dateText} ${timeText}`;

  return `${date.getFullYear()}年${dateText} ${timeText}`;
};

const mapConversation = (item = {}) => {
  const instructionSet = item.instruction_set || item.instructionSet || {};
  const lastMessage = item.last_message || item.lastMessage || {};
  const instructionSetType = normalizeInstructionSetType(
    pickText(instructionSet.type, item.instruction_set_type, item.instructionSetType, item.type, '文案创作'),
  );
  const typeMeta = getInstructionSetTypeMeta(instructionSetType);
  const lastMessageRole = getText(lastMessage.role).toLowerCase();
  const messageCount = Number(item.message_count || item.messageCount) || 0;

  return {
    id: getText(item.id || item.conversation_id || item.conversationId),
    title: pickText(item.title, '未命名创作'),
    instructionSetId: getText(
      item.instruction_set_id || item.instructionSetId || item.prompt_id || item.promptId || instructionSet.id,
    ),
    instructionSetName: pickText(instructionSet.name, instructionSet.title, item.instruction_set_name, '创作助手'),
    instructionSetType,
    typeLabel: typeMeta.shortLabel || typeMeta.label,
    typeIcon: typeMeta.icon,
    typeColor: typeMeta.color,
    preview: pickText(lastMessage.content, lastMessage.text, item.summary, item.title, '暂无内容摘要'),
    previewLabel: lastMessageRole === 'user' ? '我的需求' : '生成结果',
    messageCount,
    messageCountText: messageCount ? `${messageCount} 条消息` : '消息待同步',
    updatedAtText: formatDateTime(item.updated_at || item.updatedAt || item.created_at || item.createdAt),
    iconUrl: pickText(instructionSet.icon, instructionSet.icon_url, instructionSet.iconUrl),
  };
};

Page({
  data: {
    records: [],
    page: 1,
    total: 0,
    hasMore: true,
    isLoading: false,
    isLoadingMore: false,
    deletingId: '',
    errorText: '',
  },

  onLoad() {
    if (!requireLogin()) return;
    this.loadRecords({ reset: true });
  },

  onShow() {
    if (!this.shouldRefreshOnShow) return;

    this.shouldRefreshOnShow = false;
    this.loadRecords({ reset: true });
  },

  onPullDownRefresh() {
    this.loadRecords({ reset: true }).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (!this.data.hasMore || this.data.isLoading || this.data.isLoadingMore) return;

    this.loadRecords();
  },

  retryLoad() {
    this.loadRecords({ reset: !this.data.records.length });
  },

  async loadRecords(options = {}) {
    const reset = Boolean(options.reset);

    if (this.data.isLoading || this.data.isLoadingMore) return;

    const page = reset ? 1 : this.data.page + 1;
    this.setData({
      isLoading: reset,
      isLoadingMore: !reset,
      errorText: reset ? '' : this.data.errorText,
    });

    try {
      const response = await request(CONVERSATION_LIST_URL, 'GET', {
        page,
        page_size: PAGE_SIZE,
      });
      const payload = getPayload(response);
      const incomingRecords = getApiList(response)
        .map(mapConversation)
        .filter((item) => item.id);
      const records = reset ? incomingRecords : this.data.records.concat(incomingRecords);
      const total = Number(payload.total);
      const hasKnownTotal = Number.isFinite(total) && total >= 0;

      this.setData({
        records,
        page,
        total: hasKnownTotal ? total : records.length,
        hasMore: hasKnownTotal ? records.length < total : incomingRecords.length >= PAGE_SIZE,
        isLoading: false,
        isLoadingMore: false,
        errorText: '',
      });
    } catch (error) {
      this.setData({
        isLoading: false,
        isLoadingMore: false,
        errorText: getErrorMessage(error, '生成记录获取失败'),
      });
    }
  },

  openConversation(event) {
    const conversationId = getText(event.currentTarget.dataset.id);
    const record = this.data.records.find((item) => item.id === conversationId);

    if (!record) return;

    wx.setStorageSync(AGENT_CONTEXT_STORAGE_KEY, {
      instructionSetId: record.instructionSetId,
      instructionSetTitle: record.instructionSetName,
      instructionSetType: record.instructionSetType,
      iconUrl: record.iconUrl,
      updatedAt: Date.now(),
    });
    this.shouldRefreshOnShow = true;
    wx.navigateTo({
      url: `/pages/videoChat/index?conversationId=${encodeURIComponent(
        record.id,
      )}&instructionSetId=${encodeURIComponent(record.instructionSetId)}&title=${encodeURIComponent(
        record.instructionSetName,
      )}&type=${encodeURIComponent(record.instructionSetType)}&history=1`,
    });
  },

  deleteConversation(event) {
    const conversationId = getText(event.currentTarget.dataset.id);
    const record = this.data.records.find((item) => item.id === conversationId);

    if (!record || this.data.deletingId) return;

    wx.showModal({
      title: '删除生成记录',
      content: `删除“${record.title}”后无法恢复。`,
      confirmText: '删除',
      confirmColor: '#e44d5e',
      success: async (result) => {
        if (!result.confirm) return;

        this.setData({ deletingId: conversationId });
        try {
          await request(`${CONVERSATION_LIST_URL}/${encodeURIComponent(conversationId)}`, 'DELETE');
          const records = this.data.records.filter((item) => item.id !== conversationId);

          this.setData({
            records,
            total: Math.max(0, this.data.total - 1),
            deletingId: '',
          });
          wx.showToast({ title: '已删除', icon: 'success' });
        } catch (error) {
          this.setData({ deletingId: '' });
          wx.showToast({
            title: getErrorMessage(error, '删除失败，请重试'),
            icon: 'none',
          });
        }
      },
    });
  },

  createConversation() {
    wx.switchTab({
      url: '/pages/message/index',
    });
  },

  handleNavbarBack() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }

    wx.switchTab({
      url: '/pages/message/index',
    });
  },
});
