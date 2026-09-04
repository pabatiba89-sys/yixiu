import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';

const USER_INFO_URL = '/api/user/info';
const HUMAN_LIST_URL = '/api/aihuman/list';
const COMMON_HUMAN_LIST_URL = '/api/aihuman/common-list';
const VOICE_LIST_URL = '/api/ai-voice/list';
const COMMON_VOICE_LIST_URL = '/api/ai-voice/common-list';
const VIDEO_TEMPLATE_URL = '/api/shanjian/video-templates';
const REALMAN_VIDEO_TEMPLATE_URL = '/api/shanjian/realman-video-templates';
const COVER_TEMPLATE_URL = '/api/shanjian/cover-templates';
const MATERIAL_LIST_URL = '/api/material/list';
const AI_VIDEO_LIST_URL = '/api/ai-video/videos';
const AI_IMAGE_LIST_URL = '/api/image-generation/images';
const MUSIC_LIST_URL = '/api/music/generated';
const SELECT_RESULT_KEY = 'mix_video_selected_option';
const AI_VIDEO_REFERENCE_AUDIO_RESULT_KEY = 'ai_video_selected_reference_audio';
const MATERIAL_SELECTION_DRAFT_KEY = 'mix_video_material_selection_draft';
const PAGE_SIZE = 50;
const DEFAULT_VIDEO_TEMPLATE_SCENE = 'oralMixCutting';
const RESOURCE_SOURCE_OWN = 'own';
const RESOURCE_SOURCE_COMMON = 'common';
const RESOURCE_SOURCE_LABELS = {
  [RESOURCE_SOURCE_OWN]: '我的资源',
  [RESOURCE_SOURCE_COMMON]: '公共资源',
};
const MAX_VIDEO_DURATION = 60;
const MAX_TOTAL_MATERIAL_DURATION = 5 * 60;
const IMAGE_MATERIAL_DURATION = 2;
const MATERIAL_SOURCE_LIBRARY = 'library';
const MATERIAL_SOURCE_AI_VIDEO = 'aiVideo';
const MATERIAL_SOURCE_AI_IMAGE = 'aiImage';
const MATERIAL_SOURCES = [
  { value: MATERIAL_SOURCE_LIBRARY, label: '素材库' },
  { value: MATERIAL_SOURCE_AI_VIDEO, label: 'AI 视频工坊' },
  { value: MATERIAL_SOURCE_AI_IMAGE, label: 'AI 图片' },
];
const MATERIAL_SOURCE_CONFIG = {
  [MATERIAL_SOURCE_LIBRARY]: {
    endpoint: MATERIAL_LIST_URL,
    emptyText: '暂无素材',
  },
  [MATERIAL_SOURCE_AI_VIDEO]: {
    endpoint: AI_VIDEO_LIST_URL,
    emptyText: '暂无 AI 视频成品',
  },
  [MATERIAL_SOURCE_AI_IMAGE]: {
    endpoint: AI_IMAGE_LIST_URL,
    emptyText: '暂无 AI 图片',
  },
};
const DURATION_SECOND_KEYS = [
  'duration',
  'durationText',
  'duration_text',
  'durationTime',
  'duration_time',
  'durationSeconds',
  'duration_seconds',
  'durationSecond',
  'duration_second',
  'videoDuration',
  'video_duration',
  'mediaDuration',
  'media_duration',
  'fileDuration',
  'file_duration',
  'timeLength',
  'time_length',
  'videoTime',
  'video_time',
  'seconds',
  'second',
];
const DURATION_MILLISECOND_KEYS = [
  'durationMs',
  'duration_ms',
  'durationMillis',
  'duration_millis',
  'durationMilliseconds',
  'duration_milliseconds',
  'videoDurationMs',
  'video_duration_ms',
  'videoDurationMillis',
  'video_duration_millis',
  'mediaDurationMs',
  'media_duration_ms',
  'mediaDurationMillis',
  'media_duration_millis',
  'fileDurationMs',
  'file_duration_ms',
];
const DURATION_NESTED_KEYS = ['meta', 'metadata', 'extra', 'fileInfo', 'file_info', 'videoInfo', 'video_info', 'mediaInfo', 'media_info'];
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

const PAGE_CONFIG = {
  human: {
    title: '选择数字人形象',
    desc: '我的资源优先展示，公共资源随后展示',
    emptyText: '暂无可用形象',
    endpoint: HUMAN_LIST_URL,
    icon: 'user-avatar',
    viewType: 'voice',
  },
  voice: {
    title: '选择声音',
    desc: '我的资源优先展示，公共资源随后展示',
    emptyText: '暂无可用声音',
    endpoint: VOICE_LIST_URL,
    icon: 'sound',
    viewType: 'voice',
  },
  videoTemplate: {
    title: '选择视频包装模板',
    desc: '视频会使用该模板进行包装',
    emptyText: '暂无视频包装模板',
    endpoint: VIDEO_TEMPLATE_URL,
    icon: 'video',
    viewType: 'template',
  },
  coverTemplate: {
    title: '选择视频封面模板',
    desc: '封面模板会应用到上传的封面图',
    emptyText: '暂无视频封面模板',
    endpoint: COVER_TEMPLATE_URL,
    icon: 'image',
    viewType: 'template',
  },
  material: {
    title: '选择素材',
    desc: '可从素材库、AI 视频和 AI 图片中多选，累计最多 5 分钟',
    emptyText: '暂无素材',
    endpoint: MATERIAL_LIST_URL,
    icon: 'image',
    viewType: 'material',
  },
  referenceAudio: {
    title: '选择参考音频',
    desc: '仅展示声音克隆中已完成且有音频的声音',
    emptyText: '暂无可用的声音克隆',
    endpoint: VOICE_LIST_URL,
    icon: 'sound',
    viewType: 'voice',
  },
  music: {
    title: '选择背景音乐',
    desc: '选择你制作完成的 AI 音乐作为视频背景音乐',
    emptyText: '暂无可用音乐',
    endpoint: MUSIC_LIST_URL,
    icon: 'music',
    viewType: 'voice',
  },
};

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const pickText = (...values) => {
  for (let index = 0; index < values.length; index += 1) {
    const text = getText(values[index]);

    if (text) return text;
  }

  return '';
};

