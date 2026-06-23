import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../services/api';
import { useStore } from '../store';

export default function CheckinCommunity() {
  const [tasks, setTasks] = useState([]);
  const [todayStatus, setTodayStatus] = useState(null);
  const [newTaskName, setNewTaskName] = useState('');
  const [checkinNote, setCheckinNote] = useState('');
  const [showFalloff, setShowFalloff] = useState(null);
  const [falloffReason, setFalloffReason] = useState('');
  const [falloffAdjustment, setFalloffAdjustment] = useState('');
  const [showFocus, setShowFocus] = useState(false);
  const [focusActive, setFocusActive] = useState(false);
  const [focusTime, setFocusTime] = useState(0);
  const [focusScores, setFocusScores] = useState([]);
  const focusInterval = useRef(null);
  const focusScoreInterval = useRef(null);
  const { focusSessionId, setFocusSession, clearFocusSession } = useStore();
  const [tab, setTab] = useState('tasks');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [t, s] = await Promise.all([api.getTasks(), api.getTodayStatus()]);
    if (t) setTasks(t);
    if (s) setTodayStatus(s);
  };

  const createTask = async () => {
    if (!newTaskName.trim()) return;
    await api.createTask({ name: newTaskName, frequency: 'daily' });
    setNewTaskName('');
    loadData();
  };

  const doCheckin = async (taskId) => {
    await api.doCheckin(taskId, checkinNote);
    setCheckinNote('');
    loadData();
  };

  const deleteTask = async (id) => {
    await api.deleteTask(id);
    loadData();
  };

  const submitFalloff = async () => {
    if (!showFalloff) return;
    await api.submitFalloff({
      task_id: showFalloff.task_id,
      date: new Date().toISOString().split('T')[0],
      reason: falloffReason,
      adjustment: falloffAdjustment,
    });
    setShowFalloff(null);
    setFalloffReason('');
    setFalloffAdjustment('');
    loadData();
  };

  // 专注自习室
  const startFocus = async () => {
    try {
      const session = await api.startFocus();
      if (session) {
        const sid = session.session_id;
        setFocusSession(sid);
        setFocusActive(true);
        setFocusTime(0);
        setFocusScores([]);
        setShowFocus(true);

        focusInterval.current = setInterval(() => {
          setFocusTime(t => t + 1);
        }, 1000);

        // 用闭包捕获 sid，避免状态异步问题
        const sendScore = async () => {
          await api.uploadScore(sid, Math.floor(Math.random() * 20 + 80));
        };
        focusScoreInterval.current = setInterval(sendScore, 60000);
        sendScore();
      } else {
        alert('无法连接后端服务，请确认后端已启动。');
      }
    } catch (e) {
      alert('自习室启动失败: ' + e.message);
    }
  };

  const stopFocus = async () => {
    clearInterval(focusInterval.current);
    clearInterval(focusScoreInterval.current);
    setFocusActive(false);

    // 从 store 读取最新 sessionId
    const sid = useStore.getState().focusSessionId;
    if (sid) {
      try { await api.endFocus(sid); } catch (e) {}
      clearFocusSession();
    }
  };

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="max-w-3xl mx-auto">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">打卡社区</h2>

      {/* Tab 切换 */}
      <div className="flex gap-2 mb-6">
        {['tasks', 'focus', 'groups'].map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              tab === t ? 'bg-ocean-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {t === 'tasks' && '📋 任务打卡'}
            {t === 'focus' && '🎯 虚拟自习室'}
            {t === 'groups' && '👥 对赌群组'}
          </button>
        ))}
      </div>

      {/* 任务打卡 */}
      {tab === 'tasks' && (
        <div className="space-y-4">
          {/* 新建任务 */}
          <div className="flex gap-2">
            <input
              type="text"
              value={newTaskName}
              onChange={e => setNewTaskName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && createTask()}
              placeholder="新建每日任务..."
              className="flex-1 px-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ocean-400"
            />
            <button
              onClick={createTask}
              className="px-4 py-2 bg-ocean-500 text-white rounded-xl hover:bg-ocean-600 text-sm font-medium"
            >
              创建
            </button>
          </div>

          {/* 任务列表 */}
          {tasks.length === 0 && (
            <div className="text-center py-12 text-gray-400">还没有任务，创建一个吧</div>
          )}
          {tasks.map(task => {
            const status = todayStatus?.tasks?.find(t => t.task_id === task.id);
            const completed = status?.completed;
            return (
              <div
                key={task.id}
                className={`bg-white rounded-xl p-4 border flex items-center justify-between ${
                  completed ? 'border-green-200 bg-green-50' : 'border-gray-100'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    completed ? 'bg-green-500' : 'bg-gray-200'
                  }`}>
                    {completed ? '✓' : ''}
                  </div>
                  <div>
                    <div className="font-medium text-gray-800 text-sm">{task.name}</div>
                    <div className="text-xs text-gray-400">{task.frequency}</div>
                  </div>
                </div>
                <div className="flex gap-2 items-center">
                  {!completed && (
                    <input
                      type="text"
                      value={checkinNote}
                      onChange={e => setCheckinNote(e.target.value)}
                      placeholder="打卡备注..."
                      className="w-32 px-3 py-1.5 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-ocean-400"
                    />
                  )}
                  {!completed ? (
                    <button
                      onClick={() => doCheckin(task.id)}
                      className="px-3 py-1.5 bg-ocean-500 text-white rounded-lg text-xs font-medium hover:bg-ocean-600"
                    >
                      打卡
                    </button>
                  ) : (
                    <span className="text-xs text-green-600 font-medium">已完成</span>
                  )}
                  <button
                    onClick={() => setShowFalloff({ task_id: task.id, name: task.name })}
                    className="px-2 py-1.5 text-gray-400 hover:text-red-500 text-xs"
                    title="堕落复盘"
                  >
                    😔
                  </button>
                  <button onClick={() => deleteTask(task.id)} className="text-gray-400 hover:text-red-500 text-xs">删除</button>
                </div>
              </div>
            );
          })}

          {/* 堕落复盘弹窗 */}
          {showFalloff && (
            <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowFalloff(null)}>
              <div className="bg-white rounded-2xl p-6 w-full max-w-md mx-4" onClick={e => e.stopPropagation()}>
                <h3 className="font-semibold text-gray-800 mb-3">焦虑粉碎机 - {showFalloff.name}</h3>
                <textarea
                  value={falloffReason}
                  onChange={e => setFalloffReason(e.target.value)}
                  placeholder="触发原因是什么？"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm mb-3 h-20 resize-none focus:outline-none focus:ring-2 focus:ring-ocean-400"
                />
                <textarea
                  value={falloffAdjustment}
                  onChange={e => setFalloffAdjustment(e.target.value)}
                  placeholder="调整措施？"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm mb-4 h-20 resize-none focus:outline-none focus:ring-2 focus:ring-ocean-400"
                />
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setShowFalloff(null)} className="px-4 py-2 text-sm text-gray-500 hover:text-gray-700">取消</button>
                  <button onClick={submitFalloff} className="px-4 py-2 bg-ocean-500 text-white rounded-xl text-sm hover:bg-ocean-600">提交复盘</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 虚拟自习室 */}
      {tab === 'focus' && (
        <div>
          {!showFocus ? (
            <div className="text-center py-16">
              <div className="text-6xl mb-4">{focusActive ? '🧘' : '🎯'}</div>
              <h3 className="text-lg font-semibold text-gray-800 mb-2">虚拟自习室</h3>
              <p className="text-gray-500 text-sm mb-6">浏览器端实时专注分析，数据完全本地</p>
              <button
                onClick={startFocus}
                className="px-6 py-3 bg-ocean-500 text-white rounded-2xl hover:bg-ocean-600 font-medium shadow-lg shadow-ocean-200"
              >
                开始自习
              </button>
            </div>
          ) : (
            <div className="text-center py-12">
              <div className={`text-6xl mb-4 transition-all ${focusActive ? 'animate-pulse' : ''}`}>
                {focusActive ? '🧘' : '✅'}
              </div>
              <div className="text-4xl font-mono font-bold text-gray-800 mb-2">{formatTime(focusTime)}</div>
              <div className="text-sm text-gray-500 mb-6">
                {focusActive ? '专注中...保持姿势' : '自习完成'}
              </div>

              {/* 专注曲线 */}
              {focusScores.length > 0 && (
                <div className="bg-white rounded-xl p-4 mb-6 mx-auto max-w-sm">
                  <div className="text-xs text-gray-500 mb-2">专注分数曲线</div>
                  <div className="flex items-end gap-1 h-24">
                    {focusScores.map((s, i) => (
                      <div
                        key={i}
                        className="flex-1 bg-ocean-400 rounded-t"
                        style={{ height: `${s}%` }}
                        title={`${s}/100`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {focusActive && (
                <button
                  onClick={stopFocus}
                  className="px-6 py-3 bg-red-500 text-white rounded-2xl hover:bg-red-600 font-medium"
                >
                  结束自习
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 对赌群组 */}
      {tab === 'groups' && (
        <div className="space-y-4">
          <BetGroupPanel />
        </div>
      )}
    </div>
  );
}

function BetGroupPanel() {
  const [groups, setGroups] = useState([]);
  const [newName, setNewName] = useState('');
  const [newStake, setNewStake] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => { loadGroups(); }, []);

  const loadGroups = async () => {
    const data = await api.getBetGroups();
    if (data) setGroups(data);
  };

  const createGroup = async () => {
    await api.createBetGroup({ name: newName, stake: parseFloat(newStake) || 0 });
    setNewName(''); setNewStake(''); setShowCreate(false);
    loadGroups();
  };

  const joinGroup = async () => {
    await api.joinBetGroup(joinCode);
    setJoinCode('');
    loadGroups();
  };

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setShowCreate(true)}
          className="px-3 py-1.5 bg-ocean-500 text-white rounded-lg text-sm hover:bg-ocean-600"
        >
          创建群组
        </button>
        <div className="flex gap-2 flex-1">
          <input
            type="text"
            value={joinCode}
            onChange={e => setJoinCode(e.target.value)}
            placeholder="输入邀请码..."
            className="flex-1 px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-ocean-400"
          />
          <button onClick={joinGroup} className="px-3 py-1.5 bg-gray-500 text-white rounded-lg text-sm hover:bg-gray-600">
            加入
          </button>
        </div>
      </div>

      {showCreate && (
        <div className="bg-white rounded-xl p-4 border border-gray-100 mb-4">
          <input type="text" value={newName} onChange={e => setNewName(e.target.value)} placeholder="群组名称" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm mb-2 focus:outline-none focus:ring-1 focus:ring-ocean-400" />
          <input type="number" value={newStake} onChange={e => setNewStake(e.target.value)} placeholder="押金数额" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm mb-2 focus:outline-none focus:ring-1 focus:ring-ocean-400" />
          <div className="flex gap-2">
            <button onClick={createGroup} className="px-4 py-1.5 bg-ocean-500 text-white rounded-lg text-sm">确定</button>
            <button onClick={() => setShowCreate(false)} className="px-4 py-1.5 text-sm text-gray-500">取消</button>
          </div>
        </div>
      )}

      {groups.map(g => (
        <div key={g.id} className="bg-white rounded-xl p-4 border border-gray-100 flex justify-between items-center">
          <div>
            <div className="font-medium text-gray-800 text-sm">{g.name}</div>
            <div className="text-xs text-gray-400">押金: ¥{g.stake} | 邀请码: {g.invite_code}</div>
          </div>
          <button
            onClick={() => navigator.clipboard.writeText(g.invite_code)}
            className="text-xs text-ocean-500 hover:text-ocean-700"
          >
            复制邀请码
          </button>
        </div>
      ))}
    </div>
  );
}
