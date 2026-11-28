import { randomUUID } from 'node:crypto';

import { and, eq, isNull } from 'drizzle-orm';

import {
  canvasCardIndex,
  dramaCharacters,
  dramaEpisodeExports,
  dramaEpisodes,
  dramaProps,
  dramaScenes,
  dramaScripts,
  dramaShots,
  dramaTasks,
  projectCanvasState,
  projectTimelineState,
  timelineClipIndex,
} from '@/config/db/schema';
import { getSqliteClient } from '@/core/db/sqlite';
import { getDb } from '@/core/workspace-lib/db-adapter';

type Database = Awaited<ReturnType<typeof getDb>>;

export type DramaSearchHit = {
  projectId: string;
  episodeId: string | null;
  sourceKind: string;
  sourceId: string;
  title: string;
  snippet: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseDramaCard(cardId: string): { entityKind: string; entityId: string } | null {
  const match = /^drama:([a-z]+):(.+)$/.exec(cardId);
  if (!match) return null;
  return { entityKind: match[1]!, entityId: match[2]! };
}

export function extractCanvasCards(documentJson: unknown): Array<{
  cardId: string;
  kind: string;
  title: string;
  promptText: string;
  assetId: string | null;
  entityKind: string | null;
  entityId: string | null;
}> {
  const document = asRecord(documentJson);
  const cards = Array.isArray(document?.cards) ? document.cards : [];
  return cards.flatMap((item) => {
    const card = asRecord(item);
    if (!card || typeof card.id !== 'string') return [];
    const drama = parseDramaCard(card.id);
    const title =
      stringField(card.title) || stringField(card.name) || stringField(card.label);
    const promptText =
      stringField(card.prompt) ||
      stringField(card.text) ||
      stringField(card.submittedPrompt) ||
      stringField(asRecord(card.input)?.prompt);
    return [
      {
        cardId: card.id,
        kind: stringField(card.kind) || stringField(card.type),
        title,
        promptText,
        assetId: typeof card.assetId === 'string' ? card.assetId : null,
        entityKind: drama?.entityKind ?? null,
        entityId: drama?.entityId ?? null,
      },
    ];
  });
}

export function extractTimelineClips(documentJson: unknown): Array<{
  clipId: string;
  trackId: string;
  trackKind: string;
  name: string;
  captionText: string;
  assetId: string | null;
  startMs: number | null;
  durationMs: number | null;
}> {
  const document = asRecord(documentJson);
  const tracks = Array.isArray(document?.tracks) ? document.tracks : [];
  const rows: Array<{
    clipId: string;
    trackId: string;
    trackKind: string;
    name: string;
    captionText: string;
    assetId: string | null;
    startMs: number | null;
    durationMs: number | null;
  }> = [];
  for (const trackValue of tracks) {
    const track = asRecord(trackValue);
    if (!track) continue;
    const clips = Array.isArray(track.clips) ? track.clips : [];
    for (const clipValue of clips) {
      const clip = asRecord(clipValue);
      if (!clip || typeof clip.id !== 'string') continue;
      const start = typeof clip.startTime === 'number' ? Math.round(clip.startTime * 1000) : null;
      const duration = typeof clip.duration === 'number' ? Math.round(clip.duration * 1000) : null;
      rows.push({
        clipId: clip.id,
        trackId: stringField(clip.trackId) || stringField(track.id),
        trackKind: stringField(track.kind),
        name: stringField(clip.name),
        captionText: stringField(clip.text),
        assetId: typeof clip.assetId === 'string' ? clip.assetId : null,
        startMs: start,
        durationMs: duration,
      });
    }
  }
  return rows;
}

async function replaceFts(
  db: Database,
  rows: Array<{
    projectId: string;
    episodeId: string | null;
    sourceKind: string;
    sourceId: string;
    title: string;
    body: string;
  }>
) {
  const client = getSqliteClient();
  if (!client) return;
  const projectId = rows[0]?.projectId;
  if (projectId) {
    await client.execute({
      sql: 'DELETE FROM drama_search WHERE project_id = ?',
      args: [projectId],
    });
  }
  for (const row of rows) {
    if (!row.title && !row.body) continue;
    await client.execute({
      sql: `INSERT INTO drama_search (project_id, episode_id, source_kind, source_id, title, body)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [row.projectId, row.episodeId, row.sourceKind, row.sourceId, row.title, row.body],
    });
  }
}

export async function rebuildProjectSearch(projectId: string, db?: Database): Promise<void> {
  const database = db ?? (await getDb());
  const episode = await database
    .select({ id: dramaEpisodes.id })
    .from(dramaEpisodes)
    .where(and(eq(dramaEpisodes.projectId, projectId), isNull(dramaEpisodes.deletedAt)))
    .limit(1);
  const episodeId = episode[0]?.id ?? null;

  await database.delete(canvasCardIndex).where(eq(canvasCardIndex.projectId, projectId));
  await database.delete(timelineClipIndex).where(eq(timelineClipIndex.projectId, projectId));

  const canvasRows = await database
    .select({ documentJson: projectCanvasState.documentJson })
    .from(projectCanvasState)
    .where(eq(projectCanvasState.projectId, projectId))
    .limit(1);
  const canvasCards = extractCanvasCards(canvasRows[0]?.documentJson);
  if (canvasCards.length) {
    await database.insert(canvasCardIndex).values(
      canvasCards.map((card) => ({
        id: randomUUID(),
        projectId,
        ...card,
      }))
    );
  }

  const timelineRows = await database
    .select({ documentJson: projectTimelineState.documentJson })
    .from(projectTimelineState)
    .where(eq(projectTimelineState.projectId, projectId))
    .limit(1);
  const clips = extractTimelineClips(timelineRows[0]?.documentJson);
  if (clips.length) {
    await database.insert(timelineClipIndex).values(
      clips.map((clip) => ({
        id: randomUUID(),
        projectId,
        ...clip,
      }))
    );
  }

  const fts: Array<{
    projectId: string;
    episodeId: string | null;
    sourceKind: string;
    sourceId: string;
    title: string;
    body: string;
  }> = [];

  const scripts = await database
    .select()
    .from(dramaScripts)
    .where(and(eq(dramaScripts.projectId, projectId), isNull(dramaScripts.deletedAt)));
  for (const row of scripts) {
    fts.push({
      projectId,
      episodeId: row.episodeId ?? episodeId,
      sourceKind: 'script',
      sourceId: row.id,
      title: row.title,
      body: `${row.sourceText}\n${row.body}`,
    });
  }

  for (const [sourceKind, table] of [
    ['character', dramaCharacters],
    ['scene', dramaScenes],
    ['prop', dramaProps],
  ] as const) {
    const rows = await database
      .select()
      .from(table)
      .where(and(eq(table.projectId, projectId), isNull(table.deletedAt)));
    for (const row of rows) {
      fts.push({
        projectId,
        episodeId,
        sourceKind,
        sourceId: row.id,
        title: row.name,
        body: `${row.description}\n${row.visualNotes}`,
      });
    }
  }

  const shots = await database
    .select()
    .from(dramaShots)
    .where(and(eq(dramaShots.projectId, projectId), isNull(dramaShots.deletedAt)));
  for (const row of shots) {
    fts.push({
      projectId,
      episodeId,
      sourceKind: 'shot',
      sourceId: row.id,
      title: row.description,
      body: [row.dialogue, row.imagePrompt, row.videoPrompt].filter(Boolean).join('\n'),
    });
  }

  const exports = await database
    .select()
    .from(dramaEpisodeExports)
    .where(and(eq(dramaEpisodeExports.projectId, projectId), isNull(dramaEpisodeExports.deletedAt)));
  for (const row of exports) {
    fts.push({
      projectId,
      episodeId: row.episodeId ?? episodeId,
      sourceKind: 'export',
      sourceId: row.id,
      title: row.title,
      body: row.title,
    });
  }

  const tasks = await database
    .select()
    .from(dramaTasks)
    .where(and(eq(dramaTasks.projectId, projectId), isNull(dramaTasks.deletedAt)));
  for (const row of tasks) {
    fts.push({
      projectId,
      episodeId: row.episodeId ?? episodeId,
      sourceKind: 'task',
      sourceId: row.id,
      title: row.label,
      body: row.errorMessage ?? '',
    });
  }

  for (const card of canvasCards) {
    fts.push({
      projectId,
      episodeId,
      sourceKind: 'canvas_card',
      sourceId: card.cardId,
      title: card.title,
      body: card.promptText,
    });
  }
  for (const clip of clips) {
    fts.push({
      projectId,
      episodeId,
      sourceKind: 'timeline_clip',
      sourceId: clip.clipId,
      title: clip.name,
      body: clip.captionText,
    });
  }

  await replaceFts(database, fts.length ? fts : [{ projectId, episodeId, sourceKind: '_empty', sourceId: projectId, title: '', body: '' }]);
}

export async function searchDrama(input: {
  query: string;
  projectId?: string;
  limit?: number;
}): Promise<DramaSearchHit[]> {
  const query = input.query.trim();
  if (!query) return [];
  const db = await getDb();
  const client = getSqliteClient();
  if (!client) return [];
  const escaped = query.replace(/"/g, '""');
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const like = `%${query.replace(/%/g, '').replace(/_/g, '')}%`;
  const sql = input.projectId
    ? `SELECT project_id, episode_id, source_kind, source_id, title,
              snippet(drama_search, 5, '', '', '…', 16) AS snippet
       FROM drama_search
       WHERE project_id = ?
         AND (drama_search MATCH ? OR title LIKE ? OR body LIKE ?)
       LIMIT ?`
    : `SELECT project_id, episode_id, source_kind, source_id, title,
              snippet(drama_search, 5, '', '', '…', 16) AS snippet
       FROM drama_search
       WHERE drama_search MATCH ? OR title LIKE ? OR body LIKE ?
       LIMIT ?`;
  const args = input.projectId
    ? [input.projectId, escaped, like, like, limit]
    : [escaped, like, like, limit];
  try {
    const result = await client.execute({ sql, args });
    return result.rows.map((row) => ({
      projectId: String(row.project_id ?? ''),
      episodeId: row.episode_id ? String(row.episode_id) : null,
      sourceKind: String(row.source_kind ?? ''),
      sourceId: String(row.source_id ?? ''),
      title: String(row.title ?? ''),
      snippet: String(row.snippet ?? row.title ?? ''),
    }));
  } catch {
    const fallback = await client.execute({
      sql: input.projectId
        ? `SELECT project_id, episode_id, source_kind, source_id, title, body
           FROM drama_search WHERE project_id = ? AND (title LIKE ? OR body LIKE ?) LIMIT ?`
        : `SELECT project_id, episode_id, source_kind, source_id, title, body
           FROM drama_search WHERE title LIKE ? OR body LIKE ? LIMIT ?`,
      args: input.projectId ? [input.projectId, like, like, limit] : [like, like, limit],
    });
    return fallback.rows.map((row) => ({
      projectId: String(row.project_id ?? ''),
      episodeId: row.episode_id ? String(row.episode_id) : null,
      sourceKind: String(row.source_kind ?? ''),
      sourceId: String(row.source_id ?? ''),
      title: String(row.title ?? ''),
      snippet: String(row.body ?? row.title ?? ''),
    }));
  }
}
