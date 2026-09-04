const PREFILL_STORAGE_KEY = 'ai_video_prompt_prefill';
const FLOW_MAX_AGE = 30 * 60 * 1000;

const isFresh = (value = {}) => {
  const createdAt = Number(value.createdAt) || 0;

  return Boolean(value && value.target === 'aiVideo' && createdAt && Date.now() - createdAt < FLOW_MAX_AGE);
};

export const setAiVideoPromptPrefill = (data = {}) => {
  wx.setStorageSync(PREFILL_STORAGE_KEY, {
    ...data,
    createdAt: Date.now(),
  });
};

export const consumeAiVideoPromptPrefill = () => {
  const prefill = wx.getStorageSync(PREFILL_STORAGE_KEY) || {};

  wx.removeStorageSync(PREFILL_STORAGE_KEY);
  if (!prefill.prompt || !isFresh({ target: 'aiVideo', createdAt: prefill.createdAt })) return null;
  return prefill;
};
