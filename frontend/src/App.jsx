import { Routes, Route, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useState } from 'react';
import LearningCenter from './pages/LearningCenter';
import CheckinCommunity from './pages/CheckinCommunity';
import KnowledgeBase from './pages/KnowledgeBase';
import PromptWorkshop from './pages/PromptWorkshop';
import DailyBriefing from './pages/DailyBriefing';

const navItems = [
  { path: '/', label: '首页', icon: '🏠' },
  { path: '/learning', label: '学习中心', icon: '📖' },
  { path: '/checkin', label: '打卡社区', icon: '✅' },
  { path: '/knowledge', label: '知识库', icon: '🧠' },
  { path: '/prompts', label: '提示词工坊', icon: '🔧' },
];

export default function App() {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col">
      {/* 顶部导航 */}
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-bold text-ocean-700 no-underline">
            <span className="text-2xl">🏝️</span>
            <span className="hidden sm:inline">智识岛</span>
          </NavLink>

          {/* 桌面导航 */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map(item => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `px-4 py-2 rounded-lg text-sm font-medium transition-colors no-underline ${
                    isActive
                      ? 'bg-ocean-50 text-ocean-700'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`
                }
              >
                {item.icon} {item.label}
              </NavLink>
            ))}
          </nav>

          {/* 移动端菜单按钮 */}
          <button
            className="md:hidden p-2 rounded-lg hover:bg-gray-100"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>

        {/* 移动端菜单 */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-gray-200 bg-white">
            <nav className="px-4 py-2 space-y-1">
              {navItems.map(item => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `block px-4 py-2 rounded-lg text-sm font-medium no-underline ${
                      isActive
                        ? 'bg-ocean-50 text-ocean-700'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`
                  }
                >
                  {item.icon} {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
        )}
      </header>

      {/* 主体内容 */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6">
        <Routes>
          <Route path="/" element={<DailyBriefing />} />
          <Route path="/learning/*" element={<LearningCenter />} />
          <Route path="/checkin/*" element={<CheckinCommunity />} />
          <Route path="/knowledge/*" element={<KnowledgeBase />} />
          <Route path="/prompts/*" element={<PromptWorkshop />} />
        </Routes>
      </main>

      {/* 底部 */}
      <footer className="bg-white border-t border-gray-200 py-4 text-center text-sm text-gray-400">
        智识岛 · 个人版 v1.0 — 数据完全本地，零成本 AI
      </footer>
    </div>
  );
}
