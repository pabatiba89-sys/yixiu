import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { getAuthVideoId, getAuthVideoLibrary, selectAuthVideo } from '~/utils/authVideo';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';
import { preloadSubscribeMessageTemplates, requestSubscribeMessageOnce } from '~/utils/subscribeMessage';

const MAX_VIDEO_DURATION = 120;
const VIDEO_PICKER_MAX_DURATION = 60;
const MEDIA_PICKER_MAX_DURATION = 30;
const MAX_AUDIO_DURATION = 120;
const SPEECH_RECOGNITION_DURATION = 60;
const HUMAN_TRAIN_URL = '/api/aihuman/train';
const AUTH_VIDEO_URL = '/api/aihuman/auth-videos';
const VOICE_TRAIN_URL = '/api/ai-voice/train';
const HUMAN_LIST_URL = '/api/aihuman/list';
const VOICE_LIST_URL = '/api/ai-voice/list';
const VIDEO_PRODUCTION_CREATE_URL = '/api/video/production/create';
const TEMPLATE_LIST_URL = '/api/shanjian/video-templates';
const COVER_TEMPLATE_LIST_URL = '/api/shanjian/cover-templates';
const VIDEO_TEMPLATE_SCENE = 'virtualman';
const MATERIAL_LIST_URL = '/api/material/list';
const MATERIAL_ADD_URL = '/api/material/add';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const MEDIA_SOURCE_RECORD = 'record';
const MEDIA_SOURCE_LOCAL = 'local';
const VIDEO_RESOURCE_PAGE_SIZE = 50;
const SCRIPT_GENERATE_ENDPOINTS = ['/api/ai/script/generate', '/api/script/generate', '/api/ai/chat'];
const HOT_TOPICS_API = '/api/hotlist/list';
const USER_INFO_URL = '/api/user/info';
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const VOICE_LANGUAGE_OPTIONS = [
  { value: 'zh-CN', label: '中文' },
  { value: 'zh-CN-yue', label: '中文（粤语）' },
  { value: 'en-US', label: '英文' },
  { value: 'es-MX', label: '西班牙语' },
  { value: 'fr-FR', label: '法语（法国）' },
  { value: 'ru-RU', label: '俄语（俄罗斯）' },
  { value: 'de-DE', label: '德语（德国）' },
  { value: 'pt-PT', label: '葡萄牙语' },
  { value: 'ar-AE', label: '阿拉伯语（阿拉伯联合酋长国）' },
  { value: 'it-IT', label: '意大利语（意大利）' },
  { value: 'ja-JP', label: '日语' },
  { value: 'ko-KR', label: '韩语（韩国）' },
  { value: 'id-ID', label: '印度尼西亚语' },
  { value: 'vi-VN', label: '越南语（越南）' },
  { value: 'tr-TR', label: '土耳其语' },
  { value: 'nl-NL', label: '荷兰语（荷兰）' },
  { value: 'uk-UA', label: '乌克兰语（乌克兰）' },
  { value: 'th-TH', label: '泰语（泰国）' },
  { value: 'pl-PL', label: '波兰语' },
  { value: 'ro-RO', label: '罗马尼亚语（罗马尼亚）' },
  { value: 'el-GR', label: '希腊语（希腊）' },
  { value: 'cs-CZ', label: '捷克语（捷克）' },
  { value: 'fi-FI', label: '芬兰语（芬兰）' },
  { value: 'hi-IN', label: '印地语（印度）' },
];
const DEFAULT_VOICE_LANGUAGE_INDEX = 0;
const RESOURCE_REMAINING_KEYS = {
  human: [
    'ai_human_remaining',
    'aiHumanRemaining',
    'aihuman_remaining',
    'aihumanRemaining',
    'human_remaining',
    'humanRemaining',
    'digital_human_remaining',
    'digitalHumanRemaining',
    'virtualman_remaining',
    'virtualmanRemaining',
    'remaining_human',
    'remainingHuman',
    'remaining',
  ],
  voice: [
    'voice_remaining',
    'voiceRemaining',
    'sound_remaining',
    'soundRemaining',
    'audio_remaining',
    'audioRemaining',
    'speaker_remaining',
    'speakerRemaining',
    'remaining_voice',
    'remainingVoice',
    'remaining',
  ],
};
const RESOURCE_LABELS = {
  human: '数字人',
  voice: '声音',
};
const ALL_RESOURCE_REMAINING_KEYS = RESOURCE_REMAINING_KEYS.human.concat(RESOURCE_REMAINING_KEYS.voice);
const WechatSI = null;
const TASK_STATUS_PENDING = 'pending';
const TASK_STATUS_PROCESSING = 'processing';
const TASK_STATUS_SUCCEEDED = 'succeeded';
const TASK_STATUS_FAILED = 'failed';
const TASK_STATUS_PUBLISHED = 'published';
const TASK_STATUS_ALIASES = {
  pending: TASK_STATUS_PENDING,
  待处理: TASK_STATUS_PENDING,
  processing: TASK_STATUS_PROCESSING,
  training: TASK_STATUS_PROCESSING,
  处理中: TASK_STATUS_PROCESSING,
  进行中: TASK_STATUS_PROCESSING,
  训练中: TASK_STATUS_PROCESSING,
  succeed: TASK_STATUS_SUCCEEDED,
  succeeded: TASK_STATUS_SUCCEEDED,
  success: TASK_STATUS_SUCCEEDED,
  completed: TASK_STATUS_SUCCEEDED,
  complete: TASK_STATUS_SUCCEEDED,
  视频生成: TASK_STATUS_SUCCEEDED,
  已完成: TASK_STATUS_SUCCEEDED,
  完成: TASK_STATUS_SUCCEEDED,
  failed: TASK_STATUS_FAILED,
  fail: TASK_STATUS_FAILED,
  error: TASK_STATUS_FAILED,
  失败: TASK_STATUS_FAILED,
  生成失败: TASK_STATUS_FAILED,
  published: TASK_STATUS_PUBLISHED,
  已发布: TASK_STATUS_PUBLISHED,
};

const DEFAULT_HOT_TOPICS = [
  '五一假期后如何快速获客',
  '本地生活门店短视频脚本',
  '普通人做数字人的第一条视频',
  '老板亲自拍视频的替代方案',
  '新店开业如何做同城流量',
  '企业 IP 如何每天稳定更新',
];

const PAGE_CONFIG = {
  human: {
    title: '制作数字人',
    desc: '完成形象视频和授权视频后提交制作',
    videoTitle: '个人形象视频',
    itemTitle: '数字人形象训练',
    itemType: '形象',
  },
  voice: {
    title: '制作声音',
    desc: '录制或上传不超过 2 分钟的清晰声音文件',
    itemTitle: '声音训练',
    itemType: '声音',
  },
  video: {
    title: '制作视频',
    desc: '提交视频制作',
    itemTitle: '视频生成',
    itemType: '视频',
  },
};

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const normalizeTaskStatus = (status = '') => {
  const value = getText(status);
  const key = value.toLowerCase();

  return TASK_STATUS_ALIASES[key] || TASK_STATUS_ALIASES[value] || key;
};

const getItemStatus = (item = {}) =>
  getText(
    item.status ||
      item.train_status ||
      item.trainStatus ||
      item.task_status ||
      item.taskStatus ||
      item.state ||
      item['状态'],
  );

const isCompletedItem = (item = {}) => {
  const status = normalizeTaskStatus(getItemStatus(item));

  return status === TASK_STATUS_SUCCEEDED;
};

const formatDuration = (duration) => {
  const totalSeconds = Math.ceil(Number(duration) || 0);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = `${totalSeconds % 60}`.padStart(2, '0');

  return `${minutes}:${seconds}`;
};

const formatAudioName = (path) => {
  const filePath = getText(path);
  const pieces = filePath.split('/');

  return pieces[pieces.length - 1] || '声音文件';
};

const getPickedFilePath = (file = {}) => getText(file.path || file.tempFilePath || file.filePath || file.localPath);

const getUploadFileName = (filePath, fallback = 'upload.bin') => {
  const path = getText(filePath).split('?')[0];
  const pieces = path.split('/');
  const name = getText(pieces[pieces.length - 1]);
  const safeName = name.replace(/[^\w.-]/g, '_');

  return safeName || fallback;
};

const isVideoFile = (filePath = '') => /\.(mp4|mov|m4v|3gp)$/i.test(getText(filePath).split('?')[0]);

