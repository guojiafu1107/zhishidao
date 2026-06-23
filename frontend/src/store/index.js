import { create } from 'zustand';

export const useStore = create((set) => ({
  // 通知
  notifications: [],
  unreadCount: 0,
  setNotifications: (notifications) => set({ notifications, unreadCount: notifications.filter(n => !n.is_read).length }),

  // 今日打卡状态
  todayStatus: null,
  setTodayStatus: (status) => set({ todayStatus: status }),

  // 对话
  currentConvId: null,
  currentScenario: null,
  setCurrentConv: (convId, scenario) => set({ currentConvId: convId, currentScenario: scenario }),

  // 专注
  focusSessionId: null,
  setFocusSession: (id) => set({ focusSessionId: id }),
  clearFocusSession: () => set({ focusSessionId: null }),

  // 知识库
  selectedNote: null,
  setSelectedNote: (note) => set({ selectedNote: note }),
}));
