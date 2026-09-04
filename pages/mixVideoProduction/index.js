import request, { redirectToLogin } from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { isPointsInsufficientMessage } from '~/utils/points';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';
import { preloadSubscribeMessageTemplates, requestSubscribeMessageOnce } from '~/utils/subscribeMessage';

const MIX_LIST_URL = '/api/video-mix/list';
const MIX_DETAIL_URL = '/api/video-mix/detail';
const MIX_CREATE_URL = '/api/video-mix/create';
const ORAL_VIDEO_CREATE_URL = '/api/video/production/create';
const PRO_BROADCAST_CREATE_URL = '/api/video/custom-virtualman-broadcast/create';
const PRO_BROADCAST_FALLBACK_CREATE_URL = '/api/video/production/custom-virtualman-broadcast/create';
const PRO_MATERIAL_CREATE_URL = '/api/video-mix/custom-broadcast-mixcut/create';
const USER_INFO_URL = '/api/user/info';
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const HUMAN_LIST_URL = '/api/aihuman/list';
const VOICE_LIST_URL = '/api/ai-voice/list';
const VIDEO_AUTOPUBLISH_URL = '/api/team-notion/publish-video';
const PUBLISH_ACCOUNT_URL = '/api/team-notion/publish-account';
const VIDEO_PRESET_LIST_URL = '/api/team-video-preset/list';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const SELECT_RESULT_KEY = 'mix_video_selected_option';
const MATERIAL_SELECTION_DRAFT_KEY = 'mix_video_material_selection_draft';
const PRODUCTION_PREFILL_STORAGE_KEY = 'mix_video_production_prefill_draft';
const MIX_VIDEO_SHARE_PATH = '/pages/mixVideoProduction/index';
const MIX_VIDEO_SHARE_IMAGE = '/static/home/swiper0.png';
const WRITE_PHOTOS_ALBUM_SCOPE = 'scope.writePhotosAlbum';
const PAGE_SIZE = 10;
const RESOURCE_PAGE_SIZE = 50;
const MIX_VIDEO_TEMPLATE_SCENE = 'oralMixCutting';
const ORAL_VIDEO_TEMPLATE_SCENE = 'virtualman';
const ORAL_VIDEO_PRODUCTION_SCENE = 'digital_human_video';
const PRO_BROADCAST_PRODUCTION_SCENE = 'custom_virtualman_broadcast';
const PRO_MATERIAL_PRODUCTION_SCENE = 'custom_broadcast_mixcut';
const PRO_BROADCAST_OPENAPI_PATH = '/v1/clip/video/custom_virtualman_broadcast';
const PRO_MATERIAL_OPENAPI_PATH = '/v1/clip/video/custom_broadcast_mixcut';
const IMAGE_VIEW_MAX_SIDE = 1980;
const MAX_MEDIA_SIDE = 2000;
const MAX_VIDEO_DURATION = 60;
const IMAGE_MATERIAL_DURATION = 2;
const MAX_TOTAL_MATERIAL_DURATION = 5 * 60;
const MAX_VIDEO_SIZE = 500 * 1024 * 1024;
const MIN_VIDEO_FPS = 10;
const MAX_VIDEO_FPS = 60;
const CREATE_REQUEST_TIMEOUT = 180000;
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const VIDEO_EXTENSIONS = ['mp4', 'mov', 'm4v', '3gp'];
const VIDEO_CODECS = ['h264', 'h.264', 'avc', 'avc1', 'hevc', 'h265', 'h.265'];
const UPLOAD_TIMEOUT = 180000;
const QINIU_IMAGE_RESIZE_QUERY = `imageView2/0/w/${IMAGE_VIEW_MAX_SIDE}/h/${IMAGE_VIEW_MAX_SIDE}/format/copy/ignore-error/1`;
const DEFAULT_PUBLISH_DELAY_MINUTES = 5;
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
const TASK_STATUS_DRAFT = 'draft';
const TASK_STATUS_ALIASES = {
  pending: TASK_STATUS_PENDING,
  待处理: TASK_STATUS_PENDING,
  draft: TASK_STATUS_DRAFT,
  drafted: TASK_STATUS_DRAFT,
  saved_draft: TASK_STATUS_DRAFT,
  saved: TASK_STATUS_DRAFT,
  saving: TASK_STATUS_DRAFT,
  temporary: TASK_STATUS_DRAFT,
  暂存: TASK_STATUS_DRAFT,
  暂存中: TASK_STATUS_DRAFT,
  草稿: TASK_STATUS_DRAFT,
  草稿箱: TASK_STATUS_DRAFT,
  已暂存: TASK_STATUS_DRAFT,
  保存: TASK_STATUS_DRAFT,
  已保存: TASK_STATUS_DRAFT,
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
const UNFINISHED_TASK_STATUSES = [
  TASK_STATUS_PENDING,
  TASK_STATUS_PROCESSING,
  'training',
  '待处理',
  '处理中',
  '进行中',
  '训练中',
];

const PRODUCTION_TYPE_CONFIG = {
  oral: {
    key: 'oral',
    title: '数字人口播',
    pageTitle: '视频创建',
    createTitle: '数字人视频',
    desc: '填写内容并组合数字人、声音、包装和素材',
    sectionHint: '数字人、声音与口播文案',
    templateScene: ORAL_VIDEO_TEMPLATE_SCENE,
    productionScene: ORAL_VIDEO_PRODUCTION_SCENE,
    createPaths: [ORAL_VIDEO_CREATE_URL],
    subscribeType: 'video',
    subscribeTitle: '视频生成',
    requireHuman: true,
    customMixcut: false,
  },
  mix: {
    key: 'mix',
    title: '素材混剪',
    pageTitle: '素材混剪',
    createTitle: '素材混剪',
    desc: '用声音、包装风格、封面和素材生成混剪视频',
    sectionHint: '图片、视频与包装素材混剪',
    templateScene: MIX_VIDEO_TEMPLATE_SCENE,
    productionScene: MIX_VIDEO_TEMPLATE_SCENE,
    createPaths: [MIX_CREATE_URL],
    subscribeType: 'mixVideo',
    subscribeTitle: '混剪生成',
    requireHuman: false,
    customMixcut: false,
  },
  professional: {
    key: 'professional',
    title: '形象播报 Pro',
    pageTitle: '形象播报 Pro',
    createTitle: '形象播报 Pro',
    desc: '按分镜组合数字人、声音、包装模板和素材',
    sectionHint: '数字人、声音、文案分镜与素材',
    templateScene: ORAL_VIDEO_TEMPLATE_SCENE,
    productionScene: PRO_BROADCAST_PRODUCTION_SCENE,
    createPaths: [PRO_BROADCAST_CREATE_URL, PRO_BROADCAST_FALLBACK_CREATE_URL, ORAL_VIDEO_CREATE_URL],
    endpoint: PRO_BROADCAST_PRODUCTION_SCENE,
    openapiPath: PRO_BROADCAST_OPENAPI_PATH,
    subscribeType: 'mixVideo',
    subscribeTitle: '形象播报 Pro',
    requireHuman: true,
    customMixcut: true,
  },
  materialPackage: {
    key: 'materialPackage',
    title: '素材成片 Pro',
    pageTitle: '素材成片 Pro',
    createTitle: '素材成片 Pro',
    desc: '按分镜组合声音、包装模板和素材生成成片',
    sectionHint: '声音、文案分镜与素材',
    templateScene: MIX_VIDEO_TEMPLATE_SCENE,
    productionScene: PRO_MATERIAL_PRODUCTION_SCENE,
    createPaths: [PRO_MATERIAL_CREATE_URL, MIX_CREATE_URL],
    endpoint: PRO_MATERIAL_PRODUCTION_SCENE,
    openapiPath: PRO_MATERIAL_OPENAPI_PATH,
    subscribeType: 'mixVideo',
    subscribeTitle: '素材成片 Pro',
    requireHuman: false,
    customMixcut: true,
  },
};

const PRODUCTION_MODE_TABS = ['oral', 'mix', 'professional', 'materialPackage'].map((key) => ({
  key,
  title: PRODUCTION_TYPE_CONFIG[key].title,
  hint: PRODUCTION_TYPE_CONFIG[key].sectionHint,
}));

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const padDateValue = (value) => `${value}`.padStart(2, '0');

const formatDateValue = (date) =>
  `${date.getFullYear()}-${padDateValue(date.getMonth() + 1)}-${padDateValue(date.getDate())}`;

const formatTimeValue = (date) => `${padDateValue(date.getHours())}:${padDateValue(date.getMinutes())}`;

const getDefaultPublishSchedule = (delayMinutes = DEFAULT_PUBLISH_DELAY_MINUTES) => {
  const date = new Date(Date.now() + delayMinutes * 60 * 1000);

  return {
    publishDate: formatDateValue(date),
    publishTime: formatTimeValue(date),
  };
};

const buildPublishTime = (date, time) => `${getText(date)} ${getText(time)}`;

const getObject = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(value);
  } catch (err) {
    return {};
  }
};

const getArray = (value) => {
  if (Array.isArray(value)) return value;
  const object = getObject(value);

  return Array.isArray(object) ? object : [];
};

const pickText = (...values) => {
  for (let index = 0; index < values.length; index += 1) {
    const text = getText(values[index]);

    if (text) return text;
  }

  return '';
};

