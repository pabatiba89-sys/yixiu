// app.js
import config from './config';
import Mock from './mock/index';
import createBus from './utils/eventBus';
import { connectSocket, fetchUnreadNum } from './mock/chat';
import { navigateBackOrHome } from './utils/auth';
import request from './api/request';
import {
  buildGlobalAppMessageShare,
  buildGlobalTimelineShare,
  cacheUserInviteInfo,
  captureInviteCode,
} from './utils/invite';

if (config.isMock) {
  Mock();
}

const injectPageNavbarBackHandler = () => {
  if (typeof Page !== 'function' || Page.__navbarBackInjected) return;

  const originalPage = Page;
  const patchedPage = (options = {}) =>
    originalPage({
      handleNavbarBack() {
        navigateBackOrHome();
      },
      ...options,
    });

  patchedPage.__navbarBackInjected = true;
  Page = patchedPage;
};

const injectPageInviteShareHandler = () => {
  if (typeof Page !== 'function' || Page.__inviteShareInjected) return;

  const originalPage = Page;
  const patchedPage = (options = {}) => {
    const originalOnLoad = options.onLoad;
    const originalOnShareAppMessage = options.onShareAppMessage;
    const originalOnShareTimeline = options.onShareTimeline;

    return originalPage({
      ...options,
      onLoad(...args) {
        captureInviteCode(args[0] || {});

        if (typeof originalOnLoad === 'function') return originalOnLoad.apply(this, args);
        return undefined;
      },
      onShareAppMessage(...args) {
        const share =
          typeof originalOnShareAppMessage === 'function' ? originalOnShareAppMessage.apply(this, args) : {};

        return buildGlobalAppMessageShare(this, share);
      },
      onShareTimeline(...args) {
        const share = typeof originalOnShareTimeline === 'function' ? originalOnShareTimeline.apply(this, args) : {};

        return buildGlobalTimelineShare(this, share);
      },
    });
  };

  patchedPage.__inviteShareInjected = true;
  Page = patchedPage;
};

injectPageNavbarBackHandler();
injectPageInviteShareHandler();

