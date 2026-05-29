import { clearAuthStorage } from '~/api/request';
import { APP_VERSION } from '~/config';

const USER_AGREEMENT_URL = 'https://p.xyaip.fun/user-agreement.html';
const PRIVACY_POLICY_URL = 'https://p.xyaip.fun/privacy-policy.html';
const ENV_VERSION_TEXT = {
  develop: '开发版',
  trial: '体验版',
  release: '正式版',
};

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const getVersionInfo = () => {
  try {
    const accountInfo = wx.getAccountInfoSync ? wx.getAccountInfoSync() : {};
    const miniProgram = accountInfo.miniProgram || {};
    const envText = ENV_VERSION_TEXT[miniProgram.envVersion] || '';
    const runtimeVersion = getText(miniProgram.version);

    return {
      version: runtimeVersion || APP_VERSION,
      desc: envText ? `${envText} · 有新版本时会自动提示` : '有新版本时会自动提示',
    };
  } catch (err) {
    return {
      version: APP_VERSION,
      desc: '有新版本时会自动提示',
    };
  }
};

Page({
  data: {
    version: APP_VERSION,
    versionDesc: '有新版本时会自动提示',
  },

  onShow() {
    const versionInfo = getVersionInfo();

    this.setData({
      version: versionInfo.version,
      versionDesc: versionInfo.desc,
    });
  },

  openAgreementPage(title, url) {
    wx.navigateTo({
      url: `/pages/setting/agreement?title=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
    });
  },

  openUserAgreement() {
    this.openAgreementPage('用户服务协议', USER_AGREEMENT_URL);
  },

  openPrivacyPolicy() {
    this.openAgreementPage('隐私政策', PRIVACY_POLICY_URL);
  },

  checkUpdate() {
    const app = getApp();

    if (app && app.checkForUpdate) {
      app.checkForUpdate({
        manual: true,
      });
      return;
    }

    wx.showToast({
      title: '当前已是最新版本',
      icon: 'none',
    });
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后将清除当前账号登录状态，需要重新登录后才能继续管理形象、声音和视频任务。',
      confirmText: '退出',
      confirmColor: '#e44d5e',
      success: (res) => {
        if (!res.confirm) return;

        clearAuthStorage();

        const app = getApp();
        if (app && app.globalData) {
          app.globalData.userInfo = null;
        }

        wx.showToast({
          title: '已退出登录',
          icon: 'none',
        });

        setTimeout(() => {
          wx.switchTab({
            url: '/pages/my/index',
          });
        }, 300);
      },
    });
  },
});
