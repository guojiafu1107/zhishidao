import { useState, useEffect } from 'react';
import api from '../services/api';

export default function DailyBriefing() {
  const [briefing, setBriefing] = useState(null);
  const [notifs, setNotifs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [b, n] = await Promise.all([
        api.getDailyBriefing(),
        api.getNotifications(),
      ]);
      setBriefing(b);
      setNotifs(n || []);
    } catch (e) { /* 离线 */ }
    setLoading(false);
  };

  return (
    <div className="space-y-8">
      {/* 标题区 */}
      <div className="text-center py-8">
        <h1 className="text-4xl font-bold text-gray-800 mb-2">
          <span className="text-5xl">🏝️</span> 智识岛
        </h1>
        <p className="text-gray-500">你的个人成长飞轮系统</p>
      </div>

      {/* 每日简报 */}
      <div className="bg-gradient-to-br from-ocean-50 to-island-50 rounded-2xl p-6 shadow-sm border border-ocean-100">
        <h2 className="text-lg font-semibold text-ocean-800 mb-3 flex items-center gap-2">
          📋 每日简报
          {!briefing?.content && (
            <button
              onClick={async () => {
                const b = await api.generateBriefing();
                setBriefing(b);
              }}
              className="text-xs bg-ocean-500 text-white px-3 py-1 rounded-full hover:bg-ocean-600"
            >
              生成
            </button>
          )}
        </h2>
        {loading ? (
          <p className="text-gray-400 animate-pulse">加载中...</p>
        ) : (
          <p className="text-gray-700 leading-relaxed">{briefing?.content || '连接后端服务以获取今日简报。'}</p>
        )}
      </div>

      {/* 快捷入口 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { path: '/learning', icon: '📖', label: '学习中心', desc: '英语场景对话' },
          { path: '/checkin', icon: '✅', label: '打卡社区', desc: '专注打卡&自习' },
          { path: '/knowledge', icon: '🧠', label: '知识库', desc: '第二大脑' },
          { path: '/prompts', icon: '🔧', label: '提示词工坊', desc: '优化你的提示词' },
        ].map(item => (
          <a
            key={item.path}
            href={item.path}
            className="bg-white rounded-xl p-5 shadow-sm border border-gray-100 hover:shadow-md hover:border-ocean-200 transition-all no-underline text-center group"
          >
            <div className="text-3xl mb-2">{item.icon}</div>
            <div className="font-semibold text-gray-800 group-hover:text-ocean-600">{item.label}</div>
            <div className="text-xs text-gray-400 mt-1">{item.desc}</div>
          </a>
        ))}
      </div>

      {/* 通知 */}
      {notifs.length > 0 && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold text-gray-800 mb-3 flex items-center gap-2">
            🔔 通知
            {notifs.filter(n => !n.is_read).length > 0 && (
              <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">
                {notifs.filter(n => !n.is_read).length}
              </span>
            )}
          </h2>
          <div className="space-y-2">
            {notifs.slice(0, 5).map(n => (
              <div
                key={n.id}
                className={`p-3 rounded-lg text-sm ${
                  n.is_read ? 'bg-gray-50 text-gray-500' : 'bg-ocean-50 text-ocean-800 font-medium'
                }`}
                onClick={async () => {
                  await api.markNotificationRead(n.id);
                  loadData();
                }}
              >
                {n.type === 'milestone' && `🎉 ${n.payload?.message}`}
                {n.type === 'review_due' && `📖 复习提醒: ${n.payload?.title}`}
                {n.type === 'daily_briefing' && `📋 ${n.payload?.message}`}
                {!['milestone', 'review_due', 'daily_briefing'].includes(n.type) && n.payload?.message}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 系统状态 */}
      <div className="text-center text-xs text-gray-400">
        {loading ? '连接中...' : '后端已连接 ✓'}
      </div>
    </div>
  );
}
