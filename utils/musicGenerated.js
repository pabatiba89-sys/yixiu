export const MUSIC_CONTACT_IMAGE = '/static/home/ai-assets/creative-assistant.png';
export const MUSIC_VIDEO_GENERATE_URL = '/api/music/video/generate';
export const MUSIC_VIDEO_DETAIL_URL = '/api/music/video/by-music';

const STATUS_TEXT = {
  processing: '生成中',
  pending: '排队中',
  queued: '排队中',
  succeeded: '已完成',
  success: '已完成',
  completed: '已完成',
  failed: '生成失败',
  fail: '生成失败',
  error: '生成失败',
};

const DETAIL_LABELS = {
  id: '记录 ID',
  task_id: '任务 ID',
  taskId: '任务 ID',
  title: '标题',
  name: '名称',
  prompt: '提示词',
  description: '描述',
  style: '风格',
  status: '状态',
  duration: '时长',
  audio_url: '音频地址',
  audioUrl: '音频地址',
  preview_audio_url: '试听地址',
  previewAudioUrl: '试听地址',
  download_audio_url: '下载音频地址',
  downloadAudioUrl: '下载音频地址',
  fail_reason: '失败原因',
  failReason: '失败原因',
  failure_reason: '失败原因',
  failureReason: '失败原因',
  error_message: '失败原因',
  errorMessage: '失败原因',
  image_url: '封面地址',
  imageUrl: '封面地址',
  created_at: '创建时间',
  createdAt: '创建时间',
  updated_at: '更新时间',
  updatedAt: '更新时间',
};

const TRACK_SOURCE_KEYS = ['items', 'songs', 'tracks', 'audios', 'audio_items', 'audioItems', 'result_items', 'resultItems'];

export const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const getObject = (value) => {
  if (!value) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value;

  try {
    const parsed = JSON.parse(value);

    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    return {};
  }
};

const omitEmpty = (data = {}) =>
  Object.keys(data).reduce((result, key) => {
    const value = data[key];

    if (value === '' || value === null || value === undefined) return result;

    result[key] = value;
    return result;
  }, {});

const pickFirstObject = (...values) => {
  for (let index = 0; index < values.length; index += 1) {
    const object = getObject(values[index]);

    if (Object.keys(object).length) return object;
  }

  return {};
};

const getBoolean = (value) => {
  if (value === true || value === false) return value;

  const text = getText(value).toLowerCase();

  if (['true', '1', 'yes', 'y'].indexOf(text) > -1) return true;
  if (['false', '0', 'no', 'n'].indexOf(text) > -1) return false;

  return Boolean(value);
};

const pickCustomModeValue = (raw = {}, related = {}) => {
  if (raw.customMode !== undefined) return raw.customMode;
  if (raw.custom_mode !== undefined) return raw.custom_mode;
  if (related.customMode !== undefined) return related.customMode;

  return related.custom_mode;
};

const getRetryInputType = (customMode, instrumental) => {
  if (!customMode) return 'prompt';
  if (instrumental) return 'instrumental';

  return 'lyrics';
};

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
  if (Array.isArray(payload.generated_music)) return payload.generated_music;
  if (Array.isArray(payload.generatedMusic)) return payload.generatedMusic;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;

  return [];
};

export const getErrorMessage = (err = {}, fallback = '操作失败') => {
  const payload = getPayload(err || {});
  const data = payload && payload.data && typeof payload.data === 'object' ? payload.data : payload;

  return getText(data.message || data.msg || data.error || data.detail || err.message || err.errMsg) || fallback;
};

export const normalizeStatus = (value = '') => {
  const status = getText(value).toLowerCase() || 'processing';

  if (['success', 'succeeded', 'completed', 'complete'].indexOf(status) > -1) return 'succeeded';
  if (['failed', 'fail', 'error'].indexOf(status) > -1) return 'failed';
  if (['pending', 'queued'].indexOf(status) > -1) return status;

  return 'processing';
};

export const formatDuration = (value) => {
  const duration = Number(value);

  if (!Number.isFinite(duration) || duration <= 0) return '';

  const minutes = Math.floor(duration / 60);
  const seconds = Math.round(duration % 60)
    .toString()
    .padStart(2, '0');

  return `${minutes}:${seconds}`;
};