const getLocalFileInfo = (filePath) =>
  new Promise((resolve) => {
    if (!wx.getFileInfo) {
      resolve({});
      return;
    }

    wx.getFileInfo({
      filePath,
      success: resolve,
      fail: () => resolve({}),
    });
  });

const buildUploadFormData = ({ fileName, fileInfo = {}, source = '' }) => ({
  filename: fileName,
  file_name: fileName,
  name: fileName,
  source,
  data_size: fileInfo.size || 0,
});

const compressVideoForUpload = (filePath) =>
  new Promise((resolve, reject) => {
    if (!wx.compressVideo) {
      reject(new Error('当前环境不支持视频转存'));
      return;
    }

    wx.compressVideo({
      src: filePath,
      quality: 'medium',
      success: (res) => {
        if (res.tempFilePath) {
          resolve(res.tempFilePath);
          return;
        }
        reject(new Error('视频转存未返回文件路径'));
      },
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '视频转存失败')),
    });
  });

const saveFileToUploadPath = (filePath) =>
  new Promise((resolve, reject) => {
    if (!wx.saveFile) {
      reject(new Error('当前环境不支持本地文件保存'));
      return;
    }

    wx.saveFile({
      tempFilePath: filePath,
      success: (res) => {
        if (res.savedFilePath) {
          resolve(res.savedFilePath);
          return;
        }
        reject(new Error('本地文件保存未返回路径'));
      },
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '本地文件保存失败')),
    });
  });

const copyFileToUploadPath = ({ filePath, fileName }) =>
  new Promise((resolve, reject) => {
    if (!wx.env || !wx.env.USER_DATA_PATH || !wx.getFileSystemManager) {
      reject(new Error('当前环境不支持本地文件转存'));
      return;
    }

    const fs = wx.getFileSystemManager();
    const ext = getUploadFileName(fileName || filePath)
      .split('.')
      .pop();
    const safeExt = ext && ext !== getUploadFileName(fileName || filePath) ? `.${ext}` : '';
    const destPath = `${wx.env.USER_DATA_PATH}/upload-${Date.now()}-${Math.random().toString(16).slice(2)}${safeExt}`;

    fs.copyFile({
      srcPath: filePath,
      destPath,
      success: () => resolve(destPath),
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '本地文件转存失败')),
    });
  });

const prepareRetryUploadPath = ({ filePath, fileName }) => {
  if (isVideoFile(fileName || filePath)) {
    return compressVideoForUpload(filePath).catch(() =>
      saveFileToUploadPath(filePath).catch(() =>
        copyFileToUploadPath({
          filePath,
          fileName,
        }),
      ),
    );
  }

  return saveFileToUploadPath(filePath).catch(() =>
    copyFileToUploadPath({
      filePath,
      fileName,
    }),
  );
};

const buildAuthorizationLines = (name) => [
  `我是 XXX`,
  '我授权亿秀(喀理)系统',
  '使用视频中的肖像声音',
  '为我生成定制数字人及声音',
  '并在本人亿秀(喀理)系统账号中',
  '创作使用',
];

const getUploadErrorMessage = (data = {}, fallback = '文件上传失败') =>
  getText(data.message || data.msg || data.error || data.detail || data.errMsg) || fallback;

const isNoFilePartError = (data = {}) => /no file part/i.test(getUploadErrorMessage(data, ''));

const getTaskId = (data = {}) => {
  const payload = data.data || data;

  return payload.taskId || payload.task_id || payload.voiceId || payload.voice_id || payload.id || '';
};

const unwrapPayload = (response = {}) => response.data || response;

const getPayload = (response = {}) => {
  let payload = unwrapPayload(response);
  let depth = 0;

  while (payload && !Array.isArray(payload) && payload.data && typeof payload.data === 'object' && depth < 5) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

const parsePlanNumber = (value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;

  const text = getText(value).replace(/,/g, '');

  if (/不限|无限|unlimited/i.test(text)) return Infinity;

  const match = text.match(/-?\d+(?:\.\d+)?/);

  return match ? Number(match[0]) : null;
};

const getNumberByKeys = (item = {}, keys = []) => {
  let index = 0;

  while (index < keys.length) {
    const value = parsePlanNumber(item[keys[index]]);

    if (value !== null) return value;
    index += 1;
  }

  return null;
};

const getUserPlan = (data = {}) => {
  const user = data.user || data.user_info || data.userInfo || {};
  const plan = data.user_plan || data.userPlan || data.plan || user.user_plan || user.userPlan || user.plan;

  if (plan) return plan;
  if (getNumberByKeys(data, ALL_RESOURCE_REMAINING_KEYS) !== null) return data;

  return null;
};

const getResourceRemaining = (plan = {}, type = '') => getNumberByKeys(plan, RESOURCE_REMAINING_KEYS[type] || []);

const getApiList = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.voices)) return payload.voices;
  if (Array.isArray(payload.templates)) return payload.templates;
  if (Array.isArray(payload.video_templates)) return payload.video_templates;
  if (Array.isArray(payload.cover_templates)) return payload.cover_templates;
  if (Array.isArray(payload.materials)) return payload.materials;

  return [];
};

const getOptionId = (item = {}) =>
  getText(
    item.virtualmanId ||
      item.virtualmanid ||
      item.virtualman_id ||
      item.aihumanId ||
      item.aihumanid ||
      item.ai_human_id ||
      item.aihuman_id ||
      item.speakerId ||
      item.speaker_id ||
      item.voiceId ||
      item.voice_id ||
      item.templateId ||
      item.template_id ||
      item.materialId ||
      item.material_id ||
      item.id ||
      item.taskId ||
      item.task_id ||
      item.value ||
      item.code,
  );

const getOptionTitle = (item = {}, fallback = '未命名') =>
  getText(item.custom_tag || item.name || item.nickname || item.title || item.label || item.desc) || fallback;

const getOptionValue = (item = {}) => getText(item.value || item.code || item.key || getOptionId(item) || item.name);

const formatApiUrl = (url) => {
  const fileUrl = getText(url);

  if (fileUrl.indexOf('/') === 0) return buildApiUrl(fileUrl);
  return fileUrl;
};

const mapSelectableOption = (item, index, fallbackTitle) => {
  const option = item || {};
  const id = getOptionId(option) || `${fallbackTitle}-${index}`;

  return {
    id,
    value: getOptionValue(option) || id,
    title: getOptionTitle(option, fallbackTitle),
    desc: getText(
      option.status || option.scene || option.type || option.updatedAt || option.created_at || option.createdAt,
    ),
    url: formatApiUrl(
      option.url ||
        option.coverUrl ||
        option.cover_url ||
        option.demoUrl ||
        option.demo_url ||
        option.videoUrl ||
        option.video_url ||
        option.file_url ||
        option.fileUrl,
    ),
    raw: option,
  };
};

const getMaterialType = (name = '') => {
  const fileName = getText(name).toLowerCase();

  if (/\.(png|jpg|jpeg|gif|webp)$/.test(fileName)) return 'image';
  if (/\.(mp3|wav|m4a|aac)$/.test(fileName)) return 'audio';

  return 'video';
};

const getMaterialName = (path) => {
  const filePath = getText(path);
  const pieces = filePath.split('/');

  return pieces[pieces.length - 1] || `素材-${Date.now()}`;
};

const stripDefaultScriptPrompt = (prompt = '') => {
  let topicText = '';
  const hotTopicPromptLinePattern = new RegExp(`^请围绕${'热点'}话题「([^」]*)」`);
  const outputLinePattern = new RegExp(`^输出${'请包含'}`);
  const categoryLinePattern = new RegExp(`^热点${'分类'}：`);
  const summaryLinePattern = new RegExp(`^热点${'摘要'}：`);
  const lines = getText(prompt)
    .split(/\r?\n/)
    .map((line) => getText(line))
    .filter(Boolean)
    .filter((line) => {
      const topicMatch = line.match(hotTopicPromptLinePattern);

      if (topicMatch) {
        const [, matchedTopic] = topicMatch;

        topicText = matchedTopic;
        return false;
      }

      return (
        !/^先进行.*全网搜索.*底层逻辑/.test(line) &&
        !outputLinePattern.test(line) &&
        !/^文案要适合/.test(line) &&
        !categoryLinePattern.test(line) &&
        !summaryLinePattern.test(line)
      );
    });

  return lines.join('\n') || topicText;
};

