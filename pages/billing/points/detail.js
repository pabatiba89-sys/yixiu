import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import { getErrorMessage, getPayload, getText, mapPointsRecord } from '~/utils/billing';

const POINTS_DETAIL_URL = '/api/plan/points-records';

Page({
  data: {
    recordId: '',
    record: null,
    isLoading: true,
    errorText: '',
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;

    const recordId = getText(options.id);

    this.setData({ recordId });

    if (!recordId) {
      this.setData({
        isLoading: false,
        errorText: '缺少流水编号',
      });
      return;
    }

    this.loadRecord();
  },

  handleNavbarBack() {
    wx.navigateBack({
      fail: () => {
        wx.redirectTo({ url: '/pages/billing/points/index' });
      },
    });
  },

  openOrderDetail() {
    const { record } = this.data;

    if (!record || !record.orderId) return;

    wx.navigateTo({
      url: `/pages/billing/orders/detail?id=${encodeURIComponent(record.orderId)}`,
    });
  },

  async loadRecord() {
    if (!this.data.recordId || this.data.isLoading === false && this.data.record) return;

    this.setData({
      isLoading: true,
      errorText: '',
    });

    try {
      const response = await request(`${POINTS_DETAIL_URL}/${encodeURIComponent(this.data.recordId)}`);
      const payload = getPayload(response);

      this.setData({
        record: mapPointsRecord(payload),
        isLoading: false,
      });
    } catch (err) {
      this.setData({
        record: null,
        isLoading: false,
        errorText: getErrorMessage(err, '积分流水详情获取失败'),
      });
    }
  },
});