export const formatCreatedAt = (value) => {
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

export const pickAudioUrl = (music = {}) => {
  const related = music.related || {};
  const resultUrls = music.result_urls || music.resultUrls || related.result_urls || related.resultUrls || [];

  return getText(
    music.download_audio_url ||
      music.downloadAudioUrl ||
      music.final_audio_url ||
      music.finalAudioUrl ||
      music.music_url ||
      music.musicUrl ||
      music.audio_url ||
      music.audioUrl ||
      music.url ||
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

export const pickPreviewAudioUrl = (music = {}) => {
  const related = music.related || {};
  const resultUrls = music.result_urls || music.resultUrls || related.result_urls || related.resultUrls || [];

  return getText(
    music.preview_audio_url ||
      music.previewAudioUrl ||
      music.preview_url ||
      music.previewUrl ||
      music.audition_url ||
      music.auditionUrl ||
      music.listen_url ||
      music.listenUrl ||
      music.play_url ||
      music.playUrl ||
      music.trial_url ||
      music.trialUrl ||
      music.demo_url ||
      music.demoUrl ||
      related.preview_audio_url ||
      related.previewAudioUrl ||
      related.preview_url ||
      related.previewUrl ||
      related.audition_url ||
      related.auditionUrl ||
      related.listen_url ||
      related.listenUrl ||
      related.play_url ||
      related.playUrl ||
      related.trial_url ||
      related.trialUrl ||
      related.demo_url ||
      related.demoUrl ||
      (Array.isArray(resultUrls) ? resultUrls[0] : ''),
  );
};

export const pickFailureReason = (music = {}) => {
  const related = music.related || {};

  return getText(
    music.fail_reason ||
      music.failReason ||
      music.failure_reason ||
      music.failureReason ||
      music.failed_reason ||
      music.failedReason ||
      music.error_message ||
      music.errorMessage ||
      music.error_msg ||
      music.errorMsg ||
      music.message ||
      music.msg ||
      music.reason ||
      music.status_message ||
      music.statusMessage ||
      related.fail_reason ||
      related.failReason ||
      related.failure_reason ||
      related.failureReason ||
      related.failed_reason ||
      related.failedReason ||
      related.error_message ||
      related.errorMessage ||
      related.error_msg ||
      related.errorMsg ||
      related.message ||
      related.msg ||
      related.reason ||
      related.status_message ||
      related.statusMessage,
  );
};

const getTrackSourceList = (music = {}) => {
  for (let index = 0; index < TRACK_SOURCE_KEYS.length; index += 1) {
    const key = TRACK_SOURCE_KEYS[index];
    const value = music[key];

    if (Array.isArray(value)) return value;
  }

  return [];
};

export const mapMusicTracks = (item = {}, parent = {}) => {
  const sourceList = getTrackSourceList(item);
  const related = item.related || {};
  const parentTitle = getText(parent.title || item.title || related.title || item.name || related.name) || 'AI 音乐';

  return sourceList
    .map((track, index) => {
      const source = track || {};
      const audioUrl = pickAudioUrl(source);
      const previewAudioUrl = pickPreviewAudioUrl(source) || audioUrl;
      const title = getText(source.title || source.name || source.version_name || source.versionName) || `${parentTitle} ${index + 1}`;
      const audioId = getText(source.musicid || source.musicId || source.music_id || source.audio_id || source.audioId || source.id);
      const id = audioId || `${parent.id || parent.taskId || parentTitle}-${index}`;
      const taskId = getText(parent.taskId || item.task_id || item.taskId);

      return {
        id,
        audioId,
        taskId,
        title,
        index,
        audioUrl: previewAudioUrl || audioUrl,
        previewAudioUrl: previewAudioUrl || audioUrl,
        downloadAudioUrl: audioUrl,
        videoAudioUrl: audioUrl || previewAudioUrl,
        canMakeVideo: Boolean(taskId && audioId),
        durationText: formatDuration(source.duration || source.duration_seconds || source.durationSeconds),
        createdAtText: formatCreatedAt(source.created_at || source.createdAt),
        contactTitle: `下载 AI 音乐：${title}`,
        contactPath: `/pages/musicGenerated/detail?musicTaskId=${encodeURIComponent(
          taskId,
        )}&id=${encodeURIComponent(parent.id || '')}`,
        contactImage: parent.imageUrl || MUSIC_CONTACT_IMAGE,
        contactSession: ['music_download', `task_id=${taskId}`, `id=${id}`].join('|'),
        raw: source,
      };
    })
    .filter((track) => track.audioUrl || track.downloadAudioUrl);
};

const pickRetryPayload = (music = {}) => {
  const raw = music.raw || music;
  const related = raw.related || {};
  const payload = pickFirstObject(
    raw.retry_payload,
    raw.retryPayload,
    raw.request_payload,
    raw.requestPayload,
    raw.generate_payload,
    raw.generatePayload,
    raw.payload,
    raw.params,
    raw.parameters,
    raw.input,
    raw.request,
    raw.options,
    related.retry_payload,
    related.retryPayload,
    related.request_payload,
    related.requestPayload,
    related.generate_payload,
    related.generatePayload,
  );

  if (Object.keys(payload).length) return payload;

  const prompt = getText(raw.prompt || related.prompt || raw.lyrics || related.lyrics || raw.description || related.description || music.prompt);
  const title = getText(raw.title || related.title || music.title);
  const style = getText(raw.style || related.style || music.style);
  const hasCustomMode = raw.customMode !== undefined || raw.custom_mode !== undefined || related.customMode !== undefined || related.custom_mode !== undefined;
  const customMode = hasCustomMode ? getBoolean(pickCustomModeValue(raw, related)) : Boolean(title || style);

  return omitEmpty({
    prompt,
    title: customMode ? title : '',
    style: customMode ? style : '',
    customMode,
    instrumental: raw.instrumental !== undefined ? raw.instrumental : related.instrumental,
    model: raw.model || related.model,
    voiceId: raw.voiceId || raw.voice_id || related.voiceId || related.voice_id,
    negativeTags: raw.negativeTags || raw.negative_tags || related.negativeTags || related.negative_tags,
    vocalGender: raw.vocalGender || raw.vocal_gender || related.vocalGender || related.vocal_gender,
    styleWeight: raw.styleWeight || raw.style_weight || related.styleWeight || related.style_weight,
    weirdnessConstraint:
      raw.weirdnessConstraint || raw.weirdness_constraint || related.weirdnessConstraint || related.weirdness_constraint,
    audioWeight: raw.audioWeight || raw.audio_weight || related.audioWeight || related.audio_weight,
  });
};

export const buildMusicRetryPrefillDraft = (music = {}) => {
  const payload = pickRetryPayload(music);

  if (!Object.keys(payload).length) {
    throw new Error('缺少重试参数');
  }

  const customMode =
    payload.customMode !== undefined || payload.custom_mode !== undefined
      ? getBoolean(payload.customMode !== undefined ? payload.customMode : payload.custom_mode)
      : Boolean(payload.title || payload.style || payload.customStyle || payload.custom_style);
  const instrumental = getBoolean(payload.instrumental);
  const inputType = getRetryInputType(customMode, instrumental);
  const prompt = getText(payload.prompt || payload.lyrics);

  return {
    inputType,
    title: getText(payload.title),
    prompt: inputType === 'prompt' ? prompt : '',
    lyrics: inputType === 'prompt' ? '' : prompt,
    customStyle: getText(payload.customStyle || payload.custom_style || payload.style),
    selectedVoiceId: getText(payload.voiceId || payload.voice_id),
    negativeTags: getText(payload.negativeTags || payload.negative_tags),
    vocalGender: getText(payload.vocalGender || payload.vocal_gender),
  };
};

export const buildMusicVideoGeneratePayload = (music = {}) => {
  const raw = music.raw || {};
  const taskId = getText(music.taskId || raw.task_id || raw.taskId);
  const audioId = getText(
    music.audioId || music.musicid || music.musicId || music.music_id || music.audio_id || raw.musicid || raw.musicId || raw.music_id,
  );
  const payload = omitEmpty({
    taskId,
    audioId,
    author: getText(music.author || raw.author),
    domainName: getText(music.domainName || music.domain_name || raw.domainName || raw.domain_name),
    callBackUrl: getText(
      music.callBackUrl || music.callbackUrl || music.call_back_url || raw.callBackUrl || raw.callbackUrl || raw.call_back_url,
    ),
  });

  if (!payload.taskId || !payload.audioId) {
    throw new Error('缺少音乐视频生成参数');
  }

  return payload;
};

export function getMusicContactPath(music = {}) {
  const taskId = getText(music.taskId || music.task_id);
  const id = getText(music.id);
  const query = [];

  if (taskId) query.push(`musicTaskId=${encodeURIComponent(taskId)}`);
  if (id) query.push(`id=${encodeURIComponent(id)}`);

  return `/pages/musicGenerated/detail${query.length ? `?${query.join('&')}` : ''}`;
}

export function getMusicContactSession(music = {}) {
  const parts = ['music_download'];
  const taskId = getText(music.taskId || music.task_id);
  const id = getText(music.id);

  if (taskId) parts.push(`task_id=${taskId}`);
  if (id) parts.push(`id=${id}`);

  return parts.join('|');
}

export const mapMusicItem = (item = {}, index = 0) => {
  const related = item.related || {};
  const status = normalizeStatus(item.status || related.status);
  const taskId = getText(item.task_id || item.taskId || related.task_id || related.taskId);
  const downloadAudioUrl = pickAudioUrl(item);
  const previewAudioUrl = pickPreviewAudioUrl(item);
  const audioUrl = previewAudioUrl || downloadAudioUrl;
  const imageUrl = getText(item.image_url || item.imageUrl || related.image_url || related.imageUrl);
  const title = getText(item.title || related.title || item.name || related.name) || `AI 音乐 ${index + 1}`;
  const id = getText(item.id || related.id || taskId || index);
  const failReason = status === 'failed' ? pickFailureReason(item) : '';
  const contactBase = {
    id,
    taskId,
  };
  const baseMusic = {
    id,
    taskId,
    title,
    imageUrl,
  };

  const tracks = mapMusicTracks(item, baseMusic);

  return {
    id,
    taskId,
    title,
    prompt: getText(item.prompt || related.prompt || item.description || related.description),
    style: getText(item.style || related.style),
    status,
    statusText: STATUS_TEXT[status] || '生成中',
    audioUrl,
    previewAudioUrl,
    downloadAudioUrl,
    videoAudioUrl: downloadAudioUrl || audioUrl,
    canMakeVideo: Boolean(taskId && id && !tracks.length),
    failReason,
    imageUrl,
    durationText: formatDuration(item.duration || related.duration),
    createdAtText: formatCreatedAt(item.created_at || item.createdAt || related.created_at || related.createdAt),
    contactTitle: `下载 AI 音乐：${title}`,
    contactPath: getMusicContactPath(contactBase),
    contactImage: imageUrl || MUSIC_CONTACT_IMAGE,
    contactSession: getMusicContactSession(contactBase),
    isRefreshing: false,
    isPlaying: false,
    tracks,
    raw: item,
  };
};

const stringifyValue = (value) => {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value, null, 2);
    } catch (err) {
      return getText(value);
    }
  }

  return getText(value);
};