const normalizeTopicTags = (value = '') => {
  const source = Array.isArray(value) ? value : getText(value).split(/[#＃,，、;；\n\r]+/);
  const seen = {};
  const tags = [];

  source.forEach((item) => {
    const tag = getText(item).replace(/^#+|#+$/g, '');
    const key = tag.toLowerCase();

    if (!tag || seen[key]) return;
    seen[key] = true;
    tags.push(tag);
  });

  return tags.slice(0, 12);
};

const formatTopicText = (tags = []) => normalizeTopicTags(tags).join('、');

const isTruthyFlag = (value) => {
  if (value === true || value === 1) return true;

  return ['1', 'true', 'yes', 'y'].includes(getText(value).toLowerCase());
};

const getProductionConfig = (type = 'mix') => PRODUCTION_TYPE_CONFIG[type] || PRODUCTION_TYPE_CONFIG.mix;

const isSupportedProductionType = (type = '') => Boolean(PRODUCTION_TYPE_CONFIG[type]);

const normalizeProductionType = (type = '', fallback = 'mix') =>
  isSupportedProductionType(type) ? type : getProductionConfig(fallback).key;

const isCustomMixcutProduction = (type = '') => Boolean(getProductionConfig(type).customMixcut);

const needsHumanForProduction = (type = '') => Boolean(getProductionConfig(type).requireHuman);

const inferProductionTypeFromSceneData = ({
  productionType = '',
  fallback = 'mix',
  scenes = [],
  humanId = '',
} = {}) => {
  if ((scenes || []).length) return humanId ? 'professional' : 'materialPackage';

  return normalizeProductionType(productionType, fallback);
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

const CREATOR_OBJECT_KEYS = [
  'creator_user',
  'creatorUser',
  'creator',
  'creatorInfo',
  'creator_info',
  'createdBy',
  'created_by',
  'createdByUser',
  'created_by_user',
  'createdUser',
  'created_user',
  'createUser',
  'create_user',
  'createUserInfo',
  'create_user_info',
  'owner',
  'ownerInfo',
  'owner_info',
  'author',
  'authorInfo',
  'author_info',
  'operator',
  'operatorInfo',
  'operator_info',
  'user',
  'userInfo',
  'user_info',
];
const CREATOR_DIRECT_NAME_KEYS = [
  'creatorName',
  'creator_name',
  'creatorNickname',
  'creator_nickname',
  'createdByName',
  'created_by_name',
  'createdByNickname',
  'created_by_nickname',
  'createdUserName',
  'created_user_name',
  'createUserName',
  'create_user_name',
  'ownerName',
  'owner_name',
  'authorName',
  'author_name',
  'operatorName',
  'operator_name',
  'userName',
  'user_name',
  'username',
  'nickName',
  'nick_name',
  'nickname',
  'displayName',
  'display_name',
  'realName',
  'real_name',
];
const CREATOR_NESTED_NAME_KEYS = CREATOR_DIRECT_NAME_KEYS.concat(['name', 'title']);
const CREATOR_PHONE_KEYS = [
  'creatorPhone',
  'creator_phone',
  'createdByPhone',
  'created_by_phone',
  'createdUserPhone',
  'created_user_phone',
  'createUserPhone',
  'create_user_phone',
  'ownerPhone',
  'owner_phone',
  'authorPhone',
  'author_phone',
  'operatorPhone',
  'operator_phone',
  'userPhone',
  'user_phone',
  'phoneNumber',
  'phone_number',
  'mobile',
  'phone',
  'teamPhone',
  'team_phone',
];
const CREATOR_DIRECT_ID_KEYS = [
  'creatorId',
  'creator_id',
  'createdById',
  'created_by_id',
  'createdUserId',
  'created_user_id',
  'createUserId',
  'create_user_id',
  'ownerId',
  'owner_id',
  'authorId',
  'author_id',
  'operatorId',
  'operator_id',
  'userId',
  'user_id',
  'uid',
];
const CREATOR_NESTED_ID_KEYS = CREATOR_DIRECT_ID_KEYS.concat(['id']);

const getTextByKeys = (sources = [], keys = []) => {
  for (let sourceIndex = 0; sourceIndex < sources.length; sourceIndex += 1) {
    const source = sources[sourceIndex] || {};

    for (let keyIndex = 0; keyIndex < keys.length; keyIndex += 1) {
      const text = getText(source[keys[keyIndex]]);

      if (text) return text;
    }
  }

  return '';
};

const parseCreatorObject = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;

  const text = getText(value);

  if (!text) return {};

  try {
    const parsed = JSON.parse(text);

    if (parsed && typeof parsed === 'object') return parsed;
  } catch (err) {
    return {
      name: text,
    };
  }

  return {
    name: text,
  };
};

const getCreatorObject = (sources = []) => {
  for (let sourceIndex = 0; sourceIndex < sources.length; sourceIndex += 1) {
    const source = sources[sourceIndex] || {};

    for (let keyIndex = 0; keyIndex < CREATOR_OBJECT_KEYS.length; keyIndex += 1) {
      const creator = parseCreatorObject(source[CREATOR_OBJECT_KEYS[keyIndex]]);

      if (Object.keys(creator).length) return creator;
    }
  }

  return {};
};

const maskCreatorPhone = (phone = '') => {
  const value = getText(phone);

  if (!value) return '';
  if (value.length < 7) return value;

  return `${value.slice(0, 3)}****${value.slice(-4)}`;
};

const getCreatorInfo = (...sources) => {
  const sourceList = sources.filter(Boolean);
  const creator = getCreatorObject(sourceList);
  const creatorUser = getUserData(creator);
  const creatorSources = [creator, creatorUser];
  const creatorNickname = getTextByKeys(creatorSources, ['nickname', 'nickName', 'nick_name']);
  const creatorName =
    creatorNickname ||
    getTextByKeys(creatorSources, CREATOR_NESTED_NAME_KEYS) ||
    getTextByKeys(sourceList, CREATOR_DIRECT_NAME_KEYS);
  const creatorPhone =
    getTextByKeys(creatorSources, CREATOR_PHONE_KEYS) ||
    getPhoneNumber(creator) ||
    getTextByKeys(sourceList, CREATOR_PHONE_KEYS);
  const creatorId =
    getTextByKeys(creatorSources, CREATOR_NESTED_ID_KEYS) || getTextByKeys(sourceList, CREATOR_DIRECT_ID_KEYS);
  const creatorPhoneText = maskCreatorPhone(creatorPhone);
  const creatorText =
    creatorNickname ||
    (creatorName && creatorPhoneText
      ? `${creatorName}（${creatorPhoneText}）`
      : creatorName || creatorPhoneText || (creatorId ? `ID：${creatorId}` : ''));

  return {
    creatorName,
    creatorPhone,
    creatorId,
    creatorText,
  };
};

const getStatusValue = (item = {}) =>
  getText(
    item.rating ||
      item.rating_status ||
      item.ratingStatus ||
      item.rateStatus ||
      item.rate_status ||
      item.grade ||
      item.level ||
      item.resultStatus ||
      item.result_status ||
      item.generationStatus ||
      item.generation_status ||
      item.statusText ||
      item.status_text ||
      item['评级'] ||
      item['状态'] ||
      item.status ||
      item.task_status ||
      item.taskStatus ||
      item.state ||
      item.videoStatus ||
      item.video_status,
  );

const getAssetStatus = (item = {}) =>
  getText(item.status || item.train_status || item.trainStatus || item.task_status || item.taskStatus || item.state || item['状态']);

const normalizeTaskStatus = (status = '') => {
  const value = getText(status);
  const key = value.toLowerCase();

  return TASK_STATUS_ALIASES[key] || TASK_STATUS_ALIASES[value] || key;
};

const isCompletedAsset = (item = {}) => {
  const status = getAssetStatus(item);

  if (!status) return true;

  return normalizeTaskStatus(status) === TASK_STATUS_SUCCEEDED;
};

const isUnfinishedTaskStatus = (status = '') => UNFINISHED_TASK_STATUSES.indexOf(normalizeTaskStatus(status)) > -1;

const isVideoGeneratedStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_SUCCEEDED;

const isVideoFailedStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_FAILED;

const isVideoDraftStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_DRAFT;

const isDraftRecord = (item = {}, status = '') => {
  const draftStatus = pickText(
    item.draftStatus,
    item.draft_status,
    item.draftState,
    item.draft_state,
    item.draftStatusText,
    item.draft_status_text,
    item.saveStatus,
    item.save_status,
    item.draft,
    item.is_draft,
    item.isDraft,
  );

  return (
    isVideoDraftStatus(status) ||
    isVideoDraftStatus(draftStatus) ||
    [
      item.is_draft,
      item.isDraft,
      item.draft,
      item.draftStatus,
      item.draft_status,
      item.isTemporary,
      item.is_temporary,
      item.temporary,
    ].some(isTruthyFlag)
  );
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

const isTruthyQuery = isTruthyFlag;

const formatApiUrl = (url) => {
  const fileUrl = getText(url);

  if (fileUrl.indexOf('/') === 0) return buildApiUrl(fileUrl);
  return fileUrl;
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

const appendQiniuImageResizeQuery = (url) => {
  const fileUrl = getText(url);

  if (!fileUrl || fileUrl.indexOf('imageView2/') > -1) return fileUrl;

  return appendUrlQuery(fileUrl, QINIU_IMAGE_RESIZE_QUERY);
};

const getSubmitImageUrl = (url) => appendQiniuImageResizeQuery(url);

const getSubmitMaterialUrl = ({ fileUrl = '', type = '' } = {}) => {
  const url = getText(fileUrl);
  const materialType = getText(type).toLowerCase();

  if (!url) return '';
  if (materialType.indexOf('image') > -1 || materialType === '图片' || isImageUrl(url)) {
    return appendQiniuImageResizeQuery(url);
  }

  return url;
};

const isVideoUrl = (url) => /\.(mp4|mov|m4v|3gp)(\?|#|$)/i.test(getText(url));

const getVideoFirstFrameUrl = (url, force = false) => {
  const videoUrl = getText(url);

  if (!force && !isVideoUrl(videoUrl)) return videoUrl;

  return appendUrlQuery(videoUrl, 'vframe/jpg/offset/0');
};

const normalizeTeamVideoPreset = (item = {}, index = 0) => {
  const voiceId = pickText(item.voiceId, item.voice_id, item.speakerId, item.speaker_id);
  const humanName = pickText(
    item.digitalHumanName,
    item.digital_human_name,
    item.humanName,
    item.human_name,
    item.aiHumanName,
    item.ai_human_name,
    item.virtualmanName,
    item.virtualman_name,
  );
  const videoTemplateName = pickText(
    item.clipTemplateName,
    item.clip_template_name,
    item.videoTemplateName,
    item.video_template_name,
    item.styleName,
    item.style_name,
  );
  const coverTemplateName = pickText(item.coverTemplateName, item.cover_template_name);

  return {
    id: pickText(item.id, item.presetId, item.preset_id) || `preset-${index}`,
    teamPhone: pickText(item.teamPhone, item.team_phone),
    humanId: pickText(
      item.digitalHumanId,
      item.digital_human_id,
      item.humanId,
      item.human_id,
      item.aiHumanId,
      item.ai_human_id,
      item.virtualmanId,
      item.virtualman_id,
    ),
    humanName: humanName || `数字人 ${index + 1}`,
    coverUrl: formatApiUrl(pickText(item.coverUrl, item.cover_url, item.humanCoverUrl, item.human_cover_url)),
    voiceId,
    voiceName: pickText(item.voiceName, item.voice_name, item.speakerName, item.speaker_name) || voiceId || '未选择声音',
    videoTemplateId: pickText(
      item.clipTemplateId,
      item.clip_template_id,
      item.videoTemplateId,
      item.video_template_id,
      item.styleId,
      item.style_id,
    ),
    videoTemplateName: videoTemplateName || '未选择视频包装',
    videoTemplatePreviewUrl: formatApiUrl(
      pickText(
        item.clipTemplateImageUrl,
        item.clip_template_image_url,
        item.videoTemplatePreviewUrl,
        item.video_template_preview_url,
        item.stylePreviewUrl,
        item.style_preview_url,
      ),
    ),
    coverTemplateId: pickText(item.coverTemplateId, item.cover_template_id),
    coverTemplateName: coverTemplateName || '未选择封面包装',
    coverTemplatePreviewUrl: formatApiUrl(
      pickText(item.coverTemplateImageUrl, item.cover_template_image_url, item.coverTemplatePreviewUrl, item.cover_template_preview_url),
    ),
    isDefault: isTruthyFlag(item.isDefault || item.is_default || item.default || item.defaultFlag || item.default_flag),
    raw: item,
  };
};

const getPayload = (response = {}) => {
  const payload = response.data || response;

  return payload.data || payload;
};

const getResourceId = (item = {}) =>
  getText(
    item.aihumanId ||
      item.aihumanid ||
      item.ai_human_id ||
      item.aihuman_id ||
      item.virtualmanId ||
      item.virtualmanid ||
      item.virtualman_id ||
      item.humanId ||
      item.human_id ||
      item.speakerId ||
      item.speaker_id ||
      item.voiceId ||
      item.voice_id ||
      item.id ||
      item.taskId ||
      item.task_id,
  );

const getResourceTitle = (item = {}, fallback = '未命名') =>
  pickText(
    item.custom_tag,
    item.aiHumanName,
    item.ai_human_name,
    item.humanName,
    item.human_name,
    item.virtualmanName,
    item.virtualman_name,
    item.voiceName,
    item.voice_name,
    item.speakerName,
    item.speaker_name,
    item.name,
    item.nickname,
    item.title,
    item.label,
  ) || fallback;

const getVoiceSpeedRatio = (item = {}) => {
  const speakerExtra = getObject(item.speakerExtra || item.speaker_extra);
  const shanjianData = getObject(item.shanjianData || item.shanjian_data);
  const shanjianSpeakerExtra = getObject(shanjianData.speakerExtra || shanjianData.speaker_extra);
  const value = Number(
    item.speedRatio ||
      item.speed_ratio ||
      item.speed ||
      item.voiceSpeed ||
      item.voice_speed ||
      item.rate ||
      item.speechRate ||
      item.speech_rate ||
      speakerExtra.speedRatio ||
      speakerExtra.speed_ratio ||
      shanjianSpeakerExtra.speedRatio ||
      shanjianSpeakerExtra.speed_ratio,
  );
  const speed = value > 0 ? value : 1;

  return Number(Math.min(Math.max(speed, 0.5), 2).toFixed(1));
};

const getDetailPayload = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload[0] || {};

  return payload.detail || payload.item || payload.record || payload.video || payload.mix || payload;
};

const getApiList = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;
  if (Array.isArray(payload.accounts)) return payload.accounts;
  if (Array.isArray(payload.publishAccounts)) return payload.publishAccounts;
  if (Array.isArray(payload.publish_accounts)) return payload.publish_accounts;
  if (Array.isArray(payload.account_list)) return payload.account_list;
  if (Array.isArray(payload.ai_humans)) return payload.ai_humans;
  if (Array.isArray(payload.aihumans)) return payload.aihumans;
  if (Array.isArray(payload.voices)) return payload.voices;
  if (Array.isArray(payload.templates)) return payload.templates;
  if (Array.isArray(payload.video_templates)) return payload.video_templates;
  if (Array.isArray(payload.cover_templates)) return payload.cover_templates;
  if (Array.isArray(payload.data)) return payload.data;

  return [];
};

const getNextCursor = (response = {}) => {
  const payload = getPayload(response);

  return getText(payload.next_cursor || payload.nextCursor || payload.start_cursor || payload.sid);
};

const getHasMore = (response = {}, cursor = '', list = []) => {
  const payload = getPayload(response);

  if (payload.has_more !== undefined) return Boolean(payload.has_more);
  if (payload.hasMore !== undefined) return Boolean(payload.hasMore);

  const nextCursor = getNextCursor(response);

  return Boolean(nextCursor && nextCursor !== cursor && list.length);
};

const getEventValue = (event = {}) => {
  const detail = event.detail || {};

  if (detail.value !== undefined) return detail.value;
  if (event.detail !== undefined) return event.detail;

  return '';
};

const getUploadedFileUrl = (data = {}) => {
  const payload = data.data || data;

  return formatApiUrl(payload.filepath || payload.url || payload.fileUrl || payload.file_url || payload.path);
};

const getTaskVideoUrl = (task = {}) =>
  formatApiUrl(
    task.videoUrl ||
      task.video_url ||
      task.videourl ||
      task.videoURL ||
      task.result_url ||
      task.resultUrl ||
      task.output_url ||
      task.outputUrl ||
      task.download_url ||
      task.downloadUrl ||
      task.fileUrl ||
      task.file_url ||
      task.filepath ||
      task.path ||
      task.url,
  );

const getUploadErrorMessage = (data = {}, fallback = '文件上传失败') =>
  getText(data.message || data.msg || data.error || data.detail || data.errMsg) || fallback;

const getRequestErrorMessage = (error = {}, fallback = '请求失败') => {
  const responseData = getObject(error.data);
  const nestedData = getObject(responseData.data);

  return (
    getText(
      error.message ||
        error.msg ||
        responseData.message ||
        responseData.msg ||
        responseData.error ||
        nestedData.message ||
        nestedData.msg ||
        nestedData.error ||
        error.errMsg,
    ) || fallback
  );
};

const getHumanName = (item = {}) =>
  getText(
    item.accountName ||
      item.account_name ||
      item.publishAccountName ||
      item.publish_account_name ||
      item.nickName ||
      item.nickname ||
      item.userName ||
      item.username ||
      item.displayName ||
      item.display_name ||
      item.platformName ||
      item.platform_name ||
      item.notionName ||
      item.notion_name ||
      item.douyinName ||
      item.douyin_name ||
    item.humanName ||
      item.human_name ||
      item.aiHumanName ||
      item.ai_human_name ||
      item.virtualmanName ||
      item.virtualman_name ||
      item.name ||
      item.title ||
      item.custom_tag,
  );

const normalizePublishAccounts = (items = []) => {
  const seen = {};
  const accounts = [];

  items.forEach((item, index) => {
    const name = typeof item === 'string' ? getText(item) : getHumanName(item);

    if (!name || seen[name]) return;

    seen[name] = true;
    accounts.push({
      id: getText(
        item &&
          (item.publishAccountId ||
            item.publish_account_id ||
            item.accountId ||
            item.account_id ||
            item.userId ||
            item.user_id ||
            item.openId ||
            item.open_id ||
            item.aiHumanId ||
            item.ai_human_id ||
            item.humanId ||
            item.human_id ||
            item.virtualmanId ||
            item.id),
      ) || `publish-account-${index}`,
      name,
      shortName: name.slice(0, 1),
    });
  });

  return accounts;
};

const getSaveVideoErrorMessage = (data = {}, fallback = '保存视频失败') => {
  const message = getUploadErrorMessage(data, fallback);

  if (/cancel|取消/.test(message)) return '已取消保存';
  if (/auth deny|authorize:fail|permission|scope\.writePhotosAlbum|用户拒绝|deny/i.test(message)) {
    return '请开启相册权限后重试';
  }
  if (/url not in domain list|合法域名|downloadFile:fail|domain/i.test(message)) {
    return '视频下载失败，请确认下载域名已配置';
  }
  if (/saveVideoToPhotosAlbum:fail/i.test(message)) {
    return '保存失败，请确认视频格式和相册权限';
  }

  return message || fallback;
};

const getPickedFilePath = (file = {}) => getText(file.tempFilePath || file.path || file.filePath || file.localPath);

const isLocalFilePath = (filePath = '') => {
  const path = getText(filePath);

  return (
    /^(wxfile|file):\/\//.test(path) ||
    path.indexOf('http://tmp/') === 0 ||
    path.indexOf('https://tmp/') === 0 ||
    path.indexOf('/tmp/') === 0 ||
    path.indexOf('/var/') === 0
  );
};

const getVideoExtensionByUrl = (url = '') => {
  const cleanUrl = getText(url).split('?')[0].split('#')[0].toLowerCase();
  const pieces = cleanUrl.split('.');
  const extension = pieces.length > 1 ? pieces[pieces.length - 1] : '';

  return VIDEO_EXTENSIONS.indexOf(extension) > -1 ? extension : 'mp4';
};

const getUploadFileName = (filePath, fallback = 'upload.bin') => {
  const path = getText(filePath).split('?')[0];
  const pieces = path.split('/');
  const name = getText(pieces[pieces.length - 1]);
  const safeName = name.replace(/[^\w.-]/g, '_');

  return safeName || fallback;
};

const getFileExtension = (file = {}, filePath = '') => {
  const name = getText(file.name || filePath)
    .split('?')[0]
    .toLowerCase();
  const pieces = name.split('.');

  return pieces.length > 1 ? pieces[pieces.length - 1] : '';
};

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

const getImageInfo = (filePath) =>
  new Promise((resolve, reject) => {
    wx.getImageInfo({
      src: filePath,
      success: resolve,
      fail: reject,
    });
  });

const getVideoInfo = (filePath) =>
  new Promise((resolve) => {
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

const buildUploadFormData = ({ fileName, fileInfo = {}, source = '' }) => ({
  filename: fileName,
  file_name: fileName,
  name: fileName,
  source,
  data_size: fileInfo.size || 0,
});

const isRetriableUploadError = (err = {}) =>
  /socket hang up|econnreset|connection.*reset|uploadfile:fail/i.test(getText(err.message || err.errMsg));

const getSafeFileExtension = (fileName = '', fallback = 'bin') => {
  const name = getText(fileName);
  const extension = name.split('?')[0].split('.').pop().toLowerCase();

  return extension && extension !== name.toLowerCase() ? extension : fallback;
};

const copyFileToUploadPath = ({ filePath, fileName }) =>
  new Promise((resolve, reject) => {
    if (!wx.env || !wx.env.USER_DATA_PATH || !wx.getFileSystemManager) {
      reject(new Error('当前环境不支持本地文件转存'));
      return;
    }

    const fs = wx.getFileSystemManager();
    const extension = getSafeFileExtension(fileName || filePath);
    const destPath = `${wx.env.USER_DATA_PATH}/mix-upload-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}.${extension}`;

    fs.copyFile({
      srcPath: filePath,
      destPath,
      success: () => resolve(destPath),
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '本地文件转存失败')),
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

const compressVideoForUpload = (filePath) =>
  new Promise((resolve, reject) => {
    if (!wx.compressVideo) {
      reject(new Error('当前环境不支持视频压缩'));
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
        reject(new Error('视频压缩未返回文件路径'));
      },
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '视频压缩失败')),
    });
  });

const prepareRetryUploadPath = ({ filePath, fileName, type }) => {
  const saveOrCopy = () =>
    saveFileToUploadPath(filePath).catch(() =>
      copyFileToUploadPath({
        filePath,
        fileName,
      }),
    );

  if (type === 'video') {
    return compressVideoForUpload(filePath)
      .then((compressedPath) =>
        copyFileToUploadPath({
          filePath: compressedPath,
          fileName,
        }).catch(() => compressedPath),
      )
      .catch(saveOrCopy);
  }

  return saveOrCopy();
};

const formatFileSize = (size = 0) => {
  const value = Number(size) || 0;

  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)}MB`;
  if (value >= 1024) return `${Math.ceil(value / 1024)}KB`;

  return value ? `${value}B` : '';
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

const getPixelsText = (width, height) =>
  width && height ? `${Math.round(width)} × ${Math.round(height)}` : '像素未知';

const getFileMetaText = ({ width, height, size }) => {
  const sizeText = formatFileSize(size);

  return sizeText ? `${getPixelsText(width, height)} · ${sizeText}` : getPixelsText(width, height);
};

const getMediaTypeByPath = (filePath = '') => {
  const path = getText(filePath).split('?')[0].split('#')[0].toLowerCase();

  if (/\.(png|jpg|jpeg|gif|webp)$/.test(path)) return 'image';

  return 'video';
};

const getMaterialDurationType = (item = {}) => {
  const source = typeof item === 'string' ? { url: item } : getObject(item);
  const type = getText(source.type || source.materialType || source.mediaType || source.media_type).toLowerCase();

  if (type.indexOf('image') > -1 || type === '图片') return 'image';
  if (type.indexOf('video') > -1 || type === '视频') return 'video';

  return getMediaTypeByPath(
    source.url ||
      source.fileUrl ||
      source.file_url ||
      source.mediaUrl ||
      source.media_url ||
      source.materialUrl ||
      source.material_url ||
      source.path ||
      source.previewUrl,
  );
};

const getMaterialDuration = (item = {}) => {
  const type = getMaterialDurationType(item);
  const duration = getMaterialDurationValue(item);

  if (type === 'image') return IMAGE_MATERIAL_DURATION;
  if (type === 'video') return duration || MAX_VIDEO_DURATION;

  return duration;
};

const getMaterialsTotalDuration = (materials = [], selectedMaterials = []) =>
  materials.concat(selectedMaterials).reduce((sum, item) => sum + getMaterialDuration(item), 0);

const getVideoMetaValue = (file = {}, info = {}, names = []) => {
  const values = names.map((name) => file[name] || info[name]).filter((value) => value !== undefined && value !== null);

  return values[0];
};

const isSupportedCodec = (codec = '') => {
  const value = getText(codec).toLowerCase();

  return !value || VIDEO_CODECS.some((item) => value.indexOf(item) > -1);
};

const isSupportedExtension = (extension, extensions = []) => !extension || extensions.indexOf(extension) > -1;

const assertMediaSide = (width, height, maxSide, message) => {
  if (Number(width) >= maxSide || Number(height) >= maxSide) {
    throw new Error(message);
  }
};

const normalizeCoverFile = async (file = {}) => {
  const filePath = getPickedFilePath(file);

  if (!filePath) throw new Error('封面文件读取失败');

  const extension = getFileExtension(file, filePath);

  if (!isSupportedExtension(extension, IMAGE_EXTENSIONS)) {
    throw new Error('封面仅支持 jpg / png / webp 静态图');
  }

  const info = await getImageInfo(filePath);
  const size = Number(file.size) || Number((await getLocalFileInfo(filePath)).size) || 0;

  return {
    id: `cover-${Date.now()}`,
    path: filePath,
    name: getUploadFileName(filePath, `cover-${Date.now()}.${extension || 'jpg'}`),
    width: info.width,
    height: info.height,
    size,
    sizeText: formatFileSize(size),
    metaText: getFileMetaText({
      width: info.width,
      height: info.height,
      size,
    }),
    url: '',
  };
};

const normalizeImageMaterial = async (file, filePath, index) => {
  const extension = getFileExtension(file, filePath);

  if (!isSupportedExtension(extension, IMAGE_EXTENSIONS)) {
    throw new Error('图片素材仅支持 jpg / png / webp 静态图');
  }

  const info = await getImageInfo(filePath);
  const size = Number(file.size) || Number((await getLocalFileInfo(filePath)).size) || 0;

  return {
    id: `material-${Date.now()}-${index}`,
    name: getUploadFileName(filePath, `image-${Date.now()}.${extension || 'jpg'}`),
    path: filePath,
    mediaUrl: filePath,
    previewUrl: filePath,
    previewType: 'image',
    type: 'image',
    width: info.width,
    height: info.height,
    size,
    duration: 2,
    durationText: formatDuration(2),
    sizeText: formatFileSize(size),
    metaText: getFileMetaText({
      width: info.width,
      height: info.height,
      size,
    }),
    url: '',
  };
};

const normalizeVideoMaterial = async (file, filePath, index) => {
  const extension = getFileExtension(file, filePath);

  if (!isSupportedExtension(extension, VIDEO_EXTENSIONS)) {
    throw new Error('视频素材仅支持 mp4 / mov / m4v / 3gp');
  }

  const info = await getVideoInfo(filePath);
  const localInfo = await getLocalFileInfo(filePath);
  const width = Number(getVideoMetaValue(file, info, ['width', 'videoWidth'])) || 0;
  const height = Number(getVideoMetaValue(file, info, ['height', 'videoHeight'])) || 0;
  const duration = Number(getVideoMetaValue(file, info, ['duration'])) || 0;
  const fps = Number(getVideoMetaValue(file, info, ['fps', 'frameRate', 'frame_rate'])) || 0;
  const codec = getText(getVideoMetaValue(file, info, ['codec', 'videoCodec', 'video_codec']));
  const size = Number(file.size) || Number(localInfo.size) || 0;
  const thumbnailUrl = getText(
    file.thumbTempFilePath || file.thumbFilePath || file.thumbnailPath || file.thumbnail || file.coverTempFilePath,
  );

  if (size >= MAX_VIDEO_SIZE) throw new Error('单个视频素材需小于 500MB');
  if (duration > MAX_VIDEO_DURATION) throw new Error('单个视频素材不能超过 60 秒');
  if (width && height) assertMediaSide(width, height, MAX_MEDIA_SIDE, '视频素材单边需小于 2000px');
  if (fps && (fps < MIN_VIDEO_FPS || fps > MAX_VIDEO_FPS)) throw new Error('视频帧率需在 10～60fps');
  if (!isSupportedCodec(codec)) throw new Error('视频编码仅支持 h264 / hevc(h265)');

  return {
    id: `material-${Date.now()}-${index}`,
    name: getUploadFileName(filePath, `video-${Date.now()}.${extension || 'mp4'}`),
    path: filePath,
    mediaUrl: filePath,
    previewUrl: thumbnailUrl || filePath,
    previewType: thumbnailUrl ? 'image' : 'video',
    type: 'video',
    width,
    height,
    size,
    duration: duration || MAX_VIDEO_DURATION,
    durationText: formatDuration(duration || MAX_VIDEO_DURATION),
    fps,
    codec,
    sizeText: formatFileSize(size),
    metaText: getFileMetaText({
      width,
      height,
      size,
    }),
    url: '',
  };
};

const normalizeMaterialFile = async (file = {}, index = 0) => {
  const filePath = getPickedFilePath(file);
  const type = getText(file.fileType) || getMediaTypeByPath(filePath);

  if (!filePath) throw new Error('素材文件读取失败');
  if (type === 'image') return normalizeImageMaterial(file, filePath, index);
  if (type === 'video') return normalizeVideoMaterial(file, filePath, index);

  throw new Error('素材仅支持图片或视频');
};

const getStatusText = (status = '') => {
  const value = getText(status);
  const normalizedStatus = normalizeTaskStatus(value);
  const map = {
    [TASK_STATUS_PENDING]: '待处理',
    [TASK_STATUS_PROCESSING]: '处理中',
    [TASK_STATUS_SUCCEEDED]: '视频生成',
    [TASK_STATUS_FAILED]: '失败',
    [TASK_STATUS_PUBLISHED]: '已发布',
    [TASK_STATUS_DRAFT]: '暂存',
  };

  return map[normalizedStatus] || value || '已提交';
};

const getStatusTheme = (status = '') => {
  const normalizedStatus = normalizeTaskStatus(status);

  if (normalizedStatus === TASK_STATUS_SUCCEEDED || normalizedStatus === TASK_STATUS_PUBLISHED) return 'success';
  if (normalizedStatus === TASK_STATUS_FAILED) return 'danger';
  if (normalizedStatus === TASK_STATUS_DRAFT) return 'primary';
  if (isUnfinishedTaskStatus(normalizedStatus)) return 'warning';

  return 'primary';
};

const pickReasonText = (...values) => {
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];

    if (value && typeof value === 'object') {
      const nested = pickReasonText(
        value.failureReason,
        value.failure_reason,
        value.failReason,
        value.fail_reason,
        value.failMsg,
        value.fail_msg,
        value.errorMessage,
        value.error_message,
        value.errorMsg,
        value.error_msg,
        value.errMsg,
        value.message,
        value.msg,
        value.reason,
        value.detail,
        value.error,
        value.cause,
        value.data,
        value.result,
        value.response,
      );

      if (nested) return nested;
    }
    if (value && typeof value !== 'object') {
      const text = getText(value);

      if (text && text !== '[object Object]') return text;
    }
  }

  return '';
};

const getFailureReason = (item = {}) =>
  pickReasonText(
    item.failureReason,
    item.failure_reason,
    item.failReason,
    item.fail_reason,
    item.failMsg,
    item.fail_msg,
    item.failedReason,
    item.failed_reason,
    item.errorReason,
    item.error_reason,
    item.errorMessage,
    item.error_message,
    item.errorMsg,
    item.error_msg,
    item.errMsg,
    item.err_msg,
    item.statusReason,
    item.status_reason,
    item.resultMessage,
    item.result_message,
    item.taskMessage,
    item.task_message,
    item.reason,
    item.message,
    item.msg,
    item.error,
    item.cause,
    item.detail,
    item.remark,
    item.remarks,
    item.data,
    item.result,
    item.response,
  );

const getShanjianData = (item = {}) =>
  getObject(item.shanjianData || item.shanjian_data || (item.raw && (item.raw.shanjianData || item.raw.shanjian_data)));

const getProductionPayloadObjects = (item = {}) => {
  const source = getObject(item);
  const raw = getObject(source.raw);
  const detail = getObject(source.detail);
  const keys = [
    'payloadJson',
    'payload_json',
    'productionPayload',
    'production_payload',
    'draftPayload',
    'draft_payload',
    'requestPayload',
    'request_payload',
    'createPayload',
    'create_payload',
    'jsonPayload',
    'json_payload',
    'json',
    'payload',
    'data',
  ];
  const objects = [];
  const appendObject = (value) => {
    const object = getObject(value);

    if (object && typeof object === 'object' && !Array.isArray(object) && Object.keys(object).length) {
      objects.push(object);
    }
  };

  appendObject(source);
  appendObject(getShanjianData(source));
  keys.forEach((key) => appendObject(source[key]));

  if (Object.keys(raw).length) {
    appendObject(raw);
    appendObject(getShanjianData(raw));
    keys.forEach((key) => appendObject(raw[key]));
  }

  if (Object.keys(detail).length) {
    appendObject(detail);
    appendObject(getShanjianData(detail));
    keys.forEach((key) => appendObject(detail[key]));
  }

  return objects;
};

const getProcessRules = (shanjianData = {}) => getObject(shanjianData.processRules || shanjianData.process_rules);

const getHumanValue = (item = {}, field = 'id') => {
  const source = getObject(item);
  const shanjianData = getShanjianData(source);
  const human = getObject(
    source.human ||
      source.digitalHuman ||
      source.digital_human ||
      source.aiHuman ||
      source.ai_human ||
      source.virtualman ||
      shanjianData.human ||
      shanjianData.digitalHuman ||
      shanjianData.digital_human ||
      shanjianData.aiHuman ||
      shanjianData.ai_human ||
      shanjianData.virtualman,
  );

  if (field === 'name') {
    return pickText(
      source.aiHumanName,
      source.ai_human_name,
      source.humanName,
      source.human_name,
      source.virtualmanName,
      source.virtualman_name,
      shanjianData.aiHumanName,
      shanjianData.ai_human_name,
      shanjianData.humanName,
      shanjianData.human_name,
      shanjianData.virtualmanName,
      shanjianData.virtualman_name,
      human.name,
      human.title,
    );
  }

  return pickText(
    source.aiHumanId,
    source.ai_human_id,
    source.humanId,
    source.human_id,
    source.virtualmanId,
    source.virtualman_id,
    shanjianData.aiHumanId,
    shanjianData.ai_human_id,
    shanjianData.humanId,
    shanjianData.human_id,
    shanjianData.virtualmanId,
    shanjianData.virtualman_id,
    human.id,
    human.humanId,
    human.human_id,
    human.aiHumanId,
    human.ai_human_id,
    human.virtualmanId,
    human.virtualman_id,
  );
};

const getFirstFrameCover = (item = {}) => {
  const shanjianData = getShanjianData(item);
  const processRules = getProcessRules(shanjianData);

  return getObject(
    item.firstFrameCover ||
      item.first_frame_cover ||
      item.coverConfig ||
      item.cover_config ||
      processRules.firstFrameCover ||
      processRules.first_frame_cover,
  );
};

const getCoverFileUrl = (item = {}) => {
  const firstFrameCover = getFirstFrameCover(item);

  return formatApiUrl(
    firstFrameCover.imageUrl ||
      firstFrameCover.image_url ||
      item.cover ||
      item.coverUrl ||
      item.cover_url ||
      item.imageUrl ||
      item.image_url ||
      item.poster ||
      item.posterUrl ||
      item.poster_url,
  );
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

const getHumanPreviewUrl = (item = {}) => {
  const coverUrl = getHumanCoverUrl(item);
  const videoUrl = formatApiUrl(
    item.videoUrl || item.video_url || item.url || item.filepath || item.fileUrl || item.file_url,
  );

  return coverUrl || videoUrl;
};

const getTemplatePreviewUrl = (item = {}, type = 'video') =>
  formatApiUrl(
    item[`${type}TemplatePreviewUrl`] ||
      item[`${type}_template_preview_url`] ||
      item.previewUrl ||
      item.preview_url ||
      item.thumbnailUrl ||
      item.thumbnail_url ||
      item.coverUrl ||
      item.cover_url,
  );

const getMaterialSourceObject = (item = {}) => {
  if (typeof item === 'string') return { url: item };

  const source = getObject(item);
  const nestedKeys = ['material', 'media', 'file', 'resource', 'asset', 'item', 'data'];
  const nested = nestedKeys.map((key) => getObject(source[key])).find((object) => object && Object.keys(object).length);

  return nested
    ? {
        ...nested,
        ...source,
        url:
          source.url ||
          source.fileUrl ||
          source.file_url ||
          source.mediaUrl ||
          source.media_url ||
          nested.url ||
          nested.fileUrl ||
          nested.file_url ||
          nested.mediaUrl ||
          nested.media_url,
      }
    : source;
};

const getObjectChildren = (value = {}) => {
  const source = getObject(value);

  return Object.keys(source)
    .map((key) => getObject(source[key]))
    .filter((item) => item && typeof item === 'object' && !Array.isArray(item) && Object.keys(item).length);
};

const getMaterialUrl = (item = {}) => {
  const source = getMaterialSourceObject(item);

  return formatApiUrl(
    source.fileUrl ||
      source.file_url ||
      source.url ||
      source.mediaUrl ||
      source.media_url ||
      source.materialUrl ||
      source.material_url ||
      source.sourceUrl ||
      source.source_url ||
      source.resourceUrl ||
      source.resource_url ||
      source.assetUrl ||
      source.asset_url ||
      source.downloadUrl ||
      source.download_url ||
      source.ossUrl ||
      source.oss_url ||
      source.fullPath ||
      source.full_path ||
      source.src ||
      source.path ||
      source.videoUrl ||
      source.video_url ||
      source.imageUrl ||
      source.image_url,
  );
};

const getMaterialType = (item = {}) => {
  const source = getMaterialSourceObject(item);
  const type = getText(source.type || source.materialType || source.material_type || source.mediaType || source.media_type);

  if (type.toLowerCase().indexOf('image') > -1 || type === '图片') return 'image';
  if (type.toLowerCase().indexOf('video') > -1 || type === '视频') return 'video';

  return getMediaTypeByPath(getMaterialUrl(source));
};

const getMaterialCoverUrl = (item = {}, materialType = '') => {
  const source = getMaterialSourceObject(item);
  const coverUrl = formatApiUrl(
    source.coverUrl || source.cover_url || source.thumbnailUrl || source.thumbnail_url || source.imageUrl || source.image_url,
  );
  const previewUrl = formatApiUrl(source.previewUrl || source.preview_url);

  if (coverUrl) return coverUrl;
  if (previewUrl && (materialType === 'image' || isImageUrl(previewUrl))) return previewUrl;

  return '';
};

const getMaterialPreviewMeta = (item = {}) => {
  const materialType = getMaterialType(item);
  const url = getMaterialUrl(item);
  const coverUrl = getMaterialCoverUrl(item, materialType);
  const previewUrl = materialType === 'video' ? coverUrl || getVideoFirstFrameUrl(url, true) : coverUrl || url;

  return {
    previewUrl,
    previewType: materialType === 'video' && previewUrl === url ? 'video' : 'image',
  };
};

const getMaterialSourceArray = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    const array = getArray(value);

    if (array.length) return array;
    return value
      .split(/[\n,，]+/)
      .map((item) => getText(item))
      .filter(Boolean);
  }
  if (value && typeof value === 'object' && getMaterialUrl(value)) return [value];

  return getArray(value);
};

const getSceneMaterialsFromSource = (scene = {}) =>
  []
    .concat(getMaterialSourceArray(scene && (scene.material || scene.material_url || scene.materialUrl)))
    .concat(getMaterialSourceArray(scene && (scene.media || scene.file || scene.resource || scene.asset)))
    .concat(getMaterialSourceArray(scene && (scene.materials || scene.materialList || scene.material_list)))
    .concat(getMaterialSourceArray(scene && (scene.materialUrls || scene.material_urls)))
    .concat(getMaterialSourceArray(scene && (scene.materialUrlList || scene.material_url_list)))
    .concat(getMaterialSourceArray(scene && (scene.files || scene.fileList || scene.file_list)))
    .concat(getMaterialSourceArray(scene && (scene.items || scene.mediaList || scene.media_list || scene.resources)))
    .concat(getMaterialSourceArray(scene && (scene.assets || scene.assetList || scene.asset_list)))
    .concat(getMaterialSourceArray(scene && (scene['素材'] || scene['素材列表'])));

const getPayloadJsonSceneList = (value = {}) => {
  const candidates = [];
  const visited = [];
  const collectPayloadJson = (sourceValue, depth = 0) => {
    const source = getObject(sourceValue);

    if (!source || typeof source !== 'object' || Array.isArray(source) || depth > 5) return;
    if (visited.includes(source)) return;
    visited.push(source);

    const payloadJson = getObject(source.payloadJson || source.payload_json);
    if (payloadJson && Object.keys(payloadJson).length) candidates.push(payloadJson);

    getObjectChildren(source).forEach((child) => collectPayloadJson(child, depth + 1));
  };

  collectPayloadJson(value);

  for (let index = 0; index < candidates.length; index += 1) {
    const item = candidates[index];
    const scenes = item.sceneList || item.scene_list || item.scenes;
    const list = Array.isArray(scenes) ? scenes : getArray(scenes);

    if (list.length) {
      return list.map((scene) => {
        const sourceScene = getObject(scene);
        const directMaterials = getSceneMaterialsFromSource(sourceScene);

        return {
          ...sourceScene,
          materials: directMaterials,
        };
      });
    }
  }

  return [];
};

const getRawSceneMaterials = (...values) => {
  const visit = (value, depth = 0) => {
    if (!value || depth > 4) return [];
    if (Array.isArray(value)) {
      return value.reduce((items, scene) => items.concat(getSceneMaterialsFromSource(scene)), []);
    }
    if (typeof value !== 'object') return [];

    const payloadJsonSceneMaterials = visit(getPayloadJsonSceneList(value), depth + 1);
    if (payloadJsonSceneMaterials.length) return payloadJsonSceneMaterials;

    const scenes = value.scenes || value.sceneList || value.scene_list || value.storyboards || value.shots;
    const sceneMaterials = visit(scenes, depth + 1);
    if (sceneMaterials.length) return sceneMaterials;

    return visit(
      value.productionPayload ||
        value.production_payload ||
        value.draftPayload ||
        value.draft_payload ||
        value.payloadJson ||
        value.payload_json ||
        value.requestPayload ||
        value.request_payload ||
        value.shanjianData ||
        value.shanjian_data ||
        value.data ||
        value.payload,
      depth + 1,
    );
  };

  return values.reduce((items, value) => items.concat(visit(value)), []);
};

const getDetailMaterials = (item = {}) => {
  const shanjianData = getShanjianData(item);
  const payloadObjects = getProductionPayloadObjects(item);
  const payloadMaterials = payloadObjects.reduce(
    (items, object) =>
      items
        .concat(getArray(object.materials))
        .concat(getArray(object.materialList || object.material_list))
        .concat(getArray(object.selectedMaterials || object.selected_materials))
        .concat(getArray(object.clipMaterials || object.clip_materials))
        .concat(getRawSceneMaterials(object)),
    [],
  );

  return []
    .concat(getArray(item.materials))
    .concat(getArray(item.materialList || item.material_list))
    .concat(getArray(item.selectedMaterials || item.selected_materials))
    .concat(getArray(item.clipMaterials || item.clip_materials))
    .concat(getArray(shanjianData.materials))
    .concat(payloadMaterials);
};

const getBgmusicUrl = (item = {}) => {
  const shanjianData = getShanjianData(item);
  const packRules = getObject(shanjianData.packRules || shanjianData.pack_rules);
  const bgmusic = getObject(item.bgmusic || item.bgMusic || item.bg_music || shanjianData.bgmusic || shanjianData.bgMusic || shanjianData.bg_music);
  const backgroundMusic = getObject(
    item.backgroundMusic ||
      item.background_music ||
      packRules.backgroundMusic ||
      packRules.background_music ||
      shanjianData.backgroundMusic ||
      shanjianData.background_music,
  );

  return formatApiUrl(
    bgmusic.url ||
      bgmusic.audioUrl ||
      bgmusic.audio_url ||
      bgmusic.musicUrl ||
      bgmusic.music_url ||
      backgroundMusic.audioUrl ||
      backgroundMusic.audio_url ||
      backgroundMusic.musicUrl ||
      backgroundMusic.music_url ||
      backgroundMusic.url ||
      item.musicUrl ||
      item.music_url ||
      shanjianData.musicUrl ||
      shanjianData.music_url,
  );
};

const normalizePrefillMaterials = (items = []) => {
  const seen = {};

  return items
    .map((item, index) => {
      const source = getMaterialSourceObject(item);
      const url = getMaterialUrl(source);
      const type = getMaterialType(source);
      const duration = getMaterialDuration({
        ...source,
        type,
      });
      const previewMeta = getMaterialPreviewMeta(source);

      if (!url || seen[url]) return null;
      seen[url] = true;

      return {
        id: pickText(source.id, source.materialId, source.material_id, source.fileId, source.file_id, url) || `prefill-material-${index}`,
        title: pickText(source.title, source.name, source.fileName, source.file_name) || `素材 ${index + 1}`,
        type,
        url,
        mediaUrl: url,
        previewUrl: previewMeta.previewUrl,
        previewType: previewMeta.previewType,
        duration,
        durationText: formatDuration(duration),
        metaText:
          pickText(source.title, source.name, source.metaText, source.meta_text) ||
          `${type === 'video' ? '已选视频素材' : '已选图片素材'} · ${formatDuration(duration)}`,
      };
    })
    .filter(Boolean);
};

const buildSubmitMaterial = (material = {}, fileUrl = '') => {
  const type = getMaterialType({
    ...material,
    url: fileUrl || material.url || material.mediaUrl || material.fileUrl || material.file_url,
  });
  const submitUrl = getSubmitMaterialUrl({
    fileUrl: fileUrl || getMaterialUrl(material),
    type,
  });
  const duration = getMaterialDuration({
    ...material,
    type,
  });

  if (!submitUrl) return null;

  return {
    id: pickText(material.id, material.materialId, material.material_id, material.fileId, material.file_id, submitUrl),
    title: pickText(material.title, material.name, material.fileName, material.file_name) || '素材',
    type,
    fileUrl: submitUrl,
    file_url: submitUrl,
    url: submitUrl,
    mediaUrl: submitUrl,
    media_url: submitUrl,
    duration,
    durationText: formatDuration(duration),
    duration_text: formatDuration(duration),
    durationSeconds: duration,
    duration_seconds: duration,
    soundSwitch: false,
  };
};

const cleanSceneText = (value = '') =>
  getText(value)
    .replace(/^\s*(?:【?(?:标题|话题|标签)】?)\s*[:：].*$/i, '')
    .replace(/^\s*(?:【?(?:文案|正文|内容|口播)】?)\s*[:：]?\s*/i, '')
    .replace(/^\s*(?:分镜|镜头|场景|片段)\s*[第]?\s*[0-9０-９一二三四五六七八九十百]*\s*[）).、:：-]?\s*/i, '')
    .replace(/^\s*\d+\s*[.、)]\s*/, '')
    .trim();

const cleanScriptContent = (content = '') =>
  `${content || ''}`
    .split(/\r?\n/)
    .map(cleanSceneText)
    .filter(Boolean)
    .join('\n');

const createScene = (content = '', materials = []) => ({
  id: `scene-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  content: cleanSceneText(content),
  materials: materials || [],
});

const splitScriptToSceneTexts = (script = '') =>
  cleanScriptContent(script)
    .split(/\n{2,}|\n(?=\d+[.、])|(?=\s*(?:分镜|镜头|场景|片段)\s*[第]?\s*[0-9０-９一二三四五六七八九十百]*\s*[）).、:：-]?)|(?=第[一二三四五六七八九十]+[个段幕镜])/)
    .map(cleanSceneText)
    .filter(Boolean);

