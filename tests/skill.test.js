import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { readSkill, installSkill, TARGETS } from '../src/cli/skill.js'

test('the skill follows the Agent Skills format and has no tool-specific placeholders', () => {
  const skill = readSkill()
  assert.match(skill.frontmatter, /^name: write-slides$/m)
  assert.match(skill.frontmatter, /^description: .+/m)
  assert.ok(!skill.body.includes('$ARGUMENTS'))
  assert.ok(skill.body.includes('mdeck list layouts'))
  assert.ok(skill.body.includes('mdeck check'))
})

test('every assistant gets the same Agent Skills SKILL.md in its own folder', () => {
  const home = mkdtempSync(resolve(tmpdir(), 'mdeck-home-'))
  const cwd = mkdtempSync(resolve(tmpdir(), 'mdeck-project-'))
  const skill = readSkill()
  const results = Object.keys(TARGETS).map(target => installSkill(target, { home, cwd, skill }))
  assert.deepEqual(results.map(r => [r.target, r.scope]), [['claude', 'home'], ['codex', 'home'], ['cursor', 'home'], ['copilot', 'home'], ['gemini', 'home']])
  for (const result of results) {
    assert.equal(readFileSync(result.file, 'utf8'), skill.text, result.target)
  }
  assert.equal(installSkill('claude', { home, cwd, skill, project: true }).file, resolve(cwd, '.claude/skills/write-slides/SKILL.md'))
  assert.equal(installSkill('copilot', { home, cwd, skill, project: true }).file, resolve(cwd, '.github/skills/write-slides/SKILL.md'))
  assert.equal(installSkill('gemini', { home, cwd, skill, project: true }).file, resolve(cwd, '.gemini/skills/write-slides/SKILL.md'))
  assert.throws(() => installSkill('vim', { home, cwd, skill }), /Unknown assistant/)
})
