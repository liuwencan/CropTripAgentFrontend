import { describe, expect, it } from 'vitest'
import { parseSseEvent } from '@/utils/sse'

describe('parseSseEvent', () => {
  it('parses data lines and ignores comments', () => {
    expect(parseSseEvent(': keep-alive\ndata: {"version":1,"type":"message.delta","sequence":1,"payload":{"content":"hi"}}')).toMatchObject({ type: 'message.delta', sequence: 1 })
    expect(parseSseEvent('event: done\ndata: invalid')).toBeNull()
  })
  it('normalizes delta events when the event type is carried in the JSON data', () => {
    expect(parseSseEvent('data: {"type":"delta","delta":"正在查询"}')).toMatchObject({ type: 'message.delta', sequence: 0, payload: { content: '正在查询' } })
    expect(parseSseEvent('event: message\ndata: {"type":"delta","payload":{"content":"用户信息"},"sequence":8}')).toMatchObject({ type: 'message.delta', sequence: 8, payload: { content: '用户信息' } })
  })
  it('normalizes plain-text and empty named delta events', () => {
    expect(parseSseEvent('event:delta\ndata:已')).toMatchObject({ type: 'message.delta', payload: { content: '已' } })
    expect(parseSseEvent('event:delta\ndata:为您')).toMatchObject({ type: 'message.delta', payload: { content: '为您' } })
    expect(parseSseEvent('event:delta\ndata:')).toMatchObject({ type: 'message.delta', payload: { content: '' } })
  })
  it('preserves numeric and JSON-string delta fragments as text', () => {
    expect(parseSseEvent('event:delta\ndata:123456')).toMatchObject({ type: 'message.delta', payload: { content: '123456' } })
    expect(parseSseEvent('event:delta\ndata:"7890"')).toMatchObject({ type: 'message.delta', payload: { content: '7890' } })
    expect(parseSseEvent('event:message.delta\ndata:0')).toMatchObject({ type: 'message.delta', payload: { content: '0' } })
    expect(parseSseEvent('event:delta\ndata:{"delta":123456}')).toMatchObject({ type: 'message.delta', payload: { content: '123456' } })
    expect(parseSseEvent('event:message\ndata:"**申请单号：**"')).toMatchObject({ type: 'message.delta', payload: { content: '**申请单号：**' } })
    expect(parseSseEvent('event:message\ndata:{"type":"complete","conversationId":29}')).toMatchObject({ type: 'message.done', payload: { conversationId: 29 } })
  })
  it('normalizes complete with its conversation id', () => {
    expect(parseSseEvent('event:complete\ndata:{"conversationId":28}')).toMatchObject({ type: 'message.done', payload: { conversationId: 28 } })
    expect(parseSseEvent('data:{"type":"complete","conversationId":29}')).toMatchObject({ type: 'message.done', payload: { conversationId: 29 } })
    expect(parseSseEvent('data:{"type":"complete","sequence":6,"conversationId":30}')).toMatchObject({ type: 'message.done', sequence: 6, payload: { conversationId: 30 } })
  })
  it('extracts recommended questions from the named event payload', () => {
    expect(parseSseEvent('event: RECOMMEND_QUESTIONS\ndata: {"format":"recommend_questions.v1","count":3,"questions":[" 问题1 ","问题2","问题1",""]}', 5)).toEqual({
      version: 1,
      type: 'recommend_questions',
      sequence: 5,
      payload: { format: 'recommend_questions.v1', count: 3, questions: ['问题1', '问题2'] },
    })
  })
  it('reads the question array from the current recommend_questions payload', () => {
    expect(parseSseEvent('event:recommend_questions\ndata:{"question":["帮我查询相关的差旅政策和限制条件。","帮我规划交通、住宿和日程候选方案。","帮我查询相关的出差申请和审批进度。"]}')).toEqual({
      version: 1,
      type: 'recommend_questions',
      sequence: 0,
      payload: { questions: ['帮我查询相关的差旅政策和限制条件。', '帮我规划交通、住宿和日程候选方案。', '帮我查询相关的出差申请和审批进度。'] },
    })
  })
  it('normalizes the named ask event emitted by the agent pipeline', () => {
    const event = parseSseEvent('event: ask\ndata: {"conversationId":7,"delta":{"question":"出发城市是哪里？","ui_type":"select","options":["北京","上海"],"allow_other":true}}')
    expect(event).toMatchObject({ type: 'ask', sequence: 0, payload: { conversationId: 7, delta: { question: '出发城市是哪里？', ui_type: 'select', options: ['北京', '上海'], allow_other: true } } })
  })
  it('preserves the ask tool call id for resuming the paused conversation', () => {
    const event = parseSseEvent('event: ask\ndata: {"conversationId":7,"toolCallId":"ask-call-1","delta":{"question":"Which city?"}}')
    expect(event).toMatchObject({ type: 'ask', payload: { conversationId: 7, toolCallId: 'ask-call-1' } })
  })
  it('parses the direct ask payload with form fields', () => {
    const event = parseSseEvent('event: ask\ndata: {"fields":[{"name":"city","label":"查询城市","placeholder":"请输入城市名称，如：北京、上海","required":true,"type":"text"},{"name":"date","label":"查询日期","placeholder":"选择要查询的日期","type":"date"},{"name":"purpose","label":"查询目的","options":["出差行程规划","返程安排","日常了解","其他"],"type":"select"}],"question":"请问您想查询哪个城市的天气？是近期出差的行程安排需要吗？","ui_type":"form"}')
    expect(event).toMatchObject({ type: 'ask', payload: { delta: { ui_type: 'form', question: '请问您想查询哪个城市的天气？是近期出差的行程安排需要吗？', fields: [{ name: 'city', required: true }, { name: 'date', type: 'date' }, { name: 'purpose', options: ['出差行程规划', '返程安排', '日常了解', '其他'] }] } } })
  })
  it('parses the backend ask payload when the form is nested under input', () => {
    const event = parseSseEvent('event:ask\ndata:{"toolCallId":"call_b8c0e7d20bc24aa49ed351ee","input":{"fields":[{"label":"城市","name":"city","placeholder":"例如：北京、上海","required":true,"type":"text"},{"label":"查询日期","name":"date","placeholder":"例如：今天、明天或具体日期","type":"text"}],"question":"请问您想查询哪个城市的天气？是否是为出差行程做准备呢？","ui_type":"form"}}')
    expect(event).toMatchObject({ type: 'ask', payload: { toolCallId: 'call_b8c0e7d20bc24aa49ed351ee', delta: { ui_type: 'form', fields: [{ name: 'city', required: true }, { name: 'date', type: 'text' }] } } })
  })
  it('parses a JSON-string input from the ask tool', () => {
    const event = parseSseEvent('event:ask\ndata:{"toolCallId":"call-weather","input":"{\\"fields\\":[{\\"label\\":\\"城市\\",\\"name\\":\\"city\\",\\"required\\":true,\\"type\\":\\"text\\"}],\\"question\\":\\"请问城市？\\",\\"ui_type\\":\\"form\\"}"}')
    expect(event).toMatchObject({ type: 'ask', payload: { delta: { ui_type: 'form', fields: [{ name: 'city' }] } } })
  })
  it('normalizes typed ask events when the prompt is nested under payload', () => {
    const event = parseSseEvent('data: {"type":"ask","sequence":4,"payload":{"question":"请选择城市","ui_type":"select","options":["北京","上海"]}}')
    expect(event).toMatchObject({ type: 'ask', sequence: 0, payload: { delta: { question: '请选择城市', ui_type: 'select', options: ['北京', '上海'] } } })
  })
  it('preserves resume identifiers when an input-wrapped ask is nested under payload', () => {
    const event = parseSseEvent('data: {"type":"ask","payload":{"conversationId":7,"toolCallId":"ask-call-7","input":{"question":"请选择城市","ui_type":"select","options":["北京","上海"]}}}')
    expect(event).toMatchObject({
      type: 'ask',
      payload: {
        conversationId: 7,
        toolCallId: 'ask-call-7',
        delta: { question: '请选择城市', ui_type: 'select', options: ['北京', '上海'] },
      },
    })
  })
  it('recognizes a direct ask prompt without event metadata or tool id', () => {
    const event = parseSseEvent('data: "{\\"question\\":\\"请选择城市\\",\\"ui_type\\":\\"select\\",\\"options\\":[\\"北京\\",\\"上海\\"]}"')
    expect(event).toMatchObject({ type: 'ask', payload: { delta: { question: '请选择城市', ui_type: 'select' } } })
  })
  it('normalizes tool lifecycle events and keeps their tool call ids', () => {
    expect(parseSseEvent('event: tool_start\ndata: {"toolCallId":"call-1","agentName":"MasterAgent","toolName":"get_userinfo","input":"{}"}')).toMatchObject({ type: 'tool_start', payload: { toolCallId: 'call-1', toolName: 'get_userinfo' } })
    expect(parseSseEvent('event: tool_result\ndata: {"conversationId":25,"toolCallId":"call-1","toolResult":"\\\"用户信息：rel\\\""}')).toMatchObject({ type: 'tool_result', payload: { toolCallId: 'call-1', toolResult: '"用户信息：rel"' } })
    expect(parseSseEvent('event: tool_success\ndata: {"conversationId":25,"toolCallId":"call-1","phase":"completed","state":"success"}')).toMatchObject({ type: 'tool_success', payload: { toolCallId: 'call-1', state: 'success' } })
  })

  it('parses plan_update events with the backend task snapshot', () => {
    const plan = {
      type: 'plan_update', agentName: 'ItineraryPlanAgent', planName: '行程规划',
      tasks: [
        { idx: 0, name: '搜索航班', state: 'done' },
        { idx: 1, name: '搜索酒店', state: 'in_progress' },
        { idx: 2, name: '预订机票', state: 'todo' },
      ],
    }
    expect(parseSseEvent(`event: plan_update\ndata: ${JSON.stringify(plan)}`, 4)).toEqual({
      version: 1, type: 'plan_update', sequence: 4, payload: {
        agentName: 'ItineraryPlanAgent', planName: '行程规划', tasks: plan.tasks,
      },
    })
  })

  it('parses the named plan_html event and applies the default title', () => {
    const html = '<!doctype html><html><head><style>body{color:red}</style></head><body><h1>行程</h1></body></html>'
    expect(parseSseEvent(`event: plan_html\ndata: ${JSON.stringify({ type: 'plan_html', html })}`, 6)).toEqual({
      version: 1,
      type: 'plan_html',
      sequence: 6,
      payload: { type: 'plan_html', html, title: '差旅行程方案' },
    })
  })

  it('parses a plan_html event wrapped by an eventType envelope', () => {
    const html = '<main><h1>行程</h1></main>'
    expect(parseSseEvent(`data: ${JSON.stringify({ eventType: 'plan_html', payload: { html, sequence: 12 } })}`, 2)).toMatchObject({
      type: 'plan_html',
      sequence: 12,
      payload: { html, title: '差旅行程方案' },
    })
  })

  const progress = {
    eventId: 'event-1', eventType: 'tool_result', agentId: 'agent-1', agentName: '主智能体',
    tooldesc: '获取用户信息', timestamp: 1793505600123, toolCallId: 'call-1', toolName: 'get_userinfo',
    input: { scope: 'current', options: { limit: 2 } }, output: '第一段\n第二段', messageId: null, status: 'completed',
  }

  it.each(['tool_start', 'tool_result'] as const)('preserves every field of the Hook %s payload', (type) => {
    const payload = { ...progress, eventType: type, status: type === 'tool_start' ? 'running' : 'completed', output: type === 'tool_start' ? null : progress.output }
    expect(parseSseEvent(`event:${type}\ndata:${JSON.stringify(payload)}`, 9)).toEqual({ version: 1, type, sequence: 9, payload })
  })

  it('accepts eventType-only progress and typed envelopes with an explicit sequence', () => {
    expect(parseSseEvent(`data:${JSON.stringify(progress)}`, 7)).toEqual({ version: 1, type: 'tool_result', sequence: 7, payload: progress })
    expect(parseSseEvent(`data:${JSON.stringify({ version: 1, type: 'tool_result', sequence: 12, payload: progress })}`)).toMatchObject({ type: 'tool_result', sequence: 12, payload: progress })
  })

  it('preserves suspended status and empty output instead of inferring success', () => {
    const payload = { ...progress, status: 'suspended', output: '' }
    expect(parseSseEvent(`event:tool_result\ndata:${JSON.stringify(payload)}`)).toMatchObject({ type: 'tool_result', payload: { status: 'suspended', output: '' } })
  })

  it('parses thinking with nullable tool fields and preserves whitespace', () => {
    const payload = { ...progress, eventType: 'thinking', toolCallId: null, toolName: null, input: null, messageId: 'msg-1', output: ' ', status: 'running' }
    expect(parseSseEvent(`event:thinking\ndata:${JSON.stringify(payload)}`, 5)).toEqual({ version: 1, type: 'thinking', sequence: 5, payload })
  })

  it('parses tool errors and rejects malformed typed progress frames', () => {
    expect(parseSseEvent(`event:tool_error\ndata:${JSON.stringify({ ...progress, status: 'failed' })}`)).toMatchObject({ type: 'tool_error', payload: { toolCallId: 'call-1', status: 'failed' } })
    expect(parseSseEvent('data:{"type":"tool_result","sequence":1,"payload":{"toolCallId":null}}')).toBeNull()
    expect(parseSseEvent('event:thinking\ndata:{"eventType":"thinking","output":null}')).toBeNull()
  })

  it('parses intent lifecycle events with a raw trace id', () => {
    expect(parseSseEvent('event: intent_start\ndata: trace-123', 4)).toEqual({ version: 1, type: 'intent_start', sequence: 4, payload: { traceId: 'trace-123' } })
    expect(parseSseEvent('event: intent_end\ndata: "trace-123"', 9)).toEqual({ version: 1, type: 'intent_end', sequence: 9, payload: { traceId: 'trace-123' } })
  })

  it('parses intent progress and recognition summaries', () => {
    expect(parseSseEvent('event: intent_progress\ndata: {"traceId":"trace-123","stage":"rule_matching","status":"completed","message":"规则匹配完成","pass":"original","level":"L1"}', 5)).toMatchObject({
      type: 'intent_progress', sequence: 5, payload: { traceId: 'trace-123', stage: 'rule_matching', status: 'completed', pass: 'original', level: 'L1' },
    })
    expect(parseSseEvent('event: recognition_result\ndata: {"traceId":"trace-123","status":"completed","message":"意图识别完成","level":"L1","intents":["BOOK_TRAVEL"],"isMultiIntent":false}')).toMatchObject({
      type: 'recognition_result', payload: { stage: 'recognition_result', intents: ['BOOK_TRAVEL'], isMultiIntent: false },
    })
    expect(parseSseEvent('event: intent_progress\ndata: {"traceId":"trace-123","stage":"question_rewrite","status":"completed","message":"问题改写完成","rewrittenQuestion":"帮我预订下周一从上海到北京的机票"}')).toMatchObject({
      type: 'intent_progress', payload: { stage: 'question_rewrite', rewrittenQuestion: '帮我预订下周一从上海到北京的机票' },
    })
  })
})