const buildFallbackScript = (prompt) => {
  const topic = getText(prompt) || DEFAULT_HOT_TOPICS[0];

  return {
    title: `${topic}`,
    topic,
    content: `开场：今天聊一个很多商家都关心的问题，${topic}。\n痛点：很多人不是没有产品，而是不知道怎么把价值讲清楚。\n方案：用一个真实场景切入，先说用户遇到的问题，再给出简单可执行的建议。\n结尾：如果你也想把自己的服务讲得更清楚，可以从这一条视频开始。`,
  };
};

const normalizeScriptResult = (response, prompt) => {
  const payload = getPayload(response);
  const fallback = buildFallbackScript(prompt);

  return {
    title: getText(payload.title || payload.scriptTitle) || fallback.title,
    topic: getText(payload.topic || payload.tags || payload.tag) || fallback.topic,
    content: getText(payload.content || payload.script || payload.text || payload.answer) || fallback.content,
  };
};

const buildVoiceName = (audioFile = {}) => {
  const customTag = getText(audioFile.customTag);

  if (customTag) return customTag.slice(0, 24);

  const userInfo = wx.getStorageSync('user_info') || {};
  const nickname = getText(userInfo.nickname || userInfo.name);
  const baseName = nickname
    ? `${nickname}的声音`
    : getText(audioFile.customTag) || getText(audioFile.name).replace(/\.[^.]+$/, '') || '我的声音';

  return baseName.slice(0, 24);
};

const getUploadedFileUrl = (data = {}) => {
  const pickUrl = (payload = {}) => {
    if (Array.isArray(payload)) return payload.map(pickUrl).find(Boolean) || '';
    if (typeof payload === 'string') return payload;
    if (!payload || typeof payload !== 'object') return '';

    return (
      payload.url ||
      payload.filepath ||
      payload.file_path ||
      payload.full_path ||
      payload.fullPath ||
      payload.file_url ||
      payload.fileUrl ||
      payload.audio_url ||
      payload.audioUrl ||
      payload.oss_url ||
      payload.ossUrl ||
      payload.object_url ||
      payload.objectUrl ||
      payload.download_url ||
      payload.downloadUrl ||
      payload.uri ||
      payload.src ||
      payload.path
    );
  };
  const payload = data && data.data !== undefined ? data.data : data;

  if (typeof payload === 'string') return formatApiUrl(payload);

  const nestedPayload = payload && typeof payload === 'object' ? payload.data : null;
  const file = payload && typeof payload === 'object' ? payload.file || payload.result || {} : {};

  return formatApiUrl(pickUrl(payload) || pickUrl(nestedPayload) || pickUrl(file));
};

const getUploadedFilepath = (data = {}) => {
  const payload = data && data.data !== undefined ? data.data : data;
  const nestedPayload = payload && typeof payload === 'object' ? payload.data : null;

  return formatApiUrl(getText(payload && payload.filepath) || getText(nestedPayload && nestedPayload.filepath));
};

const getDurationFromUrl = (url) => {
  const matched = getText(url).match(/durationTime=(\d+)/);

  if (!matched) return 0;
  return Math.ceil(Number(matched[1]) / 1000);
};

const getAuthVideoEmptyText = ({ selectionMode, allowUpload }) => {
  if (selectionMode === 'choose') return '请选择一个团队授权视频';
  if (allowUpload) return '暂无团队授权视频，点击上传';

  return '暂无可用的团队授权视频';
};

