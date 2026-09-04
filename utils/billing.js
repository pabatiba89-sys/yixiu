const SOURCE_NAMES = {
  plan_purchase: '积分购买',
  resource_consume: '创作消耗',
  resource_refund: '任务退回',
  video_actual_settlement: '视频结算',
  grant: '系统发放',
  migration: '历史迁移',
  manual: '人工调整',
  register: '注册赠送',
};

export const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

export const getPayload = (response = {}) => {
  let payload = response.data || response;
  let depth = 0;

  while (payload && !Array.isArray(payload) && payload.data && typeof payload.data === 'object' && depth < 5) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

export const getApiList = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.rows)) return payload.rows;

  return [];
};

export const getErrorMessage = (error = {}, fallback = '请求失败') => {
  const responseData = error.data || error.response || error || {};
  const nestedData = responseData.data && typeof responseData.data === 'object' ? responseData.data : {};

  return (
    getText(
      error.message ||
        error.msg ||
        responseData.message ||
        responseData.msg ||
        responseData.error ||
        responseData.detail ||
        nestedData.message ||
        nestedData.msg ||
        nestedData.error ||
        nestedData.detail ||
        error.errMsg,
    ) || fallback
  );
};

export const formatNumber = (value) => {
  const number = Number(value);

  if (!Number.isFinite(number)) return '0';

  const [integer, decimal] = `${Math.abs(number)}`.split('.');
  const formattedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const result = decimal ? `${formattedInteger}.${decimal}` : formattedInteger;

  return number < 0 ? `-${result}` : result;
};

const formatMoneyNumber = (value) => {
  const number = Number(value);

  if (!Number.isFinite(number)) return '0';

  return number.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
};

export const formatMoney = (value, currency = 'CNY') => {
  const code = getText(currency).toUpperCase() || 'CNY';
  const amount = formatMoneyNumber(value);

  return code === 'CNY' ? `¥${amount}` : `${code} ${amount}`;
};

const getOrderStatusTone = (status) => {
  if (Number(status) === 1) return 'success';

  return 'pending';
};

export const mapOrderItem = (item = {}) => {
  const order = item || {};
  const plan = order.plan && typeof order.plan === 'object' ? order.plan : {};
  const totalAmount = Number(order.total_amount !== undefined ? order.total_amount : order.totalAmount) || 0;
  const originalPrice = Number(plan.original_price !== undefined ? plan.original_price : plan.originalPrice) || 0;
  const refundAmount = Number(order.refund_amount !== undefined ? order.refund_amount : order.refundAmount) || 0;
  const creditsCount = Number(plan.credits_count !== undefined ? plan.credits_count : plan.creditsCount) || 0;
  const status = Number(order.status) || 0;
  const refundStatus = Number(order.refund_status !== undefined ? order.refund_status : order.refundStatus) || 0;

  return {
    id: getText(order.id),
    orderNo: getText(order.order_no || order.orderNo),
    title: getText(plan.name || order.body) || '积分订单',
    body: getText(order.body),
    detail: getText(order.detail),
    creditsCount,
    creditsText: `${formatNumber(creditsCount)} 积分`,
    totalAmount,
    amountText: formatMoney(totalAmount, order.currency),
    originalPriceText: originalPrice > totalAmount ? formatMoney(originalPrice, order.currency) : '',
    status,
    statusName: getText(order.status_name || order.statusName) || (status === 1 ? '已支付' : '待支付'),
    statusTone: getOrderStatusTone(status),
    payType: Number(order.pay_type !== undefined ? order.pay_type : order.payType) || 0,
    payTypeName: getText(order.pay_type_name || order.payTypeName) || '其他支付',
    refundStatus,
    refundStatusName:
      getText(order.refund_status_name || order.refundStatusName) || (refundStatus === 1 ? '已退款' : '未退款'),
    refundAmount,
    refundAmountText: refundAmount > 0 ? formatMoney(refundAmount, order.currency) : '',
    tradeNo: getText(order.trade_no || order.tradeNo),
    wxOrderId: getText(order.wx_order_id || order.wxOrderId),
    teamPhone: getText(order.team_phone || order.teamPhone),
    provider: getText(order.provider),
    currency: getText(order.currency).toUpperCase() || 'CNY',
    virtualProductId: getText(order.virtual_product_id || order.virtualProductId),
    evonetStatus: getText(order.evonet_status || order.evonetStatus),
    evonetResultMessage: getText(order.evonet_result_message || order.evonetResultMessage),
    createdAt: getText(order.created_at || order.createdAt),
    updatedAt: getText(order.updated_at || order.updatedAt),
    payTime: getText(order.pay_time || order.payTime),
    refundTime: getText(order.refund_time || order.refundTime),
    raw: order,
  };
};

const getRecordTone = (record = {}) => {
  const type = Number(record.type) || 0;
  const amount = Number(record.amount) || 0;

  if (type === 3) return 'refund';
  if (amount < 0) return 'expense';

  return 'income';
};

export const mapPointsRecord = (item = {}) => {
  const record = item || {};
  const amount = Number(record.amount) || 0;
  const balance = Number(record.balance) || 0;
  const tone = getRecordTone(record);
  const resourceName = getText(record.resource_name || record.resourceName);
  const typeName = getText(record.type_name || record.typeName) || '积分变动';

  return {
    id: getText(record.id),
    type: Number(record.type) || 0,
    typeName,
    direction: getText(record.direction) || (amount < 0 ? 'expense' : 'income'),
    tone,
    amount,
    amountText: `${amount > 0 ? '+' : ''}${formatNumber(amount)}`,
    balance,
    balanceText: formatNumber(balance),
    resourceType: getText(record.resource_type || record.resourceType),
    resourceName: resourceName || typeName,
    source: getText(record.source),
    sourceName: SOURCE_NAMES[getText(record.source)] || getText(record.source) || '系统',
    relatedType: getText(record.related_type || record.relatedType),
    relatedId: getText(record.related_id || record.relatedId),
    orderId: getText(record.order_id || record.orderId),
    orderNo: getText(record.order_no || record.orderNo),
    remark: getText(record.remark) || `${resourceName || typeName}${Math.abs(amount)}积分`,
    createdAt: getText(record.created_at || record.createdAt),
    raw: record,
  };
};

export const mapPointsSummary = (response = {}) => {
  const payload = getPayload(response);
  const summary = payload.summary && typeof payload.summary === 'object' ? payload.summary : {};

  return {
    remaining: formatNumber(summary.credits_remaining || summary.creditsRemaining),
    granted: formatNumber(summary.total_granted || summary.totalGranted),
    consumed: formatNumber(summary.total_consumed || summary.totalConsumed),
    refunded: formatNumber(summary.total_refunded || summary.totalRefunded),
  };
};

export const getPagination = (response = {}, fallbackPage = 1, fallbackPageSize = 20) => {
  const payload = getPayload(response);
  const page = Number(payload.page) || fallbackPage;
  const pageSize = Number(payload.page_size || payload.pageSize) || fallbackPageSize;
  const total = Number(payload.total) || 0;

  return {
    page,
    pageSize,
    total,
    hasMore: page * pageSize < total,
  };
};
