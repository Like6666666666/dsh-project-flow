import { startUpdateCheck } from './update.js'
export const name = 'dsh-project-flow'

/**
 * dsh-project-flow —— DSH（DeepSeek Harness）插件
 * 给模型加一个工具：把项目信息拆成思维导图节点树，顺带输出 Mermaid。
 * 无第三方依赖，不 import dsh 内部包，纯 JS，Node 18+。
 */
export function apply(ctx, config = {}) {
  startUpdateCheck()
  const cfg = {
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    apiKey: '',
    timeoutMs: 60000,
    ...config
  }

  const apiKey = () => cfg.apiKey || process.env.DEEPSEEK_API_KEY || ''

  async function callDeepSeek(messages, signal) {
    const key = apiKey()
    if (!key) throw new Error('未配置 API Key：在插件 config 里填 apiKey，或设置环境变量 DEEPSEEK_API_KEY')
    const base = String(cfg.baseUrl).replace(/\/+$/, '')
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), Number(cfg.timeoutMs) || 60000)
    const onAbort = () => ctrl.abort()
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
    try {
      const res = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({
          model: cfg.model || 'deepseek-chat',
          messages,
          temperature: 0.3,
          max_tokens: 1400
        }),
        signal: ctrl.signal
      })
      if (!res.ok) throw new Error('接口返回 HTTP ' + res.status)
      const json = await res.json()
      return (json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || ''
    } finally {
      clearTimeout(timer)
      if (signal) signal.removeEventListener('abort', onAbort)
    }
  }

  function prompt(project) {
    const phases = (project.phases || []).map(p => `${p.name}[${p.start || ''}~${p.due || ''}]`).join('；')
    const steps = (project.steps || []).map(s => `${s.name}(${s.done || 0}%)`).join('、') || '暂无'
    return `项目：${project.name}
领域：${project.domain || ''}
负责人：${project.owner || ''}
计划期：${project.start || ''} ~ ${project.due || ''}
现有阶段：${phases}
现有工序：${steps}
补充说明：${project.note || '无'}
任务：把这个项目拆成一张开发流程思维导图。第一层是项目本身，第二层是阶段，第三层是每个阶段下的关键工序，可以补充风险或备忘节点。
只输出 JSON，不要解释，不要 markdown 代码块，格式：
{"nodes":[{"id":"n1","parent":"","label":"项目名","kind":"root"},{"id":"n2","parent":"n1","label":"阶段名","kind":"phase"},{"id":"n3","parent":"n2","label":"工序名","kind":"step","progress":0,"note":"可选"}]}
节点总数控制在 12 到 24 个，label 不超过 14 个汉字，kind 只能是 root / phase / step / note。`
  }

  function parse(raw) {
    let t = String(raw || '').trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim()
    const a = t.indexOf('{'), b = t.lastIndexOf('}')
    if (a < 0 || b < 0) throw new Error('模型没有返回 JSON')
    const obj = JSON.parse(t.slice(a, b + 1))
    if (!obj || !Array.isArray(obj.nodes) || !obj.nodes.length) throw new Error('JSON 里没有 nodes')
    return obj.nodes
  }

  function normalize(list) {
    const ids = list.map((_, i) => 'n' + (i + 1))
    const map = {}
    const out = list.map((n, i) => {
      map[String(n.id == null ? i : n.id)] = ids[i]
      return {
        id: ids[i],
        parent: '',
        label: String(n.label || '').trim().slice(0, 40),
        kind: ['root', 'phase', 'step', 'note'].includes(n.kind) ? n.kind : 'step',
        progress: Math.max(0, Math.min(100, Math.round(Number(n.progress) || 0))),
        note: n.note ? String(n.note).slice(0, 120) : ''
      }
    })
    list.forEach((n, i) => {
      const pa = map[String(n.parent == null ? '' : n.parent)]
      out[i].parent = pa && pa !== out[i].id ? pa : ''
    })
    if (!out.some(n => !n.parent)) out[0].parent = ''
    return out
  }

  function offline(project) {
    const nodes = [{ id: 'root', parent: '', label: project.name || '项目', kind: 'root', progress: 0, note: '' }]
    const phases = project.phases || []
    const steps = project.steps || []
    if (!phases.length) {
      steps.forEach((s, i) => nodes.push({
        id: 's' + i, parent: 'root', label: String(s.name || s).slice(0, 14),
        kind: 'step', progress: Math.max(0, Math.min(100, Math.round(Number(s.done) || 0))), note: s.note || ''
      }))
      return nodes
    }
    phases.forEach((ph, i) => {
      const pid = 'p' + i
      nodes.push({
        id: pid, parent: 'root', label: String(ph.name || '阶段' + (i + 1)).slice(0, 14),
        kind: 'phase', progress: Math.max(0, Math.min(100, Math.round(Number(ph.progress) || 0))),
        note: ph.start && ph.due ? ph.start + ' ~ ' + ph.due : ''
      })
      steps.filter((_, k) => Math.floor(k * phases.length / Math.max(1, steps.length)) === i).forEach((s, j) => {
        nodes.push({
          id: pid + '-' + j, parent: pid, label: String(s.name || s).slice(0, 14),
          kind: 'step', progress: Math.max(0, Math.min(100, Math.round(Number(s.done) || 0))), note: s.note || ''
        })
      })
    })
    return nodes
  }

  function toMermaid(nodes) {
    const kids = {}
    nodes.forEach(n => { (kids[n.parent || ''] = kids[n.parent || ''] || []).push(n) })
    const esc = s => String(s).replace(/["[\](){}]/g, ' ').trim()
    let out = ''
    const walk = (n, depth) => {
      out += '  '.repeat(depth) + esc(n.label) + '\n'
      ;(kids[n.id] || []).forEach(c => walk(c, depth + 1))
    }
    ;(kids[''] || []).forEach(r => walk(r, 1))
    return 'mindmap\n' + out
  }

  function validate(nodes) {
    const problems = []
    if (!Array.isArray(nodes) || !nodes.length) return ['节点列表为空']
    const seen = {}
    nodes.forEach(n => { if (seen[n.id]) problems.push('重复 id：' + n.id); seen[n.id] = 1 })
    const roots = nodes.filter(n => !n.parent)
    if (roots.length !== 1) problems.push('根节点数量应为 1，当前 ' + roots.length)
    nodes.forEach(n => {
      if (n.parent && !seen[n.parent]) problems.push('找不到上级：' + n.parent)
      if (n.parent === n.id) problems.push('自引用：' + n.id)
      if (!['root', 'phase', 'step', 'note'].includes(n.kind)) problems.push('未知类型：' + n.kind)
    })
    return problems
  }

  ctx.effect(() => ctx.tools.register({
    name: 'project_flow',
    description: '把项目信息拆成开发流程思维导图：返回 nodes（root/phase/step/note 树）、mermaid（mindmap 文本）与 problems。mode=ai 调 DeepSeek 拆解，mode=offline 按已有阶段工序直接建图。',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '项目名称' },
        domain: { type: 'string', description: '领域，如 软件研发 / 建筑工程 / 硬件电子 / 制造业 / 咨询交付' },
        owner: { type: 'string', description: '负责人' },
        start: { type: 'string', description: '开始日期 YYYY-MM-DD' },
        due: { type: 'string', description: '计划完工 YYYY-MM-DD' },
        note: { type: 'string', description: '补充说明或风险' },
        phases: {
          type: 'array',
          description: '已有阶段，如 [{name:"立项与需求",start,due}]',
          items: { type: 'object', properties: { name: { type: 'string' }, start: { type: 'string' }, due: { type: 'string' } }, required: ['name'] }
        },
        steps: {
          type: 'array',
          description: '已有工序，如 [{name:"需求澄清",done:60}]',
          items: { type: 'object', properties: { name: { type: 'string' }, done: { type: 'number' }, note: { type: 'string' } }, required: ['name'] }
        },
        mode: { type: 'string', enum: ['ai', 'offline'], description: '默认 ai；offline 不联网' }
      },
      required: ['name'],
      additionalProperties: false
    },
    output: {
      schema: { type: 'object' },
      render: (...a) => {
        const v = a.length > 1 ? a[1] : a[0]
        const text = v && v.mermaid ? v.mermaid : JSON.stringify(v)
        return [{ type: 'text', text }]
      }
    },
    execute: async (args, exec) => {
      const project = {
        name: args.name,
        domain: args.domain,
        owner: args.owner,
        start: args.start,
        due: args.due,
        note: args.note,
        phases: args.phases || [],
        steps: args.steps || []
      }
      const mode = args.mode || 'ai'
      let nodes
      if (mode === 'offline') {
        nodes = offline(project)
      } else {
        const raw = await callDeepSeek([
          { role: 'system', content: '你是工程项目流程拆解助手，只回答 JSON，不要多余文字。' },
          { role: 'user', content: prompt(project) }
        ], exec && exec.signal)
        nodes = normalize(parse(raw))
      }
      const problems = validate(nodes)
      return { project: project.name, mode, nodes, mermaid: toMermaid(nodes), problems }
    }
  }))

  /* 可选：宿主组合了 commands 服务时，额外给一个 /flow 手动入口 */
  const commands = typeof ctx.get === 'function' ? ctx.get('commands') : (ctx.commands || null)
  if (commands && typeof commands.register === 'function') {
    ctx.effect(() => commands.register({
      name: 'flow',
      description: '把当前项目拆成开发流程导图（/flow 项目名）',
      input: { hint: '<项目名>' },
      handler: async invocation => {
        const title = invocation.rawInput.trim() || '当前项目'
        try {
          const nodes = offline({ name: title })
          return { kind: 'success', text: toMermaid(nodes) }
        } catch (e) {
          return { kind: 'error', text: e && e.message ? e.message : String(e) }
        }
      }
    }))
  }
}
