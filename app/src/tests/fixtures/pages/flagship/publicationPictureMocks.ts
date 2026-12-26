import { File as NodeFile } from 'node:buffer';
import { createHash } from 'node:crypto';
import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2ErrorBody, v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { noContentResponse } from '@/tests/fixtures/api/v2UserMocks';
import {
  OWN_REPORT_ID,
  PUBLICATION_PATH,
  stubAuthorsApi,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';

/**
 * Fixtures for the picture of a published report's card and page: API v2's
 * routes that store, remove and serve it, which keep what is sent to them.
 */

/** Where the author sends and removes the picture. */
export const PICTURE_PATH = `${PUBLICATION_PATH}/image`;
/** Where anyone reads it. */
export const PUBLIC_PICTURE_PATH = `/v2/published-reports/${OWN_REPORT_ID}/image`;
/** The largest picture API v2 takes: 1 MiB. */
export const MAXIMUM_PICTURE_BYTES = 1_048_576;

type PictureType = 'image/png' | 'image/jpeg' | 'image/webp';

/** A PNG's signature, then bytes that aren't text in any encoding. */
const PICTURE_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0x80];

/** Bytes that only this picture has: its first bytes, then `fill` up to `size`. */
export function pictureBytes(size = PICTURE_START.length + 4, fill = 7): Uint8Array {
  const bytes = new Uint8Array(size).fill(fill);
  bytes.set(PICTURE_START.slice(0, size));
  return bytes;
}

/**
 * A file the author chooses. Node's own File, because jsdom's has no way to
 * give its bytes, which the browser's does, so a request can't carry it.
 */
export function pictureFile(
  name = 'chart.png',
  type: string = 'image/png',
  bytes: Uint8Array = pictureBytes()
): File {
  return new NodeFile([bytes], name, { type }) as unknown as File;
}

export const sha256Of = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** The picture as a publication names it. */
export const pictureOf = (bytes: Uint8Array, mediaType: PictureType = 'image/png') => ({
  media_type: mediaType,
  sha256: sha256Of(bytes),
});

/** A picture the author sent. */
export interface SentPicture {
  contentType: string | null;
  bytes: Uint8Array;
}

type AuthorsApiOptions = NonNullable<Parameters<typeof stubAuthorsApi>[0]>;

/**
 * Stubs API v2 as an author's session meets it (`stubAuthorsApi`), with the
 * picture's routes. A stored picture's bytes are kept by its SHA-256, so the
 * public read gives the bytes of the picture the page names. `pictures` gives
 * the bytes of pictures the page has before the test. `answers` replaces the
 * picture routes' answers too, by method and path: "PUT /v2/…". A removal
 * waits for `removalsHeldUntil`, and an upload for `uploadsHeldUntil`, when
 * given, before API v2 answers it.
 */
export function stubAuthorsApiWithPictures(
  options: AuthorsApiOptions & {
    pictures?: Uint8Array[];
    removalsHeldUntil?: Promise<void>;
    uploadsHeldUntil?: Promise<void>;
  } = {}
) {
  const { pictures = [], removalsHeldUntil, uploadsHeldUntil, ...authorsApiOptions } = options;
  const bytesBySha = new Map(pictures.map((bytes) => [sha256Of(bytes), bytes]));
  const uploads: SentPicture[] = [];
  const removals: string[] = [];
  const holder: { api?: ReturnType<typeof stubAuthorsApi> } = {};
  const publication = () => holder.api!.stored.publication;
  const notFound = () => jsonResponse(v2ErrorBody('Not found'), 404);

  holder.api = stubAuthorsApi({
    ...authorsApiOptions,
    handlers: {
      [PICTURE_PATH]: async (_url, request) => {
        if (request.method === 'PUT') {
          await uploadsHeldUntil;
        }
        const answer = authorsApiOptions.answers?.[`${request.method} ${PICTURE_PATH}`];
        if (answer) {
          return answer();
        }
        const page = publication();
        if (!page) {
          return notFound();
        }
        if (request.method === 'DELETE') {
          removals.push(PICTURE_PATH);
          await removalsHeldUntil;
          if (!page.image) {
            return notFound();
          }
          holder.api!.stored.publication = { ...page, image: null };
          return noContentResponse();
        }
        const bytes = new Uint8Array(await request.arrayBuffer());
        const contentType = request.headers.get('content-type');
        uploads.push({ contentType, bytes });
        const image = pictureOf(bytes, contentType as PictureType);
        bytesBySha.set(image.sha256, bytes);
        holder.api!.stored.publication = { ...page, image };
        return jsonResponse(
          v2ItemEnvelope({
            ...image,
            size_bytes: bytes.length,
            updated_at: '2026-12-21T12:00:00Z',
          })
        );
      },
      [PUBLIC_PICTURE_PATH]: () => {
        const image = publication()?.image;
        if (!image) {
          return notFound();
        }
        // A copy, held in an ArrayBuffer of its own, as fetch takes it.
        return new Response(new Uint8Array(bytesBySha.get(image.sha256)!), {
          headers: { 'Content-Type': image.media_type, ETag: `"${image.sha256}"` },
        });
      },
      ...authorsApiOptions.handlers,
    },
  });
  return { ...holder.api, uploads, removals };
}