Page({
  data: {
    type: 'human',
    title: PAGE_CONFIG.human.title,
    desc: PAGE_CONFIG.human.desc,
    videoTitle: PAGE_CONFIG.human.videoTitle,
    userName: '',
    video: null,
    authorizationVideo: null,
    authVideoOptions: [],
    authVideoSelectionMode: 'upload',
    allowAuthVideoUpload: true,
    authVideoEmptyText: '暂无团队授权视频，请上传',
    isAuthVideoDropdownOpen: false,
    isLoadingAuthVideo: false,
    audioFile: null,
    voiceLanguageOptions: VOICE_LANGUAGE_OPTIONS,
    voiceLanguageIndex: DEFAULT_VOICE_LANGUAGE_INDEX,
    voiceLanguageLabel: VOICE_LANGUAGE_OPTIONS[DEFAULT_VOICE_LANGUAGE_INDEX].label,
    voiceLanguageValue: VOICE_LANGUAGE_OPTIONS[DEFAULT_VOICE_LANGUAGE_INDEX].value,
    isRecording: false,
    recordingText: '0:00',
    isPromptRecording: false,
    promptRecordingText: '0:00',
    recognizedPromptText: '',
    humanTaskId: '',
    voiceTaskId: '',
    prompt: '',
    hotTopics: DEFAULT_HOT_TOPICS,
    chatInput: '',
    chatMessages: [
      {
        role: 'ai',
        content: '想做哪类视频？可以点一个热门话题，也可以直接输入你的产品、场景或活动。',
      },
    ],
    generatedTitle: '',
    generatedTopic: '',
    generatedContent: '',
    videoStep: 'script',
    isGeneratingScript: false,
    isLoadingVideoResources: false,
    humanOptions: [],
    voiceOptions: [],
    templateOptions: [],
    coverOptions: [],
    materialOptions: [],
    selectedHumanId: '',
    selectedVoiceId: '',
    selectedTemplate: '',
    selectedCover: '',
    selectedMaterialIds: [],
    selectedMaterialUrls: [],
    speed: 1,
    authorizationLines: buildAuthorizationLines(''),
    voiceprintAgreementChecked: false,
    isUploadingMedia: false,
    isSubmitting: false,
    canSubmit: false,
  },

  recorderManager: null,
  speechManager: null,
  lastRecognizedText: '',
  recordMode: '',
  recordStartedAt: 0,
  recordTimer: null,
  quotaModalVisible: false,

  onLoad(options) {
    if (!requireLogin()) return;

    const type = PAGE_CONFIG[options.type] ? options.type : 'human';
    const config = PAGE_CONFIG[type];

    this.setData({
      type,
      title: config.title,
      desc: config.desc,
      videoTitle: config.videoTitle || '',
      voiceprintAgreementChecked: false,
      voiceLanguageIndex: DEFAULT_VOICE_LANGUAGE_INDEX,
      voiceLanguageLabel: VOICE_LANGUAGE_OPTIONS[DEFAULT_VOICE_LANGUAGE_INDEX].label,
      voiceLanguageValue: VOICE_LANGUAGE_OPTIONS[DEFAULT_VOICE_LANGUAGE_INDEX].value,
    });
    preloadSubscribeMessageTemplates({
      type: type === 'human' ? 'digitalHuman' : type,
      title: config.title,
    });
    this.initRecorder();
    if (type === 'video') {
      this.loadVideoDraft();
    }
    if (type === 'human') {
      this.loadTeamAuthVideos();
    }
    this.updateSubmitState();
    this.loadHotTopics();
    if (type === 'human' || type === 'voice') {
      this.ensureResourceQuota(type);
    }
  },

  async loadHotTopics() {
    try {
      const res = await request(HOT_TOPICS_API, 'GET', {});
      const data = res.data || {};
      const topics = data.data || data.topics || data.hotTopics || [];
      if (topics.length > 0) {
        this.setData({
          hotTopics: topics,
        });
      }
    } catch (err) {
      this.setData({
        hotTopics: DEFAULT_HOT_TOPICS,
      });
    }
  },

  async loadTeamAuthVideos() {
    this.setData({
      isLoadingAuthVideo: true,
    });

    try {
      const response = await request(AUTH_VIDEO_URL, 'GET');
      const library = getAuthVideoLibrary(response);

      this.setData({
        authorizationVideo: library.selectedVideo,
        authVideoOptions: library.videos,
        authVideoSelectionMode: library.selectionMode,
        allowAuthVideoUpload: library.allowUpload,
        authVideoEmptyText: getAuthVideoEmptyText(library),
        isAuthVideoDropdownOpen: false,
        isLoadingAuthVideo: false,
      });
    } catch (err) {
      this.setData({
        authorizationVideo: null,
        authVideoOptions: [],
        authVideoSelectionMode: 'upload',
        allowAuthVideoUpload: true,
        authVideoEmptyText: '授权视频读取失败，可上传新视频',
        isAuthVideoDropdownOpen: false,
        isLoadingAuthVideo: false,
      });
    }
    this.updateSubmitState();
  },

  loadVideoDraft() {
    const draft = wx.getStorageSync('video_creation_draft') || {};

    this.setData({
      generatedTitle: getText(draft.title || draft.generatedTitle),
      generatedTopic: getText(draft.topic || draft.generatedTopic),
      generatedContent: getText(draft.content || draft.generatedContent),
    });
  },

  async getCurrentUserPlan() {
    const localInfo = wx.getStorageSync('user_info') || {};
    const localPlan = getUserPlan(localInfo);

    if (!wx.getStorageSync('access_token')) return localPlan;

    try {
      const response = await request(USER_INFO_URL, 'GET');
      const payload = getPayload(response) || {};
      const remotePlan = getUserPlan(payload) || localPlan;

      if (remotePlan) {
        wx.setStorageSync('user_info', {
          ...localInfo,
          ...payload,
          user_plan: remotePlan,
          userPlan: remotePlan,
        });
      }

      return remotePlan;
    } catch (err) {
      return localPlan;
    }
  },

  async ensureResourceQuota(type = this.data.type) {
    if (type !== 'human' && type !== 'voice') return true;

    const plan = await this.getCurrentUserPlan();
    const remaining = getResourceRemaining(plan || {}, type);

    if (remaining === null || remaining >= 1) return true;

    this.showPlanPurchasePrompt(type);
    return false;
  },

  showPlanPurchasePrompt(type = this.data.type) {
    if (this.quotaModalVisible) return;

    const label = RESOURCE_LABELS[type] || '权益';

    this.quotaModalVisible = true;
    wx.showModal({
      title: `${label}次数不足`,
      content: `当前${label}剩余次数不足，请购买套餐后再继续。`,
      confirmText: '去购买',
      cancelText: '稍后',
      success: (res) => {
        if (!res.confirm) return;

        wx.navigateTo({
          url: PLAN_PURCHASE_PATH,
        });
      },
      complete: () => {
        this.quotaModalVisible = false;
      },
    });
  },

  onUnload() {
    this.clearRecordTimer();
    if (this.data.isRecording && this.recorderManager) {
      this.recorderManager.stop();
    }
    if (this.data.isPromptRecording && this.speechManager) {
      this.speechManager.stop();
    }
  },

  onNameChange(e) {
    const userName = getText(e.detail.value);

    this.setData({
      userName,
      authorizationLines: buildAuthorizationLines(userName),
    });
    this.updateSubmitState();
  },

  onHumanTaskIdChange(e) {
    this.setData({
      humanTaskId: getText(e.detail.value),
    });
    this.updateSubmitState();
  },

  onVoiceTaskIdChange(e) {
    this.setData({
      voiceTaskId: getText(e.detail.value),
    });
    this.updateSubmitState();
  },

  onPromptChange(e) {
    this.setData({
      prompt: getText(e.detail.value),
    });
    this.updateSubmitState();
  },

  recordProfileVideo() {
    this.selectVideo({
      field: 'video',
      source: 'camera',
    });
  },

  chooseProfileVideo() {
    this.chooseLocalVideo({
      field: 'video',
    });
  },

  recordAuthorizationVideo() {
    if (!this.data.allowAuthVideoUpload) {
      this.showToast('当前不允许上传授权视频');
      return;
    }

    this.selectVideo({
      field: 'authorizationVideo',
      source: 'camera',
    });
  },

  chooseAuthorizationVideo() {
    if (!this.data.allowAuthVideoUpload) {
      this.showToast('当前不允许上传授权视频');
      return;
    }

    this.chooseLocalVideo({
      field: 'authorizationVideo',
    });
  },

  selectSavedAuthVideo(e) {
    const { key } = e.currentTarget.dataset;
    const authorizationVideo = this.data.authVideoOptions.find((item) => item.key === key);

    if (!authorizationVideo) return;

    this.setData({
      authorizationVideo,
      authVideoOptions: selectAuthVideo(this.data.authVideoOptions, key),
      isAuthVideoDropdownOpen: false,
    });
    this.updateSubmitState();
  },

  toggleAuthVideoDropdown() {
    if (!this.data.authVideoOptions.length) return;

    this.setData({
      isAuthVideoDropdownOpen: !this.data.isAuthVideoDropdownOpen,
    });
  },

  handleAuthVideoEmptyTap() {
    if (this.data.authVideoOptions.length) {
      this.setData({
        isAuthVideoDropdownOpen: true,
      });
      return;
    }

    this.chooseAuthorizationVideo();
  },

  chooseVideo(e) {
    const { source, field = 'video' } = e.currentTarget.dataset;

    this.selectVideo({
      field,
      source,
    });
  },

  selectVideo({ source, field }) {
    const sourceType = source === 'camera' ? ['camera'] : ['album'];

    if (source === 'camera') {
      this.ensureCameraPermission()
        .then(() => {
          this.chooseVideoByApi({
            field,
            sourceType,
          });
        })
        .catch((err) => {
          this.showToast(err.message || '请开启摄像头权限');
        });
      return;
    }

    this.chooseMediaVideo({
      field,
      sourceType,
    });
  },

  chooseVideoByApi({ field, sourceType, source = MEDIA_SOURCE_RECORD }) {
    wx.chooseVideo({
      sourceType,
      maxDuration: VIDEO_PICKER_MAX_DURATION,
      camera: 'front',
      compressed: true,
      success: (res) => {
        this.setSelectedVideo({
          field,
          filePath: res.tempFilePath,
          source,
          duration: res.duration,
          size: res.size,
        });
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        if (wx.chooseMedia) {
          this.chooseMediaVideo({
            field,
            sourceType,
            source,
          });
          return;
        }
        if (source === MEDIA_SOURCE_LOCAL) {
          this.chooseLocalVideoFile({
            field,
          });
          return;
        }
        this.showVideoSelectError(err);
      },
    });
  },

  ensureCameraPermission() {
    return new Promise((resolve, reject) => {
      wx.getSetting({
        success: ({ authSetting = {} }) => {
          if (authSetting['scope.camera']) {
            resolve();
            return;
          }

          if (authSetting['scope.camera'] === false) {
            this.openCameraSetting(resolve, reject);
            return;
          }

          wx.authorize({
            scope: 'scope.camera',
            success: resolve,
            fail: () => {
              reject(new Error('请开启摄像头权限'));
            },
          });
        },
        fail: () => {
          reject(new Error('权限状态读取失败'));
        },
      });
    });
  },

  openCameraSetting(resolve, reject) {
    wx.showModal({
      title: '需要摄像头权限',
      content: '录制数字人形象和授权视频需要使用摄像头，请在设置中开启权限。',
      confirmText: '去设置',
      success: (modalRes) => {
        if (!modalRes.confirm) {
          reject(new Error('请开启摄像头权限'));
          return;
        }

        wx.openSetting({
          success: (settingRes) => {
            if (settingRes.authSetting && settingRes.authSetting['scope.camera']) {
              resolve();
              return;
            }
            reject(new Error('请开启摄像头权限'));
          },
          fail: () => {
            reject(new Error('打开权限设置失败'));
          },
        });
      },
      fail: () => {
        reject(new Error('请开启摄像头权限'));
      },
    });
  },

  chooseMediaVideo({ field, sourceType, source }) {
    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType,
      maxDuration: MEDIA_PICKER_MAX_DURATION,
      camera: 'front',
      success: (res) => {
        const video = res.tempFiles && res.tempFiles[0];

        if (!video) return;
        const filePath = getPickedFilePath(video);

        this.setSelectedVideo({
          field,
          filePath,
          source: source === MEDIA_SOURCE_RECORD ? MEDIA_SOURCE_RECORD : MEDIA_SOURCE_LOCAL,
          name: video.name || getUploadFileName(filePath, 'video.mp4'),
          duration: video.duration,
          size: video.size,
        });
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        this.showVideoSelectError(err);
      },
    });
  },

  chooseLocalVideo({ field }) {
    if (wx.chooseMedia) {
      this.chooseMediaVideo({
        field,
        sourceType: ['album'],
        source: MEDIA_SOURCE_LOCAL,
      });
      return;
    }
    if (wx.chooseVideo) {
      this.chooseVideoByApi({
        field,
        sourceType: ['album'],
        source: MEDIA_SOURCE_LOCAL,
      });
      return;
    }

    this.chooseLocalVideoFile({
      field,
    });
  },

  chooseLocalVideoFile({ field }) {
    if (!wx.chooseMessageFile) {
      this.showToast('当前环境不支持选择视频');
      return;
    }

    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['mp4', 'mov', 'm4v', '3gp'],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        const filePath = getPickedFilePath(file);

        if (!filePath) {
          this.showToast('视频文件读取失败');
          return;
        }

        const videoInfo = await this.getVideoInfo(filePath);

        this.setSelectedVideo({
          field,
          filePath,
          source: MEDIA_SOURCE_LOCAL,
          name: (file && file.name) || getUploadFileName(filePath, 'video.mp4'),
          duration: videoInfo.duration || (file && file.duration) || 0,
          size: (file && file.size) || videoInfo.size || 0,
        });
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        this.showToast('视频选择失败');
      },
    });
  },

  getVideoInfo(filePath) {
    return new Promise((resolve) => {
      if (!wx.getVideoInfo) {
        resolve({});
        return;
      }

      wx.getVideoInfo({
        src: filePath,
        success: resolve,
        fail: () => resolve({}),
      });
    });
  },

  setSelectedVideo({ field, filePath, source, name, duration, size, url = '' }) {
    if (!filePath) {
      this.showToast('视频文件读取失败');
      return;
    }
    if (duration && duration > MAX_VIDEO_DURATION) {
      this.showToast('视频不能超过 2 分钟');
      return;
    }

    this.setData({
      [field]: {
        path: filePath,
        name: name || getUploadFileName(filePath, 'video.mp4'),
        source: source || MEDIA_SOURCE_LOCAL,
        url,
        duration: duration || 0,
        durationText: duration ? formatDuration(duration) : '待识别',
        size: size || 0,
        saved: false,
      },
    });
    if (field === 'authorizationVideo') {
      this.setData({
        authVideoOptions: selectAuthVideo(this.data.authVideoOptions),
        isAuthVideoDropdownOpen: false,
      });
    }
    this.updateSubmitState();
  },

  async uploadSelectedVideo({ field, filePath, fileName }) {
    if (!filePath) {
      this.showToast('视频文件读取失败');
      return;
    }

    this.setData({
      isUploadingMedia: true,
    });
    this.updateSubmitState();
    wx.showLoading({
      title: '正在上传',
    });

    try {
      const uploadRes = await this.uploadMediaFile({
        filePath,
        fileName,
        source: MEDIA_SOURCE_LOCAL,
        failMessage: field === 'authorizationVideo' ? '授权视频上传失败' : '形象视频上传失败',
      });
      const url = getUploadedFileUrl(uploadRes);

      if (!url) {
        throw new Error('视频上传未返回 URL');
      }

      this.setData({
        [`${field}.url`]: url,
      });
      this.showToast('视频已上传');
    } catch (err) {
      this.setData({
        [field]: null,
      });
      this.showToast(err.message || '视频上传失败');
    } finally {
      wx.hideLoading();
      this.setData({
        isUploadingMedia: false,
      });
      this.updateSubmitState();
    }
  },

  isCancelError(err) {
    return err && err.errMsg && err.errMsg.indexOf('cancel') > -1;
  },

  showVideoSelectError(err) {
    const message = err && (err.errMsg || err.message);

    if (message && message.indexOf('auth') > -1) {
      this.showToast('请开启摄像头或相册权限');
      return;
    }
    this.showToast('视频选择失败');
  },

  removeProfileVideo() {
    this.clearVideo('video');
  },

  removeAuthorizationVideo() {
    this.clearVideo('authorizationVideo');
  },

  removeVideo(e) {
    const { field = 'video' } = e.currentTarget.dataset;

    this.clearVideo(field);
  },

  clearVideo(field) {
    this.setData({
      [field]: null,
    });
    this.updateSubmitState();
  },

  initRecorder() {
    if (this.recorderManager) return;

    this.recorderManager = wx.getRecorderManager();
    this.recorderManager.onStop((res) => {
      this.clearRecordTimer();
      const duration = Math.min(
        Math.ceil((res.duration || Date.now() - this.recordStartedAt) / 1000),
        MAX_AUDIO_DURATION,
      );

      this.recordMode = '';
      this.setData({
        isRecording: false,
        recordingText: '0:00',
        audioFile: {
          path: res.tempFilePath,
          name: '录音文件.mp3',
          source: MEDIA_SOURCE_RECORD,
          url: '',
          duration,
          durationText: formatDuration(duration),
          size: res.fileSize || 0,
        },
      });
      this.updateSubmitState();
    });
    this.recorderManager.onError(() => {
      this.clearRecordTimer();
      this.recordMode = '';
      this.setData({
        isRecording: false,
        recordingText: '0:00',
        isPromptRecording: false,
        promptRecordingText: '0:00',
      });
      this.showToast('录音失败，请重试');
    });
  },

  initSpeechRecognition() {
    if (this.speechManager || !WechatSI || !WechatSI.getRecordRecognitionManager) return;

    this.speechManager = WechatSI.getRecordRecognitionManager();
    this.speechManager.onRecognize = (res) => {
      const text = getText(res && res.result);

      if (!text) return;
      this.lastRecognizedText = text;
      this.setData({
        chatInput: text,
        recognizedPromptText: text,
      });
    };
    this.speechManager.onStop = (res) => {
      const text = getText((res && res.result) || this.lastRecognizedText || this.data.recognizedPromptText);

      this.clearRecordTimer();
      this.recordMode = '';
      this.setData({
        isPromptRecording: false,
        promptRecordingText: '0:00',
      });
      this.lastRecognizedText = '';

      if (!text) {
        this.showToast('没有识别到文字，请重试');
        return;
      }

      this.setData({
        chatInput: text,
      });
      this.generateScriptFromPrompt(text);
    };
    this.speechManager.onError = () => {
      this.clearRecordTimer();
      this.recordMode = '';
      this.lastRecognizedText = '';
      this.setData({
        isPromptRecording: false,
        promptRecordingText: '0:00',
      });
      this.showToast('语音识别失败，请重试');
    };
  },

  startRecording() {
    if (this.data.isRecording) return;

    this.ensureRecordPermission()
      .then(() => {
        this.startRecorder('voiceTrain');
      })
      .catch((err) => {
        this.showToast(err.message || '请开启麦克风权限');
      });
  },

  startPromptRecording() {
    if (this.data.isPromptRecording) return;

    if (!this.speechManager) {
      this.showToast('语音识别插件未初始化');
      return;
    }

    this.ensureRecordPermission()
      .then(() => {
        this.startSpeechRecognition();
      })
      .catch((err) => {
        this.showToast(err.message || '请开启麦克风权限');
      });
  },

  startSpeechRecognition() {
    this.recordMode = 'scriptPrompt';
    this.lastRecognizedText = '';
    this.recordStartedAt = Date.now();
    this.setData({
      isPromptRecording: true,
      promptRecordingText: '0:00',
      chatInput: '',
      recognizedPromptText: '',
    });
    this.startRecordTimer();
    this.speechManager.start({
      lang: 'zh_CN',
    });
  },

  startRecorder(mode) {
    const isPrompt = mode === 'scriptPrompt';

    this.recordMode = mode;
    this.recordStartedAt = Date.now();
    this.setData({
      [isPrompt ? 'isPromptRecording' : 'isRecording']: true,
      [isPrompt ? 'promptRecordingText' : 'recordingText']: '0:00',
    });
    this.startRecordTimer();
    this.recorderManager.start({
      duration: MAX_AUDIO_DURATION * 1000,
      sampleRate: 16000,
      numberOfChannels: 1,
      encodeBitRate: 48000,
      format: 'mp3',
    });
  },

  ensureRecordPermission() {
    return new Promise((resolve, reject) => {
      wx.getSetting({
        success: ({ authSetting = {} }) => {
          if (authSetting['scope.record']) {
            resolve();
            return;
          }

          if (authSetting['scope.record'] === false) {
            this.openRecordSetting(resolve, reject);
            return;
          }

          wx.authorize({
            scope: 'scope.record',
            success: resolve,
            fail: () => {
              reject(new Error('请开启麦克风权限'));
            },
          });
        },
        fail: () => {
          reject(new Error('权限状态读取失败'));
        },
      });
    });
  },

  openRecordSetting(resolve, reject) {
    wx.showModal({
      title: '需要麦克风权限',
      content: '语音输入和声音录制需要使用麦克风，请在设置中开启权限。',
      confirmText: '去设置',
      success: (modalRes) => {
        if (!modalRes.confirm) {
          reject(new Error('请开启麦克风权限'));
          return;
        }

        wx.openSetting({
          success: (settingRes) => {
            if (settingRes.authSetting && settingRes.authSetting['scope.record']) {
              resolve();
              return;
            }
            reject(new Error('请开启麦克风权限'));
          },
          fail: () => {
            reject(new Error('打开权限设置失败'));
          },
        });
      },
      fail: () => {
        reject(new Error('请开启麦克风权限'));
      },
    });
  },

  stopRecording() {
    if (!this.data.isRecording || !this.recorderManager) return;
    this.recorderManager.stop();
  },

  stopPromptRecording() {
    if (!this.data.isPromptRecording || !this.speechManager) return;
    this.speechManager.stop();
  },

  startRecordTimer() {
    this.clearRecordTimer();
    this.recordTimer = setInterval(() => {
      const limit = this.recordMode === 'scriptPrompt' ? SPEECH_RECOGNITION_DURATION : MAX_AUDIO_DURATION;
      const seconds = Math.min(Math.floor((Date.now() - this.recordStartedAt) / 1000), limit);
      const key = this.recordMode === 'scriptPrompt' ? 'promptRecordingText' : 'recordingText';

      this.setData({
        [key]: formatDuration(seconds),
      });

      if (seconds >= limit) {
        if (this.recordMode === 'scriptPrompt') {
          this.stopPromptRecording();
        } else {
          this.stopRecording();
        }
      }
    }, 500);
  },

  clearRecordTimer() {
    if (!this.recordTimer) return;
    clearInterval(this.recordTimer);
    this.recordTimer = null;
  },

  chooseAudioFile() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['mp3', 'wav', 'm4a', 'aac'],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        const filePath = getPickedFilePath(file);

        if (!filePath) {
          this.showToast('声音文件读取失败');
          return;
        }

        try {
          const duration = await this.getAudioDuration(filePath);

          if (duration && duration > MAX_AUDIO_DURATION) {
            this.showToast('声音不能超过 2 分钟');
            return;
          }

          this.setData({
            audioFile: {
              path: filePath,
              name: file.name || formatAudioName(filePath),
              source: MEDIA_SOURCE_LOCAL,
              url: '',
              duration,
              durationText: duration ? formatDuration(duration) : '待识别',
              size: file.size || 0,
            },
          });
          this.updateSubmitState();
          await this.uploadSelectedAudio({
            filePath,
            fileName: file.name || formatAudioName(filePath),
          });
        } catch (err) {
          this.showToast(err.message || '声音文件读取失败');
        }
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') > -1) return;
        this.showToast('声音文件选择失败');
      },
    });
  },

  getAudioDuration(filePath) {
    return new Promise((resolve) => {
      const audio = wx.createInnerAudioContext();
      let settled = false;
      const finish = (duration = 0) => {
        if (settled) return;
        settled = true;
        audio.destroy();
        resolve(Math.ceil(duration || 0));
      };

      audio.src = filePath;
      audio.onCanplay(() => {
        setTimeout(() => {
          finish(audio.duration);
        }, 300);
      });
      audio.onError(() => {
        finish(0);
      });
      setTimeout(() => {
        finish(audio.duration);
      }, 1200);
    });
  },

  async uploadSelectedAudio({ filePath, fileName }) {
    if (!filePath) {
      this.showToast('声音文件读取失败');
      return;
    }

    this.setData({
      isUploadingMedia: true,
    });
    this.updateSubmitState();
    wx.showLoading({
      title: '正在上传',
    });

    try {
      const uploadRes = await this.uploadMediaFile({
        filePath,
        fileName,
        source: MEDIA_SOURCE_LOCAL,
        failMessage: '声音上传失败',
      });
      const url = getUploadedFileUrl(uploadRes);

      if (!url) {
        throw new Error('声音上传未返回 URL');
      }

      this.setData({
        'audioFile.url': url,
      });
      this.showToast('声音已上传');
    } catch (err) {
      this.setData({
        audioFile: null,
      });
      this.showToast(err.message || '声音上传失败');
    } finally {
      wx.hideLoading();
      this.setData({
        isUploadingMedia: false,
      });
      this.updateSubmitState();
    }
  },

  removeAudioFile() {
    this.setData({
      audioFile: null,
    });
    this.updateSubmitState();
  },

  onChatInputChange(e) {
    this.setData({
      chatInput: getText(e.detail.value),
    });
  },

  onGeneratedTitleChange(e) {
    this.setData({
      generatedTitle: getText(e.detail.value),
    });
    this.updateSubmitState();
  },

  onGeneratedTopicChange(e) {
    this.setData({
      generatedTopic: getText(e.detail.value),
    });
  },

  onGeneratedContentChange(e) {
    this.setData({
      generatedContent: getText(e.detail.value),
    });
    this.updateSubmitState();
  },

  onHotTopicTap(e) {
    const { topic } = e.currentTarget.dataset;

    this.generateScriptFromPrompt(topic);
  },

  sendChatPrompt() {
    const prompt = getText(this.data.chatInput);

    if (!prompt) {
      this.showToast('请输入想制作的视频内容');
      return;
    }
    this.generateScriptFromPrompt(prompt);
  },

  appendChatMessage(message) {
    this.setData({
      chatMessages: this.data.chatMessages.concat(message),
    });
  },

  async generateScriptFromPrompt(prompt) {
    if (this.data.isGeneratingScript) return;
    const cleanPrompt = stripDefaultScriptPrompt(prompt);

    if (!cleanPrompt) {
      this.showToast('请输入想制作的视频内容');
      return;
    }

    this.appendChatMessage({
      role: 'user',
      content: cleanPrompt,
    });
    this.setData({
      chatInput: '',
      isGeneratingScript: true,
    });

    try {
      const script = await this.requestScriptGeneration(cleanPrompt);

      this.setData({
        generatedTitle: script.title,
        generatedTopic: script.topic,
        generatedContent: script.content,
      });
      this.appendChatMessage({
        role: 'ai',
        content: `已生成《${script.title}》，你可以直接确认，也可以继续修改。`,
      });
      this.updateSubmitState();
    } catch (err) {
      const script = buildFallbackScript(cleanPrompt);

      this.setData({
        generatedTitle: script.title,
        generatedTopic: script.topic,
        generatedContent: script.content,
      });
      this.appendChatMessage({
        role: 'ai',
        content: '暂时没有连接到文案生成接口，已先生成一版可编辑文案。',
      });
      this.updateSubmitState();
    } finally {
      this.setData({
        isGeneratingScript: false,
      });
    }
  },

  requestScriptGeneration(prompt, index = 0) {
    const endpoint = SCRIPT_GENERATE_ENDPOINTS[index];
    const requestPrompt = stripDefaultScriptPrompt(prompt);

    if (!endpoint) return Promise.resolve(buildFallbackScript(requestPrompt));

    return request(endpoint, 'POST', {
      prompt: requestPrompt,
      topic: getText(requestPrompt),
      scene: 'digital_human_video',
    })
      .then((res) => normalizeScriptResult(res, requestPrompt))
      .catch(() => this.requestScriptGeneration(prompt, index + 1));
  },

  confirmScript() {
    if (!getText(this.data.generatedTitle) || !getText(this.data.generatedContent)) {
      this.showToast('请先生成或填写文案');
      return;
    }

    this.setData({
      videoStep: 'settings',
    });
    this.loadVideoResources();
    this.updateSubmitState();
  },

  backToScript() {
    this.setData({
      videoStep: 'script',
    });
  },

  backToVideoChat() {
    wx.navigateBack();
  },

  async loadVideoResources() {
    if (this.data.isLoadingVideoResources) return;

    this.setData({
      isLoadingVideoResources: true,
    });

    const empty = { data: { data: [] } };
    const safeGet = (url, data = {}) => request(url, 'GET', data).catch(() => empty);

    const [humanRes, voiceRes, templateRes, coverRes, materialRes] = await Promise.all([
      safeGet(HUMAN_LIST_URL, { page: 1, page_size: VIDEO_RESOURCE_PAGE_SIZE }),
      safeGet(VOICE_LIST_URL, { page: 1, page_size: VIDEO_RESOURCE_PAGE_SIZE }),
      safeGet(TEMPLATE_LIST_URL, { pageSize: VIDEO_RESOURCE_PAGE_SIZE, scene: VIDEO_TEMPLATE_SCENE }),
      safeGet(COVER_TEMPLATE_LIST_URL),
      safeGet(MATERIAL_LIST_URL, { page: 1, page_size: VIDEO_RESOURCE_PAGE_SIZE }),
    ]);

    const humanOptions = getApiList(humanRes)
      .filter(isCompletedItem)
      .map((item, index) => mapSelectableOption(item, index, '数字人'));
    const voiceOptions = getApiList(voiceRes)
      .filter(isCompletedItem)
      .map((item, index) => mapSelectableOption(item, index, '声音'));
    const templateOptions = getApiList(templateRes).map((item, index) => mapSelectableOption(item, index, '包装模板'));
    const coverOptions = getApiList(coverRes).map((item, index) => mapSelectableOption(item, index, '封面'));
    const materialOptions = getApiList(materialRes).map((item, index) => mapSelectableOption(item, index, '素材'));

    this.setData({
      humanOptions,
      voiceOptions,
      templateOptions,
      coverOptions,
      materialOptions,
      isLoadingVideoResources: false,
    });
  },

  selectHumanOption(e) {
    this.setData({
      selectedHumanId: e.currentTarget.dataset.id,
    });
    this.updateSubmitState();
  },

  selectVoiceOption(e) {
    this.setData({
      selectedVoiceId: e.currentTarget.dataset.id,
    });
    this.updateSubmitState();
  },

  selectTemplateOption(e) {
    this.setData({
      selectedTemplate: e.currentTarget.dataset.value,
    });
  },

  selectCoverOption(e) {
    this.setData({
      selectedCover: e.currentTarget.dataset.value,
    });
  },

  onSpeedChange(e) {
    const speed = Math.min(Math.max(Number(e.detail.value) || 1, 0.1), 1.9);

    this.setData({
      speed,
    });
    this.updateSubmitState();
  },

  toggleMaterialOption(e) {
    const { id, url } = e.currentTarget.dataset;
    const selectedMaterialIds = this.data.selectedMaterialIds.slice();
    const selectedMaterialUrls = this.data.selectedMaterialUrls.slice();
    const index = selectedMaterialIds.indexOf(id);

    if (index > -1) {
      selectedMaterialIds.splice(index, 1);
      selectedMaterialUrls.splice(index, 1);
    } else {
      selectedMaterialIds.push(id);
      selectedMaterialUrls.push(url || '');
    }

    this.setData({
      selectedMaterialIds,
      selectedMaterialUrls,
      materialOptions: this.data.materialOptions.map((item) => ({
        ...item,
        selected: selectedMaterialIds.indexOf(item.id) > -1,
      })),
    });
  },

  chooseMaterialFile() {
    if (wx.chooseMedia) {
      wx.chooseMedia({
        count: 1,
        mediaType: ['image', 'video'],
        sourceType: ['album', 'camera'],
        maxDuration: VIDEO_PICKER_MAX_DURATION,
        success: async (res) => {
          const fileType = getText(res.type);
          const file = res.tempFiles && res.tempFiles[0];

          if (!file) return;
          const filePath = getPickedFilePath(file);
          const fallbackName = fileType === 'image' ? 'material.jpg' : 'material.mp4';

          await this.uploadMaterialFile({
            ...file,
            fileType: getText(file.fileType) || fileType,
            name: file.name || getUploadFileName(filePath, fallbackName),
          });
        },
        fail: (err) => {
          if (this.isCancelError(err)) return;
          this.showToast('素材选择失败');
        },
      });
      return;
    }

    this.chooseMaterialMessageFile();
  },

  chooseMaterialMessageFile() {
    if (!wx.chooseMessageFile) {
      this.showToast('当前环境不支持选择素材');
      return;
    }

    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['mp4', 'mov', 'png', 'jpg', 'jpeg', 'mp3', 'wav', 'm4a'],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0];

        if (!file) return;
        await this.uploadMaterialFile(file);
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        this.showToast('素材选择失败');
      },
    });
  },

  async uploadMaterialFile(file) {
    const filePath = getPickedFilePath(file);

    if (!filePath) {
      this.showToast('素材文件读取失败');
      return;
    }

    wx.showLoading({
      title: '正在上传',
    });

    try {
      const uploadRes = await this.uploadMediaFile({
        filePath,
        fileName: file.name,
        source: MEDIA_SOURCE_LOCAL,
        failMessage: '素材上传失败',
      });
      const url = getUploadedFileUrl(uploadRes);
      const name = file.name || getMaterialName(filePath);
      const pickedType = getText(file.fileType || file.type);
      const materialType = pickedType === 'image' || pickedType === 'video' ? pickedType : getMaterialType(name);

      if (!url) {
        throw new Error('素材上传未返回 URL');
      }

      await request(MATERIAL_ADD_URL, 'POST', {
        name,
        type: materialType,
        url,
      });
      const option = {
        id: `${materialType}-${Date.now()}`,
        value: url,
        title: name,
        desc: materialType,
        selected: true,
        raw: {
          url,
          type: materialType,
        },
      };

      this.setData({
        materialOptions: [option].concat(this.data.materialOptions),
        selectedMaterialIds: this.data.selectedMaterialIds.concat(option.id),
        selectedMaterialUrls: this.data.selectedMaterialUrls.concat(url),
      });
      this.showToast('素材已上传');
    } catch (err) {
      this.showToast(err.message || '素材上传失败');
    } finally {
      wx.hideLoading();
    }
  },

  updateSubmitState() {
    const {
      type,
      userName,
      video,
      authorizationVideo,
      audioFile,
      generatedTitle,
      generatedContent,
      isUploadingMedia,
      isLoadingAuthVideo,
      voiceprintAgreementChecked,
    } = this.data;
    let canSubmit = Boolean(getText(userName) && video && authorizationVideo);

    if (type === 'voice') {
      canSubmit = Boolean(audioFile && voiceprintAgreementChecked);
    } else if (type === 'video') {
      canSubmit = Boolean(generatedTitle && generatedContent);
    }

    this.setData({
      canSubmit: canSubmit && !isUploadingMedia && !isLoadingAuthVideo,
    });
  },

  validateForm() {
    const {
      type,
      userName,
      video,
      authorizationVideo,
      audioFile,
      generatedTitle,
      generatedContent,
      voiceprintAgreementChecked,
    } = this.data;

    if (!requireLogin()) return false;

    if (this.data.isUploadingMedia) {
      this.showToast('文件上传中，请稍后');
      return false;
    }
    if (type === 'video') {
      if (!generatedTitle || !generatedContent) {
        this.showToast('请先生成文案');
        return false;
      }
      return true;
    }
    if (type === 'voice') {
      if (!audioFile) {
        this.showToast('请录制或上传声音文件');
        return false;
      }
      if (audioFile.duration && audioFile.duration > MAX_AUDIO_DURATION) {
        this.showToast('声音不能超过 2 分钟');
        return false;
      }
      if (!voiceprintAgreementChecked) {
        this.showToast('请先同意声纹授权协议');
        return false;
      }
      return true;
    }
    if (!getText(userName)) {
      this.showToast('请填写姓名');
      return false;
    }
    if (!video) {
      this.showToast('请上传或录制形象视频');
      return false;
    }
    if (!authorizationVideo) {
      this.showToast('请上传或录制授权视频');
      return false;
    }

    return true;
  },

  async submitCreate() {
    if (!this.validateForm() || this.data.isSubmitting) return;
    await this.requestMessageSubscribe();
    if (!(await this.ensureResourceQuota(this.data.type))) return;

    this.setData({
      isSubmitting: true,
    });

    try {
      if (this.data.type === 'video') {
        await this.generateVideo();
      } else {
        await this.trainAsset();
      }

      wx.showToast({
        title: '已提交',
        icon: 'success',
      });
      setTimeout(() => {
        wx.navigateBack({
          delta: this.data.type === 'video' && getCurrentPages().length > 2 ? 2 : 1,
        });
      }, 600);
    } catch (err) {
      this.showToast(err.message || '提交失败');
    } finally {
      this.setData({
        isSubmitting: false,
      });
    }
  },

  toggleVoiceprintAgreement() {
    this.setData({
      voiceprintAgreementChecked: !this.data.voiceprintAgreementChecked,
    });
    this.updateSubmitState();
  },

  openVoiceprintAgreement() {
    wx.navigateTo({
      url: '/pages/setting/voiceprintAgreement',
    });
  },

  onVoiceLanguageChange(e) {
    const index = Number(e.detail.value) || 0;
    const option = VOICE_LANGUAGE_OPTIONS[index] || VOICE_LANGUAGE_OPTIONS[DEFAULT_VOICE_LANGUAGE_INDEX];

    this.setData({
      voiceLanguageIndex: VOICE_LANGUAGE_OPTIONS.indexOf(option),
      voiceLanguageLabel: option.label,
      voiceLanguageValue: option.value,
    });
  },

  async requestMessageSubscribe() {
    await requestSubscribeMessageOnce({
      type: this.data.type === 'human' ? 'digitalHuman' : this.data.type,
      title: this.data.title,
    });
  },

  trainAsset() {
    const { type, audioFile } = this.data;

    if (type === 'voice') {
      return this.createVoiceTraining({
        audioFile,
      });
    }

    return this.createHumanTraining();
  },

  generateVideo() {
    const { generatedTitle, generatedContent, generatedTopic } = this.data;

    return request(VIDEO_PRODUCTION_CREATE_URL, 'POST', {
      title: generatedTitle,
      script: generatedContent,
      content: generatedContent,
      tags: generatedTopic,
    }).then((res) => res.data);
  },

  async createHumanTraining() {
    const { userName, video, authorizationVideo, authorizationLines } = this.data;
    const authorizationText = authorizationLines.join('\n');

    if (!video || !video.path) {
      throw new Error('形象视频路径不存在');
    }
    if (!authorizationVideo || !authorizationVideo.path) {
      throw new Error('授权视频路径不存在');
    }

    wx.showLoading({
      title: '正在上传视频并训练...',
    });

    try {
      const [videoUrl, authorizationVideoUrl] = await Promise.all([
        this.uploadTrainingMedia({
          media: video,
          failMessage: '形象视频上传失败',
        }),
        this.uploadTrainingMedia({
          media: authorizationVideo,
          failMessage: '授权视频上传失败',
        }),
      ]);
      let authorizationVideoId = authorizationVideo.authorizationVideoId || authorizationVideo.id;

      if (!authorizationVideo.saved) {
        const savedResponse = await this.saveAuthVideo(authorizationVideoUrl);

        authorizationVideoId = getAuthVideoId(savedResponse);
        if (!authorizationVideoId) {
          const libraryResponse = await request(AUTH_VIDEO_URL, 'GET');
          const library = getAuthVideoLibrary(libraryResponse);
          const createdVideo =
            library.videos.find((item) => item.url === authorizationVideoUrl) || library.selectedVideo;

          authorizationVideoId = createdVideo && createdVideo.authorizationVideoId;
        }
      }
      if (!authorizationVideoId) {
        throw new Error('授权视频缺少 ID，请重新选择或上传');
      }
      const humanRes = await this.submitHumanTraining({
        name: userName,
        videoUrl,
        authorizationVideoId,
        authorizationVideoUrl,
        authorizationText,
      });

      return {
        ...humanRes,
        taskId: humanRes.taskId || humanRes.id || (humanRes.data && (humanRes.data.taskId || humanRes.data.id)),
        videoUrl,
        authorizationVideoId,
        authVideoUrl: authorizationVideoUrl,
      };
    } finally {
      wx.hideLoading();
    }
  },

  async uploadTrainingMedia({ media, failMessage }) {
    const existingUrl = getText(media && media.url);

    if (existingUrl) {
      return existingUrl;
    }

    const uploadRes = await this.uploadMediaFile({
      filePath: media && media.path,
      fileName: media && media.name,
      source: media && media.source,
      failMessage,
    });
    const url = getUploadedFilepath(uploadRes);

    if (!url) {
      throw new Error('文件上传未返回 filepath');
    }

    return url;
  },

  submitHumanTraining({ name, videoUrl, authorizationVideoId, authorizationVideoUrl, authorizationText }) {
    return request(HUMAN_TRAIN_URL, 'POST', {
      name,
      custom_tag: name,
      video_url: videoUrl,
      authorizationVideoId,
      authorization_video_id: authorizationVideoId,
      auth_video_url: authorizationVideoUrl,
      authorization_text: authorizationText,
    }).then((res) => {
      const data = res.data || {};

      return {
        ...(data.data || data),
        videoUrl,
        authVideoUrl: authorizationVideoUrl,
      };
    });
  },

  saveAuthVideo(authVideoUrl) {
    return request(AUTH_VIDEO_URL, 'POST', {
      authVideoUrl,
      auth_video_url: authVideoUrl,
    });
  },

  async createVoiceTraining({ audioFile }) {
    if (!audioFile || !audioFile.path) {
      throw new Error('声音文件路径不存在');
    }

    const audioUrl = await this.uploadTrainingMedia({
      media: audioFile,
      failMessage: '声音上传失败',
    });

    return this.submitVoiceTraining(audioUrl, audioFile);
  },

  uploadLocalMediaFile({ filePath, fileName, failMessage }) {
    return prepareRetryUploadPath({
      filePath,
      fileName,
    })
      .catch(() => filePath)
      .then((uploadFilePath) =>
        this.uploadFileWithField({
          url: FILE_UPLOAD_URL,
          filePath: uploadFilePath || filePath,
          fileName,
          source: MEDIA_SOURCE_LOCAL,
          failMessage,
        }),
      );
  },

  uploadRecordedMediaFile({ filePath, fileName, failMessage }) {
    return this.uploadFileWithField({
      url: FILE_UPLOAD_URL,
      filePath,
      fileName,
      source: MEDIA_SOURCE_RECORD,
      failMessage,
    });
  },

  uploadAudioFile({ filePath, fileName }) {
    return this.uploadMediaFile({
      filePath,
      fileName,
      failMessage: '声音上传失败',
    });
  },

  uploadMediaFile({ filePath, fileName, source, failMessage }) {
    if (source === MEDIA_SOURCE_LOCAL) {
      return this.uploadLocalMediaFile({
        filePath,
        fileName,
        failMessage,
      });
    }

    return this.uploadRecordedMediaFile({
      filePath,
      fileName,
      failMessage,
    });
  },

  uploadFileWithField({ url, filePath, fileName, source = '', failMessage, hasRetriedFileCopy = false }) {
    const token = wx.getStorageSync('access_token');
    const uploadFilePath = getText(filePath);
    const uploadFileName = getUploadFileName(fileName || uploadFilePath);

    if (!token) {
      return Promise.reject(new Error('请先登录后再上传'));
    }
    if (!uploadFilePath) {
      return Promise.reject(new Error('文件路径读取失败'));
    }

    const retryWithPreparedPath = (error) => {
      if (hasRetriedFileCopy) {
        return Promise.reject(error);
      }

      return prepareRetryUploadPath({
        filePath: uploadFilePath,
        fileName: uploadFileName,
      })
        .then((retryFilePath) => {
          if (!retryFilePath || retryFilePath === uploadFilePath) {
            throw error;
          }

          return this.uploadFileWithField({
            url,
            filePath: retryFilePath,
            fileName: uploadFileName,
            source,
            failMessage,
            hasRetriedFileCopy: true,
          });
        })
        .catch((retryError) => Promise.reject(retryError === error ? error : retryError));
    };

    return getLocalFileInfo(uploadFilePath).then((fileInfo) =>
      uploadFileWithQiniuFallback({
        uploadUrl: url,
        filePath: uploadFilePath,
        fileName: uploadFileName,
        source,
        formData: buildUploadFormData({
          fileName: uploadFileName,
          fileInfo,
          source,
        }),
        failMessage: failMessage || '文件上传失败',
      }).catch((err) => {
        const data = (err && err.data) || err || {};

        if (isNoFilePartError(data)) {
          return retryWithPreparedPath(err);
        }

        return Promise.reject(err);
      }),
    );
  },

  submitVoiceTraining(audioUrl, audioFile) {
    const name = buildVoiceName(audioFile);
    const language =
      getText(this.data.voiceLanguageValue) || VOICE_LANGUAGE_OPTIONS[DEFAULT_VOICE_LANGUAGE_INDEX].value;

    return request(VOICE_TRAIN_URL, 'POST', {
      audio_url: audioUrl,
      custom_tag: name,
      language,
      voiceprint_authorized: true,
      voiceprint_agreement: true,
    }).then((res) => {
      const data = res.data || {};

      return {
        ...data,
        audioUrl,
        name,
      };
    });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
