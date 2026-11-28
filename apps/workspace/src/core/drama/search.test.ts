import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import test from 'node:test';

async function applyBaseSchema(databaseFile: string) {
  const client = createClient({ url: `file:${databaseFile}` });
  const directory = join(process.cwd(), 'drizzle/sqlite');
  const files = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
  for (const name of files) {
    const sql = await readFile(join(directory, name), 'utf8');
    const statements = sql
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter(Boolean);
    for (const statement of statements) await client.execute(statement);
  }
  client.close();
}

test('saving a drama draft backfills an episode and makes script text searchable', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kaijing-search-'));
  const previous = process.env.BEATDESIGN_DATA_DIR;
  process.env.BEATDESIGN_DATA_DIR = dir;
  try {
    await applyBaseSchema(join(dir, 'local.db'));
    const { createProject } = await import('../projects/projects.ts');
    const { saveDramaDraft } = await import('./persist.ts');
    const { searchDrama } = await import('./search.ts');
    const { resetLocalDbForTests } = await import('../db/index.ts');

    const created = await createProject({ name: '搜索项目' });
    const saved = await saveDramaDraft(created.id, {
      script: {
        title: '雨夜对白',
        sourceKind: 'one_liner',
        sourceText: '一句雨夜',
        body: '女主站在巷口说：今晚不要回头。',
      },
      storyboard: {
        title: '第一版分镜',
        shots: [{ description: '巷口路灯', dialogue: '今晚不要回头', durationMs: 4000 }],
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    assert.ok(saved.draft.settings.currentEpisodeId);
    assert.equal(saved.draft.settings.mediaCloudEnabled, false);
    const hits = await searchDrama({ query: '不要回头', projectId: created.id });
    assert.ok(
      hits.some((hit) => hit.sourceKind === 'script' || hit.sourceKind === 'shot'),
      `expected searchable hits, got ${JSON.stringify(hits)}`
    );
    await resetLocalDbForTests();
  } finally {
    if (previous === undefined) delete process.env.BEATDESIGN_DATA_DIR;
    else process.env.BEATDESIGN_DATA_DIR = previous;
    await rm(dir, { recursive: true, force: true });
  }
});