const getLineBreakCount = (text = '') => (`${text || ''}`.match(/\n/g) || []).length;

const splitSceneInputText = (text = '', previousText = '', cursor = -1) => {
  const source = `${text || ''}`.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const previous = `${previousText || ''}`.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  if (getLineBreakCount(source) <= getLineBreakCount(previous)) return null;

  let splitIndex = Number(cursor) - 1;

  if (splitIndex < 0 || source.charAt(splitIndex) !== '\n') {
    splitIndex = source.indexOf('\n');
  }
  if (splitIndex < 0) return null;

  return {
    before: source.slice(0, splitIndex),
    after: source.slice(splitIndex + 1),
  };
};

const buildScenesFromScript = (script = '', materials = []) => {
  const chunks = splitScriptToSceneTexts(script);

  if (chunks.length) return chunks.map((content, index) => createScene(content, index === 0 ? materials : []));

  return [createScene(getText(script), materials)];
};

const getSceneMaterialList = (scenes = []) =>
  (scenes || []).reduce((items, scene) => items.concat((scene && scene.materials) || []), []);

const getSceneListFromObject = (...values) => {
  const visit = (value, depth = 0) => {
    if (!value || depth > 4) return [];
    if (Array.isArray(value)) return value;
    if (typeof value !== 'object') return [];

    const payloadJsonSceneList = getPayloadJsonSceneList(value);
    if (payloadJsonSceneList.length) return payloadJsonSceneList;

    const direct = value.scenes || value.sceneList || value.scene_list || value.storyboards || value.shots;
    const directList = visit(direct, depth + 1);
    if (directList.length) return directList;

    const nested =
      value.productionPayload ||
      value.production_payload ||
      value.draftPayload ||
      value.draft_payload ||
      value.payloadJson ||
      value.payload_json ||
      value.requestPayload ||
      value.request_payload ||
      value.shanjianData ||
      value.shanjian_data ||
      value.data ||
      value.payload;
    return visit(nested, depth + 1);
  };

  for (let index = 0; index < values.length; index += 1) {
    const list = visit(values[index]);
    if (list.length) return list;
  }

  return [];
};

