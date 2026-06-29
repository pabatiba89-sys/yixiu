import request from '~/api/request';
import { requireLogin } from '~/utils/auth';

const INPUT_TYPE_LYRICS = 'lyrics';
const INPUT_TYPE_PROMPT = 'prompt';
const INPUT_TYPE_INSTRUMENTAL = 'instrumental';
const MUSIC_GENERATE_URL = '/api/music/generate';
const MUSIC_VOICE_LIST_URL = '/api/music/voice/list';
const USER_PLAN_URL = '/api/plan/user-plan';
const MUSIC_LIST_PATH = '/pages/musicGenerated/index';
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const VOICE_CREATE_PATH = '/pages/musicVoiceCreate/index';
const MUSIC_PRODUCTION_PREFILL_STORAGE_KEY = 'music_production_prefill_draft';
const DEFAULT_MODEL = 'V5_5';
const DEFAULT_WEIGHT = 0.65;
const PAGE_SIZE = 20;

const STYLE_PRESETS = [
  {
    key: 'mandopop',
    label: '华语流行',
    desc: '旋律清晰',
    prompt: 'Mandopop, catchy melody, modern pop arrangement, clean vocal-forward mix',
  },
  {
    key: 'ballad',
    label: '抒情',
    desc: '钢琴情绪',
    prompt: 'Pop ballad, emotional vocal, memorable chorus, warm arrangement, polished mix',
  },
  {
    key: 'rock',
    label: '摇滚',
    desc: '吉他鼓点',
    prompt: 'Rock, electric guitar, driving drums, powerful vocal, energetic chorus',
  },
  {
    key: 'rap',
    label: '说唱',
    desc: '强节奏',
    prompt: 'Hip-hop, rap vocal, strong beat, punchy drums, modern urban sound',
  },
  {
    key: 'guofeng',
    label: '国风',
    desc: '民乐融合',
    prompt: 'Chinese traditional fusion, guzheng, erhu, pipa, modern pop rhythm, elegant vocal',
  },
  {
    key: 'electronic',
    label: '电子',
    desc: '合成器',
    prompt: 'Electronic pop, synth layers, dance beat, bright hook, clean modern production',
  },
  {
    key: 'folk',
    label: '民谣',
    desc: '木吉他',
    prompt: 'Folk pop, acoustic guitar, warm vocal, intimate storytelling, natural drums',
  },
  {
    key: 'cinematic',
    label: '电影感',
    desc: '弦乐铺陈',
    prompt: 'Cinematic pop, atmospheric pads, dramatic strings, emotional build, spacious mix',
  },
  {
    key: 'ambient_instrumental',
    label: '氛围纯音',
    desc: '柔和器乐',
    prompt: 'Ambient instrumental, evolving pads, soft piano textures, spacious reverb, no vocal',
  },
];

const PROMPT_IDEAS = [
  {
    label: '品牌宣传',
    text: '一首明亮、有记忆点的品牌宣传歌，适合短视频开头，节奏轻快，副歌适合重复传播。',
  },
  {
    label: '情绪治愈',
    text: '一首温柔治愈的歌，关于疲惫一天后重新找回力量，女声，钢琴和木吉他，慢板。',
  },
  {
    label: '产品发布',
    text: '一首有科技感的产品发布背景音乐，电子流行，节奏稳定，逐步推向高潮，适合介绍新功能。',
  },
];

const SECTION_TAGS = [
  { label: '前奏', tag: '[Intro]' },
  { label: '主歌', tag: '[Verse]' },
  { label: '预副歌', tag: '[Pre-Chorus]' },
  { label: '副歌', tag: '[Chorus]' },
  { label: '桥段', tag: '[Bridge]' },
  { label: '尾奏', tag: '[Outro]' },
];

const VOCAL_OPTIONS = [
  { label: '自动', value: '' },
  { label: '男声', value: 'm' },
  { label: '女声', value: 'f' },
];

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const decodeQueryText = (value) => {
  const text = getText(value);

  if (!text) return '';

  try {
    return decodeURIComponent(text);
  } catch (err) {
    return text;
  }
};

const isTruthyQuery = (value) => ['1', 'true', 'yes', 'y'].includes(getText(value).toLowerCase());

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
  const legacyVoiceKey = ['su', 'no_voices'].join('');
  const legacyVoiceCamelKey = ['su', 'noVoices'].join('');

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload[legacyVoiceKey])) return payload[legacyVoiceKey];
  if (Array.isArray(payload[legacyVoiceCamelKey])) return payload[legacyVoiceCamelKey];
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;

  return [];
};

