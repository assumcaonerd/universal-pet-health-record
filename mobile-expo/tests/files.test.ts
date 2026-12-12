import { Api } from '../src/core/api';
import { upload, download } from '../src/core/files';
import { fetch } from 'expo/fetch';
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: async () => ({
    canceled: false,
    assets: [{ uri: 'file:///cache/test.pdf', name: 'test.pdf' }],
  }),
}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-print', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digest: async () => new Uint8Array(32).fill(5).buffer,
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    size = 4;
    uri = 'file:///cache/test.pdf';
    exists = true;
    delete() {}
    async bytes() {
      return new Uint8Array([37, 80, 68, 70]);
    }
  },
}));
const put = fetch as jest.Mock;
const sha256 = '05'.repeat(32);
const signedURL = 'https://bucket.example.org/obj?signature=synthetic';
const att = {
  id: 'doc',
  fileName: 'test.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 4,
  isPetPhoto: false,
};
beforeEach(() => put.mockReset());
test('o bucket recebe os bytes sem JWT antes do registro definitivo', async () => {
  const post = jest
    .fn()
    .mockResolvedValueOnce({ uploadUrl: signedURL, storageKey: 'obj' })
    .mockResolvedValueOnce({ id: 'doc' });
  put.mockResolvedValue({ ok: true });
  await upload({ post } as unknown as Api, 'paciente', false, 'registro');
  expect(put).toHaveBeenCalledWith(
    signedURL,
    expect.objectContaining({
      method: 'PUT',
      redirect: 'error',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/pdf', 'x-amz-meta-sha256': sha256 },
    }),
  );
  expect(post.mock.calls.map((x) => x[0])).toEqual([
    '/pets/paciente/attachments/upload-intent',
    '/pets/paciente/attachments/register',
  ]);
  expect(post.mock.calls[1][1]).toMatchObject({
    storageKey: 'obj',
    sizeBytes: 4,
    sha256,
    medicalRecordId: 'registro',
  });
  expect(put.mock.invocationCallOrder[0]).toBeLessThan(post.mock.invocationCallOrder[1]);
});
test('não registra envio recusado e não transfere para HTTP', async () => {
  const post = jest
    .fn()
    .mockResolvedValueOnce({ uploadUrl: signedURL.replace('https', 'http') })
    .mockResolvedValueOnce({ uploadUrl: signedURL });
  const api = { post } as unknown as Api;
  await expect(upload(api, 'p', false)).rejects.toThrow();
  expect(put).not.toHaveBeenCalled();
  put.mockResolvedValue({ ok: false });
  await expect(upload(api, 'p', false)).rejects.toThrow();
  expect(post).toHaveBeenCalledTimes(2);
});
test('recusa download divergente e mantém o código no corpo', async () => {
  const post = jest.fn().mockResolvedValue({ downloadUrl: signedURL });
  put.mockResolvedValue({
    ok: true,
    headers: { get: () => 4 },
    arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer,
  });
  const token = 'w'.repeat(43);
  await expect(
    download({ post } as unknown as Api, 'p', { ...att, sha256: '00'.repeat(32) }, token),
  ).rejects.toThrow('não confere');
  expect(post).toHaveBeenCalledWith('/access-grants/attachments/doc', { accessToken: token });
});