App({
  onLaunch(options = {}) {
    captureInviteCode(options);
    this.initUpdateManager();
    this.getUnreadNum();
    this.connect();
    this.refreshInviteProfile();
  },
  onShow(options = {}) {
    captureInviteCode(options);
    this.refreshInviteProfile();
  },
  globalData: {
    userInfo: null,
    unreadNum: 0, // 未读消息数量
    socket: null, // SocketTask 对象
    updateInfo: {
      checked: false,
      hasUpdate: false,
      ready: false,
      failed: false,
    },
  },
  updateManager: null,
  updateManagerBound: false,
  updatePromptShown: false,
  manualUpdateTimer: null,
  inviteProfilePromise: null,
  inviteProfileUpdatedAt: 0,

  refreshInviteProfile() {
    const token = wx.getStorageSync('access_token');
    const now = Date.now();

    if (!token) return Promise.resolve(null);
    if (this.inviteProfilePromise) return this.inviteProfilePromise;
    if (now - this.inviteProfileUpdatedAt < 5 * 60 * 1000) return Promise.resolve(null);

    this.inviteProfilePromise = request(
      '/api/agent/profile',
      'GET',
      {},
      {
        redirectOnUnauthorized: false,
      },
    )
      .then((response = {}) => {
        const responseData = response.data || response;
        const profile = responseData.data || responseData;

        cacheUserInviteInfo(profile);
        this.inviteProfileUpdatedAt = Date.now();
        return profile;
      })
      .catch(() => null)
      .finally(() => {
        this.inviteProfilePromise = null;
      });

    return this.inviteProfilePromise;
  },

  initUpdateManager() {
    if (!wx.getUpdateManager) return null;
    if (this.updateManagerBound) return this.updateManager;

    const updateManager = wx.getUpdateManager();

    this.updateManager = updateManager;
    this.updateManagerBound = true;

    updateManager.onCheckForUpdate((res = {}) => {
      const hasUpdate = Boolean(res.hasUpdate);

      this.globalData.updateInfo = {
        ...this.globalData.updateInfo,
        checked: true,
        hasUpdate,
        failed: false,
      };
      this.finishManualUpdateCheck(hasUpdate ? '发现新版本，正在下载更新' : '当前已是最新版本');
    });

    updateManager.onUpdateReady(() => {
      this.globalData.updateInfo = {
        ...this.globalData.updateInfo,
        checked: true,
        hasUpdate: true,
        ready: true,
        failed: false,
      };
      this.clearManualUpdateTimer();
      wx.hideLoading();
      this.showUpdateReadyModal();
    });

    updateManager.onUpdateFailed(() => {
      this.globalData.updateInfo = {
        ...this.globalData.updateInfo,
        checked: true,
        hasUpdate: true,
        ready: false,
        failed: true,
      };
      this.finishManualUpdateCheck('新版本下载失败，请稍后重试');
      wx.showModal({
        title: '更新提示',
        content: '新版本下载失败，请检查网络后重新打开小程序。',
        showCancel: false,
      });
    });

    return updateManager;
  },

  checkForUpdate({ manual = false } = {}) {
    const updateManager = this.initUpdateManager();

    if (!updateManager) {
      if (manual) {
        wx.showModal({
          title: '更新提示',
          content: '当前客户端版本暂不支持自动检查更新，请升级后重试。',
          showCancel: false,
        });
      }
      return;
    }

    if (!manual) return;

    if (this.globalData.updateInfo.ready) {
      this.showUpdateReadyModal(true);
      return;
    }

    wx.showLoading({
      title: '检查中',
      mask: true,
    });
    this.clearManualUpdateTimer();
    this.manualUpdateTimer = setTimeout(() => {
      this.manualUpdateTimer = null;
      wx.hideLoading();
      wx.showToast({
        title:
          this.globalData.updateInfo.checked && !this.globalData.updateInfo.hasUpdate
            ? '当前已是最新版本'
            : '已检查，若有新版本会自动提示',
        icon: 'none',
      });
    }, 900);
  },

  clearManualUpdateTimer() {
    if (!this.manualUpdateTimer) return;
    clearTimeout(this.manualUpdateTimer);
    this.manualUpdateTimer = null;
  },

  finishManualUpdateCheck(title) {
    if (!this.manualUpdateTimer) return;

    this.clearManualUpdateTimer();
    wx.hideLoading();
    wx.showToast({
      title,
      icon: 'none',
    });
  },

  showUpdateReadyModal(force = false) {
    if (this.updatePromptShown && !force) return;

    this.updatePromptShown = true;
    wx.showModal({
      title: '更新提示',
      content: '新版本已经准备好，是否立即重启应用？',
      confirmText: '立即重启',
      cancelText: '稍后',
      success: (res) => {
        if (res.confirm && this.updateManager) {
          this.updateManager.applyUpdate();
        }
      },
    });
  },

  /** 全局事件总线 */
  eventBus: createBus(),

  /** 初始化WebSocket */
  connect() {
    const socket = connectSocket();
    socket.onMessage((data) => {
      data = JSON.parse(data);
      if (data.type === 'message' && !data.data.message.read) this.setUnreadNum(this.globalData.unreadNum + 1);
    });
    this.globalData.socket = socket;
  },

  /** 获取未读消息数量 */
  getUnreadNum() {
    fetchUnreadNum().then(({ data }) => {
      this.globalData.unreadNum = data;
      this.eventBus.emit('unread-num-change', data);
    });
  },

  /** 设置未读消息数量 */
  setUnreadNum(unreadNum) {
    this.globalData.unreadNum = unreadNum;
    this.eventBus.emit('unread-num-change', unreadNum);
  },
});
