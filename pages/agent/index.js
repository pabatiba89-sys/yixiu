import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { isLoggedIn, promptLogin, navigateBackOrMy } from '~/utils/auth';
import {
  cacheUserInviteInfo,
  captureInviteCode,
  clearPendingInviteCode,
  getPendingInviteCode,
  normalizeInviteCode,
} from '~/utils/invite';

const PROFILE_URL = '/api/agent/profile';
const INVITEES_URL = '/api/agent/invitees';
const COMMISSIONS_URL = '/api/agent/commissions';
const BIND_INVITE_CODE_URL = '/api/agent/bind-invite-code';
const PAGE_SIZE = 20;

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const isPlainObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

const getPayload = (response = {}) => {
  let payload = response.data || response;
  let depth = 0;

  while (isPlainObject(payload) && isPlainObject(payload.data) && depth < 5) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

const getErrorMessage = (error = {}, fallback = '请求失败，请稍后重试') => {
  const response = error.data || error;
  const payload = getPayload(error);
  const messages = [
    payload.msg,
    payload.message,
    payload.error,
    payload.detail,
    response.msg,
    response.message,
    response.error,
    response.detail,
    error.message,
    error.errMsg,
  ];

  return messages.map(getText).find((item) => item && !/^request:ok$/i.test(item)) || fallback;
};

const formatMoney = (value) => {
  const number = Number(value);

  return Number.isFinite(number) ? number.toFixed(2) : '0.00';
};

const formatPercent = (value, rate) => {
  const percent = value === undefined || value === null || value === '' ? Number(rate) * 100 : Number(value);

  if (!Number.isFinite(percent)) return '0';
  return Number.isInteger(percent) ? `${percent}` : percent.toFixed(1);
};

const formatAvatarUrl = (value = '') => {
  const url = getText(value);

  if (url.indexOf('/') === 0) return buildApiUrl(url);
  return url;
};

const formatDate = (value = '') => {
  const text = getText(value);

  if (!text) return '--';
  return text.replace('T', ' ').replace(/\.\d+Z?$/, '');
};

const normalizeInviter = (value = {}) => {
  if (!isPlainObject(value) || !Object.keys(value).length) return null;

  return {
    ...value,
    id: value.id || value.user_id || value.userId || '',
    nickname: getText(value.nickname || value.name) || '邀请人',
    avatarUrl: formatAvatarUrl(value.avatar_url || value.avatarUrl || value.avatar),
    createdAt: formatDate(value.created_at || value.createdAt),
  };
};

const normalizeProfile = (value = {}) => {
  const account = isPlainObject(value.account) ? value.account : {};
  const inviter = normalizeInviter(value.inviter);
  const inviterUserId = value.inviter_user_id || value.inviterUserId || (inviter && inviter.id) || '';
  const inviteCode = normalizeInviteCode(value.invite_code || value.inviteCode);

  return {
    inviteCode,
    inviter,
    inviterUserId,
    hasInviter: Boolean(inviterUserId || inviter),
    invitedAt: formatDate(value.invited_at || value.invitedAt),
    frozenBalance: formatMoney(account.frozen_balance || account.frozenBalance),
    availableBalance: formatMoney(account.available_balance || account.availableBalance),
    totalEarned: formatMoney(account.total_earned || account.totalEarned),
    invitedCount: Number(value.invited_count || value.invitedCount) || 0,
    paidInviteeCount: Number(value.paid_invitee_count || value.paidInviteeCount) || 0,
    commissionPercent: formatPercent(value.commission_percent || value.commissionPercent, value.commission_rate),
    currency: getText(value.currency) || 'CNY',
  };
};

const normalizeInvitee = (value = {}) => ({
  ...value,
  id: value.id || value.user_id || value.userId || '',
  nickname: getText(value.nickname || value.name) || '微信用户',
  avatarText: (getText(value.nickname || value.name) || '微').slice(0, 1),
  avatarUrl: formatAvatarUrl(value.avatar_url || value.avatarUrl || value.avatar),
  createdAt: formatDate(value.created_at || value.createdAt),
  invitedAt: formatDate(value.invited_at || value.invitedAt || value.created_at || value.createdAt),
  hasPaid: Boolean(value.has_paid === true || value.hasPaid === true || Number(value.has_paid || value.hasPaid) === 1),
  totalCommissionText: formatMoney(value.total_commission || value.totalCommission),
});

const COMMISSION_STATUS = {
  0: {
    name: '待审核',
    className: 'pending',
  },
  1: {
    name: '已入账',
    className: 'approved',
  },
  2: {
    name: '已拒绝',
    className: 'rejected',
  },
};

const normalizeCommission = (value = {}) => {
  const status = Number(value.status);
  const statusMeta = COMMISSION_STATUS[status] || {
    name: getText(value.status_name || value.statusName) || '未知状态',
    className: 'unknown',
  };
  const invitee = normalizeInvitee(value.invitee || {});

  return {
    ...value,
    id: value.id || '',
    orderNo: getText(value.order_no || value.orderNo) || '--',
    payTime: formatDate(value.order_pay_time || value.orderPayTime || value.created_at || value.createdAt),
    createdAt: formatDate(value.created_at || value.createdAt),
    baseAmountText: formatMoney(value.base_amount || value.baseAmount),
    commissionAmountText: formatMoney(value.commission_amount || value.commissionAmount),
    commissionPercent: formatPercent(value.commission_percent || value.commissionPercent, value.commission_rate),
    currency: getText(value.currency) || 'CNY',
    status,
    statusName: getText(value.status_name || value.statusName) || statusMeta.name,
    statusClass: statusMeta.className,
    reviewNote: getText(value.review_note || value.reviewNote),
    invitee,
  };
};

const getPageData = (response = {}) => {
  const payload = getPayload(response);

  return {
    list: Array.isArray(payload.list) ? payload.list : [],
    total: Number(payload.total) || 0,
    page: Number(payload.page) || 1,
    pageSize: Number(payload.page_size || payload.pageSize) || PAGE_SIZE,
    account: payload.account || null,
  };
};

Page({
  data: {
    loadingProfile: true,
    refreshing: false,
    profileError: '',
    profile: normalizeProfile(),
    activeTab: 'invitees',
    entryInviteCode: '',
    bindVisible: false,
    bindInput: '',
    bindError: '',
    binding: false,
    invitees: [],
    inviteesTotal: 0,
    inviteesPage: 0,
    inviteesHasMore: true,
    inviteesLoading: false,
    inviteesError: '',
    commissions: [],
    commissionsTotal: 0,
    commissionsPage: 0,
    commissionsHasMore: true,
    commissionsLoading: false,
    commissionsError: '',
    commissionStatus: '',
    commissionStatusOptions: [
      {
        label: '全部',
        value: '',
      },
      {
        label: '待审核',
        value: '0',
      },
      {
        label: '已入账',
        value: '1',
      },
      {
        label: '已拒绝',
        value: '2',
      },
    ],
  },

  onLoad(options = {}) {
    const capturedInviteCode = captureInviteCode(options);
    const entryInviteCode = capturedInviteCode || getPendingInviteCode();

    this.setData({
      entryInviteCode,
      bindInput: entryInviteCode,
    });
  },

  onShow() {
    if (!isLoggedIn()) {
      const inviteQuery = this.data.entryInviteCode
        ? `?inviteCode=${encodeURIComponent(this.data.entryInviteCode)}`
        : '';

      promptLogin({
        content: this.data.entryInviteCode ? '登录后即可绑定好友邀请码' : '登录后即可查看邀请与佣金',
        redirectUrl: `/pages/agent/index${inviteQuery}`,
      });
      return;
    }

    this.refreshData();
  },

  onPullDownRefresh() {
    this.refreshData().finally(() => {
      wx.stopPullDownRefresh();
    });
  },

  handleBack() {
    navigateBackOrMy();
  },

  async refreshData() {
    if (this.refreshPromise) return this.refreshPromise;

    this.setData({
      refreshing: true,
    });
    this.refreshPromise = this.loadProfile()
      .then(() => Promise.all([this.loadInvitees(true), this.loadCommissions(true)]))
      .finally(() => {
        this.refreshPromise = null;
        this.setData({
          refreshing: false,
        });
      });

    return this.refreshPromise;
  },

  async loadProfile() {
    this.setData({
      loadingProfile: true,
      profileError: '',
    });

    try {
      const response = await request(PROFILE_URL);
      const profile = normalizeProfile(getPayload(response));

      cacheUserInviteInfo(getPayload(response));
      this.setData({
        profile,
      });
      this.maybeShowEntryBind(profile);
    } catch (error) {
      this.setData({
        profileError: getErrorMessage(error, '代理主页加载失败'),
      });
    } finally {
      this.setData({
        loadingProfile: false,
      });
    }
  },

  maybeShowEntryBind(profile) {
    const { entryInviteCode } = this.data;

    if (this.bindPromptShown || !entryInviteCode || profile.hasInviter || entryInviteCode === profile.inviteCode) {
      return;
    }

    this.bindPromptShown = true;
    this.setData({
      bindVisible: true,
      bindInput: entryInviteCode,
      bindError: '',
    });
  },

  async loadInvitees(reset = false) {
    if (this.data.inviteesLoading) return;
    if (!reset && !this.data.inviteesHasMore) return;

    const page = reset ? 1 : this.data.inviteesPage + 1;

    this.setData({
      inviteesLoading: true,
      inviteesError: '',
    });

    try {
      const response = await request(INVITEES_URL, 'GET', {
        page,
        page_size: PAGE_SIZE,
      });
      const pageData = getPageData(response);
      const nextList = pageData.list.map(normalizeInvitee);
      const invitees = reset ? nextList : this.data.invitees.concat(nextList);

      this.setData({
        invitees,
        inviteesTotal: pageData.total,
        inviteesPage: pageData.page,
        inviteesHasMore: invitees.length < pageData.total && nextList.length >= pageData.pageSize,
      });
    } catch (error) {
      this.setData({
        inviteesError: getErrorMessage(error, '邀请用户加载失败'),
      });
    } finally {
      this.setData({
        inviteesLoading: false,
      });
    }
  },

  async loadCommissions(reset = false) {
    if (this.data.commissionsLoading) return;
    if (!reset && !this.data.commissionsHasMore) return;

    const page = reset ? 1 : this.data.commissionsPage + 1;
    const params = {
      page,
      page_size: PAGE_SIZE,
    };

    if (this.data.commissionStatus !== '') {
      params.status = Number(this.data.commissionStatus);
    }
    this.setData({
      commissionsLoading: true,
      commissionsError: '',
    });

    try {
      const response = await request(COMMISSIONS_URL, 'GET', params);
      const pageData = getPageData(response);
      const nextList = pageData.list.map(normalizeCommission);
      const commissions = reset ? nextList : this.data.commissions.concat(nextList);

      this.setData({
        commissions,
        commissionsTotal: pageData.total,
        commissionsPage: pageData.page,
        commissionsHasMore: commissions.length < pageData.total && nextList.length >= pageData.pageSize,
      });
    } catch (error) {
      this.setData({
        commissionsError: getErrorMessage(error, '佣金明细加载失败'),
      });
    } finally {
      this.setData({
        commissionsLoading: false,
      });
    }
  },

  switchTab(event) {
    const activeTab = event.currentTarget.dataset.tab;

    if (!activeTab || activeTab === this.data.activeTab) return;
    this.setData({
      activeTab,
    });
  },

  selectCommissionStatus(event) {
    const rawStatus = event.currentTarget.dataset.status;
    const commissionStatus = rawStatus === undefined || rawStatus === null ? '' : `${rawStatus}`;

    if (commissionStatus === this.data.commissionStatus) return;
    this.setData({
      commissionStatus,
      commissions: [],
      commissionsPage: 0,
      commissionsHasMore: true,
    });
    this.loadCommissions(true);
  },

  openBindInviteCode() {
    if (this.data.profile.hasInviter) return;

    this.setData({
      bindVisible: true,
      bindInput: this.data.entryInviteCode || '',
      bindError: '',
    });
  },

  closeBindInviteCode() {
    if (this.data.binding) return;

    this.setData({
      bindVisible: false,
      bindError: '',
    });
  },

  preventModalClose() {},

  onBindInput(event) {
    this.setData({
      bindInput: normalizeInviteCode(event.detail.value),
      bindError: '',
    });
  },

  async submitBindInviteCode() {
    const inviteCode = normalizeInviteCode(this.data.bindInput);

    if (!inviteCode) {
      this.setData({
        bindError: '请输入邀请码',
      });
      return;
    }
    if (this.data.binding) return;

    this.setData({
      binding: true,
      bindError: '',
    });

    try {
      await request(BIND_INVITE_CODE_URL, 'POST', {
        inviteCode,
      });
      this.setData({
        bindVisible: false,
        entryInviteCode: '',
      });
      clearPendingInviteCode();
      wx.showToast({
        title: '邀请码绑定成功',
        icon: 'success',
      });
      await this.loadProfile();
    } catch (error) {
      this.setData({
        bindError: getErrorMessage(error, '邀请码绑定失败'),
      });
    } finally {
      this.setData({
        binding: false,
      });
    }
  },

  copyInviteCode() {
    const { inviteCode } = this.data.profile;

    if (!inviteCode) return;
    wx.setClipboardData({
      data: inviteCode,
      success: () => {
        wx.showToast({
          title: '邀请码已复制',
          icon: 'success',
        });
      },
    });
  },

  retryActiveList() {
    if (this.data.activeTab === 'commissions') {
      this.loadCommissions(true);
      return;
    }
    this.loadInvitees(true);
  },

  loadMore() {
    if (this.data.activeTab === 'commissions') {
      this.loadCommissions();
      return;
    }
    this.loadInvitees();
  },

  onShareAppMessage() {
    const { inviteCode } = this.data.profile;
    const query = inviteCode ? `?inviteCode=${encodeURIComponent(inviteCode)}` : '';

    return {
      title: inviteCode ? `使用邀请码 ${inviteCode}，和我一起创作` : '邀请你使用亿秀(喀理)系统',
      path: `/pages/agent/index${query}`,
    };
  },

  onShareTimeline() {
    const { inviteCode } = this.data.profile;

    return {
      title: inviteCode ? `使用邀请码 ${inviteCode}，和我一起创作` : '邀请你使用亿秀(喀理)系统',
      query: inviteCode ? `inviteCode=${encodeURIComponent(inviteCode)}` : '',
    };
  },
});
