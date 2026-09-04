import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import {
  AI_VIDEO_DETAIL_STORAGE_KEY,
  AI_VIDEO_MODEL_FALLBACKS,
  getApiList,
  getErrorMessage,
  getPayload,
  getText,
  mapVideoRecord,
} from '~/utils/aiVideo';
import { consumeAiVideoPromptPrefill } from '~/utils/aiVideoPromptFlow';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';
import { requestSubscribeMessageOnce } from '~/utils/subscribeMessage';

const MODELS_URL = '/api/ai-video/models';
const QUOTE_URL = '/api/ai-video/quote';
const CREATE_URL = '/api/ai-video/create';
const TASKS_URL = '/api/ai-video/tasks';
const VIDEOS_URL = '/api/ai-video/videos';
const FILE_UPLOAD_URL = '/api/file/upload';
const REFERENCE_AUDIO_RESULT_KEY = 'ai_video_selected_reference_audio';
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const AI_VIDEO_PROMPT_INSTRUCTION_SET_ID = '50';
const PAGE_SIZE = 20;
const QUOTE_DELAY = 500;
const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];

const MODE_LABELS = {
  'text-to-video': '文字生成',
  'image-to-video': '图片生成',
  'first-last-frame': '首尾帧',
  'reference-to-video': '参考生成',
};

const MODEL_SHORT_NAMES = {
  'seedance-2': 'S2',
  'seedance-2-fast': 'S2 Fast',
  'seedance-2-mini': 'S2 Mini',
  'seedance-2-5': 'S2.5',
  'kling-2.6': 'Kling 2.6',
  'gemini-omni-1.1-flash': 'Omni 1.1',
  'minimax-h3': 'H3',
};

const getUploadedFileUrl = (response = {}) => {
  const sources = [response, response.data, response.result, response.file];
  let index = 0;

  while (index < sources.length) {
    const source = sources[index];
    const url = source && getText(source.url || source.fileUrl || source.file_url || source.path || source.filepath);

    if (url) return url;
    index += 1;
  }

  return '';
};

const getFileName = (file = {}, fallback = 'ai-video-file') => {
  const path = getText(file.tempFilePath || file.path);
  const pathName = path.split('/').pop();

  return getText(file.name || pathName) || fallback;
};

const getModelTag = (modelKey) => {
  if (modelKey === 'seedance-2-fast') return '推荐';
  if (getText(modelKey).indexOf('seedance') === 0) return 'Seedance';
  return 'Video';
};

const normalizeModel = (model = {}) => {
  const modes = Array.isArray(model.modes) ? model.modes : ['text-to-video'];
  const normalizedModes = modes.map((mode) => ({
    value: mode === 'multimodal' ? 'text-to-video' : mode,
    label: MODE_LABELS[mode] || '多模态生成',
  }));
  const uniqueModes = normalizedModes.filter(
    (item, index) => normalizedModes.findIndex((candidate) => candidate.value === item.value) === index,
  );

  if (model.key === 'gemini-omni-1.1-flash') {
    uniqueModes.push(
      { value: 'first-last-frame', label: MODE_LABELS['first-last-frame'] },
      { value: 'reference-to-video', label: MODE_LABELS['reference-to-video'] },
    );
  }

  return {
    ...model,
    shortName: MODEL_SHORT_NAMES[model.key] || model.name,
    tag: getModelTag(model.key),
    modes: uniqueModes,
    resolutions: Array.isArray(model.resolutions) ? model.resolutions : [],
  };
};

const getDefaultDuration = (model = {}) => {
  if (Array.isArray(model.durations) && model.durations.length) return Number(model.durations[0]);
  const minimum = Number(model.duration && model.duration.min);

  return Number.isFinite(minimum) ? Math.max(minimum, 5) : 5;
};

const getDurationOptions = (model = {}) => {
  if (Array.isArray(model.durations)) return model.durations.map(Number);
  const minimum = Number(model.duration && model.duration.min);
  const maximum = Number(model.duration && model.duration.max);

  if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) return [5];

  const result = [];
  let value = minimum;

  while (value <= maximum && result.length < 30) {
    result.push(value);
    value += 1;
  }

  return result;
};

