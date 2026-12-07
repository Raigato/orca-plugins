// Runs src/worker.ts's activate(orca) over a mock host against a real folder.
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as main from './worker'

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'md-explorer-'))
  for (const dir of ['docs/guides', 'node_modules/pkg', 'src']) mkdirSync(join(root, dir), { recursive: true })
  for (const file of ['README.md', 'docs/guides/Setup.MD', 'docs/notes.markdown', 'node_modules/pkg/README.md', 'src/index.ts'])
    writeFileSync(join(root, file), '# hi\n')
  return root
}

const context = { workspaceId: 'ctx-1', branch: 'main', displayName: 'demo', terminals: [] }

test('lists only Markdown files of the focused local workspace and opens one', async () => {
  const root = fixture()
  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write'],
    results: {
      'workspace.readContext': context,
      'workspace.list': {
        workspaces: [{ id: 'ws-1', kind: 'folder', name: 'demo', path: root, branch: 'main', hostId: 'local' }],
        truncated: false
      },
      'editor.open': { opened: true }
    }
  })
  const worker = await mountWorker(main, { host })
  try {
    const answer = await worker.request('md.list')
    assert.equal(answer.status, 'ok')
    if (answer.status !== 'ok') return
    assert.equal(answer.workspaceId, 'ws-1')
    assert.deepEqual(answer.files, ['docs/guides/Setup.MD', 'docs/notes.markdown', 'README.md'])

    assert.deepEqual(await worker.request('md.open', { workspaceId: 'ws-1', path: 'README.md' }), { opened: true })
    assert.deepEqual(host.callsOf('editor.open'), [{ workspaceId: 'ws-1', path: 'README.md' }])
    assert.deepEqual(worker.refusals, [])
  } finally {
    await worker.deactivate()
    rmSync(root, { recursive: true, force: true })
  }
})

test('reports when nothing is focused or the workspace is remote', async () => {
  const none = await mountWorker(main, {
    host: mockHost({ capabilities: ['workspace:read'], results: { 'workspace.readContext': null } })
  })
  assert.deepEqual(await none.request('md.list'), { status: 'no-workspace' })
  await none.deactivate()

  const remote = await mountWorker(main, {
    host: mockHost({
      capabilities: ['workspace:read'],
      results: {
        'workspace.readContext': context,
        'workspace.list': {
          workspaces: [{ id: 'ctx-1', kind: 'worktree', name: 'demo', path: '/srv/demo', branch: 'main', hostId: 'ssh:box' }],
          truncated: false
        }
      }
    })
  })
  const answer = await remote.request('md.list')
  assert.equal(answer.status, 'unsupported')
  await remote.deactivate()
})

test('in a Git repository, follows .gitignore', async () => {
  const root = fixture()
  mkdirSync(join(root, 'ignored'))
  writeFileSync(join(root, 'ignored/secret.md'), '# no\n')
  writeFileSync(join(root, '.gitignore'), 'ignored/\nnode_modules/\n')
  execFileSync('git', ['init', '-q'], { cwd: root })
  execFileSync('git', ['add', 'README.md'], { cwd: root })
  const host = mockHost({
    capabilities: ['workspace:read'],
    results: {
      'workspace.readContext': context,
      'workspace.list': {
        workspaces: [{ id: 'ctx-1', kind: 'worktree', name: 'demo', path: root, branch: 'main', hostId: 'local' }],
        truncated: false
      }
    }
  })
  const worker = await mountWorker(main, { host })
  try {
    const answer = await worker.request('md.list')
    assert.equal(answer.status, 'ok')
    if (answer.status === 'ok') {
      assert.deepEqual(answer.files, ['docs/guides/Setup.MD', 'docs/notes.markdown', 'README.md'])
      assert.deepEqual(answer.statuses, {
        'README.md': 'added',
        'docs/guides/Setup.MD': 'untracked',
        'docs/notes.markdown': 'untracked'
      })
    }

    // Committed, then edited: modified; a staged rename shows as renamed.
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root })
    git('add', 'docs')
    git('commit', '-q', '-m', 'init')
    writeFileSync(join(root, 'README.md'), '# changed\n')
    git('mv', 'docs/notes.markdown', 'docs/renamed notes.md')
    const later = await worker.request('md.list')
    if (later.status === 'ok') {
      assert.deepEqual(later.statuses, { 'README.md': 'modified', 'docs/renamed notes.md': 'renamed' })
    } else assert.fail(later.status)
  } finally {
    await worker.deactivate()
    rmSync(root, { recursive: true, force: true })
  }
})