const omitEmpty = (payload = {}) => {
  const result = {};

  Object.keys(payload).forEach((key) => {
    const value = payload[key];

    if (value !== undefined && value !== null && value !== '') result[key] = value;
  });

  return result;
};

const getSelectedStyle = (styleKey) => STYLE_PRESETS.find((item) => item.key === styleKey) || STYLE_PRESETS[0];

const getErrorMessage = (err = {}, fallback = '操作失败') => {
  const payload = getPayload(err || {});
  const data = payload && payload.data && typeof payload.data === 'object' ? payload.data : payload;

  return getText(data.message || data.msg || data.error || data.detail || err.message || err.errMsg) || fallback;
};

const getMusicRemaining = (response = {}) => {
  const payload = getPayload(response);
  const userPlan = payload.user_plan || payload.userPlan || payload.plan || payload;
  const value = userPlan.music_remaining !== undefined ? userPlan.music_remaining : userPlan.musicRemaining;

  return value === undefined || value === null || value === '' ? null : Number(value);
};

const normalizeStatus = (value = '') => {
  const status = getText(value).toLowerCase() || 'processing';

  if (['success', 'succeeded', 'completed', 'complete'].indexOf(status) > -1) return 'succeeded';
  if (['failed', 'fail', 'error'].indexOf(status) > -1) return 'failed';
  if (['pending', 'queued'].indexOf(status) > -1) return status;

  return 'processing';
};

const mapVoiceItem = (item = {}, index = 0) => {
  const related = item.related || {};
  const voiceId = getText(item.voice_id || item.voiceId || related.voice_id || related.voiceId);
  const status = normalizeStatus(item.status || related.status);

  return {
    id: getText(item.id || item.task_id || item.taskId || voiceId || index),
    voiceId,
    name:
      getText(item.voice_name || item.voiceName || item.name || related.voice_name || related.voiceName) ||
      `自建音色 ${index + 1}`,
    status,
  };
};

