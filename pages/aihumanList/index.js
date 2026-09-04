import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';

const USER_INFO_URL = '/api/user/info';
const HUMAN_LIST_URL = '/api/aihuman/list';
const COMMON_HUMAN_LIST_URL = '/api/aihuman/common-list';
const HUMAN_UPDATE_URL = '/api/aihuman/update';
const VOICE_LIST_URL = '/api/ai-voice/list';
const COMMON_VOICE_LIST_URL = '/api/ai-voice/common-list';
const VOICE_UPDATE_URL = '/api/ai-voice/update';
const VIDEO_LIST_URL = '/api/video/production/list';
const VIDEO_DETAIL_URL = '/api/video-mix/detail';
const VIDEO_ASSIGN_TEAM_URL = '/api/video/production/assign-team';
const VIDEO_TEAM_LIST_URL = '/api/video/production/teams';
const VIDEO_AUTOPUBLISH_URL = '/api/team-notion/publish-video';
const PUBLISH_ACCOUNT_URL = '/api/team-notion/publish-account';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const LIST_PAGE_SIZE = 50;
const DIGITAL_HUMAN_VIDEO_SCENE = 'digital_human_video';
const REALMAN_VIDEO_SCENE = 'realMan';
const PRODUCTION_PREFILL_STORAGE_KEY = 'mix_video_production_prefill_draft';
const WRITE_PHOTOS_ALBUM_SCOPE = 'scope.writePhotosAlbum';
const VIDEO_EXTENSIONS = ['mp4', 'mov', 'm4v', '3gp'];
const DOWNLOAD_TIMEOUT = 180000;
const UPLOAD_TIMEOUT = 180000;
const DEFAULT_PUBLISH_DELAY_MINUTES = 5;
const ASSIGNMENT_ADMIN_USER_ID = '1';
const ASSIGNMENT_ADMIN_TEAM_PHONE = '15921964590';
const ASSIGNMENT_TEAM_PAGE_SIZE = 50;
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

const PAGE_CONFIG = {
  human: {
    title: '我的数字人管理',
    emptyText: '暂无数字人记录',
    itemTitle: '数字人形象训练',
    itemType: '形象',
    createUrl: '/pages/aihumanCreate/index?type=human',
  },
  voice: {
    title: '我的声音管理',
    emptyText: '暂无声音记录',
    itemTitle: '声音训练',
    itemType: '声音',
    createUrl: '/pages/aihumanCreate/index?type=voice',
  },
  video: {
    title: '我的视频管理',
    emptyText: '暂无视频制作记录',
    itemTitle: '视频制作',
    itemType: '口播视频',
    createUrl: '/pages/mixVideoProduction/index?mode=create&source=videoManager',
  },
};

const COMMON_PAGE_CONFIG = {
  human: {
    title: '公共数字人',
    emptyText: '暂无公共数字人',
    itemTitle: '公共数字人',
    itemType: '公共数字人',
    summaryDesc: '团队共享数字人形象资源',
    emptyDesc: '公共数字人会展示在这里',
  },
  voice: {
    title: '公共配音',
    emptyText: '暂无公共配音',
    itemTitle: '公共配音',
    itemType: '公共配音',
    summaryDesc: '团队共享配音资源',
    emptyDesc: '公共配音会展示在这里',
  },
};

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const getCreatedTimestamp = (value) => {
  const timestamp = Date.parse(getText(value).replace(/-/g, '/'));

  return Number.isFinite(timestamp) ? timestamp : 0;
};

const normalizeTaskStatus = (status = '') => {
  const value = getText(status);
  const key = value.toLowerCase();

  return TASK_STATUS_ALIASES[key] || TASK_STATUS_ALIASES[value] || key;
};

const isUnfinishedTaskStatus = (status = '') => UNFINISHED_TASK_STATUSES.indexOf(normalizeTaskStatus(status)) > -1;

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

const pickText = (...values) => {
  for (let index = 0; index < values.length; index += 1) {
    const text = getText(values[index]);

    if (text) return text;
  }

  return '';
};

const isTruthyFlag = (value) => {
  if (value === true || value === 1) return true;

  return ['1', 'true', 'yes', 'y'].includes(getText(value).toLowerCase());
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

const getUserId = (data = {}) => {
  const user = getUserData(data);

  return pickText(data.id, data.userId, data.user_id, data.uid, user.id, user.userId, user.user_id, user.uid);
};

const hasTeamAssignmentAccess = (data = {}) =>
  getUserId(data) === ASSIGNMENT_ADMIN_USER_ID && getPhoneNumber(data) === ASSIGNMENT_ADMIN_TEAM_PHONE;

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

const getObject = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(value);
  } catch (err) {
    return {};
  }
};

const formatApiUrl = (url) => {
  const fileUrl = getText(url);

  if (fileUrl.indexOf('/') === 0) return buildApiUrl(fileUrl);
  return fileUrl;
};

const getUploadedFileUrl = (data = {}) => {
  const payload = data.data || data;

  return formatApiUrl(payload.filepath || payload.url || payload.fileUrl || payload.file_url || payload.path);
};

const getUploadFileName = (filePath = '', fallback = 'cover.jpg') => {
  const cleanPath = getText(filePath).split('?')[0];
  const pieces = cleanPath.split('/');
  const name = getText(pieces[pieces.length - 1]);
  const safeName = name.replace(/[^\w.-]/g, '_');

  return safeName || fallback;
};

const getTaskId = (item = {}) =>
  item.taskId ||
  item.task_id ||
  item.videoTaskId ||
  item.video_task_id ||
  item.voiceTaskId ||
  item.voice_task_id ||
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
  item.id ||
  '';

const getRecordId = (item = {}) =>
  getText(
    item.id ||
      item.Id ||
      item.ID ||
      item._id ||
      item._ID ||
      item.recordId ||
      item.record_id ||
      item.dataId ||
      item.data_id ||
      item.rowId ||
      item.row_id,
  );

