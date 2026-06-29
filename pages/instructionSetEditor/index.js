import { createInstructionSet, editInstructionSet } from '~/api/instructionSets';
import { clearInstructionSetEditorSeed, getInstructionSetEditorSeed } from '~/utils/instructionSetEditorState';
import { INSTRUCTION_SET_TYPES, normalizeInstructionSetType } from '~/utils/instructionSetTypes';

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const normalizeTagsText = (tags) => {
  if (!Array.isArray(tags)) return getText(tags);

  return tags
    .map((item) => getText(item))
    .filter(Boolean)
    .join('、');
};

const getPayload = (response = {}) => {
  let payload = response.data || response;
  let depth = 0;

  while (payload && payload.data && typeof payload.data === 'object' && depth < 5) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

const getErrorMessage = (err, fallback) => {
  const payload = getPayload(err || {});
  const { detail } = payload;

  if (Array.isArray(detail) && detail.length) {
    const [firstDetail] = detail;

    return getText(firstDetail.msg || firstDetail.message) || fallback;
  }

  return (
    getText(payload.message || payload.msg || payload.error || detail || (err && err.message) || (err && err.errMsg)) ||
    fallback
  );
};

const getInstructionSetId = (response, fallback = '') => {
  const payload = getPayload(response);

  return getText(
    payload.instructionSetId ||
      payload.instruction_set_id ||
      payload.id ||
      payload.promptId ||
      payload.prompt_id ||
      fallback,
  );
};

Page({
  data: {
    mode: 'create',
    title: '创建指令集',
    instructionSetId: '',
    name: '',
    description: '',
    instructions: '',
    tagsText: '',
    type: INSTRUCTION_SET_TYPES[0].value,
    typeOptions: INSTRUCTION_SET_TYPES,
    isSaving: false,
  },

  onLoad(options = {}) {
    const instructionSetId = getText(options.id);
    const isEdit = getText(options.mode) === 'edit' && instructionSetId;

    if (!isEdit) return;

    const instructionSet = getInstructionSetEditorSeed(instructionSetId);

    if (!instructionSet || !instructionSet.isUserCreated) {
      wx.showToast({
        title: '只能编辑自己创建的指令集',
        icon: 'none',
      });
      setTimeout(() => wx.navigateBack(), 500);
      return;
    }

    this.setData({
      mode: 'edit',
      title: '编辑指令集',
      instructionSetId,
      name: getText(instructionSet.name || instructionSet.title),
      description: getText(instructionSet.description || instructionSet.desc),
      instructions: getText(
        instructionSet.instructions ||
          instructionSet.instruction ||
          instructionSet.prompt ||
          instructionSet.systemPrompt ||
          instructionSet.system_prompt,
      ),
      tagsText: normalizeTagsText(instructionSet.tags),
      type: normalizeInstructionSetType(
        instructionSet.type ||
          instructionSet.instructionSetType ||
          instructionSet.instruction_set_type ||
          instructionSet.creativeType ||
          instructionSet.creative_type,
      ),
    });
  },

  onUnload() {
    clearInstructionSetEditorSeed();
  },

  onNameInput(event) {
    this.setData({ name: event.detail.value });
  },

  onDescriptionInput(event) {
    this.setData({ description: event.detail.value });
  },

  onInstructionsInput(event) {
    this.setData({ instructions: event.detail.value });
  },

  onTagsInput(event) {
    this.setData({ tagsText: event.detail.value });
  },

  onTypeSelect(event) {
    this.setData({ type: normalizeInstructionSetType(event.currentTarget.dataset.type) });
  },

  async saveInstructionSet() {
    const name = getText(this.data.name);
    const description = getText(this.data.description);
    const instructions = getText(this.data.instructions);
    const tags = Array.from(
      new Set(
        getText(this.data.tagsText)
          .split(/[,，、\s]+/)
          .map((item) => getText(item))
          .filter(Boolean),
      ),
    ).slice(0, 3);
    const type = normalizeInstructionSetType(this.data.type);

    if (!name) {
      wx.showToast({ title: '请输入指令集名称', icon: 'none' });
      return;
    }
    if (!instructions) {
      wx.showToast({ title: '请输入核心指令', icon: 'none' });
      return;
    }
    if (this.data.isSaving) return;

    this.setData({ isSaving: true });

    try {
      const payload = {
        name,
        description,
        instructions,
        tags,
        type,
      };
      const response =
        this.data.mode === 'edit'
          ? await editInstructionSet({
              ...payload,
              instruction_set_id: this.data.instructionSetId,
            })
          : await createInstructionSet(payload);
      const instructionSetId = getInstructionSetId(response, this.data.instructionSetId);
      const eventChannel = this.getOpenerEventChannel();

      if (eventChannel && eventChannel.emit) {
        eventChannel.emit('instructionSetSaved', {
          instructionSetId,
          mode: this.data.mode,
        });
      }
      this.setData({ isSaving: false });
      wx.showToast({
        title: this.data.mode === 'edit' ? '修改已保存' : '指令集已创建',
        icon: 'success',
      });
      setTimeout(() => wx.navigateBack(), 450);
    } catch (err) {
      this.setData({ isSaving: false });
      wx.showToast({
        title: getErrorMessage(err, this.data.mode === 'edit' ? '修改失败，请重试' : '创建失败，请重试'),
        icon: 'none',
      });
    }
  },
});
