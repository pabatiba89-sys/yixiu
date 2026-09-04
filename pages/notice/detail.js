import { getNoticeById, markNotificationRead, setSelectedNotice } from '~/utils/noticeCenter';

const TARGET_PATH_MAP = {
  '/aihuman': '/pages/aihumanList/index',
  '/aihumanList': '/pages/aihumanList/index',
  '/music': '/pages/musicGenerated/index',
  '/musicGenerated': '/pages/musicGenerated/index',
  '/image': '/pages/imageGeneration/index',
  '/imageGeneration': '/pages/imageGeneration/index',
};

const TAB_PAGES = ['/pages/home/index', '/pages/hotTracking/index', '/pages/message/index', '/pages/my/index'];

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const normalizeTargetPath = (path = '') => {
  const targetPath = getText(path);
  const queryIndex = targetPath.indexOf('?');
  const basePath = queryIndex > -1 ? targetPath.slice(0, queryIndex) : targetPath;
  const query = queryIndex > -1 ? targetPath.slice(queryIndex) : '';
  const mappedPath = TARGET_PATH_MAP[basePath] || basePath;

  if (!mappedPath) return '';
  if (mappedPath.indexOf('/pages/') === 0) return `${mappedPath}${query}`;

  return '';
};

Page({
  data: {
    notice: null,
  },

  onLoad(options = {}) {
    const notice = getNoticeById(options.id);

    this.setData({ notice });
    this.markCurrentNotificationRead();
  },

  handleNavbarBack() {
    wx.navigateBack({
      fail: () => {
        wx.navigateTo({ url: '/pages/notice/index' });
      },
    });
  },

  copyArticleUrl() {
    const url = (this.data.notice || {}).articleUrl;

    if (!url) return;

    wx.setClipboardData({
      data: url,
      success: () => {
        wx.showToast({
          title: '链接已复制',
          icon: 'none',
        });
      },
    });
  },

  async markCurrentNotificationRead() {
    const { notice } = this.data;

    if (!notice || notice.source !== 'notification' || notice.isRead) return;

    try {
      await markNotificationRead(notice);
      const nextNotice = {
        ...notice,
        isRead: true,
      };

      setSelectedNotice(nextNotice);
      this.setData({
        notice: nextNotice,
      });
    } catch (err) {
      // 已读状态失败不阻断详情查看。
    }
  },

  openTarget() {
    const targetUrl = normalizeTargetPath((this.data.notice || {}).targetPath);

    if (!targetUrl) {
      wx.showToast({
        title: '暂无可跳转结果',
        icon: 'none',
      });
      return;
    }

    if (TAB_PAGES.indexOf(targetUrl.split('?')[0]) > -1) {
      wx.switchTab({
        url: targetUrl.split('?')[0],
      });
      return;
    }

    wx.navigateTo({
      url: targetUrl,
    });
  },
});