const getUserData = (data = {}) => data.user || data.user_info || data.userInfo || data.profile || data;

const getPhoneNumber = (data = {}) => {
  const user = getUserData(data);

  return (
    pickText(
      data.teamPhone,
      data.team_phone,
      data.phoneNumber,
      data.phone_number,
      data.mobile,
      data.phone,
      data.purePhoneNumber,
      data.pure_phone_number,
    ) ||
    pickText(
      user.teamPhone,
      user.team_phone,
      user.phoneNumber,
      user.phone_number,
      user.mobile,
      user.phone,
      user.purePhoneNumber,
      user.pure_phone_number,
    )
  );
};

const getObject = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(value);
  } catch (err) {
    return {};
  }
};

const formatDuration = (duration = 0) => {
  const totalSeconds = Math.ceil(Number(duration) || 0);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = `${totalSeconds % 60}`.padStart(2, '0');

  return `${minutes}:${seconds}`;
};

const normalizeDurationNumber = (value, unit = 'seconds') => {
  const duration = Number(value);

  if (!Number.isFinite(duration) || duration <= 0) return 0;
  if (unit === 'milliseconds' || duration >= 1000) return duration / 1000;

  return duration;
};

const parseClockDuration = (value = '') => {
  const parts = value.split(':').map((item) => Number(item));

  if (parts.some((item) => !Number.isFinite(item))) return 0;

  return parts.reduce((total, item) => total * 60 + item, 0);
};

const parseDurationValue = (value, unit = 'seconds') => {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number') return normalizeDurationNumber(value, unit);

  const text = getText(value).toLowerCase().replace(/,/g, '');

  if (!text) return 0;
  if (/^\d+(\.\d+)?$/.test(text)) return normalizeDurationNumber(Number(text), unit);
  if (/^\d+(:\d+){1,2}(\.\d+)?$/.test(text)) return parseClockDuration(text);

  const match = text.match(/(\d+(?:\.\d+)?)/);

  if (!match) return 0;

  return normalizeDurationNumber(Number(match[1]), /ms|毫秒/.test(text) ? 'milliseconds' : unit);
};

const getNestedDurationObjects = (item = {}) => {
  const objects = [item];

  DURATION_NESTED_KEYS.forEach((key) => {
    const object = getObject(item[key]);

    if (object && typeof object === 'object' && Object.keys(object).length) {
      objects.push(object);
    }
  });

  return objects;
};

const getDurationByKeys = (item = {}, keys = [], unit = 'seconds') => {
  let index = 0;

  while (index < keys.length) {
    const duration = parseDurationValue(item[keys[index]], unit);

    if (duration) return duration;
    index += 1;
  }

  return 0;
};

const getMaterialDurationValue = (item = {}) => {
  const objects = getNestedDurationObjects(item);
  let index = 0;

  while (index < objects.length) {
    const object = objects[index];
    const millisecondDuration = getDurationByKeys(object, DURATION_MILLISECOND_KEYS, 'milliseconds');
    const secondDuration = getDurationByKeys(object, DURATION_SECOND_KEYS);

    if (millisecondDuration) return millisecondDuration;
    if (secondDuration) return secondDuration;
    index += 1;
  }

  return 0;
};

const normalizeTaskStatus = (status = '') => {
  const value = getText(status);
  const key = value.toLowerCase();

  return TASK_STATUS_ALIASES[key] || TASK_STATUS_ALIASES[value] || key;
};

const decodeOption = (value = '') => {
  const text = getText(value);

  try {
    return decodeURIComponent(text);
  } catch (err) {
    return text;
  }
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
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;
  if (Array.isArray(payload.ai_humans)) return payload.ai_humans;
  if (Array.isArray(payload.aihumans)) return payload.aihumans;
  if (Array.isArray(payload.voices)) return payload.voices;
  if (Array.isArray(payload.templates)) return payload.templates;
  if (Array.isArray(payload.video_templates)) return payload.video_templates;
  if (Array.isArray(payload.cover_templates)) return payload.cover_templates;
  if (Array.isArray(payload.materials)) return payload.materials;
  if (Array.isArray(payload.generated_music)) return payload.generated_music;
  if (Array.isArray(payload.generatedMusic)) return payload.generatedMusic;
  if (Array.isArray(payload.data)) return payload.data;

  return [];
};

const getNextSid = (response = {}) => {
  const payload = getPayload(response);

  return getText(
    payload.sid || payload.next_cursor || payload.nextCursor || payload.start_cursor || payload.startCursor,
  );
};

