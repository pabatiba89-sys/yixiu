import { buildApiUrl } from '~/config';

export const AI_VIDEO_DETAIL_STORAGE_KEY = 'ai_video_detail_record';

export const AI_VIDEO_MODEL_FALLBACKS = [
  {
    key: 'seedance-2-fast',
    name: 'Seedance 2.0 Fast',
    modes: ['text-to-video', 'first-last-frame', 'reference-to-video'],
    duration: { min: 4, max: 15 },
    resolutions: ['480p', '720p'],
  },
  {
    key: 'seedance-2',
    name: 'Seedance 2.0',
    modes: ['text-to-video', 'first-last-frame', 'reference-to-video'],
    duration: { min: 4, max: 15 },
    resolutions: ['480p', '720p', '1080p', '4k'],
  },
  {
    key: 'seedance-2-mini',
    name: 'Seedance 2.0 Mini',
    modes: ['text-to-video', 'first-last-frame', 'reference-to-video'],
    duration: { min: 4, max: 15 },
    resolutions: ['480p', '720p'],
  },
  {
    key: 'seedance-2-5',
    name: 'Seedance 2.5',
    modes: ['text-to-video', 'first-last-frame', 'reference-to-video'],
    duration: { min: 4, max: 30 },
    resolutions: ['480p', '720p', '1080p'],
  },
  {
    key: 'kling-2.6',
    name: 'Kling 2.6',
    modes: ['text-to-video', 'image-to-video'],
    durations: [5, 10],
    resolutions: [],
  },
  {
    key: 'gemini-omni-1.1-flash',
    name: 'Gemini Omni 1.1 Flash',
    modes: ['text-to-video', 'first-last-frame', 'reference-to-video'],
    durations: [4, 6, 8, 10],
    resolutions: ['360p', '720p', '1080p', '4k'],
  },
  {
    key: 'minimax-h3',
    name: 'MiniMax H3',
    modes: ['text-to-video', 'image-to-video', 'reference-to-video'],
    duration: { min: 4, max: 15 },
    resolutions: ['768p', '2k'],
  },
];

const STATUS_SUCCEEDED = ['success', 'succeed', 'succeeded', 'completed', 'complete', 'done', '已完成', '完成'];
const STATUS_FAILED = ['failed', 'fail', 'error', '失败', '生成失败'];

export const getText = (value) => (value === undefined || value === null ? '' : `${value}`.trim());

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

  return [];
};

export const getErrorMessage = (err = {}, fallback = '操作失败') => {
  const payload = err.data || err.response || err;
  const data = payload && payload.data ? payload.data : payload;

  return getText(
    data.message ||
      data.msg ||
      data.error ||
      data.detail ||
      payload.message ||
      payload.msg ||
      payload.error ||
      payload.detail ||
      err.message,
  ) || fallback;
};

export const formatApiUrl = (url = '') => {
  const value = getText(url);

  if (value.indexOf('/') === 0) return buildApiUrl(value);
  return value;
};

const appendUrlQuery = (url = '', query = '') => {
  const value = getText(url);

  if (!value || !query || value.indexOf(query) > -1) return value;

  const hashIndex = value.indexOf('#');
  const baseUrl = hashIndex > -1 ? value.slice(0, hashIndex) : value;
  const hash = hashIndex > -1 ? value.slice(hashIndex) : '';
  const joiner = baseUrl.indexOf('?') > -1 ? '&' : '?';

  return `${baseUrl}${joiner}${query}${hash}`;
};

const getVideoFirstFrameUrl = (videoUrl = '') =>
  appendUrlQuery(formatApiUrl(videoUrl), 'vframe/jpg/offset/0');

export const formatCreatedAt = (value) => {
  if (!value) return '';
  const numericValue = Number(value);
  const timestamp = Number.isFinite(numericValue) && numericValue > 0 && numericValue < 1000000000000
    ? numericValue * 1000
    : numericValue;
  const date = new Date(Number.isFinite(timestamp) && timestamp > 0 ? timestamp : value);

  if (Number.isNaN(date.getTime())) return getText(value);

  const pad = (item) => `${item}`.padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
};

export const normalizeStatus = (value = '', videoUrl = '') => {
  const status = getText(value).toLowerCase();

  if (videoUrl || STATUS_SUCCEEDED.indexOf(status) > -1) {
    return { status: 'succeeded', statusText: '已完成' };
  }
  if (STATUS_FAILED.indexOf(status) > -1) {
    return { status: 'failed', statusText: '生成失败' };
  }

  return { status: 'processing', statusText: '生成中' };
};

export const getModelName = (key, models = AI_VIDEO_MODEL_FALLBACKS) => {
  const model = models.find((item) => item.key === key);

  return model ? model.name : getText(key) || 'AI 视频';
};

export const mapVideoRecord = (record = {}, index = 0, models = AI_VIDEO_MODEL_FALLBACKS) => {
  const resultUrls = record.result_urls || record.resultUrls || [];
  const videoUrl = formatApiUrl(
    record.video_url ||
      record.videoUrl ||
      record.archived_video_url ||
      record.archivedVideoUrl ||
      (Array.isArray(resultUrls) ? resultUrls[0] : ''),
  );
  const taskId = getText(record.task_id || record.taskId);
  const id = getText(record.id || record.video_id || record.videoId);
  const model = getText(record.model || record.model_key || record.modelKey);
  const statusInfo = normalizeStatus(record.status || record.state || record.task_status, videoUrl);
  const duration = Number(record.duration);
  const credits = Number(record.charged_credits || record.chargedCredits || 0);

  return {
    ...record,
    id: id || `ai-video-${taskId || index}`,
    videoId: id,
    taskId,
    model,
    modelName: getModelName(model, models),
    prompt: getText(record.prompt || (record.input && record.input.prompt)),
    videoUrl,
    posterUrl: getVideoFirstFrameUrl(videoUrl),
    errorText: getText(record.error_msg || record.errorMsg || record.archive_error || record.archiveError),
    createdAtText: formatCreatedAt(record.created_at || record.createdAt),
    updatedAtText: formatCreatedAt(record.updated_at || record.updatedAt),
    durationText: Number.isFinite(duration) && duration > 0 ? `${duration} 秒` : '',
    creditsText: Number.isFinite(credits) && credits > 0 ? `${credits} 积分` : '',
    resolutionText: getText(record.resolution).toUpperCase(),
    aspectRatioText: getText(record.aspect_ratio || record.aspectRatio),
    ...statusInfo,
  };
};
