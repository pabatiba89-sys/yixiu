// app.js
import config from './config';
import Mock from './mock/index';
import createBus from './utils/eventBus';
import { connectSocket, fetchUnreadNum } from './mock/chat';
import { navigateBackOrHome } from './utils/auth';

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

injectPageNavbarBackHandler();

App({
  onLaunch() {
    this.initUpdateManager();
    this.getUnreadNum();
    this.connect();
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
        title: this.globalData.updateInfo.checked && !this.globalData.updateInfo.hasUpdate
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