const getReferenceLimits = (modelKey) => {
  if (modelKey === 'seedance-2-5') return { image: 30, video: 10, audio: 10, videoSeconds: 30 };
  if (modelKey === 'gemini-omni-1.1-flash') return { image: 7, video: 1, audio: 0, videoSeconds: 0 };
  return { image: 9, video: 3, audio: 3, videoSeconds: 15 };
};

const getReferenceField = (type) => {
  if (type === 'image') return 'referenceImages';
  if (type === 'video') return 'referenceVideos';
  return 'referenceAudios';
};

const getMediaTypeLabel = (type) => {
  if (type === 'image') return '图片';
  if (type === 'video') return '视频';
  return '音频';
};

Page({
  data: {
    activeView: 'create',
    views: [
      { value: 'create', label: '生成' },
      { value: 'tasks', label: '任务' },
      { value: 'videos', label: '成品' },
    ],
    models: AI_VIDEO_MODEL_FALLBACKS.map(normalizeModel),
    selectedModelKey: 'seedance-2-mini',
    selectedModelName: 'Seedance 2.0 Mini',
    modeOptions: [],
    selectedMode: 'text-to-video',
    promptSource: 'manual',
    prompt: '',
    duration: 5,
    durationOptions: [],
    resolutions: ['480p', '720p'],
    resolution: '480p',
    aspectRatios: ASPECT_RATIOS,
    aspectRatio: '9:16',
    generateAudio: true,
    supportsAudio: true,
    firstFrame: null,
    lastFrame: null,
    referenceImages: [],
    referenceVideos: [],
    referenceAudios: [],
    referenceLimits: getReferenceLimits('seedance-2-fast'),
    isLoadingModels: false,
    isQuoting: false,
    isSubmitting: false,
    quote: null,
    quoteError: '',
    records: [],
    isLoadingRecords: false,
    listError: '',
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;
    this.applyModel('seedance-2-mini');
    this.loadModels();
    if (options.view === 'tasks' || options.view === 'videos') {
      this.setData({ activeView: options.view });
      this.loadRecords(options.view);
    }
  },

  onUnload() {
    if (this.quoteTimer) clearTimeout(this.quoteTimer);
  },

  onShow() {
    if (!wx.getStorageSync('access_token')) return;
    this.consumePromptPrefill();
    this.consumeReferenceAudioSelection();
    if (this.data.activeView === 'create') return;
    this.loadRecords(this.data.activeView);
  },

  onPullDownRefresh() {
    const promise = this.data.activeView === 'create' ? this.loadModels() : this.loadRecords(this.data.activeView);

    Promise.resolve(promise).then(
      () => wx.stopPullDownRefresh(),
      () => wx.stopPullDownRefresh(),
    );
  },

  handleNavbarBack() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }
    wx.switchTab({ url: '/pages/home/index' });
  },

  async loadModels() {
    this.setData({ isLoadingModels: true });

    try {
      const response = await request(MODELS_URL, 'GET', {}, { authRequired: false });
      const payload = getPayload(response);
      const sourceModels = Array.isArray(payload.models) && payload.models.length ? payload.models : AI_VIDEO_MODEL_FALLBACKS;
      const models = sourceModels.map(normalizeModel);

      this.setData({ models, isLoadingModels: false });
      this.applyModel(models.some((item) => item.key === this.data.selectedModelKey) ? this.data.selectedModelKey : models[0].key);
    } catch (err) {
      this.setData({ isLoadingModels: false });
      this.applyModel(this.data.selectedModelKey);
    }
  },

  switchView(e) {
    const view = getText(e.currentTarget.dataset.view);

    if (!view || view === this.data.activeView) return;
    this.setData({ activeView: view });
    if (view !== 'create') this.loadRecords(view);
  },

  selectModel(e) {
    this.applyModel(getText(e.currentTarget.dataset.key));
  },

  applyModel(modelKey) {
    const model = this.data.models.find((item) => item.key === modelKey) || this.data.models[0];

    if (!model) return;
    const duration = getDefaultDuration(model);
    const resolution = model.resolutions[0] || '';
    const modeOptions = model.modes.length ? model.modes : [{ value: 'text-to-video', label: '文字生成' }];

    this.setData({
      selectedModelKey: model.key,
      selectedModelName: model.name,
      modeOptions,
      selectedMode: modeOptions[0].value,
      duration,
      durationOptions: getDurationOptions(model),
      resolutions: model.resolutions,
      resolution,
      generateAudio: true,
      supportsAudio: model.key.indexOf('seedance') === 0 || model.key === 'kling-2.6',
      firstFrame: null,
      lastFrame: null,
      referenceImages: [],
      referenceVideos: [],
      referenceAudios: [],
      referenceLimits: getReferenceLimits(model.key),
      quote: null,
      quoteError: '',
    });
    this.scheduleQuote();
  },

  selectMode(e) {
    const mode = getText(e.currentTarget.dataset.mode);

    if (!mode || mode === this.data.selectedMode) return;
    this.setData({
      selectedMode: mode,
      firstFrame: null,
      lastFrame: null,
      referenceImages: [],
      referenceVideos: [],
      referenceAudios: [],
      quote: null,
      quoteError: '',
    });
    this.scheduleQuote();
  },

  onPromptChange(e) {
    this.setData({
      prompt: getText(e.detail && e.detail.value !== undefined ? e.detail.value : e.detail),
      promptSource: 'manual',
    });
    this.scheduleQuote();
  },

  selectPromptSource(e) {
    const source = getText(e.currentTarget.dataset.source);

    if (source === 'ai') {
      this.openAiPromptAssistant();
      return;
    }
    this.setData({ promptSource: 'manual' });
  },

  openAiPromptAssistant() {
    this.setData({ promptSource: 'ai' });
    const title = encodeURIComponent('提示词助手');
    const type = encodeURIComponent('视频创作');

    wx.navigateTo({
      url: `/pages/videoChat/index?instructionSetId=${AI_VIDEO_PROMPT_INSTRUCTION_SET_ID}&title=${title}&type=${type}&source=aiVideoPrompt`,
    });
  },

  consumePromptPrefill() {
    const prefill = consumeAiVideoPromptPrefill();
    const prompt = getText(prefill && prefill.prompt);

    if (!prompt) return;
    this.setData({
      activeView: 'create',
      promptSource: 'ai',
      prompt: prompt.slice(0, 2000),
    });
    this.scheduleQuote();
    wx.showToast({ title: '已填入提示词', icon: 'success' });
  },

  selectDuration(e) {
    this.setData({ duration: Number(e.currentTarget.dataset.value) });
    this.scheduleQuote();
  },

  selectResolution(e) {
    this.setData({ resolution: getText(e.currentTarget.dataset.value) });
    this.scheduleQuote();
  },

  selectAspectRatio(e) {
    this.setData({ aspectRatio: getText(e.currentTarget.dataset.value) });
    this.scheduleQuote();
  },

  toggleAudio(e) {
    this.setData({ generateAudio: Boolean(e.detail && e.detail.value !== undefined ? e.detail.value : e.detail) });
    this.scheduleQuote();
  },

  chooseFrame(e) {
    const slot = getText(e.currentTarget.dataset.slot);

    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed', 'original'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];

        if (file) this.uploadFrame(slot, file);
      },
      fail: (err) => {
        if (getText(err && err.errMsg).indexOf('cancel') === -1) this.showToast('图片选择失败');
      },
    });
  },

  async uploadFrame(slot, file) {
    const field = slot === 'last' ? 'lastFrame' : 'firstFrame';
    const asset = this.makeAsset(file, 'image');

    this.setData({ [field]: { ...asset, uploading: true } });
    try {
      const url = await this.uploadAsset(asset, `ai-video-${slot}-frame`);

      this.setData({ [field]: { ...asset, url, uploading: false } });
      this.scheduleQuote();
    } catch (err) {
      this.setData({ [field]: null });
      this.showToast(getErrorMessage(err, '图片上传失败'));
    }
  },

  removeFrame(e) {
    const field = getText(e.currentTarget.dataset.slot) === 'last' ? 'lastFrame' : 'firstFrame';

    this.setData({ [field]: null });
    this.scheduleQuote();
  },

  addReferenceImage() {
    const remaining = this.data.referenceLimits.image - this.data.referenceImages.length;

    if (remaining <= 0) {
      this.showToast(`最多上传 ${this.data.referenceLimits.image} 张参考图`);
      return;
    }
    wx.chooseMedia({
      count: Math.min(remaining, 9),
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed', 'original'],
      success: (res) => this.uploadReferences('image', res.tempFiles || []),
    });
  },

  addReferenceVideo() {
    const remaining = this.data.referenceLimits.video - this.data.referenceVideos.length;

    if (remaining <= 0) {
      this.showToast(`最多上传 ${this.data.referenceLimits.video} 个参考视频`);
      return;
    }
    wx.chooseMedia({
      count: Math.min(remaining, 9),
      mediaType: ['video'],
      sourceType: ['album', 'camera'],
      maxDuration: this.data.referenceLimits.videoSeconds || 60,
      success: (res) => this.uploadReferences('video', res.tempFiles || []),
    });
  },

  addReferenceAudio() {
    const remaining = this.data.referenceLimits.audio - this.data.referenceAudios.length;

    if (remaining <= 0) {
      this.showToast('当前模型不支持更多参考音频');
      return;
    }
    wx.removeStorageSync(REFERENCE_AUDIO_RESULT_KEY);
    wx.navigateTo({
      url: `/pages/mixVideoSelect/index?type=referenceAudio&selectedId=${encodeURIComponent(
        this.data.referenceAudios.map((item) => item.id).join(','),
      )}`,
    });
  },

  consumeReferenceAudioSelection() {
    const option = wx.getStorageSync(REFERENCE_AUDIO_RESULT_KEY);

    if (!option || option.type !== 'referenceAudio') return;
    wx.removeStorageSync(REFERENCE_AUDIO_RESULT_KEY);

    const url = getText(option.audioUrl || option.url);

    if (!url) {
      this.showToast('所选声音没有可用音频');
      return;
    }
    if (this.data.referenceAudios.length >= this.data.referenceLimits.audio) {
      this.showToast(`最多选择 ${this.data.referenceLimits.audio} 个参考音频`);
      return;
    }
    if (this.data.referenceAudios.some((item) => item.id === option.id || item.url === url)) {
      this.showToast('该声音已选择');
      return;
    }

    this.setData({
      referenceAudios: this.data.referenceAudios.concat({
        id: getText(option.id) || url,
        type: 'audio',
        name: getText(option.title) || '克隆声音',
        url,
        duration: Number(option.duration) || 0,
        uploading: false,
      }),
    });
    this.scheduleQuote();
  },

  makeAsset(file, type) {
    return {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      type,
      path: getText(file.tempFilePath || file.path),
      name: getFileName(file, `ai-video-${type}`),
      size: Number(file.size) || 0,
      duration: Number(file.duration) || 0,
      url: '',
      uploading: false,
    };
  },

  async uploadReferences(type, files) {
    if (!files.length) return;
    const field = getReferenceField(type);
    const assets = files.map((file) => ({ ...this.makeAsset(file, type), uploading: true }));
    const original = this.data[field];

    this.setData({ [field]: original.concat(assets) });
    const uploaded = await Promise.all(
      assets.map(async (asset) => {
        try {
          const url = await this.uploadAsset(asset, `ai-video-reference-${type}`);

          return { ...asset, url, uploading: false };
        } catch (err) {
          this.showToast(getErrorMessage(err, `${getMediaTypeLabel(type)}上传失败`));
          return null;
        }
      }),
    );
    this.setData({ [field]: original.concat(uploaded.filter(Boolean)) });
    this.scheduleQuote();
  },

  removeReference(e) {
    const type = getText(e.currentTarget.dataset.type);
    const id = getText(e.currentTarget.dataset.id);
    const field = getReferenceField(type);

    this.setData({ [field]: this.data[field].filter((item) => item.id !== id) });
    this.scheduleQuote();
  },

  uploadAsset(asset, source) {
    return uploadFileWithQiniuFallback({
      uploadUrl: FILE_UPLOAD_URL,
      filePath: asset.path,
      fileName: asset.name,
      source,
      formData: {
        filename: asset.name,
        file_name: asset.name,
        source,
        data_size: asset.size,
        duration: asset.duration,
      },
      failMessage: '素材上传失败',
    }).then((response) => {
      const url = getUploadedFileUrl(response);

      if (!url) throw new Error('素材上传成功但未返回地址');
      return url;
    });
  },

  validateForm(showMessage = false) {
    const { prompt, selectedMode, firstFrame, referenceImages, referenceVideos, referenceAudios } = this.data;
    let message = '';

    if (!getText(prompt)) message = '请先描述你想生成的视频';
    else if ((selectedMode === 'image-to-video' || selectedMode === 'first-last-frame') && !(firstFrame && firstFrame.url)) {
      message = '请先上传首帧图片';
    } else if (
      selectedMode === 'reference-to-video' &&
      !referenceImages.concat(referenceVideos, referenceAudios).some((item) => item.url)
    ) {
      message = '请至少上传一种参考素材';
    } else if (
      [firstFrame, this.data.lastFrame].concat(referenceImages, referenceVideos, referenceAudios).some((item) => item && item.uploading)
    ) {
      message = '素材还在上传，请稍候';
    } else if (referenceVideos.some((item) => !item.duration)) {
      message = '无法读取参考视频时长，请重新选择视频';
    }

    if (message && showMessage) this.showToast(message);
    return !message;
  },

  buildPayload() {
    const {
      selectedModelKey,
      selectedMode,
      prompt,
      duration,
      resolution,
      aspectRatio,
      generateAudio,
      firstFrame,
      lastFrame,
      referenceImages,
      referenceVideos,
      referenceAudios,
    } = this.data;
    const payload = {
      model: selectedModelKey,
      prompt: getText(prompt),
      duration,
      resolution,
      aspect_ratio: aspectRatio,
      generate_audio: generateAudio,
    };

    if (selectedMode === 'image-to-video' || selectedMode === 'first-last-frame') {
      payload.first_frame_url = firstFrame && firstFrame.url;
      if (lastFrame && lastFrame.url) payload.last_frame_url = lastFrame.url;
    }
    if (selectedMode === 'reference-to-video') {
      payload.reference_image_urls = referenceImages.map((item) => item.url).filter(Boolean);
      payload.reference_video_urls = referenceVideos.map((item) => item.url).filter(Boolean);
      payload.reference_video_durations = referenceVideos.map((item) => item.duration).filter(Boolean);
      payload.reference_audio_urls = referenceAudios.map((item) => item.url).filter(Boolean);
    }
    if (selectedModelKey === 'kling-2.6') {
      payload.mode = selectedMode;
      if (selectedMode === 'image-to-video') payload.image_urls = [firstFrame.url];
      delete payload.resolution;
    }
    if (selectedModelKey === 'minimax-h3') payload.mode = selectedMode;
    if (selectedModelKey === 'gemini-omni-1.1-flash' && referenceVideos.length) delete payload.duration;

    Object.keys(payload).forEach((key) => {
      if (payload[key] === '' || payload[key] === undefined || payload[key] === null) delete payload[key];
    });
    return payload;
  },

  scheduleQuote() {
    if (this.quoteTimer) clearTimeout(this.quoteTimer);
    this.quoteSequence = (this.quoteSequence || 0) + 1;
    this.setData({ quote: null, quoteError: '', isQuoting: false });
    if (!this.validateForm()) return;
    this.quoteTimer = setTimeout(() => this.loadQuote(), QUOTE_DELAY);
  },

  async loadQuote() {
    if (!this.validateForm()) return null;
    if (this.quoteTimer) clearTimeout(this.quoteTimer);
    this.quoteTimer = null;
    const sequence = (this.quoteSequence || 0) + 1;

    this.quoteSequence = sequence;
    this.setData({ isQuoting: true, quoteError: '' });

    try {
      const response = await request(QUOTE_URL, 'POST', this.buildPayload());
      const quote = getPayload(response);

      if (sequence !== (this.quoteSequence || 0)) return null;
      this.setData({ quote, isQuoting: false });
      return quote;
    } catch (err) {
      const quoteError = getErrorMessage(err, '积分试算失败');

      if (sequence !== (this.quoteSequence || 0)) return null;
      this.setData({ quote: null, quoteError, isQuoting: false });
      return null;
    }
  },

  async submitVideo() {
    if (this.data.isSubmitting || !this.validateForm(true)) return;
    const quote = (await this.loadQuote()) || this.data.quote;

    if (!quote) {
      this.showToast(this.data.quoteError || '请先完成积分试算');
      return;
    }
    if (quote.affordable === false) {
      this.showPointsModal(quote);
      return;
    }

    wx.showModal({
      title: '确认生成视频',
      content: `本次将预扣 ${quote.charged_credits} 积分，任务失败会自动退回。`,
      confirmText: '确认生成',
      confirmColor: '#00a884',
      success: async (res) => {
        if (!res.confirm) return;
        await this.createVideoTask();
      },
    });
  },

  async createVideoTask() {
    this.setData({ isSubmitting: true });
    try {
      await requestSubscribeMessageOnce({ type: 'aiVideo', title: 'AI 视频生成' });
      const response = await request(CREATE_URL, 'POST', this.buildPayload(), { timeout: 180000 });
      const record = mapVideoRecord(getPayload(response), 0, this.data.models);

      this.setData({ isSubmitting: false, activeView: 'tasks' });
      wx.showToast({ title: '任务已创建', icon: 'success' });
      if (record.taskId) wx.setStorageSync(AI_VIDEO_DETAIL_STORAGE_KEY, record);
      this.loadRecords('tasks');
    } catch (err) {
      this.setData({ isSubmitting: false });
      const message = getErrorMessage(err, '视频任务创建失败');

      if (/积分|余额|credit|point/i.test(message)) {
        this.showPointsModal({ credits_remaining: null, charged_credits: null }, message);
        return;
      }
      this.showToast(message);
    }
  },

  showPointsModal(quote = {}, fallback = '') {
    const balance = quote.credits_remaining;
    const required = quote.charged_credits;
    const details = [];

    if (balance !== undefined && balance !== null) details.push(`当前 ${balance} 积分`);
    if (required !== undefined && required !== null) details.push(`需要 ${required} 积分`);
    wx.showModal({
      title: '积分不足',
      content: details.length ? details.join('，') : fallback || '当前积分不足，请先购买积分。',
      confirmText: '购买积分',
      cancelText: '稍后',
      confirmColor: '#00a884',
      success: (res) => {
        if (res.confirm) wx.navigateTo({ url: PLAN_PURCHASE_PATH });
      },
    });
  },

  async loadRecords(view = this.data.activeView) {
    if (view === 'create') return;
    const sequence = (this.recordsSequence || 0) + 1;

    this.recordsSequence = sequence;
    this.setData({ isLoadingRecords: true, listError: '' });

    try {
      const response = await request(view === 'videos' ? VIDEOS_URL : TASKS_URL, 'GET', {
        page: 1,
        page_size: PAGE_SIZE,
      });
      const records = getApiList(response).map((item, index) => mapVideoRecord(item, index, this.data.models));

      if (sequence !== this.recordsSequence || view !== this.data.activeView) return;
      this.setData({ records, isLoadingRecords: false });
    } catch (err) {
      if (sequence !== this.recordsSequence || view !== this.data.activeView) return;
      this.setData({
        records: [],
        isLoadingRecords: false,
        listError: getErrorMessage(err, '视频记录获取失败'),
      });
    }
  },

  refreshRecords() {
    this.loadRecords(this.data.activeView);
  },

  openRecord(e) {
    const record = this.data.records[Number(e.currentTarget.dataset.index)];

    if (!record) return;
    wx.setStorageSync(AI_VIDEO_DETAIL_STORAGE_KEY, record);
    wx.navigateTo({
      url: `/pages/aiVideo/detail?id=${encodeURIComponent(record.videoId || '')}&taskId=${encodeURIComponent(
        record.taskId || '',
      )}`,
    });
  },

  showToast(title) {
    wx.showToast({ title, icon: 'none' });
  },
});
