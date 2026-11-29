import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../harness/docwrite-desktop/index.js'
import { apply as applyPreset } from '../harness/docwrite-desktop/preset.js'
import { setSessionMode } from '../harness/docwrite-desktop/mode.js'

function writeProjectState(dir, name) {
  mkdirSync(join(dir, '.run'), { recursive: true })
  const state = {
    project: name,
    root: dir,
    current: 'S5',
    scope: { mode: 'full', entry: 'S0', excluded: [] },
    approvals: { U0: { by: 'user', quote: 'ok' }, U1: { by: 'user', quote: 'ok' }, U2: { by: 'user', quote: 'ok' }, U3: { by: 'user', quote: 'ok' } },
    stages: {
      S0: { status: 'done' },
      S1: { status: 'done' },
      S2: { status: 'done' },
      S3: { status: 'done' },
      S4: { status: 'done' },
      S5: { status: 'active', attempt: 1 },
    },
    reviews: {},
    loops: {},
    revisions: 0,
    blocked: null,
  }
  writeFileSync(join(dir, '.run', 'state.json'), `${JSON.stringify(state, null, 2)}\n`, 'utf8')
}

function makeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'docwrite-desktop-'))
  const dir = join(root, 'projects', '测试')
  writeProjectState(dir, '测试')
  return { root, dir }
}

