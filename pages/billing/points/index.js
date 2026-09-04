import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import {
  getApiList,
  getErrorMessage,
  getPagination,
  getText,
  mapPointsRecord,
  mapPointsSummary,
} from '~/utils/billing';

const POINTS_LIST_URL = '/api/plan/points-records';
const PAGE_SIZE = 20;

Page({
  data: {
    list: [],
    summary: {
      remaining: '0',
      granted: '0',
      consumed: '0',
      refunded: '0',
    },
    page: 0,
    total: 0,
    hasMore: true,
    isLoading: false,
    isLoadingMore: false,
    errorText: '',
    recordType: '',
    resourceType: '',
    source: '',
    orderId: '',
    orderNo: '',
    typeOptions: [
      { label: '全部', value: '' },
      { label: '收入', value: '1' },
      { label: '消耗', value: '2' },
      { label: '退回', value: '3' },
    ],
    resourceOptions: [
      { label: '全部用途', value: '' },
      { label: '数字人', value: 'ai_human' },
      { label: '图片数字人', value: 'image_ai_human' },
      { label: '声音', value: 'voice' },
      { label: '视频', value: 'video' },
      { label: '视频制作', value: 'video_production' },
      { label: '音乐', value: 'music' },
      { label: '文案', value: 'chat' },
      { label: '图片', value: 'image' },
      { label: '封面', value: 'cover' },
    ],
    sourceOptions: [
      { label: '全部来源', value: '' },
      { label: '积分购买', value: 'plan_purchase' },
      { label: '创作消耗', value: 'resource_consume' },
      { label: '任务退回', value: 'resource_refund' },
      { label: '系统发放', value: 'grant' },
      { label: '视频结算', value: 'video_actual_settlement' },
    ],
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;

    this.setData({
      orderId: getText(options.orderId || options.order_id),
      orderNo: getText(options.orderNo || options.order_no),
    });
    this.loadRecords({ reset: true });
  },

  onPullDownRefresh() {
    this.loadRecords({ reset: true })
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    this.loadRecords({ reset: false });
  },

  handleNavbarBack() {
    wx.navigateBack({
      fail: () => {
        wx.switchTab({ url: '/pages/my/index' });
      },
    });
  },

  onTypeChange(e) {
    const recordType = getText(e.currentTarget.dataset.value);

    if (recordType === this.data.recordType) return;

    this.setData({ recordType }, () => {
      this.loadRecords({ reset: true });
    });
  },

  onResourceChange(e) {
    const resourceType = getText(e.currentTarget.dataset.value);

    if (resourceType === this.data.resourceType) return;

    this.setData({ resourceType }, () => {
      this.loadRecords({ reset: true });
    });
  },

  onSourceChange(e) {
    const source = getText(e.currentTarget.dataset.value);

    if (source === this.data.source) return;

    this.setData({ source }, () => {
      this.loadRecords({ reset: true });
    });
  },

  clearOrderFilter() {
    this.setData(
      {
        orderId: '',
        orderNo: '',
      },
      () => {
        this.loadRecords({ reset: true });
      },
    );
  },

  openDetail(e) {
    const id = getText(e.currentTarget.dataset.id);

    if (!id) return;

    wx.navigateTo({
      url: `/pages/billing/points/detail?id=${encodeURIComponent(id)}`,
    });
  },

  async loadRecords({ reset = true } = {}) {
    if (this.data.isLoading || this.data.isLoadingMore) return;
    if (!reset && !this.data.hasMore) return;

    const page = reset ? 1 : this.data.page + 1;
    const loadingKey = reset ? 'isLoading' : 'isLoadingMore';
    const params = {
      page,
      page_size: PAGE_SIZE,
    };

    if (this.data.recordType) params.record_type = this.data.recordType;
    if (this.data.resourceType) params.resource_type = this.data.resourceType;
    if (this.data.source) params.source = this.data.source;
    if (this.data.orderId) params.order_id = this.data.orderId;

    this.setData({
      [loadingKey]: true,
      errorText: reset ? '' : this.data.errorText,
    });

    try {
      const response = await request(POINTS_LIST_URL, 'GET', params);
      const currentList = reset ? [] : this.data.list;
      const items = getApiList(response).map(mapPointsRecord);
      const pagination = getPagination(response, page, PAGE_SIZE);

      this.setData({
        list: currentList.concat(items),
        summary: mapPointsSummary(response),
        page: pagination.page,
        total: pagination.total,
        hasMore: pagination.hasMore,
        [loadingKey]: false,
        errorText: '',
      });
    } catch (err) {
      this.setData({
        list: reset ? [] : this.data.list,
        hasMore: reset ? false : this.data.hasMore,
        [loadingKey]: false,
        errorText: getErrorMessage(err, '积分流水获取失败'),
      });
    }
  },
});
