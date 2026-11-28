import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createCloudMediaStore, hasCloudStorageCredentials } from './media-cloud';

describe('cloud media upload interface', () => {
  it('reports missing credentials without inventing a file', async () => {
    const env = {} as NodeJS.ProcessEnv;
    assert.equal(hasCloudStorageCredentials(env), false);
    const store = createCloudMediaStore(env);
    const result = await store.upload({ objectKey: 'demo.bin', body: Buffer.from('x') });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.message, /未配置对象存储凭据/);
  });
});