/** 在仓库自己的 projects/ 下建一个临时项目，供真实 CLI 测试使用；结束后删除。 */
function makeRepoProject(name = '__cli_test__') {
  const root = process.cwd()
  const dir = join(root, 'projects', name)
  writeProjectState(dir, name)
  return { root, dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

function makeCtx({
  realSubprocess = false,
  answer = { selected: ['合格，可以进入下一步'] },
  sessionCwd = null,
  sessionCwds = null,
} = {}) {
  const tools = []
  const guards = []
  const routes = []
  const questions = []
  const ctx = {
    tools: {
      register(definition) {
        tools.push(definition)
        return () => {}
      },
      guard(guard) {
        guards.push(guard)
        return () => {}
      },
    },
    subprocess: {
      async resolveExecutable() {
        return process.execPath
      },
      spawn(spec) {
        if (!realSubprocess) throw new Error('subprocess.spawn should not be called by this test')
        const child = spawn(spec.argv[0], spec.argv.slice(1), {
          cwd: spec.cwd,
          env: spec.env,
          stdio: ['ignore', 'pipe', 'pipe'],
        })
        let stdout = ''
        let stderr = ''
        child.stdout.on('data', (chunk) => {
          stdout += chunk
        })
        child.stderr.on('data', (chunk) => {
          stderr += chunk
        })
        const done = new Promise((resolve) => {
          child.on('close', (exitCode, signal) => resolve({ exitCode, signal }))
        })
        return {
          done,
          collected: {
            stdout: { readFrom: () => ({ text: stdout, nextOffset: stdout.length, lossy: false }) },
            stderr: { readFrom: () => ({ text: stderr, nextOffset: stderr.length, lossy: false }) },
          },
          terminate() {
            child.kill()
          },
        }
      },
    },
    webServer: {
      register(route) {
        routes.push(route)
        return () => {}
      },
    },
    userQuestions: {
      async ask(request) {
        questions.push(request)
        return {
          answers: [
            {
              id: answer.id ?? 'docwrite-visual-check',
              selected: answer.selected,
              ...(answer.custom === undefined ? {} : { custom: answer.custom }),
            },
          ],
        }
      },
    },
    effect(callback) {
      const disposer = callback()
      return typeof disposer === 'function' ? disposer : () => {}
    },
    get(name) {
      return name === 'subagents' ? ctx.subagents : undefined
    },
  }
  const roots = sessionCwds ?? (sessionCwd ? [sessionCwd] : [])
  if (roots.length > 0) {
    ctx.workingDirectory = {
      get: () => roots[0],
      ensure: async () => roots[0],
    }
    ctx.sessions = {
      get: () => ({ header: { cwd: roots[0] } }),
      list: () => roots.map((cwd) => ({ header: { cwd } })),
    }
  }
  return { ctx, tools, guards, routes, questions }
}

test('desktop Host 插件：注册 16 个 docwrite 工具与六条路由', () => {
  const { root, dir } = makeRoot()
  try {
    const { ctx, tools, routes } = makeCtx()
    apply(ctx, { root })
    assert.deepEqual(
      tools.map((tool) => tool.name),
      [
        'docwrite_init',
        'docwrite_constraints',
        'docwrite_status',
        'docwrite_next',
        'docwrite_stage_enter',
        'docwrite_stage_done',
        'docwrite_approve',
        'docwrite_u_confirm',
        'docwrite_review_open',
        'docwrite_review_submit',
        'docwrite_review_extend',
        'docwrite_visual_check',
        'docwrite_force_pause_review',
        'docwrite_block',
        'docwrite_verify',
        'docwrite_deliver',
      ],
    )
    assert.equal(routes.length, 6)
    assert.deepEqual(
      routes.map((route) => route.path).sort(),
      [
        '/docwrite/archive',
        '/docwrite/mode',
        '/docwrite/presets',
        '/docwrite/state',
        '/docwrite/update',
        '/docwrite/update/apply',
      ],
    )
    const stateRoute = routes.find((route) => route.path === '/docwrite/state')

    const response = {
      statusCode: 0,
      headers: {},
      body: '',
      setHeader(name, value) {
        this.headers[name] = value
      },
      end(body) {
        this.body = body
      },
    }
    stateRoute.handler({ url: '/docwrite/state' }, response)
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.ok, true)
    assert.equal(payload.projects.length, 1)
    assert.equal(payload.projects[0].project, '测试')
    assert.equal(payload.projects[0].current, 'S5')
    assert.equal(payload.projects[0].pendingApproval, null)
    assert.equal(payload.projects[0].stages.length, 12)
    assert.equal(payload.projects[0].stages[8].id, 'S8')
    assert.equal(payload.projects[0].stages[8].status, 'pending')
    assert.ok(dir)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：归档/恢复项目只改 panel.json', async () => {
  const { root, dir } = makeRoot()
  try {
    const { ctx, routes } = makeCtx()
    apply(ctx, { root })
    const archiveRoute = routes.find((route) => route.path === '/docwrite/archive')
    const response = {
      statusCode: 0,
      headers: {},
      body: '',
      setHeader(name, value) {
        this.headers[name] = value
      },
      end(body) {
        this.body = body
      },
    }

    await archiveRoute.handler(
      { method: 'POST', body: JSON.stringify({ root, project: '测试', archived: true }) },
      response,
    )
    assert.equal(response.statusCode, 200)
    assert.equal(JSON.parse(response.body).archived, true)
    const meta = JSON.parse(readFileSync(join(dir, '.run', 'panel.json'), 'utf8'))
    assert.equal(meta.archived, true)
    assert.equal(meta.archivedBy, 'user')

    const stateRoute = routes.find((route) => route.path === '/docwrite/state')
    const stateResponse = { ...response, statusCode: 0, body: '' }
    stateRoute.handler({ url: '/docwrite/state' }, stateResponse)
    assert.equal(JSON.parse(stateResponse.body).projects[0].archived, true)

    await archiveRoute.handler(
      { method: 'POST', body: JSON.stringify({ root, project: '测试', archived: false }) },
      response,
    )
    assert.equal(response.statusCode, 200)
    assert.equal(JSON.parse(response.body).archived, false)
    assert.equal(JSON.parse(readFileSync(join(dir, '.run', 'panel.json'), 'utf8')).archived, false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：/docwrite/update 比较 GitHub 最新 Release', async () => {
  const { root } = makeRoot()
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      tag_name: 'v9.9.9',
      name: 'future release',
      html_url: 'https://example.test/releases/v9.9.9',
      published_at: '2026-11-04T00:00:00Z',
      body: 'future notes',
    }),
  })
  try {
    const { ctx, routes } = makeCtx()
    apply(ctx, { root })
    const route = routes.find((entry) => entry.path === '/docwrite/update')
    const response = {
      statusCode: 0,
      headers: {},
      body: '',
      setHeader(name, value) {
        this.headers[name] = value
      },
      end(body) {
        this.body = body
      },
    }
    await route.handler({}, response)
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.equal(payload.ok, true)
    assert.equal(payload.latest, '9.9.9')
    assert.equal(payload.updateAvailable, true)
    assert.match(payload.current, /^\d+\.\d+\.\d+$/)
    assert.equal(payload.url, 'https://example.test/releases/v9.9.9')
  } finally {
    globalThis.fetch = originalFetch
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：文档修改模式路由保存 1–5', async () => {
  const { root } = makeRoot()
  const modeFile = join(tmpdir(), `docwrite-modes-${process.pid}-${Date.now()}.json`)
  process.env.DOCWRITE_MODE_FILE = modeFile
  try {
    const { ctx, routes } = makeCtx({ sessionCwd: root })
    ctx.sessions.get = () => ({ header: { cwd: root, agentPreset: 'docwrite' } })
    apply(ctx, { root, mode: 'panel' })
    const route = routes.find((entry) => entry.path === '/docwrite/mode')
    const response = () => ({
      statusCode: 0,
      headers: {},
      body: '',
      setHeader(name, value) {
        this.headers[name] = value
      },
      end(body) {
        this.body = body
      },
    })

    let res = response()
    await route.handler({ method: 'GET', url: '/docwrite/mode?session=session-1' }, res)
    assert.equal(res.statusCode, 200)
    assert.equal(JSON.parse(res.body).mode, 1)

    res = response()
    await route.handler(
      {
        method: 'POST',
        url: '/docwrite/mode',
        body: JSON.stringify({ session: 'session-1', mode: 4 }),
      },
      res,
    )
    assert.equal(JSON.parse(res.body).mode, 4)

    res = response()
    await route.handler({ method: 'GET', url: '/docwrite/mode?session=session-1' }, res)
    assert.equal(JSON.parse(res.body).mode, 4)

    res = response()
    await route.handler(
      {
        method: 'POST',
        url: '/docwrite/mode',
        body: JSON.stringify({ session: 'session-1', mode: 9 }),
      },
      res,
    )
    assert.equal(res.statusCode, 400)
  } finally {
    delete process.env.DOCWRITE_MODE_FILE
    rmSync(root, { recursive: true, force: true })
    rmSync(modeFile, { force: true })
  }
})

test('desktop 插件：面板入口不注册工具，预设入口不注册路由', () => {
  const { root } = makeRoot()
  try {
    const panelCtx = makeCtx()
    apply(panelCtx.ctx, { root, mode: 'panel' })
    assert.equal(panelCtx.tools.length, 0)
    assert.equal(panelCtx.guards.length, 0)
    assert.equal(panelCtx.routes.length, 6)

    const presetCtx = makeCtx({ sessionCwd: root })
    delete presetCtx.ctx.webServer
    applyPreset(presetCtx.ctx, { root })
    assert.equal(presetCtx.tools.length, 16)
    assert.equal(presetCtx.guards.length, 1)
    assert.equal(presetCtx.routes.length, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：S8 前拒绝 docx/pptx 写入，stage done 只能完成当前阶段', () => {
  const { root } = makeRoot()
  try {
    const { ctx, guards } = makeCtx()
    apply(ctx, { root })
    assert.equal(guards.length, 1)
    const guard = guards[0]

    const docx = join(root, 'projects', '测试', 'build', '论文.docx')
    const denied = guard({ name: 'write', arguments: { path: docx } })
    assert.match(denied, /强制流程机/)
    assert.match(denied, /S5/)

    assert.equal(guard({ name: 'write', arguments: { path: join(root, 'projects', '测试', 'notes.md') } }), undefined)
    assert.equal(guard({ name: 'read', arguments: { path: docx } }), undefined)

    assert.match(
      guard({ name: 'docwrite_stage_done', arguments: { stage: 'S6', project: '测试' } }),
      /当前阶段是 S5/,
    )
    assert.equal(
      guard({ name: 'docwrite_stage_done', arguments: { stage: 'S5', project: '测试' } }),
      undefined,
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：status 工具省略 project 时返回全部项目快照', async () => {
  const { root } = makeRoot()
  try {
    const { ctx, tools } = makeCtx()
    apply(ctx, { root })
    const status = tools.find((tool) => tool.name === 'docwrite_status')
    const value = await status.execute({}, { signal: new AbortController().signal })
    assert.equal(value.ok, true)
    assert.equal(value.projects[0].project, '测试')
    const content = status.output.render({}, value)
    assert.equal(content[0].type, 'text')
    assert.match(content[0].text, /文档工坊/)
    assert.match(content[0].text, /S5 初稿/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

function patchReview(dir, review) {
  const path = join(dir, '.run', 'state.json')
  const state = JSON.parse(readFileSync(path, 'utf8'))
  state.reviews = { [review.stage]: review }
  writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
}

test('desktop Host 插件：review_extend 必须用户允许，并按预算追加', async () => {
  const { root, dir } = makeRoot()
  try {
    const { ctx, tools, questions } = makeCtx({
      realSubprocess: true,
      sessionCwd: root,
      answer: { id: 'docwrite-review-extend', selected: ['允许，加 1 轮'] },
    })
    apply(ctx, {})
    patchReview(dir, { id: 'S6-old', stage: 'S6', status: 'submitted', round: 3, extraRounds: 0 })
    const tool = tools.find((entry) => entry.name === 'docwrite_review_extend')
    const value = await tool.execute(
      { stage: 'S6', reason: '复核这一轮的 6 条修改' },
      { agent: { id: 'agent-1' }, signal: new AbortController().signal },
    )
    assert.equal(value.extended, true)
    assert.equal(value.limit, 4)
    assert.equal(value.quote, '允许，加 1 轮')
    assert.equal(questions.length, 1)
    assert.match(questions[0].questions[0].question, /S6 已开 3 轮/)

    const state = JSON.parse(readFileSync(join(dir, '.run', 'state.json'), 'utf8'))
    assert.equal(state.reviews.S6.extraRounds, 1)
    assert.equal(state.reviews.S6.extensions.at(-1).quote, '允许，加 1 轮')
    assert.equal(state.reviews.S6.extensions.at(-1).reason, '复核这一轮的 6 条修改')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：review_extend 在用户拒绝 / 未到上限 / 未提交时都不追加', async () => {
  const { root, dir } = makeRoot()
  try {
    const { ctx, tools } = makeCtx({
      realSubprocess: true,
      sessionCwd: root,
      answer: { id: 'docwrite-review-extend', selected: ['不增加，按现有评审结论处理'] },
    })
    apply(ctx, {})
    const tool = tools.find((entry) => entry.name === 'docwrite_review_extend')
    const context = { agent: { id: 'agent-1' }, signal: new AbortController().signal }

    patchReview(dir, { id: 'S6-old', stage: 'S6', status: 'submitted', round: 3, extraRounds: 0 })
    const declined = await tool.execute({ stage: 'S6', reason: '想再评一次' }, context)
    assert.equal(declined.extended, false)
    assert.equal(declined.reason, 'user-declined')

    patchReview(dir, { id: 'S6-old', stage: 'S6', status: 'submitted', round: 1, extraRounds: 0 })
    const below = await tool.execute({ stage: 'S6', reason: '想再评一次' }, context)
    assert.equal(below.extended, false)
    assert.equal(below.reason, 'below-cap')

    patchReview(dir, { id: 'S6-old', stage: 'S6', status: 'open', round: 3, extraRounds: 0 })
    const open = await tool.execute({ stage: 'S6', reason: '想再评一次' }, context)
    assert.equal(open.extended, false)
    assert.equal(open.reason, 'open-review')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：visual_check 展示产物并返回用户验收结论', async () => {
  const { root } = makeRoot()
  const draft = join(root, 'projects', '测试', 'draft.md')
  writeFileSync(draft, '# 测试初稿\n\n第一段内容。\n', 'utf8')
  try {
    const passCtx = makeCtx()
    apply(passCtx.ctx, { root })
    const passTool = passCtx.tools.find((tool) => tool.name === 'docwrite_visual_check')
    const pass = await passTool.execute(
      { project: '测试' },
      { agent: { id: 'agent-1' }, callId: 'call-1', signal: new AbortController().signal },
    )
    assert.equal(pass.verdict, 'pass')
    assert.match(pass.summary, /S5 初稿/)
    assert.match(pass.summary, /draft\.md/)
    assert.match(pass.summary, /第一段内容/)
    assert.equal(passCtx.questions.length, 1)
    assert.equal(passCtx.questions[0].wait.callId, 'call-1')
    assert.match(passCtx.questions[0].questions[0].detail, /📊 进度/)
    assert.equal(passCtx.questions[0].questions[0].options.length, 3)

    const reviseCtx = makeCtx({ answer: { selected: ['需要修改'], custom: '第二章需要补充数据' } })
    apply(reviseCtx.ctx, { root })
    const reviseTool = reviseCtx.tools.find((tool) => tool.name === 'docwrite_visual_check')
    const revise = await reviseTool.execute(
      { project: '测试' },
      { agent: { id: 'agent-1' }, signal: new AbortController().signal },
    )
    assert.equal(revise.verdict, 'revise')
    assert.equal(revise.feedback, '第二章需要补充数据')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：无 root 配置时按会话工作区运行', async () => {
  const { root } = makeRoot()
  try {
    const { ctx, tools, routes, guards } = makeCtx({ sessionCwd: root })
    apply(ctx, {})

    const status = tools.find((tool) => tool.name === 'docwrite_status')
    const value = await status.execute({}, { agent: { id: 'agent-1' }, signal: new AbortController().signal })
    assert.equal(value.root, root)
    assert.equal(value.projects[0].project, '测试')

    const stateRoute = routes.find((route) => route.path === '/docwrite/state')
    const response = {
      statusCode: 0,
      headers: {},
      body: '',
      setHeader(name, headerValue) {
        this.headers[name] = headerValue
      },
      end(body) {
        this.body = body
      },
    }
    stateRoute.handler({ url: `/docwrite/state?root=${encodeURIComponent(root)}` }, response)
    assert.equal(response.statusCode, 200)
    assert.equal(JSON.parse(response.body).root, root)

    const denied = guards[0]({
      name: 'write',
      arguments: { path: join(root, 'projects', '测试', 'build', '论文.docx') },
      agent: { id: 'agent-1' },
    })
    assert.match(denied, /强制流程机/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop 插件：模式 4 自动验收并可用强制暂停审阅', async () => {
  const { root } = makeRoot()
  const modeFile = join(tmpdir(), `docwrite-modes-${process.pid}-${Date.now()}-2.json`)
  process.env.DOCWRITE_MODE_FILE = modeFile
  try {
    const { ctx, tools, questions } = makeCtx({ sessionCwd: root })
    applyPreset(ctx, { root })
    const visual = tools.find((tool) => tool.name === 'docwrite_visual_check')
    const force = tools.find((tool) => tool.name === 'docwrite_force_pause_review')
    const exec = { agent: { id: 'mode-session' }, signal: new AbortController().signal, callId: 'call-1' }
    const tooLow = await force.execute({ project: '测试', reason: 'test' }, exec)
    assert.equal(tooLow.ok, false)
    assert.equal(tooLow.reason, 'mode-too-low')
    setSessionMode('mode-session', 4)

    const result = await visual.execute({ project: '测试' }, exec)
    assert.equal(result.auto, true)
    assert.equal(result.mode, 4)
    assert.match(result.notice, /自动审批通过/)
    assert.equal(questions.length, 0)

    const paused = await force.execute({ project: '测试', reason: '需要用户确认降重结果' }, exec)
    assert.equal(paused.ok, true)
    assert.equal(paused.mode, 4)
    assert.equal(questions.length, 1)

    setSessionMode('mode-session', 5)
    const skipped = await force.execute({ project: '测试', reason: '模式 5 强制问询' }, exec)
    assert.equal(skipped.ok, true)
    assert.equal(skipped.auto, true)
    assert.match(skipped.notice, /自动审批通过/)
    assert.match(skipped.notice, /跳过/)
    assert.equal(questions.length, 1)
  } finally {
    delete process.env.DOCWRITE_MODE_FILE
    rmSync(root, { recursive: true, force: true })
    rmSync(modeFile, { force: true })
  }
})

test('desktop 插件：U 确认在模式 5 自动通过并返回通知', async () => {
  const { root } = makeRoot()
  const modeFile = join(tmpdir(), `docwrite-modes-${process.pid}-${Date.now()}-u.json`)
  process.env.DOCWRITE_MODE_FILE = modeFile
  try {
    const { ctx, tools, questions } = makeCtx({
      sessionCwd: root,
      realSubprocess: true,
      answer: { id: 'docwrite-u-confirm', selected: ['按现有范围降重'] },
    })
    applyPreset(ctx, { root })
    const confirm = tools.find((tool) => tool.name === 'docwrite_u_confirm')
    const exec = { agent: { id: 'u-session' }, signal: new AbortController().signal, callId: 'u-call' }

    setSessionMode('u-session', 5)
    const auto = await confirm.execute({ gate: 'U5', project: '测试' }, exec)
    assert.equal(auto.approved, true)
    assert.equal(auto.auto, true)
    assert.equal(auto.mode, 5)
    assert.match(auto.notice, /自动审批通过/)
    assert.match(auto.notice, /全自动许可/)
    assert.equal(questions.length, 0)

    setSessionMode('u-session', 1)
    const manual = await confirm.execute({ gate: 'U5', project: '测试' }, exec)
    assert.equal(manual.approved, true)
    assert.equal(manual.auto, false)
    assert.equal(questions.length, 1)
  } finally {
    delete process.env.DOCWRITE_MODE_FILE
    rmSync(root, { recursive: true, force: true })
    rmSync(modeFile, { force: true })
  }
})

test('desktop 插件：docwrite_block 需子代理确认后才 block', async () => {
  const { root } = makeRoot()
  const modeFile = join(tmpdir(), `docwrite-modes-${process.pid}-${Date.now()}-b.json`)
  process.env.DOCWRITE_MODE_FILE = modeFile
  try {
    const { ctx, tools, questions } = makeCtx({ sessionCwd: root, realSubprocess: true })
    let startedSpec = null
    ctx.subagents = {
      async startActivation(spec) {
        startedSpec = spec
        return {
          childId: 'block-review-child',
          name: 'block-review',
          result: Promise.resolve({
            output: [
              {
                type: 'text',
                text: JSON.stringify({ canContinue: false, reason: '所有来源都缺失，无法继续' }),
              },
            ],
            stopReason: 'completed',
          }),
        }
      },
    }
    applyPreset(ctx, { root })
    const blockTool = tools.find((tool) => tool.name === 'docwrite_block')
    setSessionMode('block-session', 3)
    const tooLow = await blockTool.execute(
      { project: '测试', reason: 'test' },
      { agent: { id: 'block-session' }, signal: new AbortController().signal, callId: 'block-low' },
    )
    assert.equal(tooLow.blocked, false)
    assert.equal(tooLow.reason, 'mode-too-low')

    setSessionMode('block-session', 4)
    const result = await blockTool.execute(
      { project: '测试', reason: '所有来源都缺失' },
      {
        agent: { id: 'block-session' },
        signal: new AbortController().signal,
        callId: 'block-call',
      },
    )
    assert.equal(result.ok, true)
    assert.equal(result.blocked, true)
    assert.equal(result.stop, true)
    assert.equal(result.confirmed, true)
    assert.match(result.reviewerReason, /无法继续/)
    assert.equal(startedSpec.provider, 'spawn')
    assert.equal(startedSpec.parent.id, 'block-session')
    assert.ok(Array.isArray(startedSpec.prompt))
    assert.equal(startedSpec.request, undefined)
    assert.ok(questions.length >= 1)
    const state = JSON.parse(readFileSync(join(root, 'projects', '测试', '.run', 'state.json'), 'utf8'))
    assert.equal(state.blocked.reason, '所有来源都缺失')
    assert.equal(state.blocked.by, 'subagent')
  } finally {
    delete process.env.DOCWRITE_MODE_FILE
    rmSync(root, { recursive: true, force: true })
    rmSync(modeFile, { force: true })
  }
})

test('desktop Host 插件：无 root 时聚合所有活会话工作区', () => {
  const first = makeRoot()
  const second = makeRoot()
  writeProjectState(join(second.root, 'projects', '另一个'), '另一个')
  try {
    const { ctx, routes } = makeCtx({ sessionCwds: [first.root, second.root] })
    apply(ctx, {})
    const stateRoute = routes.find((route) => route.path === '/docwrite/state')
    const response = {
      statusCode: 0,
      headers: {},
      body: '',
      setHeader(name, headerValue) {
        this.headers[name] = headerValue
      },
      end(body) {
        this.body = body
      },
    }
    stateRoute.handler({ url: '/docwrite/state' }, response)
    assert.equal(response.statusCode, 200)
    const payload = JSON.parse(response.body)
    assert.deepEqual(payload.roots, [first.root, second.root])
    assert.equal(payload.projects.length, 3)
    assert.ok(payload.projects.every((project) => typeof project.workspace === 'string'))
    assert.equal(
      payload.projects.find((project) => project.project === '另一个').workspace,
      second.root,
    )
  } finally {
    rmSync(first.root, { recursive: true, force: true })
    rmSync(second.root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：docwrite_init 在当前工作区创建项目', async () => {
  const { root } = makeRoot()
  try {
    const { ctx, tools } = makeCtx({ realSubprocess: true, sessionCwd: root })
    apply(ctx, {})
    const init = tools.find((tool) => tool.name === 'docwrite_init')
    const value = await init.execute(
      { name: '新项目', scope: 'full' },
      { agent: { id: 'agent-1' }, signal: new AbortController().signal },
    )
    assert.equal(value.ok, true)
    assert.ok(existsSync(join(root, 'projects', '新项目', '.run', 'state.json')))
    assert.ok(existsSync(join(root, '.dsh', 'skills', 'docwrite-constraints', 'SKILL.md')))
    assert.ok(value.skillsCopied >= 1)
    assert.ok(!existsSync(join(root, 'projects', '新项目', 'build', 'x.docx')))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：constraints 工具返回模板并通过检查', async () => {
  const { root } = makeRoot()
  try {
    const { ctx, tools } = makeCtx({ realSubprocess: true, sessionCwd: root })
    apply(ctx, {})
    const tool = tools.find((entry) => entry.name === 'docwrite_constraints')
    const context = { agent: { id: 'agent-1' }, signal: new AbortController().signal }

    const template = await tool.execute({ action: 'template', project: '测试' }, context)
    assert.ok(template.template.items.length > 0)
    assert.ok(template.template.items[0].source)
    assert.ok(template.skillsCopied >= 1)
    assert.ok(existsSync(join(root, '.dsh', 'skills', 'docwrite-constraints', 'SKILL.md')))

    const init = await tool.execute({ action: 'init', project: '测试' }, context)
    assert.equal(init.ok, true)

    const check = await tool.execute({ action: 'check', project: '测试' }, context)
    assert.equal(check.ok, true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：工作区没有 CLI 时使用插件包内 CLI', async () => {
  const { root } = makeRoot()
  try {
    const { ctx, tools } = makeCtx({ realSubprocess: true, sessionCwd: root })
    apply(ctx, {})
    const next = tools.find((tool) => tool.name === 'docwrite_next')
    const value = await next.execute(
      { project: '测试' },
      { agent: { id: 'agent-1' }, signal: new AbortController().signal },
    )
    assert.equal(value.project, '测试')
    assert.equal(typeof value.stage, 'string')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('desktop Host 插件：status/next 通过真实 CLI 返回 JSON', async () => {
  const { root, cleanup } = makeRepoProject()
  try {
    const { ctx, tools } = makeCtx({ realSubprocess: true })
    apply(ctx, { root })

    const status = tools.find((tool) => tool.name === 'docwrite_status')
    const statusValue = await status.execute(
      { project: '__cli_test__' },
      { signal: new AbortController().signal },
    )
    assert.equal(statusValue.project, '__cli_test__')
    assert.equal(statusValue.stages.length, 12)
    assert.equal(statusValue.stages[0].id, 'S0')

    const next = tools.find((tool) => tool.name === 'docwrite_next')
    const nextValue = await next.execute(
      { project: '__cli_test__' },
      { signal: new AbortController().signal },
    )
    assert.equal(nextValue.project, '__cli_test__')
    assert.ok('stage' in nextValue)
    assert.ok('pendingApproval' in nextValue)
  } finally {
    cleanup()
  }
})
