import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';

const VIDEO_DETAIL_URL = '/api/video-mix/detail';
const VIDEO_ASSIGN_TEAM_URL = '/api/video/production/assign-team';
const VIDEO_TEAM_LIST_URL = '/api/video/production/teams';
const VIDEO_AUTOPUBLISH_URL = '/api/team-notion/publish-video';
const PUBLISH_ACCOUNT_URL = '/api/team-notion/publish-account';
const PRODUCTION_PREFILL_STORAGE_KEY = 'mix_video_production_prefill_draft';
const SMART_PACKAGING_SOURCE_STORAGE_KEY = 'smart_video_packaging_source';
const WRITE_PHOTOS_ALBUM_SCOPE = 'scope.writePhotosAlbum';
const DOWNLOAD_TIMEOUT = 180000;
const DEFAULT_PUBLISH_DELAY_MINUTES = 5;
const ASSIGNMENT_ADMIN_USER_ID = '1';
const ASSIGNMENT_ADMIN_TEAM_PHONE = '15921964590';
const ASSIGNMENT_TEAM_PAGE_SIZE = 50;
const TASK_STATUS_SUCCEEDED = 'succeeded';
const TASK_STATUS_FAILED = 'failed';
const TASK_STATUS_PENDING = 'pending';
const TASK_STATUS_PROCESSING = 'processing';
const TASK_STATUS_PUBLISHED = 'published';
const TASK_STATUS_DRAFT = 'draft';
const TASK_STATUS_ALIASES = {
  pending: TASK_STATUS_PENDING,
  processing: TASK_STATUS_PROCESSING,
  training: TASK_STATUS_PROCESSING,
  succeed: TASK_STATUS_SUCCEEDED,
  succeeded: TASK_STATUS_SUCCEEDED,
  success: TASK_STATUS_SUCCEEDED,
  completed: TASK_STATUS_SUCCEEDED,
  complete: TASK_STATUS_SUCCEEDED,
  failed: TASK_STATUS_FAILED,
  fail: TASK_STATUS_FAILED,
  error: TASK_STATUS_FAILED,
  published: TASK_STATUS_PUBLISHED,
  draft: TASK_STATUS_DRAFT,
  草稿: TASK_STATUS_DRAFT,
  暂存: TASK_STATUS_DRAFT,
  已完成: TASK_STATUS_SUCCEEDED,
  视频生成: TASK_STATUS_SUCCEEDED,
  失败: TASK_STATUS_FAILED,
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

const getListPayload = (response = {}) => {
  const payload = response.data || response;

  return payload.data || payload;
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
  if (Array.isArray(payload.teams)) return payload.teams;
  if (Array.isArray(payload.team_list)) return payload.team_list;
  if (Array.isArray(payload.teamList)) return payload.teamList;
  if (Array.isArray(payload.data)) return payload.data;

  return [];
};

const getDetailPayload = (response = {}) => {
  const payload = getListPayload(response);

  if (Array.isArray(payload)) return payload[0] || {};

  return payload.detail || payload.item || payload.record || payload.video || payload;
};

const getErrorMessage = (err = {}, fallback = '操作失败') => {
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
    err.message ||
    err.errMsg ||
    fallback
  );
};

const normalizeTaskStatus = (status = '') => {
  const value = getText(status);
  const key = value.toLowerCase();

  return TASK_STATUS_ALIASES[key] || TASK_STATUS_ALIASES[value] || key;
};

const getVideoStatusText = (status) => {
  const normalizedStatus = normalizeTaskStatus(status);
  const statusMap = {
    [TASK_STATUS_PENDING]: '待处理',
    [TASK_STATUS_PROCESSING]: '处理中',
    [TASK_STATUS_SUCCEEDED]: '视频生成',
    [TASK_STATUS_FAILED]: '失败',
    [TASK_STATUS_PUBLISHED]: '已发布',
    [TASK_STATUS_DRAFT]: '暂存',
  };

  return statusMap[normalizedStatus] || getText(status) || '已提交';
};

const getVideoStatusTheme = (status) => {
  const normalizedStatus = normalizeTaskStatus(status);

  if (normalizedStatus === TASK_STATUS_SUCCEEDED || normalizedStatus === TASK_STATUS_PUBLISHED) return 'success';
  if (normalizedStatus === TASK_STATUS_FAILED) return 'danger';
  if (normalizedStatus === TASK_STATUS_PENDING || normalizedStatus === TASK_STATUS_PROCESSING) return 'warning';

  return 'primary';
};

const isVideoGeneratedStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_SUCCEEDED;
const isVideoFailedStatus = (status = '') => normalizeTaskStatus(status) === TASK_STATUS_FAILED;
const isVideoPackageableStatus = (status = '') =>
  [TASK_STATUS_SUCCEEDED, TASK_STATUS_PUBLISHED].indexOf(normalizeTaskStatus(status)) > -1;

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

const getTaskId = (item = {}) =>
  pickText(
    item.taskId,
    item.task_id,
    item.videoTaskId,
    item.video_task_id,
    item.virtualmanId,
    item.virtualman_id,
    item.id,
  );

const getVideoRecordId = (item = {}) =>
  pickText(item.id, item.videoId, item.video_id, item.draftId, item.draft_id, item.recordId, item.record_id, item.taskId, item.task_id);

const formatApiUrl = (url) => {
  const fileUrl = getText(url);

  if (!fileUrl) return '';
  if (fileUrl.indexOf('/') === 0) return buildApiUrl(fileUrl);

  return fileUrl;
};

const getTaskVideoUrl = (task = {}) =>
  formatApiUrl(
    task.videoUrl ||
      task.video_url ||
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

const pickReasonText = (...values) => {
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];

    if (value && typeof value === 'object') {
      const nested = pickReasonText(
        value.failureReason,
        value.failure_reason,
        value.failReason,
        value.fail_reason,
        value.errorMessage,
        value.error_message,
        value.errMsg,
        value.message,
        value.msg,
        value.detail,
        value.error,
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
    item.errorMessage,
    item.error_message,
    item.errMsg,
    item.message,
    item.msg,
    item.error,
    item.detail,
  );

const getPublishAccountName = (item = {}) =>
  pickText(
    item.accountName,
    item.account_name,
    item.publishAccountName,
    item.publish_account_name,
    item.nickName,
    item.nickname,
    item.userName,
    item.username,
    item.displayName,
    item.display_name,
    item.platformName,
    item.platform_name,
    item.notionName,
    item.notion_name,
    item.douyinName,
    item.douyin_name,
    item.humanName,
    item.human_name,
    item.aiHumanName,
    item.ai_human_name,
    item.virtualmanName,
    item.virtualman_name,
    item.name,
    item.title,
    item.custom_tag,
  );

const normalizePublishAccounts = (items = []) => {
  const seen = {};
  const accounts = [];

  items.forEach((item, index) => {
    const name = typeof item === 'string' ? getText(item) : getPublishAccountName(item);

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

const maskCreatorPhone = (phone = '') => {
  const value = getText(phone);

  if (!value) return '';
  if (value.length < 7) return value;

  return `${value.slice(0, 3)}****${value.slice(-4)}`;
};

const getCreatorInfo = (video = {}) => {
  const creator = getObject(video.creator || video.creator_user || video.creatorUser || video.user || video.user_info);
  const creatorName = pickText(
    video.creatorName,
    video.creator_name,
    creator.nickname,
    creator.nickName,
    creator.name,
    video.userName,
    video.user_name,
  );
  const creatorPhone = pickText(video.creatorPhone, video.creator_phone, creator.phone, creator.mobile);
  const creatorPhoneText = maskCreatorPhone(creatorPhone);

  return {
    creatorText:
      creatorName && creatorPhoneText ? `${creatorName}（${creatorPhoneText}）` : creatorName || creatorPhoneText,
  };
};

const getVideoStatusValue = (video = {}) =>
  pickText(
    video.rating,
    video.rating_status,
    video.resultStatus,
    video.result_status,
    video.generationStatus,
    video.generation_status,
    video.statusText,
    video.status_text,
    video.status,
    video.task_status,
    video.taskStatus,
    video.state,
    video.videoStatus,
    video.video_status,
  );

const mapVideoItem = (item = {}) => {
  const response = getObject(item.response);
  const video = {
    ...item,
    ...response,
  };
  const taskId = getTaskId(video);
  const createdAt = pickText(video.createTime, video.created_at, video.createdAt, video.created_time);
  const script = pickText(video.script, video.content, video.text, item.desc);
  const topic = pickText(video.topic, video.tags, video.tag);
  const status = getVideoStatusValue(video);
  const humanName = pickText(video.aiHumanName, video.ai_human_name, video.humanName, video.human_name, video.virtualmanName);
  const voiceName = pickText(video.voiceName, video.voice_name, video.speakerName, video.speaker_name);
  const videoTemplateName = pickText(video.videoTemplateName, video.video_template_name, video.styleName, video.style_name);
  const coverTemplateName = pickText(video.coverTemplateName, video.cover_template_name);
  const publishId = getVideoRecordId(video) || getText(taskId);
  const videoUrl = getTaskVideoUrl(video);
  const canPublish = isVideoGeneratedStatus(status);
  const canAssignTeam = canPublish && Boolean(videoUrl) && Boolean(publishId);
  const canSmartPackage = isVideoPackageableStatus(status) && Boolean(videoUrl);
  const canRemake = isVideoFailedStatus(status);
  const taskType = pickText(video.taskType, video.task_type, video.scene)
    .replace(/[-\s]/g, '_')
    .toLowerCase();
  const isSmartPackaging = taskType === 'realman_broadcast' || taskType === 'realman';

  return {
    id: publishId || getText(taskId) || 'video-detail',
    publishId,
    title: pickText(video.title, video.name) || '数字人口播视频',
    statusText: getVideoStatusText(status),
    statusTheme: getVideoStatusTheme(status),
    statusRaw: getText(status),
    failureReason: canRemake ? getFailureReason(video) || '暂无失败原因' : '',
    canPublish,
    canAssignTeam,
    canSmartPackage,
    canRemake,
    isSmartPackaging,
    typeName: isSmartPackaging ? '智能包装' : '口播视频',
    taskId,
    topic,
    script,
    coverUrl: getVideoCoverUrl(video),
    videoUrl,
    humanName,
    voiceName,
    videoTemplateName,
    coverTemplateName,
    createdAt,
    ...getCreatorInfo(video),
    raw: video,
  };
};

const buildVideoRemakeDraft = (item = {}) => ({
  draftRecordId: item.publishId || item.id,
  id: item.publishId || item.id,
  productionType: 'oral',
  source: 'videoDetailRemake',
  detail: item.raw || item,
  title: item.title,
  topic: item.topic,
  script: item.script,
  content: item.script,
  createdAt: Date.now(),
});

const getSaveVideoErrorMessage = (err = {}, fallback = '保存视频失败') => {
  const message = getErrorMessage(err, fallback);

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

Page({
  data: {
    detailItem: {},
    id: '',
    taskId: '',
    title: '',
    isLoading: false,
    isSavingVideo: false,
    isPublishingVideo: false,
    isAssigningTeam: false,
    hasTeamAssignmentAccess: false,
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
    assignPanelVisible: false,
    isLoadingAssignmentTeams: false,
    assignmentTeams: [],
    assignmentKeyword: '',
    selectedAssignmentTeamPhone: '',
    selectedAssignmentMainUserId: '',
    selectedAssignmentTeamName: '',
    pendingAssignmentVideoId: '',
    pendingAssignmentTitle: '',
    errorText: '',
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;

    this.setData({
      id: getText(options.id),
      taskId: getText(options.taskId || options.task_id),
      title: getText(options.title),
      hasTeamAssignmentAccess: hasTeamAssignmentAccess(wx.getStorageSync('user_info') || {}),
    });
    this.loadVideoDetail();
  },

  async loadVideoDetail() {
    const id = this.data.id || this.data.taskId;

    if (!id) {
      this.setData({
        errorText: '缺少视频 ID',
      });
      return;
    }

    this.setData({
      isLoading: true,
      errorText: '',
    });

    try {
      const response = await request(VIDEO_DETAIL_URL, 'GET', {
        id,
      });
      const detail = getDetailPayload(response);
      const detailItem = mapVideoItem({
        ...detail,
        id: detail.id || this.data.id,
        taskId: detail.taskId || detail.task_id || this.data.taskId,
        title: detail.title || this.data.title,
      });

      this.setData({
        detailItem,
        isLoading: false,
      });
    } catch (err) {
      this.setData({
        detailItem: {},
        isLoading: false,
        errorText: getErrorMessage(err, '视频详情获取失败'),
      });
    }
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
            reject(new Error('请开启相册权限后重试'));
            return;
          }

          wx.authorize({
            scope: WRITE_PHOTOS_ALBUM_SCOPE,
            success: resolve,
            fail: () => reject(new Error('请开启相册权限后重试')),
          });
        },
        fail: (err = {}) => reject(new Error(getSaveVideoErrorMessage(err, '相册权限读取失败'))),
      });
    });
  },

  downloadVideoToTempFile(videoUrl) {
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

          resolve(tempFilePath);
        },
        fail: (err = {}) => reject(new Error(getSaveVideoErrorMessage(err, '视频下载失败'))),
      });
    });
  },

  saveVideoFileToAlbum(filePath) {
    if (!wx.saveVideoToPhotosAlbum) return Promise.reject(new Error('当前客户端版本不支持保存视频'));

    return new Promise((resolve, reject) => {
      wx.saveVideoToPhotosAlbum({
        filePath,
        success: resolve,
        fail: (err = {}) => reject(new Error(getSaveVideoErrorMessage(err, '保存失败，请确认视频格式和相册权限'))),
      });
    });
  },

  async saveDetailVideo() {
    if (this.data.isSavingVideo) return;

    const videoUrl = getText(this.data.detailItem.videoUrl);

    if (!videoUrl) {
      this.showToast('视频尚未生成');
      return;
    }

    this.setData({
      isSavingVideo: true,
    });
    wx.showLoading({
      title: '保存中',
    });

    try {
      await this.ensureAlbumPermission();
      const filePath = await this.downloadVideoToTempFile(videoUrl);

      await this.saveVideoFileToAlbum(filePath);
      this.showToast('已保存到相册');
    } catch (err) {
      this.showToast(getSaveVideoErrorMessage(err, '保存视频失败'));
    } finally {
      wx.hideLoading();
      this.setData({
        isSavingVideo: false,
      });
    }
  },

  remakeDetailVideo() {
    const item = this.data.detailItem || {};

    if (!item.canRemake) {
      this.showToast('当前状态不支持重新制作');
      return;
    }

    wx.setStorageSync(PRODUCTION_PREFILL_STORAGE_KEY, buildVideoRemakeDraft(item));
    wx.navigateTo({
      url: '/pages/mixVideoProduction/index?mode=create&source=videoManager&prefill=1&remake=1',
    });
  },

  openSmartPackaging() {
    const item = this.data.detailItem || {};

    if (!item.canSmartPackage || !item.videoUrl) {
      this.showToast('视频生成后可进行智能包装');
      return;
    }

    wx.setStorageSync(SMART_PACKAGING_SOURCE_STORAGE_KEY, {
      id: item.publishId || item.id,
      taskId: item.taskId,
      title: item.title,
      topic: item.topic,
      script: item.script,
      videoUrl: item.videoUrl,
      coverUrl: item.coverUrl,
      createdAt: Date.now(),
    });
    wx.navigateTo({
      url: '/pages/aihumanList/smartPackaging',
    });
  },

  async openPublishPanel() {
    if (this.data.isSavingVideo || this.data.isPublishingVideo) return;
    const item = this.data.detailItem || {};
    const videoId = getText(item.publishId || item.id || item.taskId);

    if (!item.videoUrl) {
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
      });
      this.showToast('视频已分配');
      wx.redirectTo({
        url: '/pages/aihumanList/index?type=video',
      });
    } catch (err) {
      this.showToast(getErrorMessage(err, '视频分配失败'));
    } finally {
      wx.hideLoading();
      this.setData({
        isAssigningTeam: false,
      });
    }
  },

  goToVideoList() {
    wx.navigateTo({
      url: '/pages/aihumanList/index?type=video',
    });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },

  noop() {},

  onShareAppMessage() {
    const item = this.data.detailItem || {};
    const id = getText(item.publishId || item.id || this.data.id);

    return {
      title: item.title || this.data.title || '视频详情',
      path: `/pages/aihumanList/detail${id ? `?id=${encodeURIComponent(id)}` : ''}`,
      imageUrl: item.coverUrl || '',
    };
  },

  onShareTimeline() {
    const item = this.data.detailItem || {};
    const id = getText(item.publishId || item.id || this.data.id);

    return {
      title: item.title || this.data.title || '视频详情',
      query: id ? `id=${encodeURIComponent(id)}` : '',
      imageUrl: item.coverUrl || '',
    };
  },
});
