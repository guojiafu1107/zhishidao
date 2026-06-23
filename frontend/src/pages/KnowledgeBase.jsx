import { useState, useEffect } from 'react';
import api from '../services/api';

export default function KnowledgeBase() {
  const [notes, setNotes] = useState([]);
  const [selectedNote, setSelectedNote] = useState(null);
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const [tags, setTags] = useState([]);
  const [showClip, setShowClip] = useState(false);
  const [clipUrl, setClipUrl] = useState('');
  const [clipContent, setClipContent] = useState('');
  const [clipTitle, setClipTitle] = useState('');
  const [showRelation, setShowRelation] = useState(false);
  const [relTargetId, setRelTargetId] = useState('');
  const [relType, setRelType] = useState('complements');
  const [briefingContent, setBriefingContent] = useState('');
  const [briefingResult, setBriefingResult] = useState(null);
  const [reviewData, setReviewData] = useState(null);
  const [reviewAnswer, setReviewAnswer] = useState('');
  const [semanticQuery, setSemanticQuery] = useState('');
  const [semanticResults, setSemanticResults] = useState([]);
  const [editingNote, setEditingNote] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editTags, setEditTags] = useState('');
  const [tab, setTab] = useState('browse');

  useEffect(() => {
    loadNotes();
    loadTags();
  }, []);

  const loadNotes = async () => {
    const data = await api.getNotes({ q: search, tag });
    if (data) setNotes(data);
  };

  const loadTags = async () => {
    const data = await api.getTags();
    if (data) setTags(data.tags || []);
  };

  const loadNote = async (id) => {
    const data = await api.getNote(id);
    if (data) setSelectedNote(data);
  };

  const clipContent_ = async () => {
    await api.clip({ url: clipUrl, content: clipContent, title: clipTitle });
    setShowClip(false);
    setClipUrl(''); setClipContent(''); setClipTitle('');
    loadNotes();
  };

  const addRelation = async () => {
    if (!selectedNote || !relTargetId) return;
    await api.addRelation(selectedNote.id, { target_note_id: parseInt(relTargetId), relation: relType });
    setShowRelation(false);
    loadNote(selectedNote.id);
  };

  const generateBriefing_ = async () => {
    const data = await api.generateBriefing(briefingContent);
    if (data) setBriefingResult(data.briefing);
  };

  const getReview = async () => {
    const data = await api.getNextReview();
    if (data) setReviewData(data);
  };

  const submitReview = async () => {
    if (!reviewData) return;
    await api.submitReview(reviewData.note_id, reviewAnswer);
    setReviewData(null);
    setReviewAnswer('');
  };

  const doSemanticSearch = async () => {
    const data = await api.semanticSearch(semanticQuery);
    if (data) setSemanticResults(data.results || []);
  };

  const startEdit = (note) => {
    setEditingNote(note);
    setEditTitle(note.title);
    setEditContent(note.content || '');
    setEditTags(note.tags || '');
  };

  const saveEdit = async () => {
    if (!editingNote) return;
    await api.updateNote(editingNote.id, { title: editTitle, content: editContent, tags: editTags });
    setEditingNote(null);
    loadNotes();
  };

  const deleteNote = async (id) => {
    if (!confirm('确定删除?')) return;
    await api.deleteNote(id);
    if (selectedNote?.id === id) setSelectedNote(null);
    loadNotes();
  };

  return (
    <div className="max-w-5xl mx-auto">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">知识库</h2>

      {/* Tab */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {[
          { key: 'browse', label: '📚 浏览' },
          { key: 'search', label: '🔍 语义搜索' },
          { key: 'briefing', label: '📝 三句话简报' },
          { key: 'review', label: '🔄 复习' },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              tab === t.key ? 'bg-ocean-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 浏览 */}
      {tab === 'browse' && (
        <div className="flex gap-6">
          {/* 左侧列表 */}
          <div className="w-80 flex-shrink-0 space-y-3">
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={search}
                onChange={e => { setSearch(e.target.value); }}
                onKeyDown={e => e.key === 'Enter' && loadNotes()}
                placeholder="搜索笔记..."
                className="flex-1 px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-ocean-400"
              />
              <button onClick={loadNotes} className="px-3 py-1.5 bg-ocean-500 text-white rounded-lg text-xs">搜索</button>
            </div>

            {/* 标签过滤 */}
            {tags.length > 0 && (
              <div className="flex gap-1 flex-wrap mb-3">
                <button
                  onClick={() => { setTag(''); loadNotes(); }}
                  className={`px-2 py-0.5 rounded text-xs ${!tag ? 'bg-ocean-500 text-white' : 'bg-gray-100 text-gray-500'}`}
                >
                  全部
                </button>
                {tags.slice(0, 15).map(t => (
                  <button
                    key={t}
                    onClick={() => { setTag(t); }}
                    className={`px-2 py-0.5 rounded text-xs ${tag === t ? 'bg-ocean-500 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => setShowClip(true)}
              className="w-full py-2 bg-ocean-500 text-white rounded-xl text-sm hover:bg-ocean-600 mb-3"
            >
              ✂️ 剪藏新内容
            </button>

            {notes.map(n => (
              <div
                key={n.id}
                onClick={() => loadNote(n.id)}
                className={`bg-white rounded-xl p-3 border cursor-pointer transition-all ${
                  selectedNote?.id === n.id ? 'border-ocean-400 shadow-sm' : 'border-gray-100 hover:border-gray-200'
                }`}
              >
                <div className="font-medium text-sm text-gray-800 truncate">{n.title}</div>
                {n.summary && <div className="text-xs text-gray-500 mt-1 line-clamp-2">{n.summary}</div>}
                {n.tags && (
                  <div className="flex gap-1 mt-2">
                    {n.tags.split(',').slice(0, 3).map(t => (
                      <span key={t} className="px-1.5 py-0.5 bg-gray-100 rounded text-xs text-gray-500">{t.trim()}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {notes.length === 0 && <div className="text-center py-8 text-gray-400 text-sm">暂无笔记</div>}
          </div>

          {/* 右侧详情 */}
          <div className="flex-1 bg-white rounded-2xl border border-gray-100 p-6 min-h-96">
            {selectedNote ? (
              <div>
                {editingNote && editingNote.id === selectedNote.id ? (
                  <div className="space-y-3">
                    <input value={editTitle} onChange={e => setEditTitle(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm" />
                    <textarea value={editContent} onChange={e => setEditContent(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm h-48" />
                    <input value={editTags} onChange={e => setEditTags(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm" />
                    <div className="flex gap-2">
                      <button onClick={saveEdit} className="px-4 py-1.5 bg-ocean-500 text-white rounded-lg text-sm">保存</button>
                      <button onClick={() => setEditingNote(null)} className="px-4 py-1.5 text-sm text-gray-500">取消</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-800">{selectedNote.title}</h3>
                        {selectedNote.tags && (
                          <div className="flex gap-1 mt-1">
                            {selectedNote.tags.split(',').map(t => (
                              <span key={t} className="px-2 py-0.5 bg-ocean-50 text-ocean-600 rounded text-xs">{t.trim()}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => startEdit(selectedNote)} className="text-xs text-gray-400 hover:text-ocean-500">编辑</button>
                        <button onClick={() => deleteNote(selectedNote.id)} className="text-xs text-gray-400 hover:text-red-500">删除</button>
                      </div>
                    </div>

                    {selectedNote.summary && (
                      <div className="bg-gray-50 rounded-xl p-3 mb-4 text-sm text-gray-600">{selectedNote.summary}</div>
                    )}
                    <div className="prose prose-sm max-w-none text-gray-700 whitespace-pre-wrap">{selectedNote.content}</div>
                    {selectedNote.source_url && (
                      <a href={selectedNote.source_url} target="_blank" className="text-xs text-ocean-500 mt-4 inline-block">查看原文 →</a>
                    )}

                    {/* 关系 */}
                    {selectedNote.relations?.length > 0 && (
                      <div className="mt-6 pt-4 border-t border-gray-100">
                        <div className="text-sm font-medium text-gray-700 mb-2">关联笔记</div>
                        <div className="space-y-1">
                          {selectedNote.relations.map((r, i) => (
                            <div key={i} className="flex items-center gap-2 text-sm">
                              <span className={
                                r.relation === 'supports' ? 'text-green-500' :
                                r.relation === 'opposes' ? 'text-red-500' : 'text-blue-500'
                              }>
                                {r.relation === 'supports' ? '✓ 支持' : r.relation === 'opposes' ? '✗ 反对' : '↔ 补充'}
                              </span>
                              <span className="text-gray-600 cursor-pointer hover:text-ocean-600" onClick={() => loadNote(r.note_id)}>
                                {r.note_title}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <button onClick={() => setShowRelation(true)} className="mt-4 text-xs text-ocean-500 hover:text-ocean-700">
                      + 添加关联
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-400 text-sm">选择一篇笔记查看详情</div>
            )}
          </div>
        </div>
      )}

      {/* 语义搜索 */}
      {tab === 'search' && (
        <div>
          <div className="flex gap-2 mb-6">
            <input
              type="text"
              value={semanticQuery}
              onChange={e => setSemanticQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && doSemanticSearch()}
              placeholder="输入查询文本进行语义搜索..."
              className="flex-1 px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ocean-400"
            />
            <button onClick={doSemanticSearch} className="px-6 py-3 bg-ocean-500 text-white rounded-xl hover:bg-ocean-600 text-sm font-medium">
              搜索
            </button>
          </div>
          <div className="space-y-2">
            {semanticResults.map(r => (
              <div
                key={r.id}
                className="bg-white rounded-xl p-4 border border-gray-100 cursor-pointer hover:border-ocean-300"
                onClick={() => { setTab('browse'); loadNote(r.id); }}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-medium text-sm text-gray-800">{r.title}</div>
                    <div className="text-xs text-gray-500 mt-1">{r.summary}</div>
                  </div>
                  <span className="text-xs text-ocean-500 font-mono">{(r.similarity * 100).toFixed(0)}%</span>
                </div>
              </div>
            ))}
            {semanticResults.length === 0 && semanticQuery && (
              <div className="text-center py-8 text-gray-400 text-sm">无结果</div>
            )}
          </div>
        </div>
      )}

      {/* 三句话简报 */}
      {tab === 'briefing' && (
        <div>
          <textarea
            value={briefingContent}
            onChange={e => setBriefingContent(e.target.value)}
            placeholder="粘贴长文本..."
            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm h-40 resize-none focus:outline-none focus:ring-2 focus:ring-ocean-400 mb-4"
          />
          <button onClick={generateBriefing_} className="px-4 py-2 bg-ocean-500 text-white rounded-xl text-sm hover:bg-ocean-600">
            生成简报
          </button>
          {briefingResult && (
            <div className="mt-4 bg-white rounded-xl p-6 border border-gray-100 space-y-3">
              <div className="flex gap-2"><span className="text-ocean-500 font-medium">是什么:</span><span className="text-gray-700">{briefingResult.what}</span></div>
              <div className="flex gap-2"><span className="text-ocean-500 font-medium">怎么论证:</span><span className="text-gray-700">{briefingResult.how}</span></div>
              <div className="flex gap-2"><span className="text-ocean-500 font-medium">有什么用:</span><span className="text-gray-700">{briefingResult.use}</span></div>
            </div>
          )}
        </div>
      )}

      {/* 复习 */}
      {tab === 'review' && (
        <div>
          <button onClick={getReview} className="px-4 py-2 bg-ocean-500 text-white rounded-xl text-sm hover:bg-ocean-600 mb-4">
            获取待复习内容
          </button>
          {reviewData && (
            <div className="bg-white rounded-xl p-6 border border-gray-100">
              <div className="text-sm text-gray-500 mb-2">复习笔记: <span className="font-medium text-gray-800">{reviewData.title}</span></div>
              <div className="bg-gray-50 rounded-xl p-4 mb-4 text-sm text-gray-700">{reviewData.puzzle}</div>
              <textarea
                value={reviewAnswer}
                onChange={e => setReviewAnswer(e.target.value)}
                placeholder="输入你的回答..."
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm h-20 resize-none focus:outline-none focus:ring-2 focus:ring-ocean-400 mb-3"
              />
              <button onClick={submitReview} className="px-4 py-2 bg-ocean-500 text-white rounded-xl text-sm hover:bg-ocean-600">
                提交回答
              </button>
            </div>
          )}
        </div>
      )}

      {/* 剪藏弹窗 */}
      {showClip && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowClip(false)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg mx-4" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-gray-800 mb-3">✂️ 剪藏内容</h3>
            <input value={clipTitle} onChange={e => setClipTitle(e.target.value)} placeholder="标题" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm mb-2" />
            <input value={clipUrl} onChange={e => setClipUrl(e.target.value)} placeholder="URL (可选)" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm mb-2" />
            <textarea value={clipContent} onChange={e => setClipContent(e.target.value)} placeholder="内容" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm h-40 resize-none mb-4" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowClip(false)} className="px-4 py-2 text-sm text-gray-500">取消</button>
              <button onClick={clipContent_} className="px-4 py-2 bg-ocean-500 text-white rounded-xl text-sm">保存</button>
            </div>
          </div>
        </div>
      )}

      {/* 添加关联弹窗 */}
      {showRelation && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowRelation(false)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm mx-4" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-gray-800 mb-3">添加关联</h3>
            <input value={relTargetId} onChange={e => setRelTargetId(e.target.value)} placeholder="目标笔记 ID" type="number" className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm mb-2" />
            <select value={relType} onChange={e => setRelType(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm mb-4">
              <option value="supports">支持</option>
              <option value="opposes">反对</option>
              <option value="complements">补充</option>
            </select>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowRelation(false)} className="px-4 py-2 text-sm text-gray-500">取消</button>
              <button onClick={addRelation} className="px-4 py-2 bg-ocean-500 text-white rounded-xl text-sm">添加</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