const normalizePrefillScenes = (...values) =>
  getSceneListFromObject(...values)
    .map((scene, index) => {
      const source = getObject(scene);
      const captions = getObject(source.captions || source.caption);
      const content = cleanSceneText(
        pickText(source.content, source.text, source.script, captions.content, captions.text, source.captions, source.caption),
      );
      const materials = normalizePrefillMaterials(
        getSceneMaterialsFromSource(source),
      );

      return content || materials.length ? createScene(content || `分镜 ${index + 1}`, materials) : null;
    })
    .filter(Boolean);

const normalizePrefillCoverFile = (item = {}) => {
  const coverUrl = getCoverFileUrl(item);

  if (!coverUrl) return null;

  return {
    id: pickText(item.coverId, item.cover_id, coverUrl) || `cover-${Date.now()}`,
    path: coverUrl,
    previewUrl: coverUrl,
    url: coverUrl,
    name: pickText(item.coverName, item.cover_name, item.name) || '已选择封面',
    metaText: '已选择封面',
    uploadStatus: 'success',
    uploadError: '',
  };
};

const normalizeRemoteCoverFile = (url = '', name = '已选择封面') => {
  const coverUrl = formatApiUrl(url);

  if (!coverUrl) return null;

  return {
    id: `remote-cover-${Date.now()}`,
    path: coverUrl,
    previewUrl: coverUrl,
    url: coverUrl,
    name,
    metaText: '已选择数字人封面，可更改',
    uploadStatus: 'success',
    uploadError: '',
  };
};

const mapDefaultHumanOption = (item = {}, index = 0) => ({
  id: getResourceId(item) || `human-${index}`,
  title: getResourceTitle(item, `数字人 ${index + 1}`),
  previewUrl: getHumanPreviewUrl(item),
  coverUrl: getHumanCoverUrl(item),
});

const mapDefaultVoiceOption = (item = {}, index = 0) => ({
  id: getResourceId(item) || `voice-${index}`,
  title: getResourceTitle(item, `声音 ${index + 1}`),
  speedRatio: getVoiceSpeedRatio(item),
});

const mergeDetailSource = (item = {}) => ({
  ...getObject(item.raw),
  ...getObject(item.response),
  ...getObject(item.detail),
  ...item,
});

const getTaskRecordId = (item = {}) =>
  pickText(
    item.id,
    item.videoId,
    item.video_id,
    item.taskId,
    item.task_id,
    item.taskid,
    item.draftId,
    item.draft_id,
    item.recordId,
    item.record_id,
  );

const getDraftRecordId = (item = {}) => {
  const recordId = pickText(
    item.draftRecordId,
    item.draft_record_id,
    item.draftId,
    item.draft_id,
    item.id,
    item.videoId,
    item.video_id,
    item.recordId,
    item.record_id,
  );

  return /^mix-task-\d+$/.test(recordId) ? '' : recordId;
};

const buildProductionPrefillDraft = (item = {}, productionType = 'mix') => {
  const source = mergeDetailSource(item);
  const shanjianData = getShanjianData(source);
  const payloadObjects = getProductionPayloadObjects(source);
  const firstFrameCover = getFirstFrameCover(source);
  const selectedMaterials = normalizePrefillMaterials(getDetailMaterials(source));
  const scenes = normalizePrefillScenes(source, shanjianData, ...payloadObjects);
  const draftRecordId = getDraftRecordId(source);
  const humanId = pickText(getHumanValue(source), ...payloadObjects.map((object) => getHumanValue(object)));
  const normalizedType = inferProductionTypeFromSceneData(
    {
      productionType: pickText(source.productionType, source.production_type, shanjianData.productionType, shanjianData.production_type),
      fallback: productionType,
      scenes,
      humanId,
    },
  );

  return {
    draftRecordId,
    id: draftRecordId,
    productionType: normalizedType,
    source: 'videoDetailRemake',
    title: pickText(source.title, source.name),
    topic: pickText(source.topic, source.tags, source.tag),
    script: pickText(source.script, source.content, source.text, source.desc),
    content: pickText(source.script, source.content, source.text, source.desc),
    humanId,
    humanName: pickText(getHumanValue(source, 'name'), ...payloadObjects.map((object) => getHumanValue(object, 'name'))),
    humanPreviewUrl: formatApiUrl(source.humanPreviewUrl || source.human_preview_url || source.avatarUrl || source.avatar_url),
    voiceId: pickText(source.voiceId, source.voice_id, source.speakerId, source.speaker_id, shanjianData.speakerId, shanjianData.speaker_id),
    voiceName: pickText(source.voiceName, source.voice_name, source.speakerName, source.speaker_name),
    voiceSpeedRatio: getVoiceSpeedRatio(source),
    videoTemplateId: pickText(source.videoTemplateId, source.video_template_id, source.styleId, source.style_id, shanjianData.styleId, shanjianData.style_id),
    videoTemplateName: pickText(source.videoTemplateName, source.video_template_name, source.styleName, source.style_name),
    videoTemplatePreviewUrl: getTemplatePreviewUrl(source, 'video'),
    coverTemplateId: pickText(
      source.coverTemplateId,
      source.cover_template_id,
      firstFrameCover.templateId,
      firstFrameCover.template_id,
    ),
    coverTemplateName: pickText(source.coverTemplateName, source.cover_template_name),
    coverTemplatePreviewUrl: getTemplatePreviewUrl(source, 'cover'),
    bgmusic: getBgmusicUrl(source),
    bgmusicName: pickText(source.bgmusicName, source.bg_music_name, source.musicName, source.music_name),
    coverFile: normalizePrefillCoverFile(source),
    selectedMaterials,
    materials: selectedMaterials,
    scenes,
    createdAt: Date.now(),
  };
};

const mapTaskItem = (item, index) => {
  const task = item || {};
  const publishId = getTaskRecordId(task);
  const id = publishId || `mix-task-${index}`;
  const videoUrl = getTaskVideoUrl(task);
  const coverUrl = getCoverFileUrl(task);
  const script = getText(task.script || task.content || task.text);
  const topic = getText(task.topic || task.tags || task.tag);
  const status = getStatusValue(task);
  const canContinueDraft = isDraftRecord(task, status);
  const displayStatus = canContinueDraft ? TASK_STATUS_DRAFT : status;
  const canPublish = isVideoGeneratedStatus(displayStatus);
  const canRemake = isVideoFailedStatus(displayStatus);
  const failureReason = canRemake ? getFailureReason(task) || '暂无失败原因' : '';
  const creatorInfo = getCreatorInfo(task);

  return {
    id,
    publishId,
    title: getText(task.title || task.name) || `混剪视频 ${index + 1}`,
    topic,
    script,
    coverUrl,
    videoUrl,
    voiceName: getText(task.voiceName || task.voice_name || task.speakerName || task.speaker_name),
    humanName: getText(
      task.aiHumanName || task.ai_human_name || task.humanName || task.human_name || task.virtualmanName,
    ),
    coverTemplateName: getText(task.coverTemplateName || task.cover_template_name),
    videoTemplateName: getText(task.videoTemplateName || task.video_template_name || task.styleName || task.style_name),
    statusText: getStatusText(displayStatus),
    statusTheme: getStatusTheme(displayStatus),
    statusRaw: displayStatus,
    failureReason,
    canPublish,
    canRemake,
    canContinueDraft,
    createdAt: getText(task.createTime || task.created_time || task.createdAt || task.created_at),
    taskId: getText(task.taskId || task.task_id || task.taskid),
    materials: getDetailMaterials(task),
    ...creatorInfo,
    raw: task,
  };
};

