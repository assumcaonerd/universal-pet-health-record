import { Api } from './api';
import { Attachment, Chart } from './model';
import { report } from './export';
import * as Crypto from 'expo-crypto';
import { fetch } from 'expo/fetch';
import { File, Paths } from 'expo-file-system';
import * as Picker from 'expo-image-picker';
import * as Docs from 'expo-document-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Print from 'expo-print';
import * as Share from 'expo-sharing';

const types = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
type Mime = keyof typeof types;
function detect(data: Uint8Array): Mime | undefined {
  const start = Array.from(data.subarray(0, 8), (n) => n.toString(16).padStart(2, '0')).join('');
  if (start.startsWith('25504446')) return 'application/pdf';
  if (start.startsWith('ffd8ff')) return 'image/jpeg';
  if (start === '89504e470d0a1a0a') return 'image/png';
}
async function digest(bytes: Uint8Array) {
  const data = await Crypto.digest(
    Crypto.CryptoDigestAlgorithm.SHA256,
    bytes as Uint8Array<ArrayBuffer>,
  );
  return Array.from(new Uint8Array(data), (x) => x.toString(16).padStart(2, '0')).join('');
}
function clean(file: File) {
  try {
    if (file.uri.startsWith(Paths.cache.uri.replace(/\/+$/, '') + '/') && file.exists)
      file.delete();
  } catch {
    /* Nunca remova originais fora do cache. */
  }
}
async function signed(url: string, init: RequestInit = {}) {
  const abort = new AbortController(),
    timeout = setTimeout(() => abort.abort(), 120000);
  try {
    const uri = new URL(url);
    if (uri.protocol !== 'https:' || uri.username || uri.password || !uri.search) throw new Error();
    const res = await fetch(url, {
      ...init,
      redirect: 'error',
      credentials: 'omit',
      signal: abort.signal,
    });
    if (!res.ok) throw new Error();
    if (init.method === 'PUT') return new Uint8Array();
    if (Number(res.headers.get('content-length')) > 50000000) throw new Error();
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    throw new Error('Transferência não concluída. Solicite um novo link de acesso.');
  } finally {
    clearTimeout(timeout);
  }
}
async function choose(photo: boolean) {
  if (photo) {
    const result = await Picker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      quality: 1,
    });
    if (result.canceled) return;
    const a = result.assets[0];
    const original = new File(a.uri);
    try {
      const context = ImageManipulator.manipulate(a.uri);
      if (Math.max(a.width, a.height) > 1920)
        context.resize(a.width > a.height ? { width: 1920 } : { height: 1920 });
      const image = await context.renderAsync();
      const jpeg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.87 });
      return { file: new File(jpeg.uri), name: 'foto.jpg' };
    } finally {
      clean(original);
    }
  }
  const r = await Docs.getDocumentAsync({
    copyToCacheDirectory: true,
    type: Object.keys(types),
    multiple: false,
  });
  if (!r.canceled) return { file: new File(r.assets[0].uri), name: r.assets[0].name };
}
export async function upload(api: Api, petId: string, photo: boolean, medicalRecordId?: string) {
  const item = await choose(photo);
  if (!item) return false;
  try {
    const limit = photo ? 5000000 : 50000000;
    if (!item.file.size || item.file.size > limit)
      throw new Error(photo ? 'Limite de 5 MB por foto.' : 'Selecione um arquivo de até 50 MB.');
    const bytes = await item.file.bytes();
    const mimeType = detect(bytes);
    if (!mimeType || (photo && mimeType === 'application/pdf'))
      throw new Error('Use uma imagem JPEG ou PNG, ou um exame em PDF.');
    const meta = {
      fileName: item.name.replace(/[\r\n/\\]/g, '_').slice(-180),
      mimeType,
      sizeBytes: bytes.length,
      sha256: await digest(bytes),
    };
    const path = '/pets/' + petId + '/attachments';
    const intent = await api.post<{ uploadUrl: string; storageKey: string }>(
      path + '/upload-intent',
      meta,
    );
    await signed(intent.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': mimeType, 'x-amz-meta-sha256': meta.sha256 },
      body: bytes as Uint8Array<ArrayBuffer>,
    });
    await api.post(path + '/register', {
      ...meta,
      storageKey: intent.storageKey,
      isPetPhoto: photo,
      medicalRecordId,
    });
    return true;
  } finally {
    clean(item.file);
  }
}
// Quick Look returns once presented. Keep the file while it is being read.
export function clearPreviews() {
  try {
    for (const f of Paths.cache.list())
      if (f instanceof File && /^uphr-[a-f0-9-]{36}\.(jpg|png|pdf)$/.test(f.name)) clean(f);
  } catch {}
}
export async function download(
  api: Api,
  petId: string,
  file: Attachment,
  token?: string,
  stillAllowed: () => boolean = () => true,
) {
  const intent = await api.post<{ downloadUrl: string; sha256?: string }>(
    token
      ? '/access-grants/attachments/' + file.id
      : '/pets/' + petId + '/attachments/' + file.id + '/download-intent',
    token ? { accessToken: token } : {},
  );
  const data = await signed(intent.downloadUrl);
  const mime = detect(data);
  const hash = file.sha256 ?? intent.sha256;
  if (
    !mime ||
    mime !== file.mimeType ||
    data.length !== file.sizeBytes ||
    (hash && (await digest(data)) !== hash)
  )
    throw new Error('O arquivo recebido não confere com o anexo registrado.');
  let previewing = false;
  const local = new File(Paths.cache, 'uphr-' + Crypto.randomUUID() + '.' + types[mime]);
  try {
    if (!stillAllowed()) return;
    local.create();
    local.write(data);
    if (!stillAllowed()) return;
    if (await local.canPreview({ mimeType: mime })) {
      if (stillAllowed()) {
        await local.preview({ title: file.fileName, mimeType: mime });
        previewing = true;
        setTimeout(() => clean(local), 120000);
      }
    } else if (!token && (await Share.isAvailableAsync()))
      await Share.shareAsync(local.uri, { mimeType: mime });
    else throw new Error('Visualização indisponível neste aparelho.');
  } finally {
    if (!previewing) clean(local);
  }
}
export async function exportPDF(pet: Chart) {
  if (!(await Share.isAvailableAsync()))
    throw new Error('Compartilhamento indisponível neste aparelho.');
  const pdf = await Print.printToFileAsync({ html: report(pet), width: 595, height: 842 });
  try {
    await Share.shareAsync(pdf.uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Compartilhar resumo clínico',
    });
  } finally {
    clean(new File(pdf.uri));
  }
}
