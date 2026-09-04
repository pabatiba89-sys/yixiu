import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';
import { preloadSubscribeMessageTemplates, requestSubscribeMessageOnce } from '~/utils/subscribeMessage';

const CREATE_URL = '/api/video/realman-broadcast/create';
const FILE_UPLOAD_URL = '/api/file/upload';
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const SOURCE_STORAGE_KEY = 'smart_video_packaging_source';
const SELECT_RESULT_KEY = 'mix_video_selected_option';
const MATERIAL_SELECTION_DRAFT_KEY = 'mix_video_material_selection_draft';
const CREATE_REQUEST_TIMEOUT = 180000;
const SOURCE_MAX_AGE = 30 * 60 * 1000;

const getText = (value) => {
  if (value === null || value === undefined) return '';
  return `${value}`.trim();
};

const getRawText = (value) => {
  if (value === null || value === undefined) return '';
  return `${value}`;
};

const getFirstDialogueSentence = (value) => {
  const lines = getRawText(value)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^(?:标题|话题|标签)\s*[:：]/.test(line));
  const firstLine = (lines[0] || '')
    .replace(/^(?:分镜|镜头|场景|片段)\s*(?:第)?[0-9０-９一二三四五六七八九十百]*\s*[）).、:：-]?\s*/, '')
    .replace(/^(?:对白|台词|文案|正文|内容)\s*[:：]?\s*/, '')
    .replace(/^[^：:\n]{1,12}\s*[:：]\s*/, '')
    .trim();
  const sentence = (firstLine.match(/^.+?[。！？!?]/) || [firstLine])[0];

  return getText(sentence).slice(0, 80);
};

const pickText = (...values) => values.map(getText).find(Boolean) || '';

const getPayload = (response = {}) => {
  let payload = response.data || response;
  let depth = 0;

  while (payload && payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data) && depth < 5) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

const getErrorMessage = (err = {}, fallback = '操作失败') => {
  const data = err && err.data ? err.data : {};
  const payload = data && data.data && typeof data.data === 'object' ? data.data : data;
  const { detail } = payload;

  if (Array.isArray(detail) && detail.length) {
    const [firstDetail] = detail;

    return getText(firstDetail.msg || firstDetail.message) || fallback;
  }

  return (
    getText(payload.message || payload.msg || payload.error || (typeof detail === 'string' ? detail : '')) ||
    getText(err.message || err.errMsg) ||
    fallback
  );
};

const getUploadedFileUrl = (response = {}) => {
  const payload = getPayload(response);
  const sources = [payload, payload.file, payload.result, response, response.data];

  for (let index = 0; index < sources.length; index += 1) {
    const source = sources[index] || {};
    const url = pickText(source.url, source.fileUrl, source.file_url, source.filepath, source.path);

    if (url) return url;
  }

  return '';
};

const getMaterialUrl = (item = {}) =>
  pickText(item.fileUrl, item.file_url, item.mediaUrl, item.media_url, item.url, item.path, item.filepath);

const getMaterialType = (item = {}) => {
  const explicitType = getText(item.materialType || item.material_type || item.mediaType || item.media_type || item.type).toLowerCase();
  const url = getMaterialUrl(item).split('?')[0].toLowerCase();

  if (explicitType.indexOf('image') > -1 || explicitType === '图片') return 'image';
  if (explicitType.indexOf('video') > -1 || explicitType === '视频') return 'video';
  if (/\.(png|jpe?g|webp|gif|bmp)$/.test(url)) return 'image';
  return 'video';
};

const normalizeMaterials = (items = []) =>
  (Array.isArray(items) ? items : [])
    .map((item, index) => {
      const url = getMaterialUrl(item);

      if (!url) return null;

      return {
        ...item,
        id: pickText(item.id, item.materialId, item.material_id, item.originalId, url) || `material-${index}`,
        title: pickText(item.title, item.name, item.fileName, item.file_name) || `素材 ${index + 1}`,
        url,
        fileUrl: url,
        type: getMaterialType(item),
        previewUrl: pickText(item.previewUrl, item.preview_url, item.coverUrl, item.cover_url, url),
      };
    })
    .filter(Boolean);

const buildSubmitMaterials = (items = []) => {
  const seen = {};

  return normalizeMaterials(items)
    .map((item) => ({
      type: item.type,
      fileUrl: item.fileUrl,
      soundSwitch: false,
    }))
    .filter((item) => {
      if (!item.fileUrl || seen[item.fileUrl]) return false;
      seen[item.fileUrl] = true;
      return true;
    });
};

const isFreshSource = (source = {}) => {
  const createdAt = Number(source.createdAt) || 0;

  return Boolean(source.videoUrl && createdAt && Date.now() - createdAt < SOURCE_MAX_AGE);
};

const isPointsInsufficientMessage = (message = '') =>
  /积分|余额|points?|credits?/i.test(getText(message)) && /不足|不够|至少|无法|insufficient|not enough/i.test(getText(message));

