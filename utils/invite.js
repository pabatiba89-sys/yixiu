const PENDING_INVITE_CODE_KEY = 'pending_invite_code';
const OWN_INVITE_CODE_KEY = 'own_invite_code';
const INVITER_BOUND_KEY = 'inviter_relation_bound';
const INVITE_CODE_KEYS = ['inviteCode', 'invite_code'];

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const isPlainObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

const decodeText = (value = '') => {
  const text = getText(value);

  try {
    return decodeURIComponent(text);
  } catch (error) {
    return text;
  }
};

const encodeQuery = (options = {}) =>
  Object.keys(options || {})
    .filter((key) => options[key] !== undefined && options[key] !== null && options[key] !== '')
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(options[key])}`)
    .join('&');

const getQueryValue = (query = '', keys = INVITE_CODE_KEYS) => {
  const pairs = getText(query).replace(/^\?/, '').split('&');

  for (let index = 0; index < pairs.length; index += 1) {
    const pair = pairs[index].split('=');
    const key = decodeText(pair.shift());

    if (keys.indexOf(key) > -1) return decodeText(pair.join('='));
  }

  return '';
};

const getInviteCodeFromUser = (value = {}) => {
  if (!isPlainObject(value)) return '';

  const directCode = value.invite_code || value.inviteCode;

  if (directCode) return directCode;

  const user = value.user || value.user_info || value.userInfo || value.profile;

  return isPlainObject(user) ? user.invite_code || user.inviteCode || '' : '';
};

export const normalizeInviteCode = (value = '') => getText(value).toUpperCase().slice(0, 6);

export const hasInviterRelation = (value = {}) => {
  if (!isPlainObject(value)) return false;

  const user = value.user || value.user_info || value.userInfo || value.profile || value;
  const { inviter } = user;

  return Boolean(
    user.inviter_user_id ||
      user.inviterUserId ||
      user.invited_at ||
      user.invitedAt ||
      (isPlainObject(inviter) && Object.keys(inviter).length),
  );
};

export const getPendingInviteCode = () => normalizeInviteCode(wx.getStorageSync(PENDING_INVITE_CODE_KEY));

export const setPendingInviteCode = (value = '') => {
  const inviteCode = normalizeInviteCode(value);

  if (!inviteCode) {
    wx.removeStorageSync(PENDING_INVITE_CODE_KEY);
    return '';
  }

  wx.setStorageSync(PENDING_INVITE_CODE_KEY, inviteCode);
  return inviteCode;
};

export const clearPendingInviteCode = () => {
  wx.removeStorageSync(PENDING_INVITE_CODE_KEY);
};

export const getOwnInviteCode = () => {
  if (!wx.getStorageSync('access_token')) return '';

  const cachedCode = normalizeInviteCode(wx.getStorageSync(OWN_INVITE_CODE_KEY));

  if (cachedCode) return cachedCode;

  const userInfo = wx.getStorageSync('user_info') || {};
  const inviteCode = normalizeInviteCode(getInviteCodeFromUser(userInfo));

  if (inviteCode) wx.setStorageSync(OWN_INVITE_CODE_KEY, inviteCode);
  return inviteCode;
};

export const cacheOwnInviteCode = (value = '') => {
  const inviteCode = normalizeInviteCode(value);

  if (inviteCode) {
    wx.setStorageSync(OWN_INVITE_CODE_KEY, inviteCode);
  } else {
    wx.removeStorageSync(OWN_INVITE_CODE_KEY);
  }

  return inviteCode;
};

export const cacheUserInviteInfo = (value = {}) => {
  const inviteCode = cacheOwnInviteCode(getInviteCodeFromUser(value));
  const hasInviter = hasInviterRelation(value);

  if (hasInviter) {
    wx.setStorageSync(INVITER_BOUND_KEY, true);
    clearPendingInviteCode();
  } else {
    wx.removeStorageSync(INVITER_BOUND_KEY);
  }
  return inviteCode;
};

export const getInviteCodeFromOptions = (options = {}) => {
  const query = isPlainObject(options.query) ? options.query : options;
  const directCode = query.inviteCode || query.invite_code;

  if (directCode) return normalizeInviteCode(directCode);

  const scene = decodeText(query.scene || '');

  return normalizeInviteCode(getQueryValue(scene) || (/^[a-z0-9]{1,6}$/i.test(scene) ? scene : ''));
};

export const captureInviteCode = (options = {}) => {
  const inviteCode = getInviteCodeFromOptions(options);

  if (!inviteCode) return getPendingInviteCode();
  if (
    wx.getStorageSync('access_token') &&
    (wx.getStorageSync(INVITER_BOUND_KEY) || hasInviterRelation(wx.getStorageSync('user_info') || {}))
  ) {
    clearPendingInviteCode();
    return '';
  }
  if (inviteCode === getOwnInviteCode()) {
    clearPendingInviteCode();
    return '';
  }

  return setPendingInviteCode(inviteCode);
};

const appendInviteCodeToQuery = (query = '', inviteCode = getOwnInviteCode()) => {
  const code = normalizeInviteCode(inviteCode);
  const pairs = getText(query)
    .replace(/^\?/, '')
    .split('&')
    .filter((pair) => {
      if (!pair) return false;

      const key = decodeText(pair.split('=')[0]);

      return INVITE_CODE_KEYS.indexOf(key) === -1;
    });

  if (code) pairs.push(`inviteCode=${encodeURIComponent(code)}`);
  return pairs.join('&');
};

export const appendOwnInviteCodeToPath = (path = '', inviteCode = getOwnInviteCode()) => {
  const value = getText(path);
  const hashIndex = value.indexOf('#');
  const hash = hashIndex > -1 ? value.slice(hashIndex) : '';
  const pathWithoutHash = hashIndex > -1 ? value.slice(0, hashIndex) : value;
  const queryIndex = pathWithoutHash.indexOf('?');
  const pathname = queryIndex > -1 ? pathWithoutHash.slice(0, queryIndex) : pathWithoutHash;
  const query = queryIndex > -1 ? pathWithoutHash.slice(queryIndex + 1) : '';
  const nextQuery = appendInviteCodeToQuery(query, inviteCode);

  return `${pathname}${nextQuery ? `?${nextQuery}` : ''}${hash}`;
};

const getCurrentPageSharePath = (page = {}) => {
  const route = getText(page.route);

  if (!route) return '/pages/home/index';

  const query = encodeQuery(page.options || {});

  return `/${route}${query ? `?${query}` : ''}`;
};

export const buildGlobalAppMessageShare = (page = {}, result = {}) => {
  const share = isPlainObject(result) ? result : {};
  const path = share.path || getCurrentPageSharePath(page);

  return {
    ...share,
    path: appendOwnInviteCodeToPath(path),
  };
};

export const buildGlobalTimelineShare = (page = {}, result = {}) => {
  const share = isPlainObject(result) ? result : {};
  const pageQuery = encodeQuery(page.options || {});

  return {
    ...share,
    query: appendInviteCodeToQuery(share.query === undefined ? pageQuery : share.query),
  };
};
