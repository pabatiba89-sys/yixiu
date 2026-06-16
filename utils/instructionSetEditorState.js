const EDITOR_SEED_STORAGE_KEY = 'instruction_set_editor_seed_v1';

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

export const setInstructionSetEditorSeed = (seed = {}) => {
  wx.setStorageSync(EDITOR_SEED_STORAGE_KEY, seed);
};

export const getInstructionSetEditorSeed = (id) => {
  const seed = wx.getStorageSync(EDITOR_SEED_STORAGE_KEY) || {};

  if (getText(seed.id) !== getText(id)) return null;

  return seed;
};

export const clearInstructionSetEditorSeed = () => {
  wx.removeStorageSync(EDITOR_SEED_STORAGE_KEY);
};
