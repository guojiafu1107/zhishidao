const API_BASE = '/api';

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  };

  try {
    const response = await fetch(url, config);
    if (!response.ok) {
      let msg = `HTTP ${response.status}`;
      try {
        const error = await response.json();
        msg = typeof error.detail === 'string' ? error.detail : JSON.stringify(error.detail || error);
      } catch {}
      throw new Error(msg);
    }
    return await response.json();
  } catch (err) {
    if (err instanceof TypeError && err.message === 'Failed to fetch') {
      console.warn('API 不可用，使用离线模式');
      return null;
    }
    throw err;
  }
}

export const api = {
  // 系统
  health: () => request('/health'),
  getDailyBriefing: () => request('/system/daily-briefing'),
  generateBriefing: () => request('/system/daily-briefing/generate', { method: 'POST' }),
  getNotifications: () => request('/system/notifications'),
  markNotificationRead: (id) => request(`/system/notifications/${id}/read`, { method: 'POST' }),
  getSettings: () => request('/system/settings'),
  updateSettings: (settings) => request('/system/settings', { method: 'POST', body: JSON.stringify({ settings }) }),
  getStats: () => request('/system/stats/overview'),

  // 英语学习
  getScenarios: () => request('/learning/scenarios'),
  createScenario: (data) => request('/learning/scenarios', { method: 'POST', body: JSON.stringify(data) }),
  startDialogue: (scenarioId) => request('/learning/dialogue/start', { method: 'POST', body: JSON.stringify({ scenario_id: scenarioId }) }),
  sendMessage: (convId, content) => request(`/learning/dialogue/${convId}/message`, { method: 'POST', body: JSON.stringify({ content }) }),
  getConversations: () => request('/learning/conversations'),
  getDialogueHistory: (convId) => request(`/learning/dialogue/${convId}/history`),
  reportError: (data) => request('/learning/errors/report', { method: 'POST', body: JSON.stringify(data) }),
  generateAnchor: (word, imageBase64) => request('/learning/anchors/generate', { method: 'POST', body: JSON.stringify({ word, image_base64: imageBase64 }) }),
  getListeningQuestion: () => request('/learning/listening/question', { method: 'POST' }),
  submitListeningAnswer: (questionId, answer) => request('/learning/listening/answer', { method: 'POST', body: JSON.stringify({ question_id: questionId, answer }) }),

  // 打卡
  getTasks: () => request('/checkin/tasks'),
  createTask: (data) => request('/checkin/tasks', { method: 'POST', body: JSON.stringify(data) }),
  deleteTask: (id) => request(`/checkin/tasks/${id}`, { method: 'DELETE' }),
  doCheckin: (taskId, note) => request(`/checkin/${taskId}/check`, { method: 'POST', body: JSON.stringify({ note }) }),
  getTodayStatus: () => request('/checkin/status'),
  submitFalloff: (data) => request('/checkin/falloff', { method: 'POST', body: JSON.stringify(data) }),
  createBetGroup: (data) => request('/checkin/bet-groups', { method: 'POST', body: JSON.stringify(data) }),
  joinBetGroup: (code) => request('/checkin/bet-groups/join', { method: 'POST', body: JSON.stringify({ invite_code: code }) }),
  getBetGroups: () => request('/checkin/bet-groups'),

  // 专注
  startFocus: () => request('/focus/session/start', { method: 'POST', body: JSON.stringify({}) }),
  uploadScore: (sessionId, score) => request(`/focus/session/${sessionId}/score`, { method: 'POST', body: JSON.stringify({ score }) }),
  endFocus: (sessionId) => request(`/focus/session/${sessionId}/end`, { method: 'POST' }),

  // 知识库
  clip: (data) => request('/knowledge/clip', { method: 'POST', body: JSON.stringify(data) }),
  getNotes: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/knowledge/notes${qs ? '?' + qs : ''}`);
  },
  getNote: (id) => request(`/knowledge/notes/${id}`),
  createNote: (data) => request('/knowledge/notes', { method: 'POST', body: JSON.stringify(data) }),
  updateNote: (id, data) => request(`/knowledge/notes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteNote: (id) => request(`/knowledge/notes/${id}`, { method: 'DELETE' }),
  semanticSearch: (query) => request('/knowledge/notes/search/semantic', { method: 'POST', body: JSON.stringify({ query }) }),
  addRelation: (noteId, data) => request(`/knowledge/notes/${noteId}/relations`, { method: 'POST', body: JSON.stringify(data) }),
  generateBriefing: (content) => request('/knowledge/briefing', { method: 'POST', body: JSON.stringify({ content }) }),
  getNextReview: () => request('/knowledge/review/next'),
  submitReview: (noteId, answer) => request('/knowledge/review/submit', { method: 'POST', body: JSON.stringify({ note_id: noteId, answer }) }),
  getTags: () => request('/knowledge/tags'),

  // 提示词
  optimize: (data) => request('/prompts/optimize', { method: 'POST', body: JSON.stringify(data) }),
  debug: (data) => request('/prompts/debug', { method: 'POST', body: JSON.stringify(data) }),
  getReport: (promptText) => request('/prompts/report', { method: 'POST', body: JSON.stringify({ prompt_text: promptText }) }),
  getTemplates: () => request('/prompts/templates'),
  createTemplate: (data) => request('/prompts/templates', { method: 'POST', body: JSON.stringify(data) }),
  deleteTemplate: (id) => request(`/prompts/templates/${id}`, { method: 'DELETE' }),
  getChains: () => request('/prompts/chains'),
  createChain: (data) => request('/prompts/chains', { method: 'POST', body: JSON.stringify(data) }),
  executeChain: (id, inputText) => request(`/prompts/chains/${id}/execute`, { method: 'POST', body: JSON.stringify({ input_text: inputText }) }),
  continueChainStep: (chainId, stepIndex, userInput) => request(`/prompts/chains/${chainId}/step/continue`, { method: 'POST', body: JSON.stringify({ step_index: stepIndex, user_input: userInput }) }),
};

export default api;