Page({
  data: {
    inputType: INPUT_TYPE_LYRICS,
    title: '',
    prompt: '',
    lyrics: '',
    selectedStyleKey: STYLE_PRESETS[0].key,
    selectedStyleLabel: STYLE_PRESETS[0].label,
    customStyle: '',
    negativeTags: '',
    vocalGender: '',
    model: DEFAULT_MODEL,
    selectedVoiceId: '',
    selectedVoiceName: '不使用自建音色',
    musicRemaining: null,
    canGenerate: false,
    isSubmitting: false,
    isLoadingPlan: false,
    voiceList: [],
    stylePresets: STYLE_PRESETS,
    promptIdeas: PROMPT_IDEAS,
    sectionTags: SECTION_TAGS,
    vocalOptions: VOCAL_OPTIONS,
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;

    this.applyPrefill(options);
    this.refreshPreview();
    this.loadUserPlan();
    this.loadVoiceList();
  },

  applyPrefill(options = {}) {
    const shouldUseStorage = isTruthyQuery(options.prefill);
    const draft = shouldUseStorage ? wx.getStorageSync(MUSIC_PRODUCTION_PREFILL_STORAGE_KEY) || {} : {};
    const title = decodeQueryText(options.title) || getText(draft.title);
    const draftPrompt = getText(draft.prompt);
    const draftLyrics = getText(draft.lyrics);
    const queryPrompt = decodeQueryText(options.prompt);
    const queryLyrics = decodeQueryText(options.lyrics);
    const customStyle = decodeQueryText(options.style || options.customStyle || options.custom_style) || getText(draft.customStyle);
    const inputType = getText(draft.inputType || options.inputType || options.input_type);
    const nextInputType =
      inputType === INPUT_TYPE_PROMPT || inputType === INPUT_TYPE_INSTRUMENTAL ? inputType : INPUT_TYPE_LYRICS;
    const prompt = nextInputType === INPUT_TYPE_PROMPT ? queryPrompt || draftPrompt || draftLyrics : '';
    const lyrics = nextInputType === INPUT_TYPE_PROMPT ? '' : queryLyrics || queryPrompt || draftLyrics || draftPrompt;

    if (!title && !prompt && !lyrics && !customStyle) return;

    this.setData({
      inputType: nextInputType,
      title,
      prompt,
      lyrics,
      customStyle,
      selectedVoiceId: getText(draft.selectedVoiceId) || this.data.selectedVoiceId,
      negativeTags: getText(draft.negativeTags) || this.data.negativeTags,
      vocalGender: getText(draft.vocalGender) || this.data.vocalGender,
    });

    if (shouldUseStorage) {
      wx.removeStorageSync(MUSIC_PRODUCTION_PREFILL_STORAGE_KEY);
    }
  },

  onPullDownRefresh() {
    Promise.all([this.loadUserPlan(), this.loadVoiceList()])
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  onInputTypeChange(e) {
    const inputType = getText(e.currentTarget.dataset.type) || INPUT_TYPE_LYRICS;

    this.setData({ inputType });
    this.refreshPreview();
  },

  onTitleInput(e) {
    this.setData({ title: getText(e.detail.value) });
    this.refreshPreview();
  },

  onPromptChange(e) {
    this.setData({ prompt: getText(e.detail.value) });
    this.refreshPreview();
  },

  onLyricsChange(e) {
    this.setData({ lyrics: getText(e.detail.value) });
    this.refreshPreview();
  },

  onCustomStyleChange(e) {
    this.setData({ customStyle: getText(e.detail.value) });
    this.refreshPreview();
  },

  onNegativeTagsInput(e) {
    this.setData({ negativeTags: getText(e.detail.value) });
    this.refreshPreview();
  },

  usePromptIdea(e) {
    this.setData({
      inputType: INPUT_TYPE_PROMPT,
      prompt: getText(e.currentTarget.dataset.text),
    });
    this.refreshPreview();
  },

  appendLyricTag(e) {
    const tag = getText(e.currentTarget.dataset.tag);
    const currentLyrics = getText(this.data.lyrics);
    const nextLyrics = currentLyrics ? `${currentLyrics}\n\n${tag}\n` : `${tag}\n`;

    this.setData({ lyrics: nextLyrics });
    this.refreshPreview();
  },

  selectStyle(e) {
    const styleKey = getText(e.currentTarget.dataset.key);
    const style = getSelectedStyle(styleKey);

    this.setData({
      selectedStyleKey: style.key,
      selectedStyleLabel: style.label,
    });
    this.refreshPreview();
  },

  selectVocal(e) {
    this.setData({ vocalGender: getText(e.currentTarget.dataset.value) });
    this.refreshPreview();
  },

  selectVoice(e) {
    const voiceId = getText(e.currentTarget.dataset.voiceId);
    const voice = this.data.voiceList.find((item) => item.voiceId === voiceId);

    this.setData({
      selectedVoiceId: voiceId,
      selectedVoiceName: voice ? voice.name : '不使用自建音色',
    });
    this.refreshPreview();
  },

  chooseVoiceFlow() {
    const firstVoice = this.data.voiceList[0];

    this.setData({
      inputType: INPUT_TYPE_LYRICS,
      selectedVoiceId: firstVoice ? firstVoice.voiceId : this.data.selectedVoiceId,
      selectedVoiceName: firstVoice ? firstVoice.name : this.data.selectedVoiceName,
    });

    if (!firstVoice) {
      this.showToast('请先添加或训练声音');
    }

    this.refreshPreview();
  },

  clearVoice() {
    this.setData({
      selectedVoiceId: '',
      selectedVoiceName: '不使用自建音色',
    });
    this.refreshPreview();
  },

  goToAiLyrics() {
    wx.navigateTo({
      url: `/pages/videoChat/index?instructionSetId=23&title=${encodeURIComponent('歌曲制作')}&type=${encodeURIComponent(
        '音乐创作',
      )}`,
    });
  },

  goToVoiceCreate() {
    wx.navigateTo({
      url: VOICE_CREATE_PATH,
    });
  },

  getStylePrompt() {
    const style = getSelectedStyle(this.data.selectedStyleKey);
    const customStyle = getText(this.data.customStyle);

    return [style.prompt, customStyle].filter(Boolean).join(', ');
  },

  isInstrumental() {
    return this.data.inputType === INPUT_TYPE_INSTRUMENTAL;
  },

  isPromptOnly() {
    return this.data.inputType === INPUT_TYPE_PROMPT;
  },

  getPromptText() {
    if (this.data.inputType === INPUT_TYPE_LYRICS) return getText(this.data.lyrics);
    return getText(this.data.prompt);
  },

  getPayload() {
    const prompt = this.getPromptText();

    if (this.isPromptOnly()) {
      return omitEmpty({
        prompt,
        customMode: false,
      });
    }

    return omitEmpty({
      prompt,
      style: this.getStylePrompt(),
      title: getText(this.data.title),
      customMode: true,
      instrumental: this.isInstrumental(),
      model: this.data.model,
      voiceId: this.isInstrumental() ? '' : getText(this.data.selectedVoiceId),
      negativeTags: getText(this.data.negativeTags),
      vocalGender: this.isInstrumental() ? '' : getText(this.data.vocalGender),
      styleWeight: DEFAULT_WEIGHT,
      weirdnessConstraint: DEFAULT_WEIGHT,
      audioWeight: DEFAULT_WEIGHT,
    });
  },

  refreshPreview() {
    const prompt = this.getPromptText();
    const title = getText(this.data.title);
    const promptOnly = this.isPromptOnly();
    const instrumental = this.isInstrumental();
    const canGenerate = promptOnly
      ? Boolean(prompt && prompt.length <= 500)
      : Boolean(title && this.getStylePrompt() && (instrumental || prompt));

    this.setData({ canGenerate });
  },

  validateMusicPayload() {
    const prompt = this.getPromptText();
    const title = getText(this.data.title);

    if (this.isPromptOnly()) {
      if (!prompt) {
        this.showToast('请输入歌曲描述');
        return false;
      }
      if (prompt.length > 500) {
        this.showToast('描述生成最多 500 字');
        return false;
      }
      return true;
    }

    if (!title) {
      this.showToast('请输入歌曲标题');
      return false;
    }
    if (title.length > 80) {
      this.showToast('歌曲标题最多 80 字');
      return false;
    }
    if (!this.getStylePrompt()) {
      this.showToast('请选择或填写风格');
      return false;
    }
    if (!this.isInstrumental() && !prompt) {
      this.showToast('请输入歌词');
      return false;
    }

    return true;
  },

  async submitMusic() {
    if (this.data.isSubmitting || !requireLogin() || !this.validateMusicPayload()) return;

    this.setData({ isSubmitting: true });

    try {
      const response = await request(MUSIC_GENERATE_URL, 'POST', this.getPayload());
      const musicRemaining = getMusicRemaining(response);

      this.setData({
        isSubmitting: false,
        musicRemaining,
      });
      wx.showToast({
        title: '已提交生成',
        icon: 'success',
      });
      setTimeout(() => {
        const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

        if (pages.length > 1) {
          wx.navigateBack();
          return;
        }

        wx.redirectTo({
          url: MUSIC_LIST_PATH,
        });
      }, 650);
    } catch (err) {
      this.setData({ isSubmitting: false });
      this.handleGenerateError(err);
    }
  },

  handleGenerateError(err) {
    const message = getErrorMessage(err, '音乐生成失败');

    if (/权益|额度|次数|余额|music_remaining|insufficient/i.test(message)) {
      wx.showModal({
        title: '音乐权益不足',
        content: message || '音乐制作权益不足，请购买套餐后再继续。',
        confirmText: '去购买',
        cancelText: '稍后',
        confirmColor: '#00a884',
        success: (res) => {
          if (!res.confirm) return;

          wx.navigateTo({ url: PLAN_PURCHASE_PATH });
        },
      });
      return;
    }

    this.showToast(message);
  },

  async loadUserPlan() {
    this.setData({ isLoadingPlan: true });

    try {
      const response = await request(USER_PLAN_URL, 'GET');

      this.setData({
        isLoadingPlan: false,
        musicRemaining: getMusicRemaining(response),
      });
    } catch (err) {
      this.setData({ isLoadingPlan: false });
    }
  },

  async loadVoiceList() {
    try {
      const response = await request(MUSIC_VOICE_LIST_URL, 'GET', {
        page: 1,
        page_size: PAGE_SIZE,
        status: 'succeeded',
      });
      const voiceList = getApiList(response)
        .map(mapVoiceItem)
        .filter((item) => item.voiceId && item.status === 'succeeded');

      this.setData({ voiceList });
    } catch (err) {
      this.setData({ voiceList: [] });
    }
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