Page({
  data: {
    sourceId: '',
    sourceTaskId: '',
    sourceVideoUrl: '',
    sourceDuration: 0,
    originalCoverUrl: '',
    coverUrl: '',
    formTitle: '',
    formTopic: '',
    formScript: '',
    selectedVideoTemplateId: '',
    selectedVideoTemplateName: '',
    selectedVideoTemplatePreviewUrl: '',
    selectedCoverTemplateId: '',
    selectedCoverTemplateName: '',
    selectedCoverTemplatePreviewUrl: '',
    selectedMaterials: [],
    isUploadingCover: false,
    isSubmitting: false,
    sourceInvalid: false,
  },

  messageSubscribeRequested: false,

  onLoad() {
    if (!requireLogin()) return;

    wx.removeStorageSync(SELECT_RESULT_KEY);
    wx.removeStorageSync(MATERIAL_SELECTION_DRAFT_KEY);
    const source = wx.getStorageSync(SOURCE_STORAGE_KEY) || {};

    if (!isFreshSource(source)) {
      this.setData({ sourceInvalid: true });
      return;
    }

    const script = getRawText(source.script);

    this.setData({
      sourceId: getText(source.id),
      sourceTaskId: getText(source.taskId),
      sourceVideoUrl: getText(source.videoUrl),
      sourceDuration: Number(source.duration) || 0,
      originalCoverUrl: getText(source.coverUrl),
      coverUrl: getText(source.coverUrl),
      formTitle: getFirstDialogueSentence(script) || getText(source.title) || '智能包装视频',
      formTopic: getRawText(source.topic),
      formScript: script,
    });
    preloadSubscribeMessageTemplates({ type: 'video', title: '智能包装视频完成通知' });
  },

  onShow() {
    this.applySelectedOption();
  },

  onUnload() {
    wx.removeStorageSync(SELECT_RESULT_KEY);
    wx.removeStorageSync(MATERIAL_SELECTION_DRAFT_KEY);
  },

  handleNavbarBack() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }
    wx.redirectTo({ url: '/pages/aihumanList/index?type=video' });
  },

  onTitleInput(e) {
    this.setData({ formTitle: getText(e.detail.value) });
  },

  onTopicInput(e) {
    this.setData({ formTopic: getRawText(e.detail.value) });
  },

  openSelect(e) {
    const type = getText(e.currentTarget.dataset.type);
    const selectedIdMap = {
      videoTemplate: this.data.selectedVideoTemplateId,
      coverTemplate: this.data.selectedCoverTemplateId,
      material: this.data.selectedMaterials.map((item) => item.id).join(','),
    };

    if (!Object.prototype.hasOwnProperty.call(selectedIdMap, type)) return;
    if (type === 'material') {
      wx.setStorageSync(MATERIAL_SELECTION_DRAFT_KEY, this.data.selectedMaterials);
    }

    wx.navigateTo({
      url: `/pages/mixVideoSelect/index?type=${type}&selectedId=${encodeURIComponent(
        selectedIdMap[type] || '',
      )}&scene=realMan`,
    });
  },

  applySelectedOption() {
    const option = wx.getStorageSync(SELECT_RESULT_KEY);

    if (!option || !option.type) return;
    wx.removeStorageSync(SELECT_RESULT_KEY);

    if (option.type === 'videoTemplate') {
      this.setData({
        selectedVideoTemplateId: getText(option.id),
        selectedVideoTemplateName: getText(option.title),
        selectedVideoTemplatePreviewUrl: getText(option.previewUrl),
      });
      return;
    }
    if (option.type === 'coverTemplate') {
      this.setData({
        selectedCoverTemplateId: getText(option.id),
        selectedCoverTemplateName: getText(option.title),
        selectedCoverTemplatePreviewUrl: getText(option.previewUrl),
      });
      return;
    }
    if (option.type === 'material') {
      this.setData({
        selectedMaterials: normalizeMaterials(option.items),
      });
    }
  },

  chooseCover() {
    if (this.data.isUploadingCover || this.data.isSubmitting) return;

    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res = {}) => {
        const file = (res.tempFiles || [])[0] || {};
        const filePath = getText(file.tempFilePath || file.path);

        if (filePath) this.uploadCover(filePath, file);
      },
    });
  },

  async uploadCover(filePath, file = {}) {
    const fileName = getText(file.name) || filePath.split('/').pop() || `smart-cover-${Date.now()}.jpg`;

    this.setData({ isUploadingCover: true });
    wx.showLoading({ title: '封面上传中' });

    try {
      const response = await uploadFileWithQiniuFallback({
        uploadUrl: FILE_UPLOAD_URL,
        filePath,
        fileName,
        source: 'smart-video-cover',
        formData: {
          filename: fileName,
          file_name: fileName,
          source: 'smart-video-cover',
          data_size: file.size,
          mime_type: file.type || 'image/jpeg',
        },
        failMessage: '封面上传失败',
      });
      const coverUrl = getUploadedFileUrl(response);

      if (!coverUrl) throw new Error('封面上传未返回地址');
      this.setData({ coverUrl });
      this.showToast('封面已更新');
    } catch (err) {
      this.showToast(getErrorMessage(err, '封面上传失败'));
    } finally {
      wx.hideLoading();
      this.setData({ isUploadingCover: false });
    }
  },

  useOriginalCover() {
    if (!this.data.originalCoverUrl) {
      this.showToast('原视频没有封面');
      return;
    }
    this.setData({ coverUrl: this.data.originalCoverUrl });
  },

  removeMaterial(e) {
    const id = getText(e.currentTarget.dataset.id);

    this.setData({
      selectedMaterials: this.data.selectedMaterials.filter((item) => item.id !== id),
    });
  },

  getValidationError() {
    if (!this.data.sourceVideoUrl) return '源视频地址不存在';
    if (!getText(this.data.formTitle)) return '请填写标题';
    if (!this.data.selectedVideoTemplateId) return '请选择真人口播模板';
    if (this.data.isUploadingCover) return '请等待封面上传完成';
    return '';
  },

  buildSubmitPayload() {
    const title = getText(this.data.formTitle);
    const topic = getRawText(this.data.formTopic);
    const coverUrl = getText(this.data.coverUrl);
    const materials = buildSubmitMaterials(this.data.selectedMaterials);
    const firstFrameCover = {
      coverSwitch: Boolean(coverUrl || this.data.selectedCoverTemplateId),
      templateId: this.data.selectedCoverTemplateId,
      imageUrl: coverUrl,
    };
    const packRules = {
      headerSwitch: true,
      materialSwitch: Boolean(materials.length),
      subtitleSwitch: true,
      keywordSwitch: Boolean(getText(topic)),
    };
    const processRules = {
      watermarkShow: true,
      firstFrameCover,
    };
    const shanjianData = {
      styleId: this.data.selectedVideoTemplateId,
      videoUrl: this.data.sourceVideoUrl,
      language: 'zh-CN',
      title,
      materials,
      materialSoundSwitch: false,
      packRules,
      processRules,
    };

    return {
      title,
      topic,
      tags: topic,
      script: this.data.formScript,
      content: this.data.formScript,
      cover: coverUrl,
      coverUrl,
      coverTemplateId: this.data.selectedCoverTemplateId,
      coverTemplateName: this.data.selectedCoverTemplateName,
      videoTemplateId: this.data.selectedVideoTemplateId,
      videoTemplateName: this.data.selectedVideoTemplateName,
      videoUrl: this.data.sourceVideoUrl,
      sourceVideoUrl: this.data.sourceVideoUrl,
      sourceVideoId: this.data.sourceId,
      sourceTaskId: this.data.sourceTaskId,
      duration: this.data.sourceDuration,
      videoDuration: this.data.sourceDuration,
      language: 'zh-CN',
      scene: 'realMan',
      taskType: 'realMan',
      endpoint: 'realman_broadcast',
      materials,
      materialSoundSwitch: false,
      packRules,
      processRules,
      shanjianData,
    };
  },

  async requestMessageSubscribe() {
    if (this.messageSubscribeRequested) return;
    this.messageSubscribeRequested = true;
    await requestSubscribeMessageOnce({ type: 'video', title: '智能包装视频完成通知' });
  },

  async submitSmartPackaging() {
    if (this.data.isSubmitting) return;

    const validationError = this.getValidationError();

    if (validationError) {
      this.showToast(validationError);
      return;
    }

    this.setData({ isSubmitting: true });

    try {
      await this.requestMessageSubscribe();
      wx.showLoading({ title: '提交中' });
      const response = await request(CREATE_URL, 'POST', this.buildSubmitPayload(), {
        timeout: CREATE_REQUEST_TIMEOUT,
      });
      const payload = getPayload(response);
      const createdTaskId = pickText(payload.id, payload.taskId, payload.task_id);

      if (!createdTaskId) throw new Error('创建接口未返回任务记录，请重试');

      wx.removeStorageSync(SOURCE_STORAGE_KEY);
      this.showToast('智能包装任务已提交');
      setTimeout(() => wx.navigateBack(), 700);
    } catch (err) {
      const message = getErrorMessage(err, '智能包装提交失败');

      if (isPointsInsufficientMessage(message)) {
        this.showPointsPurchasePrompt(message);
      } else {
        this.showToast(message);
      }
    } finally {
      wx.hideLoading();
      this.setData({ isSubmitting: false });
    }
  },

  showPointsPurchasePrompt(message) {
    wx.showModal({
      title: '积分不足',
      content: message || '当前积分不足，请先购买积分后再继续。',
      confirmText: '购买积分',
      cancelText: '稍后',
      success: (res) => {
        if (res.confirm) wx.navigateTo({ url: PLAN_PURCHASE_PATH });
      },
    });
  },

  showToast(title) {
    wx.showToast({ title, icon: 'none' });
  },
});