const getTotalCount = (response = {}) => {
  const payload = getPayload(response);
  const pagination = payload.pagination && typeof payload.pagination === 'object' ? payload.pagination : {};
  const meta = payload.meta && typeof payload.meta === 'object' ? payload.meta : {};
  const value =
    payload.total ||
    payload.total_count ||
    payload.totalCount ||
    payload.count ||
    pagination.total ||
    pagination.total_count ||
    pagination.totalCount ||
    meta.total ||
    meta.total_count ||
    meta.totalCount ||
    meta.count;
  const total = Number(value);

  return Number.isFinite(total) && total >= 0 ? total : 0;
};

const getHasMore = (response = {}, sid = '', list = [], page = 1, pageSize = PAGE_SIZE) => {
  const payload = getPayload(response);

  if (payload.has_more !== undefined) return Boolean(payload.has_more);
  if (payload.hasMore !== undefined) return Boolean(payload.hasMore);

  const nextSid = getNextSid(response);
  if (nextSid) return Boolean(nextSid !== sid && list.length);

  const total = getTotalCount(response);
  if (total) return page * pageSize < total;

  return list.length >= pageSize;
};

const appendUrlQuery = (url, query) => {
  const fileUrl = getText(url);

  if (!fileUrl || fileUrl.indexOf(query) > -1) return fileUrl;

  const hashIndex = fileUrl.indexOf('#');
  const baseUrl = hashIndex > -1 ? fileUrl.slice(0, hashIndex) : fileUrl;
  const hash = hashIndex > -1 ? fileUrl.slice(hashIndex) : '';
  const joiner = baseUrl.indexOf('?') > -1 ? '&' : '?';

  return `${baseUrl}${joiner}${query}${hash}`;
};

const isImageUrl = (url) => /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(getText(url));

