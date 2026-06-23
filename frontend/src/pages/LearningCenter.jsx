import { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { useStore } from '../store';

export default function LearningCenter() {
  const [scenarios, setScenarios] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showScenarios, setShowScenarios] = useState(true);
  const { currentConvId, setCurrentConv, currentScenario } = useStore();
  const messagesEndRef = useRef(null);

  useEffect(() => {
    loadScenarios();
    loadConversations();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadScenarios = async () => {
    const data = await api.getScenarios();
    if (data) setScenarios(data);
  };

  const loadConversations = async () => {
    const data = await api.getConversations();
    if (data) setConversations(data);
  };

  const startDialogue = async (scenario) => {
    const data = await api.startDialogue(scenario.id);
    if (data) {
      setCurrentConv(data.conversation_id, scenario.name);
      setMessages([]);
      setShowScenarios(false);
      loadConversations();
    }
  };

  const loadHistory = async (convId) => {
    const data = await api.getDialogueHistory(convId);
    if (data) {
      setMessages(data);
      setCurrentConv(convId, '');
      setShowScenarios(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || !currentConvId) return;
    const userMsg = { role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const data = await api.sendMessage(currentConvId, input);
      if (data) {
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: data.reply,
          corrections: data.corrections,
        }]);
        // 如果有纠正，检查是否要报告错误
        if (data.corrections?.length > 0) {
          data.corrections.forEach(c => {
            if (c.original) {
              api.reportError({
                error_type: 'grammar',
                context: `${c.original} -> ${c.correct}`,
              }).catch(() => {});
            }
          });
        }
      }
    } catch (e) {
      setMessages(prev => [...prev, { role: 'assistant', content: `❌ 发送失败: ${e.message}` }]);
    }
    setLoading(false);
  };

  return (
    <div className="max-w-3xl mx-auto">
      {/* 会话列表 */}
      {conversations.length > 0 && (
        <div className="mb-4 flex gap-2 flex-wrap">
          <button
            onClick={() => { setShowScenarios(true); setCurrentConv(null, null); }}
            className={`px-3 py-1.5 rounded-full text-xs font-medium ${showScenarios ? 'bg-ocean-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            ✨ 新对话
          </button>
          {conversations.slice(0, 6).map(c => (
            <button
              key={c.id}
              onClick={() => loadHistory(c.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium ${currentConvId === c.id ? 'bg-ocean-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
            >
              {c.scenario_name}
            </button>
          ))}
        </div>
      )}

      {/* 场景选择 */}
      {showScenarios && (
        <div>
          <h2 className="text-xl font-semibold text-gray-800 mb-4">选择练习场景</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {scenarios.map(s => (
              <button
                key={s.id}
                onClick={() => startDialogue(s)}
                className="bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-ocean-400 hover:shadow-md transition-all"
              >
                <div className="text-2xl mb-1">
                  {s.name.includes('咖啡') ? '☕' : s.name.includes('机场') ? '✈️' : s.name.includes('酒店') ? '🏨' : s.name.includes('餐厅') ? '🍽️' : s.name.includes('看病') ? '🏥' : '💬'}
                </div>
                <div className="font-medium text-gray-800 text-sm">{s.name}</div>
                <div className="text-xs text-gray-400 mt-1">{s.is_builtin ? '内置' : '自定义'}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 对话界面 */}
      {!showScenarios && currentConvId && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col" style={{ height: '70vh' }}>
          {/* 头部 */}
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button onClick={() => setShowScenarios(true)} className="text-gray-400 hover:text-gray-600">←</button>
              <span className="font-medium text-gray-700 text-sm">{currentScenario || '对话'}</span>
            </div>
          </div>

          {/* 消息列表 */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${
                  msg.role === 'user'
                    ? 'bg-ocean-500 text-white rounded-br-sm'
                    : 'bg-gray-100 text-gray-800 rounded-bl-sm'
                }`}>
                  <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                  {msg.corrections?.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-gray-200/50">
                      {msg.corrections.map((c, j) => (
                        <div key={j} className="text-xs mt-1">
                          <span className="line-through text-red-400">{c.original}</span>
                          <span className="mx-1">→</span>
                          <span className="text-green-500 font-medium">{c.correct}</span>
                          {c.explanation && <p className="text-gray-400 mt-0.5">{c.explanation}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-gray-100 rounded-2xl px-4 py-2.5 text-sm text-gray-400 animate-pulse">
                  AI 正在思考...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 输入框 */}
          <div className="px-4 py-3 border-t border-gray-100">
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                placeholder="输入你的英语..."
                className="flex-1 px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-ocean-400 text-sm"
                disabled={loading}
              />
              <button
                onClick={sendMessage}
                disabled={loading || !input.trim()}
                className="px-4 py-2 bg-ocean-500 text-white rounded-xl hover:bg-ocean-600 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
              >
                发送
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-1.5 ml-1">按 Enter 发送</p>
          </div>
        </div>
      )}
    </div>
  );
}
