const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const decodeText = (value) => {
  const text = getText(value);

  try {
    return decodeURIComponent(text);
  } catch (err) {
    return text;
  }
};

Page({
  data: {
    title: '协议',
    url: '',
  },

  onLoad(options = {}) {
    const title = decodeText(options.title) || '协议';
    const url = decodeText(options.url);

    this.setData({
      title,
      url,
    });

    wx.setNavigationBarTitle({
      title,
    });
  },
});