const isVideoUrl = (url) => /\.(mp4|mov|m4v|3gp)(\?|#|$)/i.test(getText(url));

const getVideoFirstFrameUrl = (url, force = false) => {
  const demoUrl = getText(url);

  if (!force && !isVideoUrl(demoUrl)) return demoUrl;

  return appendUrlQuery(demoUrl, 'vframe/jpg/offset/0');
};

const getOptionId = (item = {}) =>
  getText(
    item.aihumanId ||
      item.ai_human_id ||
      item.aihuman_id ||
      item.virtualmanId ||
      item.virtualman_id ||
      item.humanId ||
      item.human_id ||
      item.speakerId ||
      item.speaker_id ||
      item.voiceId ||
      item.voice_id ||
      item.materialId ||
      item.material_id ||
      item.templateId ||
      item.template_id ||
      item.id ||
      item.taskId ||
      item.task_id ||
      item.value ||
      item.code,
  );

const getHumanModelId = (item = {}) =>
  getText(
    item.virtualmanId ||
      item.virtualmanid ||
      item.virtualman_id ||
      item.aihumanId ||
      item.aihumanid ||
      item.ai_human_id ||
      item.aihuman_id ||
      item.humanId ||
      item.human_id,
  );

const getOptionTitle = (item = {}, fallback = '未命名') =>
  getText(
    item.custom_tag ||
      item.aihumanName ||
      item.ai_human_name ||
      item.name ||
      item.nickname ||
      item.title ||
      item.label ||
      item.desc,
  ) || fallback;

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

const getStatusDesc = (item = {}, fallback = '已完成') => {
  const status = getItemStatus(item);

  if (!status) return fallback;
  if (isCompletedItem(item)) return fallback;

  return status;
};

const getResourceSourceDesc = (source, desc) => {
  const label = RESOURCE_SOURCE_LABELS[source] || '';

  return label ? `${label} · ${desc}` : desc;
};

const getTemplatePreviewUrl = (item = {}) => {
  const coverUrl = formatApiUrl(
    item.cover_url ||
      item.coverUrl ||
      item.image_url ||
      item.imageUrl ||
      item.thumbnail_url ||
      item.thumbnailUrl ||
      item.url ||
      item.filepath,
  );
  const demoUrl = formatApiUrl(item.demo_url || item.demoUrl || item.video_url || item.videoUrl || item.previewUrl);

  return coverUrl || getVideoFirstFrameUrl(demoUrl);
};

const getMaterialUrl = (item = {}) =>
  formatApiUrl(
    item.url ||
      item.fileUrl ||
      item.file_url ||
      item.filepath ||
      item.path ||
      item.videoUrl ||
      item.video_url ||
      item.imageUrl ||
      item.image_url,
  );

const getMaterialType = (item = {}) => {
  const type = getText(item.type || item.mediaType || item.media_type || item.fileType || item.file_type).toLowerCase();

  if (type.indexOf('image') > -1 || type === '图片') return 'image';
  if (type.indexOf('video') > -1 || type === '视频') return 'video';

  const url = getMaterialUrl(item).toLowerCase();

  if (/\.(mp4|mov|m4v|3gp)(\?|$)/.test(url)) return 'video';
  return 'image';
};

const getMaterialDuration = (item = {}, type = '') => {
  const materialType = type || getMaterialType(item);
  const duration = getMaterialDurationValue(item);

  if (materialType === 'image') return IMAGE_MATERIAL_DURATION;
  if (materialType === 'video') return duration || MAX_VIDEO_DURATION;
  return duration;
};

const getMaterialCoverUrl = (item = {}, materialType = '') => {
  const coverUrl = formatApiUrl(
    item.coverUrl ||
      item.cover_url ||
      item.thumbnailUrl ||
      item.thumbnail_url ||
      item.imageUrl ||
      item.image_url ||
      item.lastFrameUrl ||
      item.last_frame_url,
  );
  const previewUrl = formatApiUrl(item.previewUrl || item.preview_url);

  if (coverUrl) return coverUrl;
  if (previewUrl && (materialType === 'image' || isImageUrl(previewUrl))) return previewUrl;

  return '';
};

const getMaterialPreviewMeta = (item = {}) => {
  const materialType = getMaterialType(item);
  const coverUrl = getMaterialCoverUrl(item, materialType);
  const url = getMaterialUrl(item);
  const previewUrl = materialType === 'video' ? coverUrl || getVideoFirstFrameUrl(url, true) : coverUrl || url;

  return {
    previewUrl,
    previewType: materialType === 'video' && previewUrl === url ? 'video' : 'image',
  };
};

const getMusicAudioUrl = (item = {}) => {
  const related = item.related || {};
  const resultUrls = item.result_urls || item.resultUrls || related.result_urls || related.resultUrls || [];

  return formatApiUrl(
    item.download_audio_url ||
      item.downloadAudioUrl ||
      item.final_audio_url ||
      item.finalAudioUrl ||
      item.music_url ||
      item.musicUrl ||
      item.audio_url ||
      item.audioUrl ||
      item.url ||
      item.file_url ||
      item.fileUrl ||
      related.download_audio_url ||
      related.downloadAudioUrl ||
      related.final_audio_url ||
      related.finalAudioUrl ||
      related.music_url ||
      related.musicUrl ||
      related.audio_url ||
      related.audioUrl ||
      related.url ||
      (Array.isArray(resultUrls) ? resultUrls[0] : ''),
  );
};

const getMusicCoverUrl = (item = {}) => {
  const related = item.related || {};

  return formatApiUrl(item.image_url || item.imageUrl || item.cover_url || item.coverUrl || related.image_url || related.imageUrl);
};

const getVoiceAudioUrl = (item = {}, depth = 0) => {
  if (typeof item === 'string') return formatApiUrl(item);
  if (!item || typeof item !== 'object' || depth > 4) return '';

  const directUrl =
    item.audio_url ||
    item.audioUrl ||
    item.voice_url ||
    item.voiceUrl ||
    item.source_voice_url ||
    item.sourceVoiceUrl ||
    item.audio_path ||
    item.audioPath ||
    item.audio_file_url ||
    item.audioFileUrl ||
    item.file_url ||
    item.fileUrl ||
    item.full_path ||
    item.fullPath ||
    item.oss_url ||
    item.ossUrl ||
    item.download_url ||
    item.downloadUrl ||
    item.url;

  if (directUrl) return formatApiUrl(directUrl);

  return (
    getVoiceAudioUrl(item.related, depth + 1) ||
    getVoiceAudioUrl(item.result, depth + 1) ||
    getVoiceAudioUrl(item.file, depth + 1) ||
    getVoiceAudioUrl(item.audio, depth + 1) ||
    getVoiceAudioUrl(item.voice, depth + 1) ||
    getVoiceAudioUrl(item.data, depth + 1)
  );
};

const formatMusicDuration = (value) => formatDuration(Number(value) || 0);

const getVoiceSpeedRatio = (item = {}) => {
  const value = Number(
    item.speedRatio ||
      item.speed_ratio ||
      item.speed ||
      item.voiceSpeed ||
      item.voice_speed ||
      item.rate ||
      item.speechRate ||
      item.speech_rate,
  );
  const speed = value > 0 ? value : 1;

  return Number(Math.min(Math.max(speed, 0.5), 2).toFixed(1));
};

const getHumanPreviewUrl = (item = {}) => {
  const human = item || {};
  const coverUrl = formatApiUrl(
    human.coverUrl ||
      human.coverurl ||
      human.cover_url ||
      human.imageUrl ||
      human.image_url ||
      human.avatarUrl ||
      human.avatar_url ||
      human.thumbnailUrl ||
      human.thumbnail_url ||
      human.firstFrame ||
      human.first_frame,
  );
  const videoUrl = formatApiUrl(
    human.videoUrl || human.video_url || human.url || human.filepath || human.fileUrl || human.file_url,
  );

  return coverUrl || getVideoFirstFrameUrl(videoUrl);
};

const getHumanCoverUrl = (item = {}) =>
  formatApiUrl(
    item.coverUrl ||
      item.coverurl ||
      item.cover_url ||
      item.imageUrl ||
      item.image_url ||
      item.avatarUrl ||
      item.avatar_url ||
      item.thumbnailUrl ||
      item.thumbnail_url ||
      item.firstFrame ||
      item.first_frame,
  );

const mapHumanOption = (item, index, source = RESOURCE_SOURCE_OWN) => {
  const human = item || {};
  const id = getHumanModelId(human) || getOptionId(human) || `human-${index}`;
  const desc = getStatusDesc(human, '已完成形象');

  return {
    id,
    title: getOptionTitle(human, `形象 ${index + 1}`),
    desc: getResourceSourceDesc(source, desc),
    previewUrl: getHumanPreviewUrl(human),
    coverUrl: getHumanCoverUrl(human),
    source,
  };
};

const mapVoiceOption = (item, index, source = RESOURCE_SOURCE_OWN) => {
  const voice = item || {};
  const id = getOptionId(voice) || `voice-${index}`;
  const desc = `${getStatusDesc(voice, '已完成声音')} · 语速 ${getVoiceSpeedRatio(voice)}x`;

  return {
    id,
    title: getOptionTitle(voice, `声音 ${index + 1}`),
    desc: getResourceSourceDesc(source, desc),
    previewUrl: '',
    speedRatio: getVoiceSpeedRatio(voice),
    source,
  };
};

const mapTemplateOption = (item, index, fallbackTitle) => {
  const template = item || {};
  const id = getOptionId(template) || `${fallbackTitle}-${index}`;

  return {
    id,
    title: getOptionTitle(template, `${fallbackTitle} ${index + 1}`),
    desc: getText(template.scene || template.type || template.category),
    previewUrl: getTemplatePreviewUrl(template),
  };
};

const mapMaterialOption = (item, index) => {
  const material = item || {};
  const type = getMaterialType(material);
  const url = getMaterialUrl(material);
  const duration = getMaterialDuration(material, type);
  const previewMeta = getMaterialPreviewMeta(material);

  return {
    id: getOptionId(material) || url || `${type}-${index}`,
    title: getOptionTitle(material, `素材 ${index + 1}`),
    desc:
      getText(material.desc || material.description || material.created_at || material.createdAt) ||
      (type === 'video' ? '视频' : '图片'),
    previewUrl: previewMeta.previewUrl,
    previewType: previewMeta.previewType,
    url,
    materialType: type,
    duration,
    durationText: formatDuration(duration),
  };
};

const mapGeneratedMaterialOption = (item, index, source) => {
  const isVideo = source === MATERIAL_SOURCE_AI_VIDEO;
  const materialType = isVideo ? 'video' : 'image';
  const url = getMaterialUrl(item);
  const duration = isVideo ? getMaterialDuration(item, materialType) : IMAGE_MATERIAL_DURATION;
  const previewMeta = getMaterialPreviewMeta({
    ...item,
    type: materialType,
    url,
  });
  const rawId = getOptionId(item) || url || `${materialType}-${index}`;
  const model = getText(item.model || item.model_key || item.modelKey || item.provider_model || item.providerModel);
  const createdAt = getText(item.created_at || item.createdAt);
  const title = getText(item.title || item.name || item.prompt) || `${isVideo ? 'AI 视频' : 'AI 图片'} ${index + 1}`;
  const desc = [model, isVideo ? formatDuration(duration) : '', createdAt].filter(Boolean).join(' · ');

  return {
    id: `${source}:${rawId}`,
    originalId: rawId,
    title,
    desc,
    previewUrl: previewMeta.previewUrl,
    previewType: previewMeta.previewType,
    url,
    materialType,
    duration,
    durationText: formatDuration(duration),
    source,
  };
};

const mapReferenceAudioOption = (item, index) => {
  const audioUrl = getVoiceAudioUrl(item);

  return {
    id: getOptionId(item) || audioUrl || `reference-audio-${index}`,
    title: getOptionTitle(item, `克隆声音 ${index + 1}`),
    desc: getStatusDesc(item, '声音克隆'),
    previewUrl: '',
    url: audioUrl,
    audioUrl,
    duration: getMaterialDurationValue(item),
  };
};

const mapMusicOption = (item, index) => {
  const music = item || {};
  const related = music.related || {};
  const audioUrl = getMusicAudioUrl(music);
  const durationText = formatMusicDuration(music.duration || related.duration);

  return {
    id: getOptionId(music) || getText(music.task_id || music.taskId || related.task_id || related.taskId) || audioUrl || `music-${index}`,
    title: getText(music.title || related.title || music.name || related.name) || `AI 音乐 ${index + 1}`,
    desc: [durationText, getText(music.prompt || related.prompt || music.description || related.description)].filter(Boolean).join(' · '),
    previewUrl: getMusicCoverUrl(music),
    url: audioUrl,
    audioUrl,
    durationText,
  };
};

const getErrorMessage = (err, fallback) => {
  const data = err && err.data ? err.data : {};

  return data.message || data.msg || (err && err.message) || (err && err.errMsg) || fallback;
};

Page({
  data: {
    type: 'voice',
    title: PAGE_CONFIG.voice.title,
    desc: PAGE_CONFIG.voice.desc,
    emptyText: PAGE_CONFIG.voice.emptyText,
    icon: PAGE_CONFIG.voice.icon,
    viewType: PAGE_CONFIG.voice.viewType,
    selectedId: '',
    list: [],
    isLoading: false,
    isLoadingMore: false,
    errorText: '',
    page: 1,
    nextSid: '',
    hasMore: true,
    ownPage: 1,
    ownNextSid: '',
    ownHasMore: false,
    commonPage: 0,
    commonNextSid: '',
    commonHasMore: false,
    commonLoaded: false,
    scene: DEFAULT_VIDEO_TEMPLATE_SCENE,
    selectedIds: [],
    selectedMaterials: [],
    materialSources: MATERIAL_SOURCES,
    activeMaterialSource: MATERIAL_SOURCE_LIBRARY,
    selectedDurationText: '0:00',
    maxMaterialDurationText: formatDuration(MAX_TOTAL_MATERIAL_DURATION),
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;

    const type = PAGE_CONFIG[options.type] ? options.type : 'voice';
    const config = PAGE_CONFIG[type];
    const scene = getText(decodeOption(options.scene || '')) || DEFAULT_VIDEO_TEMPLATE_SCENE;
    const isRealmanVideoTemplate = type === 'videoTemplate' && scene === 'realMan';

    const selectedIds = getText(decodeOption(options.selectedId || ''))
      .split(',')
      .map((id) => getText(id))
      .filter(Boolean);
    const storedMaterials = type === 'material' ? wx.getStorageSync(MATERIAL_SELECTION_DRAFT_KEY) : [];
    const selectedMaterials = Array.isArray(storedMaterials) ? storedMaterials : [];
    const draftSelectedIds = selectedMaterials.map((item) => getText(item.id)).filter(Boolean);
    const currentSelectedIds = type === 'material' && draftSelectedIds.length ? draftSelectedIds : selectedIds;

    this.setData({
      type,
      title: isRealmanVideoTemplate ? '选择真人口播模板' : config.title,
      desc: isRealmanVideoTemplate ? '仅展示适用于真人口播视频的包装模板' : config.desc,
      emptyText: isRealmanVideoTemplate ? '暂无真人口播模板' : config.emptyText,
      icon: config.icon,
      viewType: config.viewType,
      selectedId: currentSelectedIds[0] || '',
      selectedIds: currentSelectedIds,
      selectedMaterials,
      selectedDurationText: formatDuration(
        selectedMaterials.reduce((total, item) => total + getMaterialDuration(item), 0),
      ),
      scene,
    });
    this.loadList({
      reset: true,
    });
  },

  onPullDownRefresh() {
    this.loadList({
      reset: true,
    })
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    this.loadNextPage();
  },

  loadNextPage() {
    if (this.data.isLoading || this.data.isLoadingMore || !this.data.hasMore) {
      return Promise.resolve();
    }

    return this.loadList({
      reset: false,
      sid: this.data.nextSid,
    });
  },

  switchMaterialSource(e) {
    const source = getText(e.currentTarget.dataset.source);

    if (!MATERIAL_SOURCE_CONFIG[source] || source === this.data.activeMaterialSource) return;

    this.setData({
      activeMaterialSource: source,
      emptyText: MATERIAL_SOURCE_CONFIG[source].emptyText,
      list: [],
      page: 1,
      nextSid: '',
      hasMore: true,
      errorText: '',
    });
    this.loadList({ reset: true });
  },

  getListConfig(type) {
    if (type === 'material') {
      return MATERIAL_SOURCE_CONFIG[this.data.activeMaterialSource] || MATERIAL_SOURCE_CONFIG[MATERIAL_SOURCE_LIBRARY];
    }

    if (type === 'videoTemplate' && this.data.scene === 'realMan') {
      return {
        ...PAGE_CONFIG.videoTemplate,
        endpoint: REALMAN_VIDEO_TEMPLATE_URL,
      };
    }

    return PAGE_CONFIG[type];
  },

  async loadList({ reset = true, sid = '' } = {}) {
    const { type } = this.data;
    const materialSource = type === 'material' ? this.data.activeMaterialSource : '';

    if (type === 'human' || type === 'voice') {
      return this.loadAssetList({
        reset,
      });
    }

    const config = this.getListConfig(type);
    const loadingKey = reset ? 'isLoading' : 'isLoadingMore';
    const page = reset ? 1 : this.data.page + 1;

    this.setData({
      [loadingKey]: true,
      errorText: reset ? '' : this.data.errorText,
    });

    try {
      const params = this.buildParams(type, sid, page);
      const response = await request(config.endpoint, 'GET', params);

      if (type === 'material' && materialSource !== this.data.activeMaterialSource) return;

      const currentList = reset ? [] : this.data.list;
      const apiList = getApiList(response);
      const rawList = apiList.filter((item) => this.shouldShowItem(type, item));
      const currentIds = currentList.map((item) => item.id);
      const mappedList = rawList
        .map((item, index) => this.mapOption(type, item, currentList.length + index))
        .map((item) => this.withSelectedState(item));
      const list = reset ? mappedList : mappedList.filter((item) => currentIds.indexOf(item.id) === -1);
      const nextSid = getNextSid(response);
      const hasMore = getHasMore(response, sid, apiList, page, PAGE_SIZE);

      this.setData({
        list: currentList.concat(list),
        page,
        nextSid,
        hasMore: hasMore && (reset || Boolean(list.length)),
        [loadingKey]: false,
      });
    } catch (err) {
      if (type === 'material' && materialSource !== this.data.activeMaterialSource) return;

      const list = reset ? [] : this.data.list;

      this.setData({
        list,
        hasMore: false,
        [loadingKey]: false,
        errorText: reset ? getErrorMessage(err, '资源加载失败') : '',
      });
    }
  },

  getStoredTeamPhone() {
    return getPhoneNumber(wx.getStorageSync('user_info') || {});
  },

  async ensureTeamPhone() {
    const storedPhone = this.getStoredTeamPhone();

    if (storedPhone) return storedPhone;

    try {
      const response = await request(USER_INFO_URL, 'GET');
      const info = getPayload(response);
      const localInfo = wx.getStorageSync('user_info') || {};
      const teamPhone = getPhoneNumber(info) || getPhoneNumber(localInfo);

      if (teamPhone) {
        wx.setStorageSync('user_info', {
          ...localInfo,
          ...(info && typeof info === 'object' && !Array.isArray(info) ? info : {}),
          phone: teamPhone,
          phone_number: teamPhone,
        });
      }

      return teamPhone;
    } catch (err) {
      return '';
    }
  },

  async buildAssetParams(type, source = RESOURCE_SOURCE_OWN, { sid = '', page = 1 } = {}) {
    const params = {
      page,
      page_size: PAGE_SIZE,
    };

    if (source === RESOURCE_SOURCE_COMMON) {
      params.pageSize = PAGE_SIZE;
    }

    if (type === 'human' && sid) params.sid = sid;

    if (source !== RESOURCE_SOURCE_COMMON) return params;

    const teamPhone = await this.ensureTeamPhone();

    if (teamPhone) {
      params.teamPhone = teamPhone;
      params.team_phone = teamPhone;
    }

    return params;
  },

  getAssetEndpoint(type, source = RESOURCE_SOURCE_OWN) {
    if (type === 'human') {
      return source === RESOURCE_SOURCE_COMMON ? COMMON_HUMAN_LIST_URL : HUMAN_LIST_URL;
    }

    return source === RESOURCE_SOURCE_COMMON ? COMMON_VOICE_LIST_URL : VOICE_LIST_URL;
  },

  async loadAssetPage(type, source, { page = 1, sid = '', offset = 0 } = {}) {
    const response = await request(
      this.getAssetEndpoint(type, source),
      'GET',
      await this.buildAssetParams(type, source, {
        sid,
        page,
      }),
    );
    const apiList = getApiList(response);
    const rawList = apiList.filter((item) => this.shouldShowItem(type, item, source));
    const items = rawList
      .map((item, index) => this.mapOption(type, item, offset + index, source))
      .map((item) => this.withSelectedState(item));
    const nextSid = getNextSid(response);
    const hasMore =
      source === RESOURCE_SOURCE_COMMON && type === 'human'
        ? Boolean(nextSid && nextSid !== sid && apiList.length)
        : getHasMore(response, sid, apiList, page, PAGE_SIZE);

    return {
      items,
      apiList,
      nextSid,
      hasMore,
    };
  },

  getUniqueAssetItems(currentList = [], appendList = []) {
    const seen = {};

    currentList.forEach((item) => {
      if (item && item.id) seen[item.id] = true;
    });

    return appendList.filter((item) => {
      if (!item || !item.id || seen[item.id]) return false;

      seen[item.id] = true;
      return true;
    });
  },

  async loadAssetList({ reset = true } = {}) {
    const { type } = this.data;
    const loadingKey = reset ? 'isLoading' : 'isLoadingMore';

    this.setData({
      [loadingKey]: true,
      errorText: reset ? '' : this.data.errorText,
    });

    try {
      const currentList = reset ? [] : this.data.list;
      let appendList = [];
      let ownPage = reset ? 1 : this.data.ownPage;
      let ownNextSid = reset ? '' : this.data.ownNextSid;
      let ownHasMore = reset ? false : this.data.ownHasMore;
      let commonPage = reset ? 0 : this.data.commonPage;
      let commonNextSid = reset ? '' : this.data.commonNextSid;
      let commonHasMore = reset ? false : this.data.commonHasMore;
      let commonLoaded = reset ? false : this.data.commonLoaded;

      if (reset || ownHasMore) {
        const requestPage = reset ? 1 : ownPage + 1;
        const requestSid = reset ? '' : ownNextSid;
        const result = await this.loadAssetPage(type, RESOURCE_SOURCE_OWN, {
          page: requestPage,
          sid: requestSid,
          offset: currentList.length,
        });

        appendList = appendList.concat(result.items);
        ownPage = requestPage;
        ownNextSid = result.nextSid;
        ownHasMore = result.hasMore;
      }

      if (!ownHasMore && (reset || !commonLoaded || commonHasMore)) {
        const requestPage = commonLoaded && !reset ? commonPage + 1 : 1;
        const requestSid = commonLoaded && !reset ? commonNextSid : '';
        const result = await this.loadAssetPage(type, RESOURCE_SOURCE_COMMON, {
          page: requestPage,
          sid: requestSid,
          offset: currentList.length + appendList.length,
        });

        appendList = appendList.concat(result.items);
        commonPage = requestPage;
        commonNextSid = result.nextSid;
        commonHasMore = result.hasMore;
        commonLoaded = true;
      }

      const list = this.getUniqueAssetItems(currentList, appendList);
      const hasMore = Boolean(ownHasMore || commonHasMore || (!ownHasMore && !commonLoaded));

      this.setData({
        list: currentList.concat(list),
        page: ownHasMore ? ownPage : commonPage || ownPage,
        nextSid: ownHasMore ? ownNextSid : commonNextSid,
        hasMore,
        ownPage,
        ownNextSid,
        ownHasMore,
        commonPage,
        commonNextSid,
        commonHasMore,
        commonLoaded,
        [loadingKey]: false,
      });
    } catch (err) {
      this.setData({
        list: reset ? [] : this.data.list,
        hasMore: false,
        [loadingKey]: false,
        errorText: reset ? getErrorMessage(err, '资源加载失败') : this.data.errorText,
      });
    }
  },

  buildParams(type, sid = '', page = 1) {
    if (type === 'human') {
      const params = {
        page,
        page_size: PAGE_SIZE,
      };

      if (sid) params.sid = sid;

      return params;
    }

    if (type === 'voice') {
      return {
        page,
        page_size: PAGE_SIZE,
      };
    }

    if (type === 'music') {
      return {
        page,
        page_size: PAGE_SIZE,
        status: 'succeeded',
      };
    }

    if (type === 'material') {
      const params = {
        page,
        page_size: PAGE_SIZE,
      };

      if (this.data.activeMaterialSource === MATERIAL_SOURCE_LIBRARY) {
        if (sid) params.start_cursor = sid;
      } else {
        params.status = 'succeeded';
      }

      return params;
    }

    const params = {
      page,
      pageSize: PAGE_SIZE,
      page_size: PAGE_SIZE,
    };

    if (type === 'videoTemplate' || type === 'coverTemplate') params.scene = this.data.scene;
    if (sid) params.sid = sid;

    return params;
  },

  mapOption(type, item, index, source = RESOURCE_SOURCE_OWN) {
    if (type === 'human') return mapHumanOption(item, index, source);
    if (type === 'voice') return mapVoiceOption(item, index, source);
    if (type === 'referenceAudio') return mapReferenceAudioOption(item, index);
    if (type === 'videoTemplate') return mapTemplateOption(item, index, '视频包装模板');
    if (type === 'material') {
      return this.data.activeMaterialSource === MATERIAL_SOURCE_LIBRARY
        ? mapMaterialOption(item, index)
        : mapGeneratedMaterialOption(item, index, this.data.activeMaterialSource);
    }
    if (type === 'music') return mapMusicOption(item, index);

    return mapTemplateOption(item, index, '视频封面模板');
  },

  withSelectedState(item) {
    if (this.data.type !== 'material') return item;

    return {
      ...item,
      selected: this.data.selectedIds.indexOf(item.id) > -1,
    };
  },

  shouldShowItem(type, item, source = RESOURCE_SOURCE_OWN) {
    if (type === 'human') {
      const status = getItemStatus(item);

      if (status) return isCompletedItem(item);

      return Boolean(getHumanModelId(item));
    }
    if (type === 'voice') {
      const status = getItemStatus(item);

      if (status) return isCompletedItem(item);

      return source === RESOURCE_SOURCE_COMMON ? Boolean(getOptionId(item)) : false;
    }
    if (type === 'referenceAudio') {
      const status = getItemStatus(item);

      return Boolean(getVoiceAudioUrl(item)) && (!status || isCompletedItem(item));
    }
    if (type === 'material' && this.data.activeMaterialSource !== MATERIAL_SOURCE_LIBRARY) {
      const status = getItemStatus(item);

      return Boolean(getMaterialUrl(item)) && (!status || isCompletedItem(item));
    }
    if (type === 'music') {
      const status = getItemStatus(item);

      return Boolean(getMusicAudioUrl(item)) && (!status || isCompletedItem(item));
    }

    return true;
  },

  selectOption(e) {
    const option = this.data.list[Number(e.currentTarget.dataset.index)];

    if (!option) return;

    if (this.data.type === 'material') {
      this.toggleMaterial(option);
      return;
    }

    const resultKey =
      this.data.type === 'referenceAudio' ? AI_VIDEO_REFERENCE_AUDIO_RESULT_KEY : SELECT_RESULT_KEY;

    wx.setStorageSync(resultKey, {
      type: this.data.type,
      id: option.id,
      title: option.title,
      previewUrl: option.previewUrl,
      coverUrl: option.coverUrl || '',
      speedRatio: option.speedRatio || 1,
      url: option.url || option.audioUrl || '',
      audioUrl: option.audioUrl || option.url || '',
      duration: option.duration || 0,
      desc: option.desc || '',
    });
    wx.navigateBack();
  },

  toggleMaterial(option) {
    const selectedIds = this.data.selectedIds.slice();
    const selectedMaterials = this.data.selectedMaterials.slice();
    const index = selectedIds.indexOf(option.id);

    if (index > -1) {
      selectedIds.splice(index, 1);
      const materialIndex = selectedMaterials.findIndex((item) => item.id === option.id);

      if (materialIndex > -1) selectedMaterials.splice(materialIndex, 1);
    } else {
      const selectedDuration = selectedMaterials.reduce(
        (total, item) => total + getMaterialDuration(item),
        0,
      );
      const nextDuration = selectedDuration + getMaterialDuration(option);

      if (nextDuration > MAX_TOTAL_MATERIAL_DURATION) {
        wx.showToast({
          title: `素材累计不能超过 5 分钟，已选 ${formatDuration(selectedDuration)}`,
          icon: 'none',
          duration: 2600,
        });
        return;
      }

      selectedIds.push(option.id);
      selectedMaterials.push({
        id: option.id,
        title: option.title,
        previewUrl: option.previewUrl,
        previewType: option.previewType,
        mediaUrl: option.url,
        url: option.url,
        type: option.materialType,
        materialType: option.materialType,
        duration: option.duration,
        durationText: option.durationText,
        source: option.source || MATERIAL_SOURCE_LIBRARY,
        originalId: option.originalId || option.id,
      });
    }

    this.setData({
      selectedIds,
      selectedMaterials,
      selectedDurationText: formatDuration(
        selectedMaterials.reduce((total, item) => total + getMaterialDuration(item), 0),
      ),
      list: this.data.list.map((item) => ({
        ...item,
        selected: selectedIds.indexOf(item.id) > -1,
      })),
    });
  },

  confirmMaterialSelection() {
    wx.setStorageSync(SELECT_RESULT_KEY, {
      type: 'material',
      items: this.data.selectedMaterials,
    });
    wx.removeStorageSync(MATERIAL_SELECTION_DRAFT_KEY);
    wx.navigateBack();
  },
});