Page({
  data: {
    pageTitle: '素材混剪',
    mode: 'list',
    productionType: 'mix',
    productionModes: PRODUCTION_MODE_TABS,
    isDirectCreate: false,
    createBackText: '返回列表',
    list: [],
    detailItem: null,
    isLoadingList: false,
    isLoadingMore: false,
    errorText: '',
    isSavingDraft: false,
    draftRecordId: '',
    isDraftContinuation: false,
    page: 1,
    nextCursor: '',
    hasMore: true,

    formTitle: '',
    formTopic: '',
    formTopicTags: [],
    topicInput: '',
    formScript: '',
    scriptLength: 0,
    instructionSetType: '',
    selectedHumanId: '',
    selectedHumanName: '',
    selectedHumanPreviewUrl: '',
    selectedVoiceId: '',
    selectedVoiceName: '',
    selectedVoiceSpeedRatio: 1,
    selectedVideoTemplateId: '',
    selectedVideoTemplateName: '',
    selectedVideoTemplatePreviewUrl: '',
    selectedCoverTemplateId: '',
    selectedCoverTemplateName: '',
    selectedCoverTemplatePreviewUrl: '',
    selectedMusicId: '',
    selectedMusicName: '',
    selectedMusicUrl: '',
    presetPanelVisible: false,
    isLoadingPresets: false,
    presetList: [],
    presetErrorText: '',
    selectedMaterials: [],
    activeSceneId: '',
    focusedSceneId: '',
    scenes: [],
    sceneCount: 0,
    sceneMaterialCount: 0,
    coverFile: null,
    materials: [],
    materialTotalCount: 0,
    totalMaterialDurationText: '0:00',
    isSubmitting: false,
    isSavingVideo: false,
    isPublishingVideo: false,
    publishPanelVisible: false,
    isLoadingPublishAccounts: false,
    publishAccounts: [],
    selectedPublishAccountId: '',
    selectedPublishAccount: '',
    publishMode: 'scheduled',
    publishDate: '',
    publishTime: '',
    pendingPublishVideoId: '',
    pendingPublishTitle: '',
  },

  formTitleDraft: '',
  topicInputDraft: '',
  formScriptDraft: '',
  messageSubscribeRequested: false,

  onLoad(options = {}) {
    if (!requireLogin()) return;

    const source = getText(options.source || options.from);
    const isDirectCreate = getText(options.mode) === 'create';
    const requestedProductionType = getText(options.productionType || options.production_type);
    let fallbackProductionType = 'mix';

    if (source === 'videoManager') fallbackProductionType = 'oral';
    if (source === 'videoChat') fallbackProductionType = 'professional';

    const productionType = normalizeProductionType(requestedProductionType, fallbackProductionType);
    const productionConfig = getProductionConfig(productionType);

    preloadSubscribeMessageTemplates({
      type: productionConfig.subscribeType,
      title: productionConfig.subscribeTitle,
    });

    this.showShareMenu();

    if (isDirectCreate) {
      this.resetForm();
      this.setData({
        pageTitle: productionConfig.pageTitle,
        mode: 'create',
        productionType,
        isDirectCreate: true,
        createBackText: source === 'videoManager' ? '返回视频管理' : '返回聊天',
      });
      this.applyProductionPrefill(options);
      this.applyDefaultCreateSelections();
      return;
    }

    this.loadList({
      reset: true,
    });
  },

  showShareMenu() {
    if (!wx.showShareMenu) return;

    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline'],
    });
  },

  getShareTitle() {
    const detailItem = this.data.detailItem || {};

    if (this.data.mode === 'detail' && detailItem.title) return `${detailItem.title} - 亿秀(喀理)系统视频制作`;
    if (this.data.mode === 'create') return '来亿秀(喀理)系统制作一条数字人视频';

    return '亿秀(喀理)系统素材混剪视频制作';
  },

  getSharePath() {
    if (this.data.mode === 'create' && this.data.isDirectCreate) {
      return `${MIX_VIDEO_SHARE_PATH}?mode=create&source=videoManager`;
    }

    return MIX_VIDEO_SHARE_PATH;
  },

  getShareQuery() {
    const sharePath = this.getSharePath();
    const queryIndex = sharePath.indexOf('?');

    return queryIndex > -1 ? sharePath.slice(queryIndex + 1) : '';
  },

  onShareAppMessage() {
    const detailItem = this.data.detailItem || {};

    return {
      title: this.getShareTitle(),
      path: this.getSharePath(),
      imageUrl: detailItem.coverUrl || MIX_VIDEO_SHARE_IMAGE,
    };
  },

  onShareTimeline() {
    const detailItem = this.data.detailItem || {};

    return {
      title: this.getShareTitle(),
      query: this.getShareQuery(),
      imageUrl: detailItem.coverUrl || MIX_VIDEO_SHARE_IMAGE,
    };
  },

  onShow() {
    this.applySelectedOption();
  },

  onPullDownRefresh() {
    if (this.data.mode !== 'list') {
      wx.stopPullDownRefresh();
      return;
    }

    this.loadList({
      reset: true,
    })
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.mode === 'list') this.loadNextPage();
  },

  loadNextPage() {
    if (this.data.isLoadingList || this.data.isLoadingMore || !this.data.hasMore) return Promise.resolve();

    return this.loadList({
      reset: false,
    });
  },

  async loadList({ reset = true } = {}) {
    const cursor = reset ? '' : this.data.nextCursor;
    const page = reset ? 1 : this.data.page + 1;
    const loadingKey = reset ? 'isLoadingList' : 'isLoadingMore';

    if (!reset && !cursor && !this.data.hasMore) return Promise.resolve();

    this.setData({
      [loadingKey]: true,
      errorText: reset ? '' : this.data.errorText,
    });

    try {
      const params = {
        page,
        page_size: PAGE_SIZE,
      };

      if (cursor) params.start_cursor = cursor;

      const response = await request(MIX_LIST_URL, 'GET', params);
      const currentList = reset ? [] : this.data.list;
      const items = getApiList(response).map((item, index) => mapTaskItem(item, currentList.length + index));
      const nextCursor = getNextCursor(response);

      this.setData({
        list: currentList.concat(items),
        page,
        nextCursor,
        hasMore: getHasMore(response, cursor, items),
        [loadingKey]: false,
      });
    } catch (err) {
      const list = reset ? [] : this.data.list;

      this.setData({
        list,
        hasMore: false,
        [loadingKey]: false,
        errorText: reset ? getUploadErrorMessage(err, '混剪视频列表获取失败') : '',
      });
    }
  },

  openCreate() {
    this.resetForm();
    const productionConfig = getProductionConfig('mix');

    this.setData({
      pageTitle: productionConfig.pageTitle,
      mode: 'create',
      productionType: productionConfig.key,
      isDirectCreate: false,
      createBackText: '返回列表',
      draftRecordId: '',
    });
    this.applyDefaultCreateSelections();
  },

  backToList() {
    if (this.data.isDirectCreate && getCurrentPages().length > 1) {
      wx.navigateBack();
      return;
    }

    this.setData({
      pageTitle: '素材混剪',
      mode: 'list',
      productionType: 'mix',
      isDirectCreate: false,
      createBackText: '返回列表',
      detailItem: null,
      draftRecordId: '',
      isDraftContinuation: false,
    });
  },

  openDetail(e) {
    const item = this.data.list[Number(e.currentTarget.dataset.index)];

    if (!item) return;

    if (item.canContinueDraft || isDraftRecord(item.raw || item, item.statusRaw || item.statusText || item.status)) {
      this.continueDraftRecord(item);
      return;
    }

    this.setData({
      pageTitle: '素材混剪',
      mode: 'detail',
      detailItem: item,
    });
    this.loadDetail(item);
  },

  async fetchDetailItem(item = {}) {
    const id = getText(item.publishId || item.id || item.taskId);

    if (!id) return item;

    const response = await request(MIX_DETAIL_URL, 'GET', {
      id,
    });
    const detail = getDetailPayload(response);
    const merged = {
      ...(item.raw || {}),
      ...detail,
      id: detail.id || item.publishId || item.id,
      taskId: detail.taskId || detail.task_id || item.taskId,
    };

    return mapTaskItem(merged, 0);
  },

  async continueDraftRecord(item = {}) {
    let detailItem = item;
    let loadingShown = false;

    try {
      wx.showLoading({
        title: '读取暂存',
      });
      loadingShown = true;
      detailItem = await this.fetchDetailItem(item);
    } catch (err) {
      detailItem = item;
    } finally {
      if (loadingShown) wx.hideLoading();
    }

    const prefillDraft = buildProductionPrefillDraft(detailItem, 'mix');
    const productionType = normalizeProductionType(prefillDraft.productionType, 'mix');
    const draftRecordId = prefillDraft.draftRecordId || getDraftRecordId(detailItem);

    wx.setStorageSync(PRODUCTION_PREFILL_STORAGE_KEY, prefillDraft);
    this.resetForm();
    this.setData({
      pageTitle: '继续制作',
      mode: 'create',
      productionType,
      isDirectCreate: false,
      createBackText: '返回列表',
      draftRecordId,
      isDraftContinuation: true,
    });
    this.applyProductionPrefill({
      prefill: '1',
      draft: '1',
      draftId: draftRecordId,
    });
    this.applyDefaultCreateSelections();
  },

  async loadDetail(item = {}) {
    try {
      const detailItem = await this.fetchDetailItem(item);

      this.setData({
        detailItem,
        list: this.data.list.map((record) => (record.id === item.id ? detailItem : record)),
      });
    } catch (err) {
      // 列表数据已经可以展示详情，详情接口失败时保持当前数据。
    }
  },

  async remakeDetailVideo() {
    const item = this.data.detailItem || {};

    if (!item.canRemake) {
      this.showToast('当前状态不支持重新制作');
      return;
    }

    let detailItem = item;
    let loadingShown = false;

    try {
      wx.showLoading({
        title: '读取详情',
      });
      loadingShown = true;
      detailItem = await this.fetchDetailItem(item);
      this.setData({
        detailItem,
      });
    } catch (err) {
      detailItem = item;
    } finally {
      if (loadingShown) wx.hideLoading();
    }

    const prefillDraft = buildProductionPrefillDraft(detailItem, 'mix');
    const productionType = normalizeProductionType(prefillDraft.productionType, 'mix');

    wx.setStorageSync(PRODUCTION_PREFILL_STORAGE_KEY, prefillDraft);
    this.resetForm();
    this.setData({
      pageTitle: '重新制作',
      mode: 'create',
      productionType,
      isDirectCreate: false,
      createBackText: '返回列表',
      draftRecordId: '',
    });
    this.applyProductionPrefill({
      prefill: '1',
      remake: '1',
    });
    this.applyDefaultCreateSelections();
  },

  resetForm() {
    this.formTitleDraft = '';
    this.topicInputDraft = '';
    this.formScriptDraft = '';
    this.messageSubscribeRequested = false;
    this.setData({
      formTitle: '',
      formTopic: '',
      formTopicTags: [],
      topicInput: '',
      formScript: '',
      scriptLength: 0,
      selectedHumanId: '',
      selectedHumanName: '',
      selectedHumanPreviewUrl: '',
      selectedVoiceId: '',
      selectedVoiceName: '',
      selectedVoiceSpeedRatio: 1,
      selectedVideoTemplateId: '',
      selectedVideoTemplateName: '',
      selectedVideoTemplatePreviewUrl: '',
      selectedCoverTemplateId: '',
      selectedCoverTemplateName: '',
      selectedCoverTemplatePreviewUrl: '',
      selectedMusicId: '',
      selectedMusicName: '',
      selectedMusicUrl: '',
      presetPanelVisible: false,
      presetErrorText: '',
      selectedMaterials: [],
      activeSceneId: '',
      focusedSceneId: '',
      scenes: buildScenesFromScript(''),
      sceneCount: 1,
      sceneMaterialCount: 0,
      coverFile: null,
      materials: [],
      materialTotalCount: 0,
      totalMaterialDurationText: '0:00',
      draftRecordId: '',
      isDraftContinuation: false,
    });
  },

  refreshSceneStats(scenes = this.data.scenes) {
    const sceneMaterials = getSceneMaterialList(scenes);

    return {
      scenes,
      sceneCount: scenes.length,
      sceneMaterialCount: sceneMaterials.length,
      materialTotalCount: this.getMaterialTotalCount(this.data.materials, this.data.selectedMaterials, scenes),
      totalMaterialDurationText: this.getTotalMaterialDurationText(this.data.materials, this.data.selectedMaterials, scenes),
    };
  },

  switchProductionType(e) {
    this.syncFormDraftsToData();

    const nextType = normalizeProductionType(e.currentTarget.dataset.type, this.data.productionType);

    if (nextType === this.data.productionType || this.data.isSubmitting || this.data.isSavingDraft) return;

    const currentType = this.data.productionType;
    const currentIsCustom = isCustomMixcutProduction(currentType);
    const nextIsCustom = isCustomMixcutProduction(nextType);
    const currentConfig = getProductionConfig(currentType);
    const nextConfig = getProductionConfig(nextType);
    const sceneChanged = currentConfig.templateScene !== nextConfig.templateScene;
    const data = {
      productionType: nextType,
      pageTitle: this.data.isDirectCreate ? nextConfig.pageTitle : this.data.pageTitle,
      activeSceneId: '',
      focusedSceneId: '',
      presetPanelVisible: false,
      draftRecordId: '',
      isDraftContinuation: false,
    };

    if (sceneChanged) {
      data.selectedVideoTemplateId = '';
      data.selectedVideoTemplateName = '';
      data.selectedVideoTemplatePreviewUrl = '';
      data.selectedCoverTemplateId = '';
      data.selectedCoverTemplateName = '';
      data.selectedCoverTemplatePreviewUrl = '';
    }

    if (needsHumanForProduction(currentType) !== needsHumanForProduction(nextType)) {
      data.selectedHumanId = '';
      data.selectedHumanName = '';
      data.selectedHumanPreviewUrl = '';
    }

    if (!currentIsCustom && nextIsCustom) {
      const cleanFormScript = cleanScriptContent(this.formScriptDraft);

      this.formScriptDraft = cleanFormScript;
      data.formScript = cleanFormScript;
      data.scriptLength = cleanFormScript.length;
      data.scenes = buildScenesFromScript(cleanFormScript, []);
      data.materials = [];
      data.selectedMaterials = [];
    }

    if (currentIsCustom && !nextIsCustom) {
      const sceneScript = cleanScriptContent((this.data.scenes || []).map((scene) => getText(scene.content)).filter(Boolean).join('\n\n'));

      data.materials = [];
      data.selectedMaterials = [];
      this.formScriptDraft = sceneScript;
      data.formScript = sceneScript;
      data.scriptLength = sceneScript.length;
    }

    if (currentIsCustom && nextIsCustom && sceneChanged) {
      data.scenes = (this.data.scenes || []).map((scene) => createScene(scene.content));
    }

    if (!currentIsCustom && !nextIsCustom && sceneChanged) {
      data.materials = [];
      data.selectedMaterials = [];
    }

    const nextScenes = data.scenes || this.data.scenes;
    const nextMaterials = data.materials || this.data.materials;
    const nextSelectedMaterials = data.selectedMaterials || this.data.selectedMaterials;

    Object.assign(data, {
      sceneCount: nextScenes.length,
      sceneMaterialCount: getSceneMaterialList(nextScenes).length,
      materialTotalCount: this.getMaterialTotalCount(nextMaterials, nextSelectedMaterials, nextScenes),
      totalMaterialDurationText: this.getTotalMaterialDurationText(nextMaterials, nextSelectedMaterials, nextScenes),
    });

    this.setData(data);
    this.applyDefaultCreateSelections();
  },

  getCurrentFormValues() {
    const formTitle = getText(this.formTitleDraft);
    const topicTags = normalizeTopicTags((this.data.formTopicTags || []).concat(normalizeTopicTags(this.topicInputDraft)));
    const formTopic = formatTopicText(topicTags) || getText(this.data.formTopic);
    const formScript = getText(this.formScriptDraft);

    return {
      formTitle,
      formTopic,
      formTopicTags: normalizeTopicTags(formTopic),
      formScript,
    };
  },

  syncFormDraftsToData() {
    const values = this.getCurrentFormValues();

    this.formTitleDraft = values.formTitle;
    this.topicInputDraft = '';
    this.formScriptDraft = values.formScript;
    this.setData({
      formTitle: values.formTitle,
      formTopic: values.formTopic,
      formTopicTags: values.formTopicTags,
      topicInput: '',
      formScript: values.formScript,
      scriptLength: values.formScript.length,
    });

    return values;
  },

  setFormDrafts({ formTitle = '', formTopic = '', formScript = '' } = {}) {
    const topicTags = normalizeTopicTags(formTopic);
    const normalizedTopic = formatTopicText(topicTags) || getText(formTopic);
    const normalizedScript = getText(formScript);

    this.formTitleDraft = getText(formTitle);
    this.topicInputDraft = '';
    this.formScriptDraft = normalizedScript;

    return {
      formTitle: this.formTitleDraft,
      formTopic: normalizedTopic,
      formTopicTags: topicTags,
      topicInput: '',
      formScript: normalizedScript,
      scriptLength: normalizedScript.length,
    };
  },

  onTitleInput(e) {
    this.formTitleDraft = getText(getEventValue(e));
  },

  onTitleBlur(e) {
    this.formTitleDraft = getText(getEventValue(e));
    this.setData({
      formTitle: this.formTitleDraft,
    });
  },

  onTopicInput(e) {
    this.topicInputDraft = getText(getEventValue(e));
  },

  commitTopicInput(e) {
    const inputText = getText(getEventValue(e)) || this.topicInputDraft;
    const tags = normalizeTopicTags((this.data.formTopicTags || []).concat(normalizeTopicTags(inputText)));
    const formTopic = formatTopicText(tags);

    this.topicInputDraft = '';
    this.setData({
      formTopic,
      formTopicTags: tags,
      topicInput: '',
    });
  },

  removeTopicTag(e) {
    const index = Number(e.currentTarget.dataset.index);
    const tags = (this.data.formTopicTags || []).filter((_, tagIndex) => tagIndex !== index);
    const formTopic = formatTopicText(tags);

    this.topicInputDraft = '';
    this.setData({
      formTopic,
      formTopicTags: tags,
      topicInput: '',
    });
  },

  onScriptInput(e) {
    this.formScriptDraft = `${getEventValue(e) || ''}`;
  },

  onScriptBlur(e) {
    this.formScriptDraft = getText(getEventValue(e));
    this.setData({
      formScript: this.formScriptDraft,
      scriptLength: this.formScriptDraft.length,
    });
  },

  applyProductionPrefill(options = {}) {
    const shouldUseStorage = isTruthyQuery(options.prefill);
    const isRemakePrefill = isTruthyQuery(options.remake);
    const draft = shouldUseStorage ? wx.getStorageSync(PRODUCTION_PREFILL_STORAGE_KEY) || {} : {};
    const draftDetail = buildProductionPrefillDraft(draft.detail || draft.raw || draft, draft.productionType || this.data.productionType);
    const draftPayloadObjects = getProductionPayloadObjects(draft);
    const draftDetailPayloadObjects = getProductionPayloadObjects(draftDetail);
    const formTitle =
      decodeQueryText(options.title || options.formTitle || options.form_title || options.generatedTitle) ||
      pickText(draft.title, draft.generatedTitle, draftDetail.title);
    const formTopic =
      decodeQueryText(options.topic || options.tags || options.tag || options.generatedTopic) ||
      pickText(draft.topic, draft.generatedTopic, draftDetail.topic);
    const formScript = cleanScriptContent(
      decodeQueryText(options.script || options.content || options.text || options.generatedContent) ||
        pickText(draft.script, draft.content, draft.generatedContent, draftDetail.script),
    );
    const selectedMaterials = normalizePrefillMaterials(
      []
        .concat(getArray(draft.selectedMaterials || draft.selected_materials))
        .concat(getArray(draft.materials))
        .concat(getArray(draftDetail.selectedMaterials || draftDetail.selected_materials))
        .concat(getArray(draftDetail.materials))
        .concat(getDetailMaterials(draft))
        .concat(getDetailMaterials(draftDetail)),
    );
    const prefillScenes = normalizePrefillScenes(
      draft,
      draftDetail.scenes,
      draftDetail.sceneList,
      draftDetail,
      ...draftPayloadObjects,
      ...draftDetailPayloadObjects,
      draft.scenes,
      draft.sceneList,
      draft.scene_list,
      draft.storyboards,
      draft.shots,
    );
    const coverFile = draft.coverFile || draftDetail.coverFile || null;
    const selectedHumanId = pickText(
      getHumanValue(draft),
      getHumanValue(draftDetail),
      ...draftPayloadObjects.map((object) => getHumanValue(object)),
      ...draftDetailPayloadObjects.map((object) => getHumanValue(object)),
      draft.humanId,
      draft.human_id,
      draft.aiHumanId,
      draft.ai_human_id,
      draft.virtualmanId,
      draft.virtualman_id,
      draftDetail.humanId,
    );
    const selectedHumanName = pickText(
      getHumanValue(draft, 'name'),
      getHumanValue(draftDetail, 'name'),
      ...draftPayloadObjects.map((object) => getHumanValue(object, 'name')),
      ...draftDetailPayloadObjects.map((object) => getHumanValue(object, 'name')),
      draft.humanName,
      draft.human_name,
      draft.aiHumanName,
      draft.ai_human_name,
      draft.virtualmanName,
      draft.virtualman_name,
      draftDetail.humanName,
    );
    const prefillSource = getText(draft.source || options.source);
    const explicitProductionType = getText(draft.productionType || draft.production_type);
    const requestedProductionType = explicitProductionType || getText(draftDetail.productionType);
    const productionType =
      prefillSource === 'videoChat'
        ? normalizeProductionType(explicitProductionType, this.data.productionType)
        : inferProductionTypeFromSceneData({
            productionType: requestedProductionType,
            fallback: this.data.productionType,
            scenes: prefillScenes,
            humanId: selectedHumanId,
          });
    const productionConfig = getProductionConfig(productionType);
    const isCustomMixcut = isCustomMixcutProduction(productionType);
    const selectedVoiceId = pickText(draft.voiceId, draft.speakerId, draftDetail.voiceId);
    const selectedVoiceName = pickText(draft.voiceName, draft.speakerName, draftDetail.voiceName);
    const selectedVoiceSpeedRatio = getVoiceSpeedRatio({
      ...draftDetail,
      ...draft,
      speedRatio: draft.voiceSpeedRatio || draft.speedRatio || draftDetail.voiceSpeedRatio,
    });
    const selectedVideoTemplateId = pickText(draft.videoTemplateId, draft.styleId, draftDetail.videoTemplateId);
    const selectedVideoTemplateName = pickText(draft.videoTemplateName, draft.styleName, draftDetail.videoTemplateName);
    const selectedCoverTemplateId = pickText(draft.coverTemplateId, draftDetail.coverTemplateId);
    const selectedCoverTemplateName = pickText(draft.coverTemplateName, draftDetail.coverTemplateName);
    const selectedMusicUrl = pickText(draft.bgmusic, draft.bgMusic, draft.bg_music, draftDetail.bgmusic);
    const selectedMusicName = pickText(draft.bgmusicName, draft.bgMusicName, draft.musicName, draftDetail.bgmusicName);
    const selectedMusicId = pickText(draft.musicId, draft.music_id, draft.bgmusicId, draft.bg_music_id, selectedMusicUrl);
    const instructionSetType =
      decodeQueryText(options.instructionSetType || options.instruction_set_type || options.type) ||
      pickText(draft.instructionSetType, draft.instruction_set_type, draftDetail.instructionSetType);
    const draftRecordId = isRemakePrefill
      ? ''
      : pickText(
          options.draftRecordId,
          options.draft_record_id,
          options.draftId,
          options.draft_id,
          draft.draftRecordId,
          draft.draft_record_id,
          draft.id,
          draft.draftId,
          draft.draft_id,
          draftDetail.draftRecordId,
          draftDetail.id,
        );

    if (
      !formTitle &&
      !formTopic &&
      !formScript &&
      !selectedHumanId &&
      !selectedVoiceId &&
      !selectedVideoTemplateId &&
      !selectedCoverTemplateId &&
      !selectedMusicUrl &&
      !instructionSetType &&
      !coverFile &&
      !selectedMaterials.length &&
      !prefillScenes.length &&
      !draftRecordId
    ) {
      return;
    }

    const formDraftState = this.setFormDrafts({
      formTitle,
      formTopic,
      formScript,
    });
    let sceneDrafts = buildScenesFromScript('');

    if (isCustomMixcut) {
      sceneDrafts = prefillScenes.length ? prefillScenes : buildScenesFromScript(formScript, []);
    }
    const prefillSelectedMaterials = isCustomMixcut ? [] : selectedMaterials;

    this.setData({
      productionType,
      pageTitle: this.data.isDirectCreate ? productionConfig.pageTitle : this.data.pageTitle,
      ...formDraftState,
      selectedHumanId,
      selectedHumanName,
      selectedHumanPreviewUrl: pickText(draft.humanPreviewUrl, draftDetail.humanPreviewUrl),
      selectedVoiceId,
      selectedVoiceName,
      selectedVoiceSpeedRatio,
      selectedVideoTemplateId,
      selectedVideoTemplateName,
      selectedVideoTemplatePreviewUrl: pickText(draft.videoTemplatePreviewUrl, draftDetail.videoTemplatePreviewUrl),
      selectedCoverTemplateId,
      selectedCoverTemplateName,
      selectedCoverTemplatePreviewUrl: pickText(draft.coverTemplatePreviewUrl, draftDetail.coverTemplatePreviewUrl),
      selectedMusicId,
      selectedMusicName: selectedMusicName || (selectedMusicUrl ? '已选择背景音乐' : ''),
      selectedMusicUrl,
      instructionSetType,
      selectedMaterials: prefillSelectedMaterials,
      scenes: sceneDrafts,
      coverFile,
      materials: [],
      sceneCount: sceneDrafts.length,
      sceneMaterialCount: getSceneMaterialList(sceneDrafts).length,
      materialTotalCount: this.getMaterialTotalCount([], prefillSelectedMaterials, sceneDrafts),
      totalMaterialDurationText: this.getTotalMaterialDurationText([], prefillSelectedMaterials, sceneDrafts),
      draftRecordId,
      isDraftContinuation: !isRemakePrefill && Boolean(isTruthyQuery(options.draft) || draft.source === 'videoDraftContinue'),
    });

    if (shouldUseStorage) {
      wx.removeStorageSync(PRODUCTION_PREFILL_STORAGE_KEY);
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

      wx.setStorageSync('user_info', {
        ...localInfo,
        ...(info && typeof info === 'object' && !Array.isArray(info) ? info : {}),
        phone: teamPhone,
        phone_number: teamPhone,
      });

      return teamPhone;
    } catch (err) {
      return '';
    }
  },

  async loadTeamVideoPresets(options = {}) {
    if (!needsHumanForProduction(this.data.productionType)) return [];

    if (!options.silent) {
      this.setData({
        isLoadingPresets: true,
        presetErrorText: '',
      });
    }

    try {
      const teamPhone = await this.ensureTeamPhone();

      if (!teamPhone) {
        throw new Error('请先绑定手机号后再选择配置');
      }

      const response = await request(VIDEO_PRESET_LIST_URL, 'GET', {
        teamPhone,
      });
      const presetList = getApiList(response).map(normalizeTeamVideoPreset);

      this.setData({
        presetList,
        isLoadingPresets: false,
        presetErrorText: '',
      });

      return presetList;
    } catch (err) {
      const message = getUploadErrorMessage(err && (err.data || err), '配置列表获取失败');

      this.setData({
        isLoadingPresets: false,
        presetErrorText: options.silent ? this.data.presetErrorText : message,
      });

      return [];
    }
  },

  hasCreateConfigSelections() {
    return Boolean(
      this.data.selectedHumanId ||
        this.data.selectedVoiceId ||
        this.data.selectedVideoTemplateId ||
        this.data.selectedCoverTemplateId,
    );
  },

  applyTeamVideoPreset(preset = {}, options = {}) {
    const item = normalizeTeamVideoPreset(preset);

    if (!item.humanId && !item.voiceId && !item.videoTemplateId && !item.coverTemplateId) return;

    const data = {
      selectedHumanId: item.humanId,
      selectedHumanName: item.humanName,
      selectedHumanPreviewUrl: item.coverUrl || '',
      selectedVoiceId: item.voiceId,
      selectedVoiceName: item.voiceName,
      selectedVoiceSpeedRatio: 1,
      selectedVideoTemplateId: item.videoTemplateId,
      selectedVideoTemplateName: item.videoTemplateName,
      selectedVideoTemplatePreviewUrl: item.videoTemplatePreviewUrl || '',
      selectedCoverTemplateId: item.coverTemplateId,
      selectedCoverTemplateName: item.coverTemplateName,
      selectedCoverTemplatePreviewUrl: item.coverTemplatePreviewUrl || '',
      presetPanelVisible: options.closePanel ? false : this.data.presetPanelVisible,
    };
    const coverFile = normalizeRemoteCoverFile(item.coverUrl, item.humanName ? `${item.humanName}封面` : '数字人封面');

    data.coverFile = coverFile || null;

    this.setData(data);
    if (!options.silent) this.showToast('已应用配置');
  },

  async applyDefaultTeamVideoPreset() {
    if (this.data.mode !== 'create' || !needsHumanForProduction(this.data.productionType) || this.hasCreateConfigSelections()) {
      return false;
    }

    const presetList = await this.loadTeamVideoPresets({
      silent: true,
    });
    const defaultPresets = presetList.filter((item) => item.isDefault);

    if (this.data.mode !== 'create' || !needsHumanForProduction(this.data.productionType) || this.hasCreateConfigSelections()) {
      return false;
    }

    if (defaultPresets.length === 1) {
      this.applyTeamVideoPreset(defaultPresets[0], {
        silent: true,
      });
      return true;
    }

    return false;
  },

  getTemplateScene() {
    return getProductionConfig(this.data.productionType).templateScene;
  },

  getCreateUrl() {
    return getProductionConfig(this.data.productionType).createPaths[0];
  },

  getProductionScene() {
    return getProductionConfig(this.data.productionType).productionScene;
  },

  openPresetPanel() {
    if (!needsHumanForProduction(this.data.productionType)) return;

    this.syncFormDraftsToData();
    this.setData({
      presetPanelVisible: true,
    });
    this.loadTeamVideoPresets();
  },

  closePresetPanel() {
    this.setData({
      presetPanelVisible: false,
    });
  },

  selectTeamVideoPreset(e) {
    const preset = this.data.presetList[Number(e.currentTarget.dataset.index)];

    if (!preset) return;

    this.applyTeamVideoPreset(preset, {
      closePanel: true,
    });
  },

  openSelect(e) {
    this.syncFormDraftsToData();

    const { type } = e.currentTarget.dataset;
    const sceneId = getText(e.currentTarget.dataset.sceneId);
    const activeScene = sceneId ? (this.data.scenes || []).find((scene) => scene.id === sceneId) : null;
    const selectedIdMap = {
      human: this.data.selectedHumanId,
      voice: this.data.selectedVoiceId,
      videoTemplate: this.data.selectedVideoTemplateId,
      coverTemplate: this.data.selectedCoverTemplateId,
      music: this.data.selectedMusicId || this.data.selectedMusicUrl,
      material: (activeScene ? activeScene.materials || [] : this.data.selectedMaterials).map((item) => item.id).join(','),
    };

    if (type === 'material') {
      wx.setStorageSync(MATERIAL_SELECTION_DRAFT_KEY, activeScene ? activeScene.materials || [] : this.data.selectedMaterials);
    }

    this.setData({
      activeSceneId: type === 'material' && sceneId ? sceneId : '',
    });

    wx.navigateTo({
      url: `/pages/mixVideoSelect/index?type=${type}&selectedId=${encodeURIComponent(
        selectedIdMap[type] || '',
      )}&scene=${encodeURIComponent(this.getTemplateScene())}`,
    });
  },

  applySelectedOption() {
    const option = wx.getStorageSync(SELECT_RESULT_KEY);

    if (!option || !option.type || this.data.mode !== 'create') return;

    wx.removeStorageSync(SELECT_RESULT_KEY);

    if (option.type === 'human') {
      if (!needsHumanForProduction(this.data.productionType)) return;

      const data = {
        selectedHumanId: option.id,
        selectedHumanName: option.title,
        selectedHumanPreviewUrl: option.previewUrl || '',
      };
      const coverFile = this.getHumanAutoCoverFile(option.coverUrl, option.title);

      if (coverFile) data.coverFile = coverFile;

      this.setData(data);
      return;
    }

    if (option.type === 'voice') {
      this.setData({
        selectedVoiceId: option.id,
        selectedVoiceName: option.title,
        selectedVoiceSpeedRatio: getVoiceSpeedRatio(option),
      });
      return;
    }

    if (option.type === 'videoTemplate') {
      this.setData({
        selectedVideoTemplateId: option.id,
        selectedVideoTemplateName: option.title,
        selectedVideoTemplatePreviewUrl: option.previewUrl || '',
      });
      return;
    }

    if (option.type === 'coverTemplate') {
      this.setData({
        selectedCoverTemplateId: option.id,
        selectedCoverTemplateName: option.title,
        selectedCoverTemplatePreviewUrl: option.previewUrl || '',
      });
      return;
    }

    if (option.type === 'music') {
      this.setData({
        selectedMusicId: option.id || option.audioUrl || option.url,
        selectedMusicName: option.title || '已选择背景音乐',
        selectedMusicUrl: option.audioUrl || option.url || '',
      });
      return;
    }

    if (option.type === 'material') {
      const selectedMaterials = this.normalizeSelectedMaterials(option.items || []);
      const { activeSceneId } = this.data;

      if (isCustomMixcutProduction(this.data.productionType) && activeSceneId) {
        const scenes = (this.data.scenes || []).map((scene) =>
          scene.id === activeSceneId
            ? {
                ...scene,
                materials: selectedMaterials,
              }
            : scene,
        );

        if (!this.canUseMaterials([], [], scenes)) return;

        this.setData({
          ...this.refreshSceneStats(scenes),
          activeSceneId: '',
        });
        return;
      }

      if (!this.canUseMaterials(this.data.materials, selectedMaterials)) return;

      this.setData({
        selectedMaterials,
        materialTotalCount: this.getMaterialTotalCount(this.data.materials, selectedMaterials, this.data.scenes),
        totalMaterialDurationText: this.getTotalMaterialDurationText(this.data.materials, selectedMaterials, this.data.scenes),
      });
    }
  },

  getHumanAutoCoverFile(coverUrl = '', name = '') {
    if (this.data.coverFile) return null;

    return normalizeRemoteCoverFile(coverUrl, name ? `${name}封面` : '数字人封面');
  },

  async loadDefaultOptions(type) {
    const url = type === 'human' ? HUMAN_LIST_URL : VOICE_LIST_URL;
    const mapper = type === 'human' ? mapDefaultHumanOption : mapDefaultVoiceOption;

    try {
      const response = await request(url, 'GET', {
        page: 1,
        page_size: RESOURCE_PAGE_SIZE,
      });
      const apiOptions = getApiList(response)
        .filter(isCompletedAsset)
        .map(mapper);

      return apiOptions;
    } catch (err) {
      return [];
    }
  },

  async applyDefaultCreateSelections() {
    if (this.data.mode !== 'create') return;

    await this.applyDefaultTeamVideoPreset();

    if (needsHumanForProduction(this.data.productionType) && !this.data.selectedHumanId) {
      const humanOptions = await this.loadDefaultOptions('human');

      if (this.data.mode === 'create' && !this.data.selectedHumanId && humanOptions.length === 1) {
        const human = humanOptions[0];
        const data = {
          selectedHumanId: human.id,
          selectedHumanName: human.title,
          selectedHumanPreviewUrl: human.previewUrl || '',
        };
        const coverFile = this.getHumanAutoCoverFile(human.coverUrl, human.title);

        if (coverFile) data.coverFile = coverFile;
        this.setData(data);
      }
    }

    if (!this.data.selectedVoiceId) {
      const voiceOptions = await this.loadDefaultOptions('voice');

      if (this.data.mode === 'create' && !this.data.selectedVoiceId && voiceOptions.length === 1) {
        const voice = voiceOptions[0];

        this.setData({
          selectedVoiceId: voice.id,
          selectedVoiceName: voice.title,
          selectedVoiceSpeedRatio: voice.speedRatio || 1,
        });
      }
    }
  },

  normalizeSelectedMaterials(items = []) {
    return items
      .map((item, index) => {
        const url = getMaterialUrl(item);
        const type = getText(item.type || item.materialType || item.mediaType) || getMediaTypeByPath(url);
        const duration = getMaterialDuration(item);
        const previewMeta = getMaterialPreviewMeta({
          ...item,
          url,
          type,
        });

        if (!url) return null;

        return {
          id: getText(item.id) || `selected-material-${index}`,
          title: getText(item.title || item.name) || `素材 ${index + 1}`,
          type,
          url,
          mediaUrl: url,
          previewUrl: previewMeta.previewUrl,
          previewType: previewMeta.previewType,
          duration,
          durationText: formatDuration(duration),
          metaText:
            getText(item.title || item.name) ||
            `${type === 'video' ? '已选视频素材' : '已选图片素材'} · ${formatDuration(duration)}`,
        };
      })
      .filter(Boolean);
  },

  chooseCoverFile() {
    this.syncFormDraftsToData();

    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0];

        try {
          const coverFile = await normalizeCoverFile(file);

          this.setData({
            coverFile,
          });
        } catch (err) {
          this.showToast(err.message || '封面读取失败');
        }
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        this.showToast('封面选择失败');
      },
    });
  },

  removeCoverFile() {
    this.syncFormDraftsToData();

    this.setData({
      coverFile: null,
    });
  },

  chooseMaterials(e = {}) {
    this.syncFormDraftsToData();
    const sceneId = getText(e.currentTarget && e.currentTarget.dataset.sceneId);

    wx.chooseMedia({
      count: 9,
      mediaType: ['image', 'video'],
      sourceType: ['album', 'camera'],
      maxDuration: MAX_VIDEO_DURATION,
      success: async (res) => {
        await this.handlePickedMaterials(res, '', sceneId);
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        this.showToast('素材选择失败');
      },
    });
  },

  async handlePickedMaterials(res = {}, materialType = '', sceneId = '') {
    const fileType = getText(res.type) || materialType;
    const tempFiles = (res.tempFiles || []).map((file) => ({
      ...file,
      fileType: getText(file.fileType) || fileType,
    }));
    const normalizedList = await Promise.all(
      tempFiles.map((file, index) =>
        normalizeMaterialFile(file, index).catch((err) => {
          this.showToast(err.message || '素材读取失败');
          return null;
        }),
      ),
    );
    const files = normalizedList.filter((file) => file && file.path);

    if (!files.length) return;

    if (isCustomMixcutProduction(this.data.productionType) && sceneId) {
      const scenes = (this.data.scenes || []).map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              materials: (scene.materials || []).concat(files),
            }
          : scene,
      );

      if (!this.canUseMaterials([], [], scenes)) return;

      this.setData(this.refreshSceneStats(scenes));
      return;
    }

    const materials = this.data.materials.concat(files);

    if (!this.canUseMaterials(materials, this.data.selectedMaterials, this.data.scenes)) return;

    this.setData({
      materials,
      materialTotalCount: this.getMaterialTotalCount(materials, this.data.selectedMaterials, this.data.scenes),
      totalMaterialDurationText: this.getTotalMaterialDurationText(materials, this.data.selectedMaterials, this.data.scenes),
    });
  },

  removeMaterial(e) {
    this.syncFormDraftsToData();

    const index = Number(e.currentTarget.dataset.index);
    const materials = this.data.materials.slice();

    materials.splice(index, 1);
    this.setData({
      materials,
      materialTotalCount: this.getMaterialTotalCount(materials, this.data.selectedMaterials, this.data.scenes),
      totalMaterialDurationText: this.getTotalMaterialDurationText(materials, this.data.selectedMaterials, this.data.scenes),
    });
  },

  removeSelectedMaterial(e) {
    this.syncFormDraftsToData();

    const index = Number(e.currentTarget.dataset.index);
    const selectedMaterials = this.data.selectedMaterials.slice();

    selectedMaterials.splice(index, 1);
    this.setData({
      selectedMaterials,
      materialTotalCount: this.getMaterialTotalCount(this.data.materials, selectedMaterials, this.data.scenes),
      totalMaterialDurationText: this.getTotalMaterialDurationText(this.data.materials, selectedMaterials, this.data.scenes),
    });
  },

  addScene() {
    this.syncFormDraftsToData();

    const scenes = (this.data.scenes || []).concat(createScene(''));

    this.setData(this.refreshSceneStats(scenes));
  },

  splitScriptToScenes() {
    const { formScript } = this.syncFormDraftsToData();
    const sceneMaterials = getSceneMaterialList(this.data.scenes);
    const scenes = buildScenesFromScript(formScript, sceneMaterials);

    this.setData(this.refreshSceneStats(scenes));
  },

  onSceneInput(e) {
    const sceneId = getText(e.currentTarget.dataset.sceneId);
    const content = `${getEventValue(e) || ''}`;
    const currentScenes = this.data.scenes || [];
    const targetIndex = currentScenes.findIndex((scene) => scene.id === sceneId);

    if (targetIndex === -1) return;

    const targetScene = currentScenes[targetIndex];
    const splitResult = splitSceneInputText(content, targetScene.content, e.detail && e.detail.cursor);

    if (splitResult) {
      const nextScene = {
        ...createScene(''),
        content: splitResult.after,
      };
      const scenes = currentScenes
        .slice(0, targetIndex)
        .concat(
          {
            ...targetScene,
            content: splitResult.before,
          },
          nextScene,
          currentScenes.slice(targetIndex + 1),
        );

      this.setData({
        ...this.refreshSceneStats(scenes),
        focusedSceneId: nextScene.id,
      });
      return;
    }

    const scenes = currentScenes.map((scene) => (scene.id === sceneId ? { ...scene, content } : scene));

    this.setData({
      scenes,
      ...(this.data.focusedSceneId === sceneId ? { focusedSceneId: '' } : {}),
    });
  },

  removeScene(e) {
    const sceneId = getText(e.currentTarget.dataset.sceneId);
    const scenes = (this.data.scenes || []).filter((scene) => scene.id !== sceneId);

    if (!scenes.length) {
      this.showToast('至少保留一个分镜');
      return;
    }

    this.setData(this.refreshSceneStats(scenes));
  },

  removeSceneMaterial(e) {
    const sceneId = getText(e.currentTarget.dataset.sceneId);
    const index = Number(e.currentTarget.dataset.index);
    const scenes = (this.data.scenes || []).map((scene) => {
      if (scene.id !== sceneId) return scene;

      const materials = (scene.materials || []).slice();
      materials.splice(index, 1);

      return {
        ...scene,
        materials,
      };
    });

    this.setData(this.refreshSceneStats(scenes));
  },

  getMaterialTotalCount(materials = [], selectedMaterials = [], scenes = []) {
    return (materials || []).length + (selectedMaterials || []).length + getSceneMaterialList(scenes).length;
  },

  getTotalMaterialDurationText(materials = [], selectedMaterials = [], scenes = []) {
    const total = getMaterialsTotalDuration(materials.concat(getSceneMaterialList(scenes)), selectedMaterials);

    return formatDuration(total);
  },

  getMaterialDurationError(materials = [], selectedMaterials = [], scenes = []) {
    const allMaterials = materials.concat(selectedMaterials).concat(getSceneMaterialList(scenes));
    const overLimitVideo = allMaterials.find((item) => {
      const type = getMaterialDurationType(item);
      const duration = getMaterialDuration(item);

      return type === 'video' && duration > MAX_VIDEO_DURATION;
    });
    const totalDuration = getMaterialsTotalDuration(
      materials.concat(getSceneMaterialList(scenes)),
      selectedMaterials,
    );

    if (overLimitVideo) return '单个视频素材不能超过 60 秒';
    if (totalDuration > MAX_TOTAL_MATERIAL_DURATION) {
      return `所有素材总时长不能超过 5 分钟，当前 ${formatDuration(totalDuration)}`;
    }

    return '';
  },

  canUseMaterials(materials = [], selectedMaterials = [], scenes = []) {
    const error = this.getMaterialDurationError(materials, selectedMaterials, scenes);

    if (error) {
      this.showToast(error);
      return false;
    }

    return true;
  },

  hasDraftContent() {
    const { formTitle, formTopic, formScript } = this.getCurrentFormValues();

    return Boolean(
      formTitle ||
        formTopic ||
        formScript ||
        this.data.selectedHumanId ||
        this.data.selectedVoiceId ||
        this.data.selectedVideoTemplateId ||
        this.data.selectedCoverTemplateId ||
        this.data.selectedMusicUrl ||
        this.data.coverFile ||
        this.data.materials.length ||
        this.data.selectedMaterials.length ||
        (this.data.scenes || []).some((scene) => getText(scene.content) || (scene.materials || []).length),
    );
  },

  validateForm({ isDraft = false } = {}) {
    if (!requireLogin()) return false;

    const { formTitle, formTopic, formScript } = this.getCurrentFormValues();

    if (isDraft) {
      if (!this.hasDraftContent()) {
        this.showToast('请先填写或选择内容');
        return false;
      }
      return this.canUseMaterials(this.data.materials, this.data.selectedMaterials, this.data.scenes);
    }

    if (!formTitle) {
      this.showToast('请填写标题');
      return false;
    }
    if (!formTopic) {
      this.showToast('请填写话题');
      return false;
    }
    const isCustomMixcut = isCustomMixcutProduction(this.data.productionType);
    const validScenes = (this.data.scenes || []).filter((scene) => getText(scene.content) || (scene.materials || []).length);
    const sceneMaterialCount = getSceneMaterialList(this.data.scenes).length;

    if (!isCustomMixcut && !formScript) {
      this.showToast('请填写文案');
      return false;
    }
    if (needsHumanForProduction(this.data.productionType) && !this.data.selectedHumanId) {
      this.showToast('请选择形象');
      return false;
    }
    if (!this.data.selectedVoiceId) {
      this.showToast('请选择声音');
      return false;
    }
    if (!this.data.selectedVideoTemplateId) {
      this.showToast('请选择视频包装模板');
      return false;
    }
    if (!this.data.selectedCoverTemplateId) {
      this.showToast('请选择视频封面模板');
      return false;
    }
    if (!this.data.coverFile) {
      this.showToast('请上传封面图片');
      return false;
    }
    if (isCustomMixcut && !validScenes.length) {
      this.showToast('请填写至少一个分镜字幕');
      return false;
    }
    if (isCustomMixcut && validScenes.some((scene) => getText(scene.content).length < 3)) {
      this.showToast('单个分镜字幕文本不能少于 3 个字符');
      return false;
    }
    if (!isCustomMixcut && !this.data.materials.length && !this.data.selectedMaterials.length) {
      this.showToast('请上传至少一个素材');
      return false;
    }
    if (isCustomMixcut && !sceneMaterialCount) {
      this.showToast('请为分镜选择至少一个素材');
      return false;
    }
    if (!this.canUseMaterials(this.data.materials, this.data.selectedMaterials, this.data.scenes)) {
      return false;
    }

    return true;
  },

  async submitCreate() {
    return this.submitCreateRequest({
      isDraft: false,
    });
  },

  async saveCreateDraft() {
    return this.submitCreateRequest({
      isDraft: true,
    });
  },

  async submitCreateRequest({ isDraft = false } = {}) {
    this.syncFormDraftsToData();

    if (this.data.isDraftContinuation && !getText(this.data.draftRecordId)) {
      this.showToast('草稿记录 ID 缺失，请返回列表后重新进入');
      return;
    }
    if (!this.validateForm({ isDraft }) || this.data.isSubmitting || this.data.isSavingDraft) return;

    const loadingKey = isDraft ? 'isSavingDraft' : 'isSubmitting';

    this.setData({
      [loadingKey]: true,
    });

    try {
      if (!isDraft) {
        await this.requestMessageSubscribe();
      }

      wx.showLoading({
        title: isDraft ? '暂存中' : '提交中',
      });

      const uploadedCoverUrl = this.data.coverFile ? await this.ensureUploaded(this.data.coverFile, 'cover') : '';
      const coverUrl = getSubmitImageUrl(uploadedCoverUrl);
      const productionType = normalizeProductionType(this.data.productionType, 'mix');
      const productionConfig = getProductionConfig(productionType);
      const isCustomMixcut = Boolean(productionConfig.customMixcut);
      const uploadResult = isCustomMixcut
        ? await this.ensureSceneMaterialsUploaded(this.data.scenes)
        : await this.ensureLocalMaterialsUploaded(this.data.materials);

      if (uploadResult.failed.length) {
        throw new Error(
          `已上传 ${uploadResult.successCount} 个素材，失败 ${uploadResult.failed.length} 个。已上传的文件下次提交会直接复用，请重试失败项。`,
        );
      }

      const selectedMaterials = isCustomMixcut
        ? []
        : this.data.selectedMaterials.map((material) => buildSubmitMaterial(material, material.url)).filter(Boolean);
      const materials = this.mergeSubmitMaterials(selectedMaterials.concat(uploadResult.materials));

      const payload = this.buildSubmitPayload({
        coverUrl,
        materials,
        scenes: uploadResult.scenes || [],
        isDraft,
        productionType,
      });
      const createPaths = productionConfig.createPaths || [this.getCreateUrl()];
      let response = null;
      let lastError = null;

      for (let index = 0; index < createPaths.length; index += 1) {
        try {
          // Pro endpoints are tried in order so fallback only runs when the primary route is unavailable.
          // eslint-disable-next-line no-await-in-loop
          response = await request(createPaths[index], 'POST', payload, {
            timeout: CREATE_REQUEST_TIMEOUT,
          });
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          if (![404, 405].includes(Number(err && (err.statusCode || err.status)))) break;
        }
      }

      if (lastError) throw lastError;

      if (isDraft) {
        const savedDraftId = getTaskRecordId(getDetailPayload(response)) || getTaskRecordId(getPayload(response));

        if (!savedDraftId) throw new Error('暂存接口未返回草稿记录，请重试');

        this.setData({
          draftRecordId: savedDraftId,
          isDraftContinuation: true,
        });
        this.showToast('已暂存');
        return;
      }

      const createdTaskId = getTaskRecordId(getDetailPayload(response)) || getTaskRecordId(getPayload(response));

      if (!createdTaskId) throw new Error('创建接口未返回任务记录，请重试');

      this.showToast(`${productionConfig.title}任务已提交`);
      if (this.data.isDirectCreate && getCurrentPages().length > 1) {
        setTimeout(() => {
          wx.navigateBack();
        }, 600);
        return;
      }
      this.setData({
        pageTitle: '素材混剪',
        mode: 'list',
        productionType: 'mix',
        isDirectCreate: false,
        createBackText: '返回列表',
      });
      this.loadList({
        reset: true,
      });
    } catch (err) {
      const message = getRequestErrorMessage(err, isDraft ? '暂存失败' : '提交失败');

      if (!isDraft && isPointsInsufficientMessage(message)) {
        this.showPointsPurchasePrompt(message);
      } else {
        this.showToast(message);
      }
    } finally {
      wx.hideLoading();
      this.setData({
        [loadingKey]: false,
      });
    }
  },

  async requestMessageSubscribe() {
    if (this.messageSubscribeRequested) return;

    this.messageSubscribeRequested = true;
    const productionConfig = getProductionConfig(this.data.productionType);

    await requestSubscribeMessageOnce({
      type: productionConfig.subscribeType,
      title: productionConfig.subscribeTitle,
    });
  },

  showPointsPurchasePrompt(message = '') {
    wx.showModal({
      title: '积分不足',
      content: message || '当前积分不足，请先购买积分后再继续。',
      confirmText: '购买积分',
      cancelText: '稍后',
      success: (res) => {
        if (!res.confirm) return;

        wx.navigateTo({
          url: PLAN_PURCHASE_PATH,
        });
      },
    });
  },

  mergeSubmitMaterials(materials = []) {
    const seen = {};

    return materials.filter((material) => {
      const fileUrl = getText(material.fileUrl || material.url);

      if (!fileUrl) return false;
      if (seen[fileUrl]) return false;

      seen[fileUrl] = true;
      return true;
    });
  },

  buildSubmitPayload({ coverUrl, materials, scenes = [], isDraft = false, productionType = this.data.productionType }) {
    const { formTitle, formTopic, formScript } = this.getCurrentFormValues();
    const {
      selectedHumanId,
      selectedHumanName,
      selectedVoiceId,
      selectedVoiceName,
      selectedVoiceSpeedRatio,
      selectedVideoTemplateId,
      selectedVideoTemplateName,
      selectedCoverTemplateId,
      selectedCoverTemplateName,
      selectedMusicUrl,
      draftRecordId,
    } = this.data;
    const productionConfig = getProductionConfig(productionType);
    const isCustomMixcut = Boolean(productionConfig.customMixcut);
    const needsHuman = Boolean(productionConfig.requireHuman);
    const sceneScript = (scenes || []).map((scene) => getText(scene.content)).filter(Boolean).join('\n\n');
    const scriptContent = isCustomMixcut ? formScript || sceneScript : formScript;
    const speakerExtra = {
      speedRatio: getVoiceSpeedRatio({
        speedRatio: selectedVoiceSpeedRatio,
      }),
    };
    const backgroundMusic = {
      audioSwitch: Boolean(selectedMusicUrl),
      audioUrl: selectedMusicUrl || '',
      url: selectedMusicUrl || '',
      volume: 1,
    };
    const packRules = {
      headerSwitch: true,
      materialSwitch: true,
      subtitleSwitch: true,
      keywordSwitch: true,
      backgroundMusic,
    };
    const processRules = {
      watermarkShow: true,
      firstFrameCover: {
        coverSwitch: true,
        templateId: selectedCoverTemplateId,
        imageUrl: coverUrl,
      },
    };
    const shanjianData = {
      styleId: selectedVideoTemplateId,
      speakerId: selectedVoiceId,
      speakerExtra,
      content: scriptContent,
      title: formTitle,
      topic: formTopic,
      tags: formTopic,
      scene: productionConfig.productionScene,
      templateScene: productionConfig.templateScene,
      materials,
      packRules,
      processRules,
    };
    const payload = {
      title: formTitle,
      topic: formTopic,
      tags: formTopic,
      script: scriptContent,
      content: scriptContent,
      cover: coverUrl,
      coverUrl,
      voiceId: selectedVoiceId,
      voiceName: selectedVoiceName,
      speakerId: selectedVoiceId,
      speakerExtra,
      speaker_extra: speakerExtra,
      coverTemplateId: selectedCoverTemplateId,
      coverTemplateName: selectedCoverTemplateName,
      videoTemplateId: selectedVideoTemplateId,
      videoTemplateName: selectedVideoTemplateName,
      scene: productionConfig.productionScene,
      templateScene: productionConfig.templateScene,
      materials,
      isDraft: Boolean(isDraft),
      is_draft: Boolean(isDraft),
      saveDraft: Boolean(isDraft),
      draft: Boolean(isDraft),
      bgmusic: {
        url: selectedMusicUrl || '',
      },
      shanjianData,
    };

    shanjianData.bgmusic = {
      url: selectedMusicUrl || '',
    };

    if (draftRecordId) {
      payload.id = draftRecordId;
      payload.draftId = draftRecordId;
      payload.draft_id = draftRecordId;
    }

    if (isCustomMixcut) {
      const structLayers = [
        {
          markCode: 'headerLayer',
          show: true,
          showMode: 'customize',
          showTime: 2,
          layer: {
            transform: {
              position: [0, 0, 0],
            },
          },
        },
      ];

      Object.assign(shanjianData, {
        endpoint: productionConfig.endpoint,
        openapiPath: productionConfig.openapiPath,
        shanjianEndpoint: productionConfig.openapiPath,
        scenes,
        processRules: {
          ...processRules,
          materialComposition: 'random',
        },
        structLayers,
      });
      Object.assign(payload, {
        endpoint: productionConfig.endpoint,
        openapiPath: productionConfig.openapiPath,
        shanjianEndpoint: productionConfig.openapiPath,
        productionType: productionConfig.key,
        production_type: productionConfig.key,
        scenes,
        isDraft: Boolean(isDraft),
        saveDraft: Boolean(isDraft),
        draft: Boolean(isDraft),
        bgMusic: {
          url: selectedMusicUrl || '',
        },
        musicUrl: selectedMusicUrl || '',
        packRules,
        processRules: shanjianData.processRules,
        structLayers,
      });
    }

    if (needsHuman) {
      shanjianData.aiHumanId = selectedHumanId;
      shanjianData.virtualmanId = selectedHumanId;
      payload.aiHumanId = selectedHumanId;
      payload.aiHumanName = selectedHumanName;
      payload.virtualmanId = selectedHumanId;
      payload.virtualmanName = selectedHumanName;
    }

    const payloadScenes = isCustomMixcut ? scenes : [];
    const productionPayload = {
      productionType: productionConfig.key,
      production_type: productionConfig.key,
      scene: productionConfig.productionScene,
      templateScene: productionConfig.templateScene,
      title: formTitle,
      topic: formTopic,
      tags: formTopic,
      script: scriptContent,
      content: scriptContent,
      coverUrl,
      cover: coverUrl,
      human: needsHuman
        ? {
            id: selectedHumanId,
            name: selectedHumanName,
          }
        : null,
      voice: {
        id: selectedVoiceId,
        name: selectedVoiceName,
        speedRatio: speakerExtra.speedRatio,
      },
      videoTemplate: {
        id: selectedVideoTemplateId,
        name: selectedVideoTemplateName,
      },
      coverTemplate: {
        id: selectedCoverTemplateId,
        name: selectedCoverTemplateName,
      },
      bgmusic: {
        url: selectedMusicUrl || '',
      },
      materials,
      selectedMaterials: materials,
      selected_materials: materials,
      scenes: payloadScenes,
      sceneList: payloadScenes,
      scene_list: payloadScenes,
      packRules,
      processRules: shanjianData.processRules || processRules,
      structLayers: shanjianData.structLayers || [],
      isDraft: Boolean(isDraft),
      is_draft: Boolean(isDraft),
      draftRecordId,
    };

    Object.assign(shanjianData, {
      productionPayload,
      production_payload: productionPayload,
      draftPayload: productionPayload,
      draft_payload: productionPayload,
      sceneList: payloadScenes,
      scene_list: payloadScenes,
    });
    Object.assign(payload, {
      productionPayload,
      production_payload: productionPayload,
      draftPayload: productionPayload,
      draft_payload: productionPayload,
      payloadJson: productionPayload,
      payload_json: productionPayload,
      materialsJson: materials,
      materials_json: materials,
      sceneList: payloadScenes,
      scene_list: payloadScenes,
    });

    return payload;
  },

  async ensureUploaded(file, source) {
    const existingUrl = getText(file && (file.url || file.fileUrl || file.file_url));

    if (existingUrl) return existingUrl;

    const data = await this.uploadFile(file, source);
    const url = getUploadedFileUrl(data);

    if (!url) throw new Error(`${source === 'cover' ? '封面' : '素材'}上传未返回 URL`);

    this.cacheUploadedFileUrl(file, source, url);

    return url;
  },

  async ensureLocalMaterialsUploaded(materials = []) {
    const uploadedMaterials = [];
    const failed = [];

    await materials.reduce(
      (promise, material, index) =>
        promise.then(async () => {
          try {
            wx.showLoading({
              title: `上传素材 ${index + 1}/${materials.length}`,
            });

            const fileUrl = await this.ensureUploaded(material, 'material');

            const submitMaterial = buildSubmitMaterial(material, fileUrl);

            if (submitMaterial) uploadedMaterials.push(submitMaterial);
          } catch (err) {
            const message = err.message || '素材上传失败';

            failed.push({
              id: material.id,
              message,
            });
            this.cacheMaterialUploadError(material.id, message);
          }
        }),
      Promise.resolve(),
    );

    return {
      materials: uploadedMaterials,
      failed,
      successCount: uploadedMaterials.length,
    };
  },

  async ensureSceneMaterialsUploaded(scenes = []) {
    const failed = [];
    let successCount = 0;
    let uploadIndex = 0;
    const uploadTotal = getSceneMaterialList(scenes).filter((material) => material.path && !material.url).length;
    const submitScenes = [];

    for (let sceneIndex = 0; sceneIndex < scenes.length; sceneIndex += 1) {
      const scene = scenes[sceneIndex] || {};
      const sceneMaterials = [];
      const materials = scene.materials || [];

      for (let materialIndex = 0; materialIndex < materials.length; materialIndex += 1) {
        const material = materials[materialIndex];

        try {
          const isLocal = Boolean(material.path && !material.url);

          if (isLocal) {
            uploadIndex += 1;
            wx.showLoading({
              title: `上传素材 ${uploadIndex}/${uploadTotal}`,
            });
          }

          // Keep uploads sequential to preserve retry state and progress messages on constrained Mini Program runtimes.
          // eslint-disable-next-line no-await-in-loop
          const fileUrl = isLocal ? await this.ensureUploaded(material, 'material') : material.url || material.mediaUrl;
          const submitMaterial = buildSubmitMaterial(material, fileUrl);

          if (submitMaterial.fileUrl) {
            sceneMaterials.push(submitMaterial);
            if (isLocal) successCount += 1;
          }
        } catch (err) {
          const message = err.message || '素材上传失败';

          failed.push({
            id: material.id,
            message,
          });
          this.cacheMaterialUploadError(material.id, message);
        }
      }

      const sceneContent = getText(scene.content);

      submitScenes.push({
        captions: {
          content: sceneContent,
          text: sceneContent,
        },
        content: sceneContent,
        text: sceneContent,
        script: sceneContent,
        materials: this.mergeSubmitMaterials(sceneMaterials),
      });
    }

    return {
      scenes: submitScenes,
      materials: this.mergeSubmitMaterials(submitScenes.reduce((items, scene) => items.concat(scene.materials || []), [])),
      failed,
      successCount,
    };
  },

  cacheUploadedFileUrl(file, source, url) {
    if (source === 'cover') {
      const coverFile = this.data.coverFile || {};

      if (!coverFile || coverFile.id !== file.id) return;

      this.setData({
        coverFile: {
          ...coverFile,
          url,
          uploadStatus: 'success',
          uploadError: '',
        },
      });
      return;
    }

    this.cacheMaterialUploadedUrl(file && file.id, url);
  },

  updateSceneMaterial(id, patch = {}) {
    const materialId = getText(id);

    if (!materialId) return false;

    let changed = false;
    const scenes = (this.data.scenes || []).map((scene) => ({
      ...scene,
      materials: (scene.materials || []).map((material) => {
        if (material.id !== materialId) return material;
        changed = true;
        return {
          ...material,
          ...patch,
        };
      }),
    }));

    if (changed) {
      this.setData({
        scenes,
      });
    }

    return changed;
  },

  cacheMaterialUploadedUrl(id, url) {
    const materialId = getText(id);

    if (!materialId) return;

    if (this.updateSceneMaterial(materialId, { url, uploadStatus: 'success', uploadError: '' })) return;

    const materials = this.data.materials.map((material) =>
      material.id === materialId
        ? {
            ...material,
            url,
            uploadStatus: 'success',
            uploadError: '',
          }
        : material,
    );

    this.setData({
      materials,
    });
  },

  cacheMaterialUploadError(id, message) {
    const materialId = getText(id);

    if (!materialId) return;

    if (this.updateSceneMaterial(materialId, { uploadStatus: 'failed', uploadError: message })) return;

    const materials = this.data.materials.map((material) =>
      material.id === materialId
        ? {
            ...material,
            uploadStatus: material.url ? 'success' : 'failed',
            uploadError: message,
          }
        : material,
    );

    this.setData({
      materials,
    });
  },

  uploadFile(file = {}, source = 'material', hasRetried = false) {
    const token = wx.getStorageSync('access_token');
    const filePath = getText(file.path);
    const fileName = getUploadFileName(file.name || filePath);

    if (!token) {
      redirectToLogin('请先登录');
      return Promise.reject(new Error('请先登录后再上传'));
    }
    if (!filePath) return Promise.reject(new Error('文件路径读取失败'));

    return getLocalFileInfo(filePath).then((fileInfo) =>
      uploadFileWithQiniuFallback({
        uploadUrl: FILE_UPLOAD_URL,
        filePath,
        fileName,
        timeout: UPLOAD_TIMEOUT,
        source,
        formData: buildUploadFormData({
          fileName,
          fileInfo,
          source,
        }),
        failMessage: '文件上传失败',
      }).catch((err) => {
        if (hasRetried || !isRetriableUploadError(err)) {
          throw err;
        }

        return prepareRetryUploadPath({
          filePath,
          fileName,
          type: file.type,
        }).then((retryFilePath) =>
          this.uploadFile(
            {
              ...file,
              path: retryFilePath,
              name: fileName,
            },
            source,
            true,
          ),
        );
      }),
    );
  },

  previewMedia(e) {
    const { url, type } = e.currentTarget.dataset;
    const mediaUrl = getText(url);

    if (!mediaUrl) return;

    if (type === 'image') {
      wx.previewImage({
        current: mediaUrl,
        urls: [mediaUrl],
      });
      return;
    }

    if (wx.previewMedia) {
      wx.previewMedia({
        sources: [
          {
            url: mediaUrl,
            type: 'video',
          },
        ],
      });
      return;
    }

    this.showToast('当前环境不支持视频预览');
  },

  promptOpenAlbumSetting() {
    return new Promise((resolve, reject) => {
      wx.showModal({
        title: '需要相册权限',
        content: '保存视频需要开启相册权限，请在设置中允许后再重试。',
        confirmText: '去设置',
        cancelText: '取消',
        success: (modalRes) => {
          if (!modalRes.confirm) {
            reject(new Error('已取消保存'));
            return;
          }

          if (!wx.openSetting) {
            reject(new Error('当前客户端版本不支持打开设置'));
            return;
          }

          wx.openSetting({
            success: (settingRes = {}) => {
              const authSetting = settingRes.authSetting || {};

              if (authSetting[WRITE_PHOTOS_ALBUM_SCOPE]) {
                resolve();
                return;
              }

              reject(new Error('请开启相册权限后重试'));
            },
            fail: (err = {}) => reject(new Error(getSaveVideoErrorMessage(err, '设置打开失败'))),
          });
        },
        fail: (err = {}) => reject(new Error(getSaveVideoErrorMessage(err, '相册权限确认失败'))),
      });
    });
  },

  ensureAlbumPermission() {
    if (!wx.getSetting || !wx.authorize) return Promise.resolve();

    return new Promise((resolve, reject) => {
      wx.getSetting({
        success: (settingRes = {}) => {
          const authSetting = settingRes.authSetting || {};
          const currentPermission = authSetting[WRITE_PHOTOS_ALBUM_SCOPE];

          if (currentPermission) {
            resolve();
            return;
          }

          if (currentPermission === false) {
            this.promptOpenAlbumSetting().then(resolve).catch(reject);
            return;
          }

          wx.authorize({
            scope: WRITE_PHOTOS_ALBUM_SCOPE,
            success: resolve,
            fail: () => this.promptOpenAlbumSetting().then(resolve).catch(reject),
          });
        },
        fail: (err = {}) => reject(new Error(getSaveVideoErrorMessage(err, '相册权限读取失败'))),
      });
    });
  },

  downloadVideoToTempFile(videoUrl) {
    if (isLocalFilePath(videoUrl)) {
      return Promise.resolve({
        filePath: videoUrl,
        sourceUrl: videoUrl,
      });
    }

    return new Promise((resolve, reject) => {
      const token = wx.getStorageSync('access_token');
      const header = token
        ? {
            Authorization: `Bearer ${token}`,
          }
        : {};

      wx.downloadFile({
        url: videoUrl,
        header,
        timeout: UPLOAD_TIMEOUT,
        success: (downloadRes = {}) => {
          const statusCode = Number(downloadRes.statusCode) || 0;
          const tempFilePath = getText(downloadRes.tempFilePath || downloadRes.filePath);

          if (statusCode && (statusCode < 200 || statusCode >= 300)) {
            reject(new Error(`视频下载失败（${statusCode}）`));
            return;
          }

          if (!tempFilePath) {
            reject(new Error('视频下载失败：未返回本地文件'));
            return;
          }

          resolve({
            filePath: tempFilePath,
            sourceUrl: videoUrl,
          });
        },
        fail: (err = {}) => reject(new Error(getSaveVideoErrorMessage(err, '视频下载失败'))),
      });
    });
  },

  copyVideoFileWithExtension(filePath, sourceUrl = '') {
    if (!wx.getFileSystemManager || !(wx.env && wx.env.USER_DATA_PATH)) {
      return Promise.reject(new Error('当前客户端版本不支持视频文件转存'));
    }

    const extension = getVideoExtensionByUrl(sourceUrl || filePath);
    const destPath = `${wx.env.USER_DATA_PATH}/yixiu-video-${Date.now()}.${extension}`;

    return new Promise((resolve, reject) => {
      wx.getFileSystemManager().copyFile({
        srcPath: filePath,
        destPath,
        success: () => resolve(destPath),
        fail: (err = {}) => reject(new Error(getSaveVideoErrorMessage(err, '视频文件转存失败'))),
      });
    });
  },

  saveVideoFileToAlbum(filePath, sourceUrl = '', hasRetried = false) {
    if (!wx.saveVideoToPhotosAlbum) return Promise.reject(new Error('当前客户端版本不支持保存视频'));

    return new Promise((resolve, reject) => {
      wx.saveVideoToPhotosAlbum({
        filePath,
        success: resolve,
        fail: (err = {}) => {
          if (hasRetried) {
            reject(new Error(getSaveVideoErrorMessage(err, '保存失败，请确认视频格式和相册权限')));
            return;
          }

          this.copyVideoFileWithExtension(filePath, sourceUrl)
            .then((retryFilePath) => this.saveVideoFileToAlbum(retryFilePath, sourceUrl, true))
            .then(resolve)
            .catch(() => reject(new Error(getSaveVideoErrorMessage(err, '保存失败，请确认视频格式和相册权限'))));
        },
      });
    });
  },

  async saveDetailVideo() {
    if (this.data.isSavingVideo) return;

    const item = this.data.detailItem || {};
    const videoUrl = getText(item.videoUrl);

    if (!videoUrl) {
      this.showToast('视频尚未生成');
      return;
    }

    this.setData({
      isSavingVideo: true,
    });

    let toastTitle = '';
    let loadingShown = false;

    try {
      await this.ensureAlbumPermission();
      wx.showLoading({
        title: '保存中',
      });
      loadingShown = true;

      const { filePath, sourceUrl } = await this.downloadVideoToTempFile(videoUrl);

      await this.saveVideoFileToAlbum(filePath, sourceUrl);
      toastTitle = '已保存到相册';
    } catch (err) {
      toastTitle = getSaveVideoErrorMessage(err, '保存视频失败');
    } finally {
      if (loadingShown) wx.hideLoading();
      this.setData({
        isSavingVideo: false,
      });
    }

    if (toastTitle) this.showToast(toastTitle);
  },

  async openPublishPanel() {
    if (this.data.isSavingVideo || this.data.isPublishingVideo) return;
    const item = this.data.detailItem || {};
    const videoId = getText(item.publishId || item.id || item.taskId);
    const videoUrl = getText(item.videoUrl);

    if (!videoUrl) {
      this.showToast('视频尚未生成');
      return;
    }
    if (!item.canPublish) {
      this.showToast('视频生成后可发布');
      return;
    }
    if (!videoId) {
      this.showToast('视频 ID 不存在');
      return;
    }

    const schedule = getDefaultPublishSchedule();

    this.setData({
      publishPanelVisible: true,
      isLoadingPublishAccounts: true,
      publishAccounts: [],
      selectedPublishAccountId: '',
      selectedPublishAccount: '',
      publishMode: 'scheduled',
      publishDate: schedule.publishDate,
      publishTime: schedule.publishTime,
      pendingPublishVideoId: videoId,
      pendingPublishTitle: getText(item.title),
    });

    this.loadPublishAccounts();
  },

  async loadPublishAccounts() {
    try {
      const response = await request(PUBLISH_ACCOUNT_URL, 'GET');
      const accounts = normalizePublishAccounts(getApiList(response));
      const selectedAccount = accounts.find((item) => item.id === this.data.selectedPublishAccountId) || accounts[0] || {};

      if (!this.data.publishPanelVisible) return;

      this.setData({
        isLoadingPublishAccounts: false,
        publishAccounts: accounts,
        selectedPublishAccountId: selectedAccount.id || '',
        selectedPublishAccount: selectedAccount.name || '',
      });
    } catch (err) {
      if (!this.data.publishPanelVisible) return;

      this.setData({
        isLoadingPublishAccounts: false,
      });

      if (!this.data.publishAccounts.length) {
        this.showToast('发布账号加载失败');
      }
    }
  },

  closePublishPanel() {
    if (this.data.isPublishingVideo) return;

    this.setData({
      publishPanelVisible: false,
    });
  },

  selectPublishAccount(e) {
    const { id, name } = e.currentTarget.dataset;

    this.setData({
      selectedPublishAccountId: getText(id),
      selectedPublishAccount: getText(name),
    });
  },

  selectPublishMode(e) {
    const mode = getText(e.currentTarget.dataset.mode);

    this.setData({
      publishMode: mode === 'now' ? 'now' : 'scheduled',
    });
  },

  onPublishDateChange(e) {
    if (this.data.publishMode === 'now') return;

    this.setData({
      publishDate: getText(e.detail.value),
    });
  },

  onPublishTimeChange(e) {
    if (this.data.publishMode === 'now') return;

    this.setData({
      publishTime: getText(e.detail.value),
    });
  },

  async publishDetailVideo() {
    if (this.data.isPublishingVideo) return;

    const videoId = getText(this.data.pendingPublishVideoId);
    const accountId = getText(this.data.selectedPublishAccountId);
    const accountName = getText(this.data.selectedPublishAccount);
    const isPublishNow = this.data.publishMode === 'now';
    const nowSchedule = isPublishNow ? getDefaultPublishSchedule(0) : {};
    const publishDate = isPublishNow ? nowSchedule.publishDate : this.data.publishDate;
    const publishTimeValue = isPublishNow ? nowSchedule.publishTime : this.data.publishTime;
    const publishTime = buildPublishTime(publishDate, publishTimeValue);

    if (!videoId) {
      this.showToast('视频 ID 不存在');
      return;
    }
    if (!accountName) {
      this.showToast('请选择发布账号');
      return;
    }
    if (!isPublishNow && (!getText(this.data.publishDate) || !getText(this.data.publishTime))) {
      this.showToast('请选择发布时间');
      return;
    }

    this.setData({
      isPublishingVideo: true,
    });

    wx.showLoading({
      title: '发布中',
    });

    try {
      await request(VIDEO_AUTOPUBLISH_URL, 'POST', {
        id: videoId,
        video_id: videoId,
        publish_account_id: accountId,
        publishAccountId: accountId,
        account_id: accountId,
        account_name: accountName,
        accountName,
        publish_time: publishTime,
        publishTime,
        publish_now: isPublishNow,
        publishNow: isPublishNow,
      });
      this.setData({
        publishPanelVisible: false,
      });
      this.showToast('发布任务已提交');
    } catch (err) {
      this.showToast(getUploadErrorMessage(err && (err.data || err), '发布失败'));
    } finally {
      wx.hideLoading();
      this.setData({
        isPublishingVideo: false,
      });
    }
  },

  isCancelError(err = {}) {
    return /cancel|取消/.test(getText(err.errMsg || err.message));
  },

  noop() {},

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
