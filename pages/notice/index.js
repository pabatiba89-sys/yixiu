import { isLoggedIn, openLoginPage } from '~/utils/auth';
import {
  getNoticeCategories,
  getNoticeList,
  getNotificationList,
  getNotificationUnreadCount,
  markAllNotificationsRead,
  setSelectedNotice,
} from '~/utils/noticeCenter';

const getVisibleNoticeList = (category) => {
  const notices = getNoticeList(category);

  if (isLoggedIn()) return notices;

  return notices.filter((item) => item.source !== 'notification');
};

Page({
  data: {
    activeCategory: 'all',
    categories: [],
    notices: [],
    unreadCount: 0,
    loading: false,
  },

  onLoad(options = {}) {
    const category = options.category || 'all';

    this.setData({
      categories: getNoticeCategories(),
      activeCategory: category,
    });
    this.loadNoticeList(category);
  },

  onShow() {
    if (!this.data.categories.length) return;

    this.loadNoticeList(this.data.activeCategory);
  },

  handleNavbarBack() {
    wx.navigateBack({
      fail: () => {
        wx.switchTab({ url: '/pages/home/index' });
      },
    });
  },

  switchCategory(e) {
    const { category } = e.currentTarget.dataset;

    this.setData({
      activeCategory: category,
    });
    this.loadNoticeList(category);
  },

  async loadNoticeList(category = this.data.activeCategory) {
    const shouldLoadNotifications = category === 'all' || category === 'creation';

    if (category === 'creation' && !isLoggedIn()) {
      this.setData({
        notices: [],
        unreadCount: 0,
        loading: false,
      });
      openLoginPage({
        redirectUrl: '/pages/notice/index?category=creation',
      });
      return;
    }

    this.setData({
      loading: true,
      notices: getVisibleNoticeList(category),
    });

    if (!shouldLoadNotifications || !isLoggedIn()) {
      this.setData({
        loading: false,
      });
      return;
    }

    try {
      const [notificationResult, unreadCount] = await Promise.all([
        getNotificationList({ status: 'all', limit: 20, offset: 0 }),
        getNotificationUnreadCount(),
      ]);
      const notices = category === 'creation' ? notificationResult.items : getVisibleNoticeList(category);

      this.setData({
        notices,
        unreadCount,
        loading: false,
      });
    } catch (err) {
      this.setData({
        notices: getVisibleNoticeList(category),
        loading: false,
      });
      wx.showToast({
        title: '个人消息加载失败',
        icon: 'none',
      });
    }
  },

  async markAllRead() {
    if (!isLoggedIn()) {
      openLoginPage({
        redirectUrl: '/pages/notice/index?category=creation',
      });
      return;
    }

    try {
      await markAllNotificationsRead();
      wx.showToast({
        title: '已全部标为已读',
        icon: 'none',
      });
      this.loadNoticeList(this.data.activeCategory);
    } catch (err) {
      wx.showToast({
        title: '操作失败，请稍后再试',
        icon: 'none',
      });
    }
  },

  openNotice(e) {
    const { id } = e.currentTarget.dataset;
    const notice = this.data.notices.find((item) => item.id === `${id}`);

    if (!id) return;

    setSelectedNotice(notice);
    wx.navigateTo({
      url: `/pages/notice/detail?id=${id}`,
    });
  },
});
