import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';

const IMAGE_GENERATION_LIST_URL = '/api/image-generation/images';
const IMAGE_GENERATION_DETAIL_URL = '/api/image-generation/images';
const IMAGE_DIGITAL_HUMAN_SELECTION_KEY = 'image_digital_human_selection';

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const formatApiUrl = (url) => {
  const fileUrl = getText(url);

  if (fileUrl.indexOf('/') === 0) return buildApiUrl(fileUrl);
  return fileUrl;
};

const getPayload = (response = {}) => {
  let payload = response.data || response;
  let depth = 0;

  while (payload && !Array.isArray(payload) && payload.data && typeof payload.data === 'object' && depth < 5) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

const getApiList = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.images)) return payload.images;
  if (Array.isArray(payload.generatedImages)) return payload.generatedImages;
  if (Array.isArray(payload.generated_images)) return payload.generated_images;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.rows)) return payload.rows;

  return [];
};

const getErrorMessage = (err = {}, fallback = '操作失败') => {
  const payload = err.data || err.response || err;
  const data = payload && payload.data ? payload.data : payload;

  return getText(data.message || data.msg || data.error || data.detail || err.message) || fallback;
};

const formatCreatedAt = (value) => {
  if (!value) return '';
  const numericValue = Number(value);
  const timestamp =
    Number.isFinite(numericValue) && numericValue > 0 && numericValue < 1000000000000
      ? numericValue * 1000
      : numericValue;
  const date = new Date(Number.isFinite(timestamp) && timestamp > 0 ? timestamp : value);

  if (Number.isNaN(date.getTime())) return getText(value);

  const pad = (item) => `${item}`.padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
};

const normalizeStatus = (value = '', imageUrl = '') => {
  const status = getText(value).toLowerCase();

  if (imageUrl || ['success', 'succeed', 'succeeded', 'completed', 'complete', '已完成', '完成'].indexOf(status) > -1) {
    return {
      status: 'succeeded',
      statusText: '已完成',
    };
  }
  if (['failed', 'fail', 'error', '失败', '生成失败'].indexOf(status) > -1) {
    return {
      status: 'failed',
      statusText: '生成失败',
    };
  }

  return {
    status: 'processing',
    statusText: '生成中',
  };
};

const mapRecord = (record = {}, index = 0) => {
  const nestedRecord = record.generatedImage || record.generated_image || record.image || {};
  const image = {
    ...record,
    ...(nestedRecord && typeof nestedRecord === 'object' ? nestedRecord : {}),
  };
  const generatedImageId = getText(
    image.generatedImageId ||
      image.generated_image_id ||
      image.imageGenerationId ||
      image.image_generation_id ||
      image.id,
  );
  const imageUrl = formatApiUrl(
    image.imageUrl ||
      image.image_url ||
      image.generatedImageUrl ||
      image.generated_image_url ||
      image.outputUrl ||
      image.output_url ||
      image.resultUrl ||
      image.result_url ||
      image.finalImageUrl ||
      image.final_image_url ||
      image.url,
  );
  const statusInfo = normalizeStatus(
    image.status || image.taskStatus || image.task_status || image.state,
    imageUrl,
  );
  const sceneName =
    getText(image.sceneName || image.scene_name || image.sceneLabel || image.scene_label || image.scene) ||
    'AI 生成图片';

  return {
    ...image,
    id: generatedImageId || `generated-image-${index}`,
    generatedImageId,
    imageUrl,
    sceneName,
    prompt: getText(image.prompt || image.instruction || image.description),
    createdAtText: formatCreatedAt(
      image.createdAt || image.created_at || image.createTime || image.create_time || image.updatedAt,
    ),
    ...statusInfo,
  };
};

Page({
  data: {
    records: [],
    isLoading: false,
    errorText: '',
  },

  onLoad() {
    if (!requireLogin()) return;
    this.loadRecords();
  },

  onShow() {
    if (!wx.getStorageSync('access_token')) return;
    this.loadRecords();
  },

  onPullDownRefresh() {
    this.loadRecords()
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  async loadRecords() {
    if (this.data.isLoading) return;

    this.setData({
      isLoading: true,
      errorText: '',
    });

    try {
      const response = await request(IMAGE_GENERATION_LIST_URL, 'GET');
      const records = getApiList(response).map(mapRecord);

      this.setData({
        records,
        isLoading: false,
      });
    } catch (err) {
      this.setData({
        records: [],
        isLoading: false,
        errorText: getErrorMessage(err, '生成图片列表获取失败'),
      });
    }
  },

  goToCreate() {
    wx.navigateTo({
      url: '/pages/imageGenerationCreate/index',
    });
  },

  previewRecord(e) {
    const record = this.data.records[Number(e.currentTarget.dataset.index)];

    if (!record || !record.imageUrl) {
      this.showToast(record && record.status === 'failed' ? '图片生成失败' : '图片仍在生成中');
      return;
    }

    wx.previewImage({
      current: record.imageUrl,
      urls: this.data.records.filter((item) => item.imageUrl).map((item) => item.imageUrl),
    });
  },

  async useForDigitalHuman(e) {
    const record = this.data.records[Number(e.currentTarget.dataset.index)];

    if (!record || !record.generatedImageId) {
      this.showToast('生成图片缺少 ID');
      return;
    }

    let selectedRecord = record;

    try {
      const response = await request(
        `${IMAGE_GENERATION_DETAIL_URL}/${encodeURIComponent(record.generatedImageId)}`,
        'GET',
      );
      selectedRecord = mapRecord({
        ...record,
        ...getPayload(response),
      });
    } catch (err) {
      if (!record.imageUrl) {
        this.showToast(getErrorMessage(err, '生成图片详情获取失败'));
        return;
      }
    }

    if (!selectedRecord.imageUrl || selectedRecord.status !== 'succeeded') {
      this.showToast(selectedRecord.status === 'failed' ? '图片生成失败' : '图片仍在生成中');
      return;
    }

    wx.setStorageSync(IMAGE_DIGITAL_HUMAN_SELECTION_KEY, selectedRecord);
    wx.navigateTo({
      url: '/pages/imageDigitalHuman/index',
    });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