const getVideoRecordId = (item = {}) =>
  pickText(
    item.id,
    item.Id,
    item.ID,
    item._id,
    item._ID,
    item.videoId,
    item.video_id,
    item.draftId,
    item.draft_id,
    item.recordId,
    item.record_id,
    item.taskId,
    item.task_id,
    item.taskid,
  );

const getVideoDraftRecordId = (item = {}) => {
  const recordId = pickText(
    item.draftRecordId,
    item.draft_record_id,
    item.draftId,
    item.draft_id,
    item.id,
    item.Id,
    item.ID,
    item._id,
    item._ID,
    item.videoId,
    item.video_id,
    item.recordId,
    item.record_id,
  );

  return /^video-\d+$/.test(recordId) || recordId === 'video-detail' ? '' : recordId;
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
      id:
        getText(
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

const getErrorMessage = (err, fallback) => {
  const data = err && err.data ? err.data : {};
  const payload = data && data.data && typeof data.data === 'object' ? data.data : data;
  const { detail } = payload;

  if (Array.isArray(detail) && detail.length) {
    const [firstDetail] = detail;

    return firstDetail.msg || firstDetail.message || fallback;
  }

  return (
    payload.message ||
    payload.msg ||
    payload.error ||
    (typeof detail === 'string' ? detail : '') ||
    (err && err.message) ||
    (err && err.errMsg) ||
    fallback
  );
};

const getSaveVideoErrorMessage = (data = {}, fallback = '保存视频失败') => {
  const message = getErrorMessage(data, fallback);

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

const unwrapPayload = (response = {}) => response.data || response;

const getListPayload = (response = {}) => {
  const payload = unwrapPayload(response);

  return payload.data || payload;
};

const getDetailPayload = (response = {}) => {
  const payload = getListPayload(response);

  if (Array.isArray(payload)) return payload[0] || {};

  return payload.detail || payload.item || payload.record || payload.video || payload;
};

const getApiList = (response = {}) => {
  const payload = getListPayload(response);

  if (Array.isArray(payload)) return payload;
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
  if (Array.isArray(payload.videos)) return payload.videos;
  if (Array.isArray(payload.video_productions)) return payload.video_productions;
  if (Array.isArray(payload.teams)) return payload.teams;
  if (Array.isArray(payload.team_list)) return payload.team_list;
  if (Array.isArray(payload.teamList)) return payload.teamList;
  if (Array.isArray(payload.data)) return payload.data;

  return [];
};

const getNextSid = (response = {}) => {
  const payload = getListPayload(response);

  return getText(
    payload.sid ||
      payload.next_sid ||
      payload.nextSid ||
      payload.next_cursor ||
      payload.nextCursor ||
      payload.start_cursor ||
      payload.startCursor,
  );
};

const getStatusText = (status) => {
  const value = getText(status);
  const normalizedStatus = normalizeTaskStatus(value);
  const statusMap = {
    [TASK_STATUS_PENDING]: '待处理',
    [TASK_STATUS_PROCESSING]: '训练中',
    [TASK_STATUS_SUCCEEDED]: '完成',
    [TASK_STATUS_FAILED]: '失败',
    [TASK_STATUS_PUBLISHED]: '已发布',
  };

  return statusMap[normalizedStatus] || value || '已创建';
};

const getVideoStatusText = (status) => {
  const value = getText(status);
  const statusMap = {
    [TASK_STATUS_PENDING]: '待处理',
    [TASK_STATUS_PROCESSING]: '处理中',
    [TASK_STATUS_SUCCEEDED]: '视频生成',
    [TASK_STATUS_FAILED]: '失败',
    [TASK_STATUS_PUBLISHED]: '已发布',
    [TASK_STATUS_DRAFT]: '暂存',
  };
  const normalizedStatus = normalizeTaskStatus(value);

  return statusMap[normalizedStatus] || value || '已提交';
};

const getVideoStatusValue = (video = {}, item = {}) =>
  getText(
    video.rating ||
      video.rating_status ||
      video.ratingStatus ||
      video.rateStatus ||
      video.rate_status ||
      video.grade ||
      video.level ||
      video.resultStatus ||
      video.result_status ||
      video.generationStatus ||
      video.generation_status ||
      video.statusText ||
      video.status_text ||
      video['评级'] ||
      video['状态'] ||
      (item && (item.rating || item['评级'] || item.statusText || item.status_text || item['状态'])) ||
      video.status ||
      video.task_status ||
      video.taskStatus ||
      video.state ||
      video.videoStatus ||
      video.video_status ||
      (item && item.status),
  );

const isVideoGeneratedStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_SUCCEEDED;

const isVideoFailedStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_FAILED;

const isVideoDraftStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_DRAFT;

const isVideoDraftRecord = (video = {}, item = {}, status = '') => {
  const draftStatus = pickText(
    video.draftStatus,
    video.draft_status,
    video.draftState,
    video.draft_state,
    video.draftStatusText,
    video.draft_status_text,
    video.saveStatus,
    video.save_status,
    video.draft,
    video.is_draft,
    video.isDraft,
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
      video.is_draft,
      video.isDraft,
      video.draft,
      video.draftStatus,
      video.draft_status,
      video.isTemporary,
      video.is_temporary,
      video.temporary,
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

const isTaskSucceededStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_SUCCEEDED;

const isTaskFailedStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_FAILED;

const getTaskStatusTheme = (status = '') => {
  const normalizedStatus = normalizeTaskStatus(status);

  if (normalizedStatus === TASK_STATUS_SUCCEEDED || normalizedStatus === TASK_STATUS_PUBLISHED) return 'success';
  if (normalizedStatus === TASK_STATUS_FAILED) return 'danger';
  if (isUnfinishedTaskStatus(normalizedStatus)) return 'warning';

  return 'primary';
};

const getVideoStatusTheme = (status) => {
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

const mergeVideoDetailSource = (item = {}) => ({
  ...getObject(item.raw),
  ...getObject(item.response),
  ...getObject(item.detail),
  ...item,
});

const buildVideoRemakeDraft = (item = {}, source = 'videoDetailRemake') => {
  const detail = mergeVideoDetailSource(item);
  const draftRecordId = getVideoDraftRecordId(detail) || getVideoDraftRecordId(item);

  return {
    draftRecordId,
    id: draftRecordId,
    productionType: 'oral',
    source,
    detail,
    title: pickText(item.title, detail.title, detail.name),
    topic: pickText(item.topic, detail.topic, detail.tags, detail.tag),
    script: pickText(item.script, detail.script, detail.content, detail.text, item.desc),
    content: pickText(item.script, detail.script, detail.content, detail.text, item.desc),
    createdAt: Date.now(),
  };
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

const getVideoCoverUrl = (task = {}) =>
  formatApiUrl(
    task.cover ||
      task.coverUrl ||
      task.cover_url ||
      task.imageUrl ||
      task.image_url ||
      task.poster ||
      task.posterUrl ||
      task.poster_url ||
      task.coverImage ||
      task.cover_image,
  );

const getVideoExtensionByUrl = (url = '') => {
  const cleanUrl = getText(url).split('?')[0].split('#')[0].toLowerCase();
  const pieces = cleanUrl.split('.');
  const extension = pieces.length > 1 ? pieces[pieces.length - 1] : '';

  return VIDEO_EXTENSIONS.indexOf(extension) > -1 ? extension : 'mp4';
};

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

const getVoiceDesc = (createdAt, audioUrl) => {
  if (createdAt) return `创建时间：${createdAt}`;
  if (audioUrl) return '音频文件已上传';

  return '';
};

const buildVoiceDesc = (createdAt, audioUrl, speed) => {
  const desc = getVoiceDesc(createdAt, audioUrl);
  const speedText = `语速 ${speed.toFixed(1)}x`;

  return desc ? `${desc} · ${speedText}` : speedText;
};

const getHumanDesc = (createdAt, videoUrl) => {
  if (createdAt) return `创建时间：${createdAt}`;
  if (videoUrl) return '形象视频已上传';

  return '仅支持查看，不支持编辑或删除';
};

const getHumanCoverUrl = (human = {}) =>
  formatApiUrl(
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

const getVoiceSpeed = (voice = {}) => {
  const speed = Number(voice.speed || voice.voiceSpeed || voice.voice_speed || voice.rate || voice.speechRate);

  return speed > 0 ? Math.min(Math.max(speed, 0.1), 1.9) : 1;
};

const mapHumanItem = (item, index, config = PAGE_CONFIG.human) => {
  const human = item || {};
  const recordId = getRecordId(human);
  const taskId = getTaskId(human);
  const videoUrl = getText(human.video_url || human.videoUrl || human.url || human.filepath);
  const createdAt = getText(human.created_at || human.createdAt || human.create_time || human.createTime);
  const status = human.status || human.train_status || human.task_status || human.state || human['状态'];
  const coverUrl = getHumanCoverUrl(human);
  const failed = isTaskFailedStatus(status);

  return {
    id: recordId || taskId || `human-${index}`,
    recordId,
    title:
      getText(
        human.custom_tag ||
          human.name ||
          human.title ||
          human.aihumanName ||
          human.aihuman_name ||
          human.ai_human_name ||
          human.humanName ||
          human.human_name ||
          human.virtualmanName ||
          human.virtualman_name,
      ) || config.itemTitle,
    typeName: config.itemType,
    status: getStatusText(status),
    statusRaw: getText(status),
    statusTheme: getTaskStatusTheme(status),
    canEdit: isTaskSucceededStatus(status),
    failureReason: failed ? getFailureReason(human) || '暂无失败原因' : '',
    taskId,
    idLabel: human.taskId || human.task_id || human.videoTaskId || human.video_task_id ? '任务ID' : '数字人ID',
    desc: getHumanDesc(createdAt, videoUrl),
    coverUrl,
    raw: human,
  };
};

const mapVoiceItem = (item, index, config = PAGE_CONFIG.voice) => {
  const voice = item || {};
  const recordId = getRecordId(voice);
  const taskId = getTaskId(voice);
  const audioUrl = getText(voice.audio_url || voice.audioUrl || voice.url);
  const createdAt = getText(voice.created_at || voice.createdAt || voice.create_time || voice.createTime);
  const speed = getVoiceSpeed(voice);
  const status = voice.status || voice.train_status || voice.task_status;
  const failed = isTaskFailedStatus(status);

  return {
    id: recordId || taskId || `voice-${index}`,
    recordId,
    title:
      getText(
        voice.custom_tag ||
          voice.name ||
          voice.title ||
          voice.voiceName ||
          voice.voice_name ||
          voice.speakerName ||
          voice.speaker_name,
      ) || config.itemTitle,
    typeName: config.itemType,
    status: getStatusText(status),
    statusRaw: getText(status),
    statusTheme: getTaskStatusTheme(status),
    canEdit: isTaskSucceededStatus(status),
    failureReason: failed ? getFailureReason(voice) || '暂无失败原因' : '',
    taskId,
    idLabel: voice.taskId || voice.task_id ? '任务ID' : '声音ID',
    desc: buildVoiceDesc(createdAt, audioUrl, speed),
    speed,
    raw: voice,
  };
};

const mapCommonHumanItem = (item, index) => {
  const mapped = mapHumanItem(item, index, COMMON_PAGE_CONFIG.human);

  return {
    ...mapped,
    canEdit: false,
    desc: mapped.desc === '仅支持查看，不支持编辑或删除' ? '' : mapped.desc,
  };
};

const mapCommonVoiceItem = (item, index) => ({
  ...mapVoiceItem(item, index, COMMON_PAGE_CONFIG.voice),
  canEdit: false,
});

const mapVideoItem = (item, index) => {
  const response = getObject(item && item.response);
  const video = {
    ...(item || {}),
    ...response,
  };
  const taskId = getTaskId(video) || getTaskId(item);
  const createdAt = getText(
    video.createTime ||
      video.created_at ||
      video.createdAt ||
      video.created_time ||
      (item && item.createTime) ||
      (item && item.created_at) ||
      (item && item.createdAt),
  );
  const script = getText(video.script || video.content || video.text || (item && item.desc));
  const topic = getText(video.topic || video.tags || video.tag || (item && item.topic));
  const status = getVideoStatusValue(video, item);
  const humanName = getText(
    video.aiHumanName || video.ai_human_name || video.humanName || video.human_name || video.virtualmanName,
  );
  const voiceName = getText(video.voiceName || video.voice_name || video.speakerName || video.speaker_name);
  const videoTemplateName = getText(
    video.videoTemplateName || video.video_template_name || video.styleName || video.style_name,
  );
  const coverTemplateName = getText(video.coverTemplateName || video.cover_template_name);
  const metaText = [humanName, voiceName].filter(Boolean).join(' · ') || '未记录数字人形象和声音';
  const templateText = [videoTemplateName, coverTemplateName].filter(Boolean).join(' · ');
  const publishId = getVideoRecordId(video) || getVideoRecordId(item) || getText(taskId);
  const videoUrl = getTaskVideoUrl(video);
  const canContinueDraft = isVideoDraftRecord(video, item, status);
  const displayStatus = canContinueDraft ? TASK_STATUS_DRAFT : status;
  const canPublish = isVideoGeneratedStatus(displayStatus);
  const canAssignTeam = canPublish && Boolean(videoUrl) && Boolean(publishId);
  const canRemake = isVideoFailedStatus(displayStatus);
  const failureReason = canRemake ? getFailureReason(video) || getFailureReason(item) || '暂无失败原因' : '';
  const creatorInfo = getCreatorInfo(video, item);
  const taskType = getText(
    video.taskType || video.task_type || video.scene || (item && (item.taskType || item.task_type || item.scene)),
  )
    .replace(/[-\s]/g, '_')
    .toLowerCase();
  const isSmartPackaging = taskType === 'realman_broadcast' || taskType === 'realman';

  return {
    id: publishId || `video-${index}`,
    publishId,
    title: getText(video.title || video.name || (item && item.title)) || `口播视频 ${index + 1}`,
    typeName: isSmartPackaging ? '智能包装' : PAGE_CONFIG.video.itemType,
    isSmartPackaging,
    status: getVideoStatusText(displayStatus),
    statusText: getVideoStatusText(displayStatus),
    statusTheme: getVideoStatusTheme(displayStatus),
    statusRaw: getText(displayStatus),
    failureReason,
    canPublish,
    canAssignTeam,
    canRemake,
    canContinueDraft,
    taskId,
    idLabel: '任务ID',
    desc: script || getText(item && item.desc) || '暂无文案摘要',
    topic,
    script,
    coverUrl: getVideoCoverUrl(video),
    videoUrl,
    humanName,
    voiceName,
    videoTemplateName,
    coverTemplateName,
    metaText: isSmartPackaging && metaText === '未记录数字人形象和声音' ? '真人口播智能包装' : metaText,
    templateText,
    createdAt,
    ...creatorInfo,
    raw: video,
  };
};

const normalizeAssignableFlag = (value, fallback = false) => {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;

  const text = getText(value).toLowerCase();

  if (['1', 'true', 'yes', 'y', 'assignable', '可分配'].indexOf(text) > -1) return true;
  if (['0', 'false', 'no', 'n', 'disabled', 'unassignable', '不可分配'].indexOf(text) > -1) return false;

  return fallback;
};

const normalizeAssignmentTeam = (item = {}, index = 0) => {
  const teamPhone = pickText(
    item.teamPhone,
    item.team_phone,
    item.phoneNumber,
    item.phone_number,
    item.mobile,
    item.phone,
  );
  const mainUser = item.mainUser || item.main_user || item.owner || item.user || {};
  const mainUserId = pickText(
    item.mainUserId,
    item.main_user_id,
    item.ownerId,
    item.owner_id,
    item.userId,
    item.user_id,
    mainUser.id,
    mainUser.userId,
    mainUser.user_id,
  );
  const mainUserName = pickText(
    item.mainUserName,
    item.main_user_name,
    item.mainAccount,
    item.main_account,
    item.nickname,
    item.nickName,
    item.realName,
    item.real_name,
    item.name,
    mainUser.nickname,
    mainUser.nickName,
    mainUser.realName,
    mainUser.real_name,
    mainUser.name,
  );
  const teamName = pickText(item.teamName, item.team_name, item.teamTitle, item.team_title, mainUserName);
  const videoBenefit = Number(
    pickText(
      item.videoBenefit,
      item.video_benefit,
      item.videoRemaining,
      item.video_remaining,
      item.videoQuota,
      item.video_quota,
      item.remaining,
      item.balance,
    ),
  );
  const hasVideoBenefit = Number.isFinite(videoBenefit);
  const assignable = normalizeAssignableFlag(
    item.assignable !== undefined ? item.assignable : item.isAssignable || item.is_assignable,
    hasVideoBenefit ? videoBenefit > 0 : false,
  );

  return {
    id: `${teamPhone || 'team'}-${mainUserId || index}`,
    teamPhone,
    mainUserId,
    mainUserName: mainUserName || (mainUserId ? `主账号 ID：${mainUserId}` : '未命名主账号'),
    team_name: teamName || mainUserName || '未命名团队',
    shortName: (mainUserName || '团').slice(0, 1),
    videoBenefit: hasVideoBenefit ? videoBenefit : 0,
    assignable,
    statusText: assignable ? '可分配' : '不可分配',
  };
};

const normalizeIdentifierValue = (value) => {
  const text = getText(value);

  if (/^\d+$/.test(text) && Number.isSafeInteger(Number(text))) return Number(text);
  return text;
};

Page({
  data: {
    type: 'human',
    isCommon: false,
    title: PAGE_CONFIG.human.title,
    emptyText: PAGE_CONFIG.human.emptyText,
    summaryDesc: '可编辑形象名称和封面',
    emptyDesc: '完成训练或生成后，记录会展示在这里',
    createUrl: PAGE_CONFIG.human.createUrl,
    list: [],
    mode: 'list',
    detailItem: null,
    isLoading: false,
    isLoadingMore: false,
    hasMore: false,
    nextSid: '',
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
    hasTeamAssignmentAccess: false,
    assignPanelVisible: false,
    isLoadingAssignmentTeams: false,
    isAssigningTeam: false,
    assignmentTeams: [],
    assignmentKeyword: '',
    selectedAssignmentTeamPhone: '',
    selectedAssignmentMainUserId: '',
    selectedAssignmentTeamName: '',
    pendingAssignmentVideoId: '',
    pendingAssignmentTitle: '',
    editPanelVisible: false,
    editType: '',
    editItem: null,
    editItemId: '',
    editName: '',
    editSpeed: 1,
    editCoverFile: null,
    isSavingEdit: false,
    errorText: '',
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;

    const type = PAGE_CONFIG[options.type] ? options.type : 'human';
    const isCommon =
      type !== 'video' &&
      ['common', 'public', '1', 'true'].indexOf(getText(options.source || options.scope || options.common)) > -1;
    const config = isCommon ? COMMON_PAGE_CONFIG[type] : PAGE_CONFIG[type];
    let summaryDesc = type === 'human' ? '可编辑形象名称和封面' : '可编辑声音名称和语速';

    if (isCommon) {
      summaryDesc = config.summaryDesc;
    }

    this.setData({
      type,
      isCommon,
      title: config.title,
      emptyText: config.emptyText,
      summaryDesc,
      emptyDesc: config.emptyDesc || '完成训练或生成后，记录会展示在这里',
      createUrl: config.createUrl,
      mode: 'list',
      detailItem: null,
      hasTeamAssignmentAccess: hasTeamAssignmentAccess(wx.getStorageSync('user_info') || {}),
    });
    if (type === 'video') this.refreshTeamAssignmentAccess();
  },

  onShow() {
    this.loadList();
  },

  loadList(options = {}) {
    if (this.data.type === 'human') return this.loadHumanList(options);
    if (this.data.type === 'voice') return this.loadVoiceList(options);
    if (this.data.type === 'video') return this.loadVideoList();

    this.setData({
      list: [],
      errorText: '',
    });
    return Promise.resolve();
  },

  getStoredTeamPhone() {
    return getPhoneNumber(wx.getStorageSync('user_info') || {});
  },

  async ensureTeamPhone() {
    const storedPhone = this.getStoredTeamPhone();

    if (storedPhone) return storedPhone;

    try {
      const response = await request(USER_INFO_URL, 'GET');
      const info = getListPayload(response);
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

  async refreshTeamAssignmentAccess() {
    try {
      const response = await request(USER_INFO_URL, 'GET');
      const info = getListPayload(response);
      const localInfo = wx.getStorageSync('user_info') || {};
      const userInfo = {
        ...localInfo,
        ...(info && typeof info === 'object' && !Array.isArray(info) ? info : {}),
        user: {
          ...getUserData(localInfo),
          ...getUserData(info),
        },
      };

      wx.setStorageSync('user_info', userInfo);
      this.setData({
        hasTeamAssignmentAccess: hasTeamAssignmentAccess(userInfo),
      });
    } catch (err) {
      this.setData({
        hasTeamAssignmentAccess: hasTeamAssignmentAccess(wx.getStorageSync('user_info') || {}),
      });
    }
  },

  async buildListParams({ sid = '' } = {}) {
    const params = {
      page: 1,
      page_size: LIST_PAGE_SIZE,
    };

    if (sid) params.sid = sid;

    if (!this.data.isCommon) return params;

    params.pageSize = LIST_PAGE_SIZE;

    const teamPhone = await this.ensureTeamPhone();

    if (teamPhone) {
      params.teamPhone = teamPhone;
      params.team_phone = teamPhone;
    }

    return params;
  },

  async loadHumanList({ reset = true, sid = '' } = {}) {
    const loadingKey = reset ? 'isLoading' : 'isLoadingMore';

    this.setData({
      [loadingKey]: true,
      errorText: '',
    });

    try {
      const response = await request(
        this.data.isCommon ? COMMON_HUMAN_LIST_URL : HUMAN_LIST_URL,
        'GET',
        await this.buildListParams({ sid }),
      );
      const currentList = reset ? [] : this.data.list;
      const currentIds = currentList.map((item) => item.id);
      const apiList = getApiList(response);
      const mappedList = apiList.map((item, index) =>
        (this.data.isCommon ? mapCommonHumanItem : mapHumanItem)(item, currentList.length + index),
      );
      const list = reset ? mappedList : mappedList.filter((item) => currentIds.indexOf(item.id) === -1);
      const nextSid = this.data.isCommon ? getNextSid(response) : '';
      const hasMore = Boolean(this.data.isCommon && nextSid && nextSid !== sid && apiList.length);

      this.setData({
        list: currentList.concat(list),
        nextSid,
        hasMore,
        [loadingKey]: false,
      });
    } catch (err) {
      const message = getErrorMessage(err, this.data.isCommon ? '公共数字人列表获取失败' : '数字人列表获取失败');

      this.setData({
        list: reset ? [] : this.data.list,
        [loadingKey]: false,
        hasMore: reset ? false : this.data.hasMore,
        nextSid: reset ? '' : this.data.nextSid,
        errorText: reset ? message : this.data.errorText,
      });
      if (!reset) this.showToast(message);
    }
  },

  async loadVoiceList() {
    this.setData({
      isLoading: true,
      errorText: '',
    });

    try {
      const response = await request(
        this.data.isCommon ? COMMON_VOICE_LIST_URL : VOICE_LIST_URL,
        'GET',
        await this.buildListParams(),
      );
      const list = getApiList(response).map(this.data.isCommon ? mapCommonVoiceItem : mapVoiceItem);

      this.setData({
        list,
        isLoading: false,
        isLoadingMore: false,
        hasMore: false,
        nextSid: '',
      });
    } catch (err) {
      this.setData({
        list: [],
        isLoading: false,
        isLoadingMore: false,
        hasMore: false,
        nextSid: '',
        errorText: getErrorMessage(err, this.data.isCommon ? '公共配音列表获取失败' : '声音列表获取失败'),
      });
    }
  },

  async loadVideoList() {
    this.setData({
      isLoading: true,
      errorText: '',
    });

    try {
      const results = await Promise.all(
        [DIGITAL_HUMAN_VIDEO_SCENE, REALMAN_VIDEO_SCENE].map((scene) =>
          request(VIDEO_LIST_URL, 'GET', {
            page: 1,
            page_size: LIST_PAGE_SIZE,
            scene,
          })
            .then((response) => ({ response }))
            .catch((error) => ({ error })),
        ),
      );
      const successfulResults = results.filter((result) => result.response);

      if (!successfulResults.length) throw results[0].error || results[1].error;

      const seen = {};
      const list = successfulResults
        .reduce((items, result) => items.concat(getApiList(result.response)), [])
        .map(mapVideoItem)
        .filter((item) => {
          const key = item.publishId || item.taskId || item.videoUrl || item.id;

          if (!key || seen[key]) return false;
          seen[key] = true;
          return true;
        })
        .sort((left, right) => getCreatedTimestamp(right.createdAt) - getCreatedTimestamp(left.createdAt));

      this.setData({
        list,
        isLoading: false,
        isLoadingMore: false,
        hasMore: false,
        nextSid: '',
      });
    } catch (err) {
      this.setData({
        list: [],
        isLoading: false,
        isLoadingMore: false,
        hasMore: false,
        nextSid: '',
        errorText: getErrorMessage(err, '视频制作列表获取失败'),
      });
    }
  },

  onReachBottom() {
    this.loadNextPage();
  },

  loadNextPage() {
    if (this.data.mode === 'detail') return Promise.resolve();
    if (!this.data.isCommon || this.data.type !== 'human') return Promise.resolve();
    if (this.data.isLoading || this.data.isLoadingMore || !this.data.hasMore || !this.data.nextSid) {
      return Promise.resolve();
    }

    return this.loadHumanList({
      reset: false,
      sid: this.data.nextSid,
    });
  },

  onPullDownRefresh() {
    if (this.data.mode === 'detail') {
      wx.stopPullDownRefresh();
      return;
    }

    const stopRefresh = () => {
      wx.stopPullDownRefresh();
    };

    this.loadList().then(stopRefresh).catch(stopRefresh);
  },

  onAddTap() {
    if (this.data.isCommon) return;

    wx.navigateTo({
      url: this.data.createUrl,
    });
  },

  openEditPanel(e) {
    const item = this.data.list[Number(e.currentTarget.dataset.index)];
    const { type } = this.data;

    if (this.data.isCommon) return;
    if (!item || (type !== 'human' && type !== 'voice')) return;
    if (!item.canEdit) {
      this.showToast('完成后才可以编辑');
      return;
    }

    this.setData({
      editPanelVisible: true,
      editType: type,
      editItem: item,
      editItemId: item.id,
      editName: item.title,
      editSpeed: Number(item.speed) || 1,
      editCoverFile:
        type === 'human' && item.coverUrl
          ? {
              path: item.coverUrl,
              url: item.coverUrl,
              name: '当前封面',
              metaText: '当前封面',
            }
          : null,
    });
  },

  closeEditPanel() {
    if (this.data.isSavingEdit) return;

    this.setData({
      editPanelVisible: false,
    });
  },

  onEditNameChange(e) {
    const value = e.detail && e.detail.value !== undefined ? e.detail.value : e.detail;

    this.setData({
      editName: getText(value),
    });
  },

  onEditSpeedChange(e) {
    const value = e.detail && e.detail.value !== undefined ? e.detail.value : e.detail;
    const speed = Math.min(Math.max(Number(value) || 1, 0.1), 1.9);

    this.setData({
      editSpeed: Number(speed.toFixed(1)),
    });
  },

  chooseEditCover() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res = {}) => {
        const file = res.tempFiles && res.tempFiles[0];
        const path = getText(file && (file.tempFilePath || file.path));

        if (!path) {
          this.showToast('封面读取失败');
          return;
        }

        this.setData({
          editCoverFile: {
            path,
            url: '',
            name: getUploadFileName(path, 'human-cover.jpg'),
            metaText: '新封面，保存后生效',
          },
        });
      },
      fail: (err = {}) => {
        if (/cancel|取消/.test(getText(err.errMsg || err.message))) return;
        this.showToast('封面选择失败');
      },
    });
  },

  removeEditCover() {
    this.setData({
      editCoverFile: null,
    });
  },

  uploadEditCover(file = {}) {
    const existingUrl = getText(file.url);

    if (existingUrl) return Promise.resolve(existingUrl);

    const token = wx.getStorageSync('access_token');
    const filePath = getText(file.path);

    if (!token) return Promise.reject(new Error('请先登录后再上传'));
    if (!filePath) return Promise.reject(new Error('封面文件读取失败'));

    return uploadFileWithQiniuFallback({
      uploadUrl: FILE_UPLOAD_URL,
      filePath,
      fileName: getUploadFileName(file.name || filePath, 'human-cover.jpg'),
      timeout: UPLOAD_TIMEOUT,
      source: 'human-cover',
      formData: {
        filename: getUploadFileName(file.name || filePath, 'human-cover.jpg'),
        source: 'human-cover',
      },
      failMessage: '封面上传失败',
    }).then((data) => {
      const url = getUploadedFileUrl(data);

      if (url) return url;
      throw new Error(getErrorMessage({ data }, '封面上传失败'));
    });
  },

  buildEditPayload(coverUrl = '') {
    const item = this.data.editItem || {};
    const raw = item.raw || {};
    const id = getText(
      item.recordId ||
        raw.id ||
        raw.Id ||
        raw.ID ||
        raw._id ||
        raw._ID ||
        raw.recordId ||
        raw.record_id ||
        raw.dataId ||
        raw.data_id ||
        raw.rowId ||
        raw.row_id ||
        item.id,
    );
    const name = getText(this.data.editName);
    const basePayload = {
      id,
      name,
      title: name,
      custom_tag: name,
    };

    if (this.data.editType === 'human') {
      return {
        ...basePayload,
        cover: coverUrl,
        cover_url: coverUrl,
        coverUrl,
        image_url: coverUrl,
        imageUrl: coverUrl,
      };
    }

    return {
      ...basePayload,
      speed: this.data.editSpeed,
      voice_speed: this.data.editSpeed,
      voiceSpeed: this.data.editSpeed,
    };
  },

  updateEditedList(payload = {}) {
    const { editType, editItemId } = this.data;
    const coverUrl = getText(payload.coverUrl || payload.cover_url || payload.cover);
    const speed = Number(payload.speed || payload.voiceSpeed || payload.voice_speed) || this.data.editSpeed;
    const list = this.data.list.map((item) => {
      if (item.id !== editItemId) return item;

      if (editType === 'human') {
        return {
          ...item,
          title: payload.name,
          coverUrl,
          raw: {
            ...(item.raw || {}),
            ...payload,
          },
        };
      }

      return {
        ...item,
        title: payload.name,
        speed,
        desc: buildVoiceDesc('', true, speed),
        raw: {
          ...(item.raw || {}),
          ...payload,
        },
      };
    });

    this.setData({
      list,
    });
  },

  async submitEdit() {
    if (this.data.isSavingEdit) return;

    const name = getText(this.data.editName);
    const type = this.data.editType;

    if (!name) {
      this.showToast(type === 'human' ? '请输入形象名称' : '请输入声音名称');
      return;
    }

    this.setData({
      isSavingEdit: true,
    });
    wx.showLoading({
      title: '保存中',
    });

    try {
      const coverUrl =
        type === 'human' && this.data.editCoverFile ? await this.uploadEditCover(this.data.editCoverFile) : '';
      const payload = this.buildEditPayload(coverUrl);

      await request(type === 'human' ? HUMAN_UPDATE_URL : VOICE_UPDATE_URL, 'POST', payload);
      this.updateEditedList(payload);
      this.setData({
        editPanelVisible: false,
      });
      this.showToast('已保存');
      this.loadList();
    } catch (err) {
      this.showToast(getErrorMessage(err, '保存失败'));
    } finally {
      wx.hideLoading();
      this.setData({
        isSavingEdit: false,
      });
    }
  },

  openVideoDetail(e) {
    const item = this.data.list[Number(e.currentTarget.dataset.index)];

    if (!item) return;

    if (
      item.canContinueDraft ||
      isVideoDraftRecord(item.raw || item, item, item.statusRaw || item.statusText || item.status)
    ) {
      this.continueVideoDraft(item);
      return;
    }

    const videoId = getText(item.publishId || item.id || item.taskId);
    const query = [];

    if (videoId) query.push(`id=${encodeURIComponent(videoId)}`);
    if (item.taskId) query.push(`taskId=${encodeURIComponent(item.taskId)}`);
    if (item.title) query.push(`title=${encodeURIComponent(item.title)}`);

    wx.navigateTo({
      url: `/pages/aihumanList/detail${query.length ? `?${query.join('&')}` : ''}`,
    });
  },

  async continueVideoDraft(item = {}) {
    let detailItem = item;
    let loadingShown = false;

    try {
      wx.showLoading({
        title: '读取暂存',
      });
      loadingShown = true;
      detailItem = await this.fetchVideoDetailItem(item);
    } catch (err) {
      detailItem = item;
    } finally {
      if (loadingShown) wx.hideLoading();
    }

    const prefillDraft = buildVideoRemakeDraft(detailItem, 'videoDraftContinue');

    wx.setStorageSync(PRODUCTION_PREFILL_STORAGE_KEY, prefillDraft);
    wx.navigateTo({
      url: `/pages/mixVideoProduction/index?mode=create&source=videoManager&prefill=1&draft=1&draftId=${encodeURIComponent(
        prefillDraft.draftRecordId || '',
      )}`,
    });
  },

  async fetchVideoDetailItem(item = {}) {
    const id = getText(item.publishId || item.id || item.taskId);

    if (!id) return item;

    const response = await request(VIDEO_DETAIL_URL, 'GET', {
      id,
    });
    const detail = getDetailPayload(response);
    const merged = {
      ...(item.raw || {}),
      ...detail,
      id: detail.id || item.publishId || item.id,
      taskId: detail.taskId || detail.task_id || item.taskId,
    };

    return mapVideoItem(merged, 0);
  },

  async loadVideoDetail(item = {}) {
    try {
      const detailItem = await this.fetchVideoDetailItem(item);

      this.setData({
        detailItem,
        list: this.data.list.map((record) => (record.id === item.id ? detailItem : record)),
      });
    } catch (err) {
      // 保留列表里的详情数据，接口失败时不打断用户查看。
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
      detailItem = await this.fetchVideoDetailItem(item);
      this.setData({
        detailItem,
      });
    } catch (err) {
      detailItem = item;
    } finally {
      if (loadingShown) wx.hideLoading();
    }

    wx.setStorageSync(PRODUCTION_PREFILL_STORAGE_KEY, buildVideoRemakeDraft(detailItem));
    wx.navigateTo({
      url: '/pages/mixVideoProduction/index?mode=create&source=videoManager&prefill=1&remake=1',
    });
  },

  backToVideoList() {
    this.setData({
      title: PAGE_CONFIG.video.title,
      mode: 'list',
      detailItem: null,
    });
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
        timeout: DOWNLOAD_TIMEOUT,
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

  async openAssignmentPanel() {
    if (this.data.isSavingVideo || this.data.isPublishingVideo || this.data.isAssigningTeam) return;
    if (!this.data.hasTeamAssignmentAccess) {
      this.showToast('当前账号没有分配权限');
      return;
    }

    const item = this.data.detailItem || {};
    const videoId = getText(item.publishId || item.id || item.taskId);

    if (!item.canAssignTeam || !item.videoUrl) {
      this.showToast('仅已完成的视频可以分配');
      return;
    }
    if (!videoId) {
      this.showToast('视频 ID 不存在');
      return;
    }

    this.setData({
      assignPanelVisible: true,
      assignmentTeams: [],
      assignmentKeyword: '',
      selectedAssignmentTeamPhone: '',
      selectedAssignmentMainUserId: '',
      selectedAssignmentTeamName: '',
      pendingAssignmentVideoId: videoId,
      pendingAssignmentTitle: getText(item.title),
    });
    await this.loadAssignmentTeams();
  },

  closeAssignmentPanel() {
    if (this.data.isAssigningTeam) return;

    this.setData({
      assignPanelVisible: false,
    });
  },

  onAssignmentKeywordInput(e) {
    this.setData({
      assignmentKeyword: getText(e.detail.value),
    });
  },

  searchAssignmentTeams() {
    this.loadAssignmentTeams();
  },

  async loadAssignmentTeams() {
    if (!this.data.assignPanelVisible || this.data.isLoadingAssignmentTeams) return;

    this.setData({
      isLoadingAssignmentTeams: true,
      assignmentTeams: [],
      selectedAssignmentTeamPhone: '',
      selectedAssignmentMainUserId: '',
      selectedAssignmentTeamName: '',
    });

    try {
      const params = {
        page: 1,
        page_size: ASSIGNMENT_TEAM_PAGE_SIZE,
      };
      const keyword = getText(this.data.assignmentKeyword);

      if (keyword) params.keyword = keyword;

      const response = await request(VIDEO_TEAM_LIST_URL, 'GET', params);
      const teams = getApiList(response)
        .map(normalizeAssignmentTeam)
        .filter((item) => item.teamPhone && item.mainUserId);

      if (!this.data.assignPanelVisible) return;

      this.setData({
        assignmentTeams: teams,
        isLoadingAssignmentTeams: false,
      });
    } catch (err) {
      if (!this.data.assignPanelVisible) return;

      this.setData({
        assignmentTeams: [],
        isLoadingAssignmentTeams: false,
      });
      this.showToast(getErrorMessage(err, '团队列表加载失败'));
    }
  },

  selectAssignmentTeam(e) {
    const team = this.data.assignmentTeams[Number(e.currentTarget.dataset.index)];

    if (!team) return;
    if (!team.assignable) {
      this.showToast('该团队当前不可分配');
      return;
    }

    this.setData({
      selectedAssignmentTeamPhone: team.teamPhone,
      selectedAssignmentMainUserId: team.mainUserId,
      selectedAssignmentTeamName: team.mainUserName,
    });
  },

  confirmAssignmentAction(content) {
    return new Promise((resolve) => {
      wx.showModal({
        title: '确认分配视频',
        content,
        confirmText: '确认分配',
        confirmColor: '#00a884',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
  },

  async assignDetailVideo() {
    if (this.data.isAssigningTeam) return;

    const videoId = getText(this.data.pendingAssignmentVideoId);
    const targetTeamPhone = getText(this.data.selectedAssignmentTeamPhone);
    const targetMainUserId = getText(this.data.selectedAssignmentMainUserId);

    if (!videoId) {
      this.showToast('视频 ID 不存在');
      return;
    }
    if (!targetTeamPhone || !targetMainUserId) {
      this.showToast('请选择目标团队');
      return;
    }

    const confirmed = await this.confirmAssignmentAction(
      `将视频分配给${this.data.selectedAssignmentTeamName || targetTeamPhone}，目标团队视频权益将减少 1。`,
    );

    if (!confirmed) return;

    this.setData({
      isAssigningTeam: true,
    });
    wx.showLoading({
      title: '分配中',
    });

    try {
      await request(VIDEO_ASSIGN_TEAM_URL, 'POST', {
        videoId: normalizeIdentifierValue(videoId),
        targetTeamPhone,
        targetMainUserId: normalizeIdentifierValue(targetMainUserId),
      });
      this.setData({
        assignPanelVisible: false,
        mode: 'list',
        title: PAGE_CONFIG.video.title,
        detailItem: null,
      });
      this.showToast('视频已分配');
      await this.loadVideoList();
    } catch (err) {
      this.showToast(getErrorMessage(err, '视频分配失败'));
    } finally {
      wx.hideLoading();
      this.setData({
        isAssigningTeam: false,
      });
    }
  },

  async loadPublishAccounts() {
    try {
      const response = await request(PUBLISH_ACCOUNT_URL, 'GET');
      const accounts = normalizePublishAccounts(getApiList(response));
      const selectedAccount =
        accounts.find((item) => item.id === this.data.selectedPublishAccountId) || accounts[0] || {};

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
      this.showToast(getErrorMessage(err, '发布失败'));
    } finally {
      wx.hideLoading();
      this.setData({
        isPublishingVideo: false,
      });
    }
  },

  noop() {},

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
