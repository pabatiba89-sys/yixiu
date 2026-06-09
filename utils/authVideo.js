import { buildApiUrl } from '~/config';

const LIST_KEYS = [
  'authVideos',
  'auth_videos',
  'authVideoUrls',
  'auth_video_urls',
  'authVideoList',
  'auth_video_list',
  'authorizationVideos',
  'authorization_videos',
  'videos',
  'list',
  'items',
  'records',
  'rows',
];
const SELECTION_MODE_UPLOAD = 'upload';
const SELECTION_MODE_AUTO_SELECT = 'auto_select';
const SELECTION_MODE_CHOOSE = 'choose';

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const formatApiUrl = (url) => {
  const value = getText(url);

  if (value.indexOf('/') === 0) return buildApiUrl(value);
  return value;
};

const getVideoUrl = (item = {}) => {
  if (typeof item === 'string') return formatApiUrl(item);
  if (!item || typeof item !== 'object') return '';

  return formatApiUrl(
    item.authVideoUrl ||
      item.auth_video_url ||
      item.authorizationVideoUrl ||
      item.authorization_video_url ||
      item.videoUrl ||
      item.video_url ||
      item.fileUrl ||
      item.file_url ||
      item.url ||
      item.path,
  );
};

const getValueByKeys = (item = {}, keys = []) => {
  let index = 0;

  while (index < keys.length) {
    const value = item && item[keys[index]];

    if (value !== undefined && value !== null && value !== '') return value;
    index += 1;
  }

  return '';
};

const getAuthVideoIdValue = (item = {}) =>
  getValueByKeys(item, [
    'authorizationVideoId',
    'authorization_video_id',
    'authVideoId',
    'auth_video_id',
    'videoId',
    'video_id',
    'id',
  ]);

const findVideoItems = (payload, depth = 0) => {
  if (depth > 6 || payload === null || payload === undefined) return [];
  if (Array.isArray(payload)) return payload;
  if (typeof payload === 'string') return [payload];
  if (typeof payload !== 'object') return [];

  let index = 0;

  while (index < LIST_KEYS.length) {
    const value = payload[LIST_KEYS[index]];

    if (Array.isArray(value)) return value;
    if (value !== undefined) {
      const nestedItems = findVideoItems(value, depth + 1);

      if (nestedItems.length) return nestedItems;
    }
    index += 1;
  }

  if (payload.data !== undefined) {
    const nestedItems = findVideoItems(payload.data, depth + 1);

    if (nestedItems.length) return nestedItems;
  }

  const nestedKeys = [
    'result',
    'team',
    'organization',
    'workspace',
    'authVideo',
    'auth_video',
    'authorizationVideo',
    'authorization_video',
    'video',
    'user',
    'profile',
  ];
  index = 0;
  while (index < nestedKeys.length) {
    const nestedItems = findVideoItems(payload[nestedKeys[index]], depth + 1);

    if (nestedItems.length) return nestedItems;
    index += 1;
  }

  return getVideoUrl(payload) ? [payload] : [];
};

const findLibraryMeta = (payload, depth = 0) => {
  if (depth > 6 || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  if (
    payload.selection_mode !== undefined ||
    payload.selectionMode !== undefined ||
    payload.selected_id !== undefined ||
    payload.selectedId !== undefined ||
    payload.allow_upload !== undefined ||
    payload.allowUpload !== undefined
  ) {
    return payload;
  }

  const keys = ['data', 'result', 'team', 'organization', 'workspace'];
  let index = 0;

  while (index < keys.length) {
    const meta = findLibraryMeta(payload[keys[index]], depth + 1);

    if (meta) return meta;
    index += 1;
  }

  return null;
};

const normalizeSelectionMode = (value, count) => {
  const mode = getText(value).toLowerCase();

  if ([SELECTION_MODE_UPLOAD, SELECTION_MODE_AUTO_SELECT, SELECTION_MODE_CHOOSE].indexOf(mode) > -1) {
    return mode;
  }
  if (!count) return SELECTION_MODE_UPLOAD;
  if (count === 1) return SELECTION_MODE_AUTO_SELECT;

  return SELECTION_MODE_CHOOSE;
};

const parseBoolean = (value, fallback = true) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;

  return ['true', '1', 'yes', 'on'].indexOf(getText(value).toLowerCase()) > -1;
};

