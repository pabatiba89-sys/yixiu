import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import {
  getApiList,
  getErrorMessage,
  getPagination,
  getText,
  mapOrderItem,
} from '~/utils/billing';

const ORDER_LIST_URL = '/api/pay/orders';
const PLAN_LIST_URL = '/api/plan/list';
const PAGE_SIZE = 20;

Page({
  data: {
    list: [],
    page: 0,
    total: 0,
    hasMore: true,
    isLoading: false,
    isLoadingMore: false,
    errorText: '',
    status: '',
    payType: '',
    planId: '',
    orderNo: '',
    orderNoInput: '',
    statusOptions: [
      { label: '全部', value: '' },
      { label: '待支付', value: '0' },
      { label: '已支付', value: '1' },
    ],
    payTypeOptions: [
      { label: '全部渠道', value: '' },
      { label: '微信支付', value: '1' },
      { label: '虚拟支付', value: '2' },
      { label: 'Evonet', value: '3' },
    ],
    planOptions: [{ label: '全部套餐', value: '' }],
  },

  onLoad() {
    if (!requireLogin()) return;

    this.loadPlanOptions();
    this.loadOrders({ reset: true });
  },

  onPullDownRefresh() {
    this.loadOrders({ reset: true })
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    this.loadOrders({ reset: false });
  },

  handleNavbarBack() {
    wx.navigateBack({
      fail: () => {
        wx.switchTab({ url: '/pages/my/index' });
      },
    });
  },

  onStatusChange(e) {
    const status = getText(e.currentTarget.dataset.value);

    if (status === this.data.status) return;

    this.setData({ status }, () => {
      this.loadOrders({ reset: true });
    });
  },

  onPayTypeChange(e) {
    const payType = getText(e.currentTarget.dataset.value);

    if (payType === this.data.payType) return;

    this.setData({ payType }, () => {
      this.loadOrders({ reset: true });
    });
  },

  onPlanChange(e) {
    const planId = getText(e.currentTarget.dataset.value);

    if (planId === this.data.planId) return;

    this.setData({ planId }, () => {
      this.loadOrders({ reset: true });
    });
  },

  onOrderNoInput(e) {
    this.setData({
      orderNoInput: getText(e.detail.value),
    });
  },

  submitSearch() {
    const orderNo = getText(this.data.orderNoInput);

    this.setData({ orderNo }, () => {
      this.loadOrders({ reset: true });
    });
  },

  clearSearch() {
    this.setData(
      {
        orderNo: '',
        orderNoInput: '',
      },
      () => {
        this.loadOrders({ reset: true });
      },
    );
  },

  openDetail(e) {
    const id = getText(e.currentTarget.dataset.id);

    if (!id) return;

    wx.navigateTo({
      url: `/pages/billing/orders/detail?id=${encodeURIComponent(id)}`,
    });
  },

  async loadPlanOptions() {
    try {
      const response = await request(PLAN_LIST_URL, 'GET');
      const plans = getApiList(response)
        .map((plan) => ({
          label: getText(plan.name) || `套餐 ${getText(plan.id)}`,
          value: getText(plan.id || plan.plan_id || plan.planId),
        }))
        .filter((plan) => plan.value);

      this.setData({
        planOptions: [{ label: '全部套餐', value: '' }].concat(plans),
      });
    } catch (err) {
      this.setData({
        planOptions: [{ label: '全部套餐', value: '' }],
      });
    }
  },

  async loadOrders({ reset = true } = {}) {
    if (this.data.isLoading || this.data.isLoadingMore) return;
    if (!reset && !this.data.hasMore) return;

    const page = reset ? 1 : this.data.page + 1;
    const loadingKey = reset ? 'isLoading' : 'isLoadingMore';
    const params = {
      page,
      page_size: PAGE_SIZE,
    };

    if (this.data.status !== '') params.status = this.data.status;
    if (this.data.payType !== '') params.pay_type = this.data.payType;
    if (this.data.planId) params.plan_id = this.data.planId;
    if (this.data.orderNo) params.order_no = this.data.orderNo;

    this.setData({
      [loadingKey]: true,
      errorText: reset ? '' : this.data.errorText,
    });

    try {
      const response = await request(ORDER_LIST_URL, 'GET', params);
      const currentList = reset ? [] : this.data.list;
      const items = getApiList(response).map(mapOrderItem);
      const pagination = getPagination(response, page, PAGE_SIZE);

      this.setData({
        list: currentList.concat(items),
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
        errorText: getErrorMessage(err, '订单记录获取失败'),
      });
    }
  },
});
