import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import { getErrorMessage, getPayload, getText, mapOrderItem } from '~/utils/billing';

const ORDER_DETAIL_URL = '/api/pay/orders';

Page({
  data: {
    orderId: '',
    order: null,
    isLoading: false,
    errorText: '',
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;

    const orderId = getText(options.id || options.orderId || options.order_id);

    this.setData({ orderId });
    this.loadOrder();
  },

  handleNavbarBack() {
    wx.navigateBack({
      fail: () => {
        wx.navigateTo({ url: '/pages/billing/orders/index' });
      },
    });
  },

  async loadOrder() {
    if (!this.data.orderId || this.data.isLoading) {
      if (!this.data.orderId) {
        this.setData({ errorText: '订单参数缺失' });
      }
      return;
    }

    this.setData({
      isLoading: true,
      errorText: '',
    });

    try {
      const response = await request(`${ORDER_DETAIL_URL}/${encodeURIComponent(this.data.orderId)}`, 'GET');
      const order = mapOrderItem(getPayload(response));

      this.setData({
        order,
        isLoading: false,
      });
    } catch (err) {
      this.setData({
        order: null,
        isLoading: false,
        errorText: getErrorMessage(err, '订单详情获取失败'),
      });
    }
  },

  copyOrderNo() {
    const { orderNo } = this.data.order || {};

    if (!orderNo) return;

    wx.setClipboardData({
      data: orderNo,
      success: () => {
        wx.showToast({
          title: '订单号已复制',
          icon: 'none',
        });
      },
    });
  },

  openPointsRecords() {
    const { orderId, order } = this.data;

    if (!orderId) return;

    wx.navigateTo({
      url:
        `/pages/billing/points/index?orderId=${encodeURIComponent(orderId)}` +
        `&orderNo=${encodeURIComponent((order && order.orderNo) || '')}`,
    });
  },
});