const pushDetailRow = (rows, key, value, prefix = '') => {
  const text = stringifyValue(value);

  if (!text) return;

  const normalizedKey = prefix ? `${prefix}.${key}` : key;

  rows.push({
    key: normalizedKey,
    label: DETAIL_LABELS[key] || normalizedKey,
    value: text,
  });
};

export const buildMusicDetailRows = (music = {}) => {
  const raw = music.raw || music;
  const related = raw.related && typeof raw.related === 'object' ? raw.related : {};
  const rows = [];

  [
    ['title', music.title],
    ['status', music.statusText],
    ['taskId', music.taskId],
    ['id', music.id],
    ['style', music.style],
    ['duration', music.durationText],
    ['createdAt', music.createdAtText],
    ['previewAudioUrl', music.previewAudioUrl],
    ['downloadAudioUrl', music.downloadAudioUrl],
    ['audioUrl', music.audioUrl],
    ['imageUrl', music.imageUrl],
    ['failReason', music.failReason],
    ['prompt', music.prompt],
  ].forEach(([key, value]) => pushDetailRow(rows, key, value));

  Object.keys(raw).forEach((key) => {
    if (key === 'related') return;
    pushDetailRow(rows, key, raw[key]);
  });
  Object.keys(related).forEach((key) => pushDetailRow(rows, key, related[key], 'related'));

  return rows.filter((row, index) => rows.findIndex((item) => item.key === row.key && item.value === row.value) === index);
};
