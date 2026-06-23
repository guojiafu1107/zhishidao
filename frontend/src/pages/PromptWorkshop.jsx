import { useState, useEffect } from 'react';
import api from '../services/api';

export default function PromptWorkshop() {
  const [tab, setTab] = useState('optimize');

  return (
    <div className="max-w-3xl mx-auto">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">提示词工坊</h2>

      <div className="flex gap-2 mb-6 flex-wrap">
        {[
          { key: 'optimize', label: '🔄 反向拆解' },
          { key: 'debug', label: '🎚️ 变量调试台' },
          { key: 'report', label: '🧬 基因报告' },
          { key: 'templates', label: '📁 模板管理' },
          { key: 'chains', label: '⛓️ 链式动作库' },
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

      {tab === 'optimize' && <OptimizePanel />}
      {tab === 'debug' && <DebugPanel />}
      {tab === 'report' && <ReportPanel />}
      {tab === 'templates' && <TemplatePanel />}
      {tab === 'chains' && <ChainPanel />}
    </div>
  );
}

// 反向拆解
function OptimizePanel() {
  const [originalAnswer, setOriginalAnswer] = useState('');
  const [expectedEffect, setExpectedEffect] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const optimize = async () => {
    setLoading(true);
    const data = await api.optimize({ original_answer: originalAnswer, expected_effect: expectedEffect });
    if (data) setResult(data);
    setLoading(false);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">原 AI 回答</label>
        <textarea
          value={originalAnswer}
          onChange={e => setOriginalAnswer(e.target.value)}
          placeholder="粘贴 AI 的原始回答..."
          className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm h-32 resize-none focus:outline-none focus:ring-2 focus:ring-ocean-400"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">期望效果</label>
        <textarea
          value={expectedEffect}
          onChange={e => setExpectedEffect(e.target.value)}
          placeholder="描述你期望的回答效果..."
          className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm h-24 resize-none focus:outline-none focus:ring-2 focus:ring-ocean-400"
        />
      </div>
      <button
        onClick={optimize}
        disabled={loading || !originalAnswer}
        className="px-6 py-2 bg-ocean-500 text-white rounded-xl text-sm font-medium hover:bg-ocean-600 disabled:opacity-50"
      >
        {loading ? '分析中...' : '🔍 反向拆解'}
      </button>

      {result && (
        <div className="bg-white rounded-xl p-6 border border-gray-100 mt-4 space-y-4">
          <div>
            <div className="text-sm font-medium text-green-600 mb-2">改进后的提示词</div>
            <div className="bg-gray-50 rounded-xl p-4 text-sm text-gray-700 whitespace-pre-wrap">{result.improved_prompt}</div>
          </div>
          {result.explanation && (
            <div>
              <div className="text-sm font-medium text-blue-600 mb-2">修改解释</div>
              <div className="bg-blue-50 rounded-xl p-4 text-sm text-blue-800 whitespace-pre-wrap">{result.explanation}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 变量调试台
function DebugPanel() {
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [variables, setVariables] = useState({});
  const [output, setOutput] = useState('');
  const [prompt, setPrompt] = useState('');

  useEffect(() => { loadTemplates(); }, []);

  const loadTemplates = async () => {
    const data = await api.getTemplates();
    if (data) setTemplates(data);
  };

  const selectTemplate = async (t) => {
    const data = await api.getTemplates();
    const full = data?.find(x => x.id === t.id);
    setSelectedTemplate(full || t);
    // 初始化变量默认值
    const vars = {};
    (full?.variables || t.variables || []).forEach(v => { vars[v] = ''; });
    setVariables(vars);
    setOutput('');
    setPrompt('');
  };

  const debug = async () => {
    if (!selectedTemplate) return;
    const data = await api.debug({ template_id: selectedTemplate.id, variables });
    if (data) {
      setOutput(data.output);
      setPrompt(data.prompt);
    }
  };

  // 滑块映射处理
  const sliderVars = (selectedTemplate?.variables || []).filter(v =>
    ['style', 'creativity', 'length', 'tone'].includes(v.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">选择模板</label>
        <div className="space-y-1 max-h-48 overflow-y-auto">
          {templates.map(t => (
            <div
              key={t.id}
              onClick={() => selectTemplate(t)}
              className={`px-4 py-2 rounded-lg cursor-pointer text-sm ${
                selectedTemplate?.id === t.id ? 'bg-ocean-50 border border-ocean-300' : 'bg-gray-50 border border-gray-100 hover:bg-gray-100'
              }`}
            >
              {t.name}
            </div>
          ))}
        </div>
      </div>

      {selectedTemplate && (
        <>
          <div className="bg-gray-50 rounded-xl p-4 text-sm text-gray-600">
            <div className="font-medium mb-1">模板内容:</div>
            <pre className="whitespace-pre-wrap text-xs">{selectedTemplate.content}</pre>
          </div>

          {/* 滑块变量 */}
          {sliderVars.length > 0 && (
            <div className="space-y-3 bg-white rounded-xl p-4 border border-gray-100">
              {sliderVars.map(v => (
                <div key={v}>
                  <label className="text-xs text-gray-500">{v}</label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={variables[v] || 50}
                    onChange={e => setVariables({ ...variables, [v]: e.target.value })}
                    className="w-full accent-ocean-500"
                  />
                  <span className="text-xs text-gray-400">{variables[v] || 50}</span>
                </div>
              ))}
            </div>
          )}

          {/* 其他变量 */}
          {(selectedTemplate.variables || []).filter(v => !sliderVars.includes(v)).map(v => (
            <div key={v}>
              <label className="block text-xs text-gray-500 mb-1">{v}</label>
              <input
                type="text"
                value={variables[v] || ''}
                onChange={e => setVariables({ ...variables, [v]: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                placeholder={`输入 ${v}...`}
              />
            </div>
          ))}

          <button onClick={debug} className="px-6 py-2 bg-ocean-500 text-white rounded-xl text-sm font-medium hover:bg-ocean-600">
            ▶️ 预览生成
          </button>

          {prompt && (
            <div className="bg-gray-50 rounded-xl p-4 text-xs text-gray-500">
              <div className="font-medium mb-1">实际提示词:</div>
              <pre className="whitespace-pre-wrap">{prompt}</pre>
            </div>
          )}

          {output && (
            <div className="bg-white rounded-xl p-6 border border-gray-100">
              <div className="text-sm font-medium text-gray-700 mb-2">生成结果:</div>
              <div className="text-sm text-gray-700 whitespace-pre-wrap">{output}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// 基因报告
function ReportPanel() {
  const [promptText, setPromptText] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  const generate = async () => {
    setLoading(true);
    const data = await api.getReport(promptText);
    if (data) setReport(data.report);
    setLoading(false);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">提交提示词文本</label>
        <textarea
          value={promptText}
          onChange={e => setPromptText(e.target.value)}
          placeholder="粘贴你的提示词..."
          className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm h-32 resize-none focus:outline-none focus:ring-2 focus:ring-ocean-400"
        />
      </div>
      <button onClick={generate} disabled={loading || !promptText} className="px-6 py-2 bg-ocean-500 text-white rounded-xl text-sm font-medium hover:bg-ocean-600 disabled:opacity-50">
        {loading ? '诊断中...' : '🧬 生成基因报告'}
      </button>

      {report && (
        <div className="bg-white rounded-xl p-6 border border-gray-100 space-y-4">
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: '歧义度', key: 'ambiguity', color: report.ambiguity === '高' ? 'red' : report.ambiguity === '中' ? 'yellow' : 'green' },
              { label: '冗余度', key: 'redundancy', color: report.redundancy === '高' ? 'red' : report.redundancy === '中' ? 'yellow' : 'green' },
              { label: '幻觉诱导风险', key: 'hallucination_risk', color: report.hallucination_risk === '高' ? 'red' : report.hallucination_risk === '中' ? 'yellow' : 'green' },
            ].map(item => (
              <div key={item.key} className="text-center p-4 rounded-xl bg-gray-50">
                <div className="text-xs text-gray-500 mb-1">{item.label}</div>
                <div className={`text-2xl font-bold text-${item.color}-500`}>{report[item.key] || '-'}</div>
                {report[item.key + '_detail'] && <div className="text-xs text-gray-500 mt-1">{report[item.key + '_detail']}</div>}
              </div>
            ))}
          </div>

          {report.suggestions?.length > 0 && (
            <div>
              <div className="text-sm font-medium text-gray-700 mb-2">改进建议</div>
              <ul className="space-y-1">
                {report.suggestions.map((s, i) => (
                  <li key={i} className="text-sm text-gray-600 flex gap-2">
                    <span className="text-ocean-500">{i + 1}.</span> {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 模板管理
function TemplatePanel() {
  const [templates, setTemplates] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [vars, setVars] = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    const data = await api.getTemplates();
    if (data) setTemplates(data);
  };

  const create = async () => {
    await api.createTemplate({
      name,
      content,
      variables: vars.split(',').map(v => v.trim()).filter(Boolean),
    });
    setShowCreate(false); setName(''); setContent(''); setVars('');
    load();
  };

  const del = async (id) => {
    await api.deleteTemplate(id);
    load();
  };

  return (
    <div className="space-y-3">
      <button onClick={() => setShowCreate(true)} className="px-4 py-2 bg-ocean-500 text-white rounded-xl text-sm hover:bg-ocean-600">
        + 新建模板
      </button>

      {showCreate && (
        <div className="bg-white rounded-xl p-4 border border-gray-100 space-y-2">
          <input value={name} onChange={e => setName(e.target.value)} placeholder="模板名称" className="w-full px-3 py-2 border rounded-lg text-sm" />
          <textarea value={content} onChange={e => setContent(e.target.value)} placeholder="模板内容，用 {{变量名}} 作为占位" className="w-full px-3 py-2 border rounded-lg text-sm h-24" />
          <input value={vars} onChange={e => setVars(e.target.value)} placeholder="变量名,逗号分隔" className="w-full px-3 py-2 border rounded-lg text-sm" />
          <div className="flex gap-2">
            <button onClick={create} className="px-4 py-1.5 bg-ocean-500 text-white rounded-lg text-sm">确定</button>
            <button onClick={() => setShowCreate(false)} className="px-4 py-1.5 text-sm text-gray-500">取消</button>
          </div>
        </div>
      )}

      {templates.map(t => (
        <div key={t.id} className="bg-white rounded-xl p-4 border border-gray-100 flex justify-between items-start">
          <div className="flex-1">
            <div className="font-medium text-sm text-gray-800">{t.name}</div>
            <div className="text-xs text-gray-400 mt-1 line-clamp-2">{t.content}</div>
            {t.variables?.length > 0 && (
              <div className="flex gap-1 mt-1">
                {t.variables.map(v => <span key={v} className="px-1.5 py-0.5 bg-gray-100 rounded text-xs text-gray-500">{v}</span>)}
              </div>
            )}
          </div>
          <button onClick={() => del(t.id)} className="text-xs text-gray-400 hover:text-red-500 ml-2">删除</button>
        </div>
      ))}
    </div>
  );
}

// 链式动作库
function ChainPanel() {
  const [chains, setChains] = useState([]);
  const [selectedChain, setSelectedChain] = useState(null);
  const [inputText, setInputText] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSteps, setNewSteps] = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    const data = await api.getChains();
    if (data) setChains(data);
  };

  const execute = async () => {
    if (!selectedChain) return;
    setLoading(true);
    const data = await api.executeChain(selectedChain.id, inputText);
    if (data) setResults(data.results || []);
    setLoading(false);
  };

  const create = async () => {
    const steps = newSteps.split('\n').filter(Boolean).map((line, i) => {
      const parts = line.split('|');
      return { name: parts[0]?.trim() || `步骤${i + 1}`, prompt_template_id: parseInt(parts[1]) || 0 };
    });
    await api.createChain({ name: newName, steps });
    setShowCreate(false); setNewName(''); setNewSteps('');
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button onClick={() => setShowCreate(true)} className="px-4 py-2 bg-ocean-500 text-white rounded-xl text-sm hover:bg-ocean-600">
          + 新建链
        </button>
      </div>

      {showCreate && (
        <div className="bg-white rounded-xl p-4 border border-gray-100 space-y-2">
          <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="链名称" className="w-full px-3 py-2 border rounded-lg text-sm" />
          <textarea value={newSteps} onChange={e => setNewSteps(e.target.value)} placeholder="每行一个步骤: 名称|模板ID" className="w-full px-3 py-2 border rounded-lg text-sm h-24" />
          <div className="flex gap-2">
            <button onClick={create} className="px-4 py-1.5 bg-ocean-500 text-white rounded-lg text-sm">确定</button>
            <button onClick={() => setShowCreate(false)} className="px-4 py-1.5 text-sm text-gray-500">取消</button>
          </div>
        </div>
      )}

      {/* 链列表 */}
      <div className="grid grid-cols-2 gap-3">
        {chains.map(c => (
          <div
            key={c.id}
            onClick={() => { setSelectedChain(c); setResults([]); }}
            className={`bg-white rounded-xl p-4 border cursor-pointer ${
              selectedChain?.id === c.id ? 'border-ocean-400 shadow-sm' : 'border-gray-100 hover:border-gray-200'
            }`}
          >
            <div className="font-medium text-sm text-gray-800">{c.name}</div>
            <div className="text-xs text-gray-400 mt-1">{c.steps?.length || 0} 个步骤</div>
            <div className="flex gap-1 mt-2">
              {c.steps?.map((s, i) => (
                <span key={i} className="px-2 py-0.5 bg-gray-100 rounded text-xs text-gray-500">{s.name}</span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {selectedChain && (
        <div className="bg-white rounded-xl p-6 border border-gray-100 space-y-4">
          <h3 className="font-semibold text-gray-800">执行: {selectedChain.name}</h3>
          <textarea
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            placeholder="输入初始文本..."
            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm h-24 resize-none focus:outline-none focus:ring-2 focus:ring-ocean-400"
          />
          <button onClick={execute} disabled={loading || !inputText} className="px-6 py-2 bg-ocean-500 text-white rounded-xl text-sm font-medium hover:bg-ocean-600 disabled:opacity-50">
            {loading ? '执行中...' : '▶️ 执行链'}
          </button>

          {results.length > 0 && (
            <div className="space-y-3">
              {results.map((r, i) => (
                <div key={i} className="bg-gray-50 rounded-xl p-4">
                  <div className="text-xs font-medium text-ocean-600 mb-2">步骤 {i + 1}: {r.step}</div>
                  <div className="text-sm text-gray-700 whitespace-pre-wrap">{r.output}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