const getDurationText = (item = {}) => {
  const text = getText(item.durationText || item.duration_text);

  if (text) return text;

  const totalSeconds = Math.ceil(Number(item.duration || item.videoDuration || item.video_duration) || 0);

  if (!totalSeconds) return '';

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = `${totalSeconds % 60}`.padStart(2, '0');

  return `${minutes}:${seconds}`;
};

const normalizeAuthVideo = (item, index) => {
  const source = typeof item === 'string' ? { url: item } : item || {};
  const url = getVideoUrl(source);

  if (!url) return null;

  const authorizationVideoId = getAuthVideoIdValue(source);
  const id = getText(authorizationVideoId);
  const owner = getText(
    source.ownerName ||
      source.owner_name ||
      source.uploaderName ||
      source.uploader_name ||
      source.memberName ||
      source.member_name ||
      source.createdByName ||
      source.created_by_name,
  );
  const name =
    getText(
      source.name ||
        source.title ||
        source.label ||
        source.fileName ||
        source.file_name ||
        source.videoName ||
        source.video_name,
    ) || `${owner || '团队'}授权视频 ${index + 1}`;
  const durationText = getDurationText(source);
  const createdAt = getText(source.createdAt || source.created_at || source.updatedAt || source.updated_at);
  const metaText = `${owner || '团队共享'}${durationText ? ` · ${durationText}` : ''}`;

  return {
    id,
    authorizationVideoId,
    key: id || url,
    path: url,
    url,
    poster: formatApiUrl(source.poster || source.coverUrl || source.cover_url || source.thumbnail || source.thumb),
    name,
    owner,
    metaText,
    duration: Number(source.duration || source.videoDuration || source.video_duration) || 0,
    durationText: durationText || '团队已保存',
    size: Number(source.size || source.fileSize || source.file_size) || 0,
    sizeText: getText(source.sizeText || source.size_text) || '授权视频',
    createdAt,
    source: 'saved',
    saved: true,
    selected: false,
    raw: source,
  };
};

export const getAuthVideoList = (response = {}) => findVideoItems(response).map(normalizeAuthVideo).filter(Boolean);

export const selectAuthVideo = (videos = [], selectedKey = '') =>
  videos.map((item) => ({
    ...item,
    selected: item.key === selectedKey,
  }));

export const getAuthVideoLibrary = (response = {}) => {
  const videos = getAuthVideoList(response);
  const meta = findLibraryMeta(response) || {};
  const selectionMode = normalizeSelectionMode(
    getValueByKeys(meta, ['selection_mode', 'selectionMode']),
    videos.length,
  );
  const selectedId = getText(getValueByKeys(meta, ['selected_id', 'selectedId']));
  let selectedVideo = selectedId
    ? videos.find((item) => item.id === selectedId || item.key === selectedId) || null
    : null;

  if (!selectedVideo && selectionMode === SELECTION_MODE_AUTO_SELECT && videos.length === 1) {
    [selectedVideo] = videos;
  }

  return {
    videos: selectAuthVideo(videos, selectedVideo ? selectedVideo.key : ''),
    selectionMode,
    selectedId,
    selectedVideo,
    allowUpload: parseBoolean(getValueByKeys(meta, ['allow_upload', 'allowUpload']), true),
  };
};

export const getAuthVideoId = (response = {}) => {
  let payload = response && response.data !== undefined ? response.data : response;
  let depth = 0;

  while (payload && typeof payload === 'object' && !Array.isArray(payload) && depth < 6) {
    const id = getAuthVideoIdValue(payload);

    if (id !== '') return id;

    payload =
      payload.data ||
      payload.result ||
      payload.authVideo ||
      payload.auth_video ||
      payload.authorizationVideo ||
      payload.authorization_video ||
      payload.video;
    depth += 1;
  }

  return '';
};
