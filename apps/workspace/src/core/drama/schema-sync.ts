import { randomUUID } from 'node:crypto';

import { and, eq, isNull } from 'drizzle-orm';

import {
  dramaCharacters,
  dramaEntityMedia,
  dramaEpisodes,
  dramaProjects,
  dramaProps,
  dramaScenes,
  dramaScripts,
  dramaShotReferences,
  dramaShots,
  dramaStoryboards,
} from '@/config/db/schema';
import { onDatabaseTransactionCommitted, currentDatabaseTransaction } from '@/core/db/transaction-context';
import { getDb } from '@/core/workspace-lib/db-adapter';
import { rebuildProjectSearch } from '@/core/drama/search';

type Database = Awaited<ReturnType<typeof getDb>>;

export async function ensureProjectEpisode(
  db: Database,
  projectId: string,
  pointer: {
    currentScriptId?: string | null;
    currentStoryboardId?: string | null;
    currentEpisodeId?: string | null;
    episodeStatus?: string | null;
    completedAt?: Date | null;
  } | null
): Promise<string> {
  if (pointer?.currentEpisodeId) {
    const existing = await db
      .select({ id: dramaEpisodes.id })
      .from(dramaEpisodes)
      .where(and(eq(dramaEpisodes.id, pointer.currentEpisodeId), isNull(dramaEpisodes.deletedAt)))
      .limit(1);
    if (existing[0]) return existing[0].id;
  }
  const listed = await db
    .select({ id: dramaEpisodes.id })
    .from(dramaEpisodes)
    .where(and(eq(dramaEpisodes.projectId, projectId), isNull(dramaEpisodes.deletedAt)))
    .limit(1);
  if (listed[0]) {
    await db
      .update(dramaProjects)
      .set({ currentEpisodeId: listed[0].id })
      .where(eq(dramaProjects.projectId, projectId));
    return listed[0].id;
  }
  const id = randomUUID();
  const now = new Date();
  await db.insert(dramaEpisodes).values({
    id,
    projectId,
    title: '第 1 集',
    episodeNo: 1,
    status: pointer?.episodeStatus === 'complete' ? 'complete' : 'working',
    currentScriptId: pointer?.currentScriptId ?? null,
    currentStoryboardId: pointer?.currentStoryboardId ?? null,
    completedAt: pointer?.completedAt ?? null,
    createdAt: now,
    updatedAt: now,
  });
  await db
    .update(dramaProjects)
    .set({ currentEpisodeId: id })
    .where(eq(dramaProjects.projectId, projectId));
  if (pointer?.currentScriptId) {
    await db
      .update(dramaScripts)
      .set({ episodeId: id })
      .where(eq(dramaScripts.id, pointer.currentScriptId));
  }
  if (pointer?.currentStoryboardId) {
    await db
      .update(dramaStoryboards)
      .set({ episodeId: id })
      .where(eq(dramaStoryboards.id, pointer.currentStoryboardId));
  }
  return id;
}

export async function syncShotReferences(
  db: Database,
  shotId: string,
  assetIds: string[]
): Promise<void> {
  const nowDeleted = new Date();
  await db
    .update(dramaShotReferences)
    .set({ deletedAt: nowDeleted })
    .where(and(eq(dramaShotReferences.shotId, shotId), isNull(dramaShotReferences.deletedAt)));
  let sort = 0;
  for (const assetId of assetIds) {
    await db.insert(dramaShotReferences).values({
      id: randomUUID(),
      shotId,
      entityKind: 'asset',
      entityId: assetId,
      assetId,
      mentionText: null,
      sortNo: sort,
    });
    sort += 1;
  }
}

export async function syncCurrentEntityMedia(
  db: Database,
  input: {
    projectId: string;
    entityKind: 'character' | 'scene' | 'prop';
    entityId: string;
    assetId?: string | null;
  }
): Promise<void> {
  if (!input.assetId) return;
  const now = new Date();
  const current = await db
    .select()
    .from(dramaEntityMedia)
    .where(
      and(
        eq(dramaEntityMedia.entityKind, input.entityKind),
        eq(dramaEntityMedia.entityId, input.entityId),
        eq(dramaEntityMedia.isCurrent, 1),
        isNull(dramaEntityMedia.deletedAt)
      )
    )
    .limit(1);
  if (current[0] && current[0].assetId === input.assetId) return;
  if (current[0]) {
    await db
      .update(dramaEntityMedia)
      .set({ isCurrent: 0 })
      .where(eq(dramaEntityMedia.id, current[0].id));
  }
  const id = randomUUID();
  await db.insert(dramaEntityMedia).values({
    id,
    projectId: input.projectId,
    entityKind: input.entityKind,
    entityId: input.entityId,
    assetId: input.assetId,
    variant: 'default',
    source: 'generate',
    isCurrent: 1,
    createdAt: now,
  });
  if (input.entityKind === 'character') {
    await db.update(dramaCharacters).set({ currentMediaId: id, assetId: input.assetId }).where(eq(dramaCharacters.id, input.entityId));
  } else if (input.entityKind === 'scene') {
    await db.update(dramaScenes).set({ currentMediaId: id, assetId: input.assetId }).where(eq(dramaScenes.id, input.entityId));
  } else {
    await db.update(dramaProps).set({ currentMediaId: id, assetId: input.assetId }).where(eq(dramaProps.id, input.entityId));
  }
}

const pendingSearchProjects = new Set<string>();

async function flushDramaSearchRebuilds() {
  const ids = [...pendingSearchProjects];
  pendingSearchProjects.clear();
  for (const projectId of ids) {
    try {
      await rebuildProjectSearch(projectId);
    } catch (error) {
      console.warn('rebuildProjectSearch failed', error);
    }
  }
}

onDatabaseTransactionCommitted(() => flushDramaSearchRebuilds());

export async function afterDramaWrite(projectId: string, _db?: Database): Promise<void> {
  pendingSearchProjects.add(projectId);
  if (currentDatabaseTransaction()) return;
  await flushDramaSearchRebuilds();
}

export async function setMediaCloudEnabled(projectId: string, enabled: boolean): Promise<void> {
  const db = await getDb();
  const now = new Date();
  const existing = await db
    .select({ projectId: dramaProjects.projectId })
    .from(dramaProjects)
    .where(eq(dramaProjects.projectId, projectId))
    .limit(1);
  if (existing[0]) {
    await db
      .update(dramaProjects)
      .set({ mediaCloudEnabled: enabled ? 1 : 0, updatedAt: now })
      .where(eq(dramaProjects.projectId, projectId));
    return;
  }
  await db.insert(dramaProjects).values({
    projectId,
    mediaCloudEnabled: enabled ? 1 : 0,
    updatedAt: now,
  });
}
