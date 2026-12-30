import { afterEach, describe, expect, test, vi } from 'vitest';
import { createPublicApiClient } from '@/api/publicApi/client';
import { removePublicationImage, uploadPublicationImage } from '@/api/v2PublicationImages';
import { jsonResponse, requestsTo } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2ErrorBody } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  PICTURE_PATH,
  pictureBytes,
  pictureFile,
  pictureOf,
  stubAuthorsApiWithPictures,
} from '@/tests/fixtures/pages/flagship/publicationPictureMocks';
import { OWN_REPORT_ID, publicationItem } from '@/tests/fixtures/pages/flagship/publishReportMocks';

const client = () => createPublicApiClient({ credentials: { kind: 'none' } });

const refusalOf = (request: string, code: number, message: string) => ({
  answers: { [request]: () => jsonResponse(v2ErrorBody(message), code) },
});

describe("v2PublicationImages: a public page's picture", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test.each(['image/png', 'image/jpeg', 'image/webp'])(
    'given a picture sent as %s then uploadPublicationImage sends its bytes unchanged with that type, for its country',
    async (pictureType) => {
      const bytes = pictureBytes();
      const { uploads, fetchStub } = stubAuthorsApiWithPictures({
        publication: publicationItem(),
      });

      const stored = await uploadPublicationImage(
        client(),
        'us',
        OWN_REPORT_ID,
        pictureFile('chart', pictureType, bytes)
      );

      expect(uploads).toEqual([{ contentType: pictureType, bytes }]);
      expect(stored).toMatchObject({ sha256: pictureOf(bytes).sha256, size_bytes: bytes.length });
      expect(requestsTo(fetchStub, PICTURE_PATH)[0].searchParams.get('country_id')).toBe('us');
    }
  );

  test("given a refused picture then uploadPublicationImage throws API v2's message", async () => {
    const message = 'The image is larger than 1 MiB';
    stubAuthorsApiWithPictures({
      publication: publicationItem(),
      ...refusalOf(`PUT ${PICTURE_PATH}`, 413, message),
    });

    await expect(
      uploadPublicationImage(client(), 'us', OWN_REPORT_ID, pictureFile())
    ).rejects.toMatchObject({ status: 413, message });
  });

  test('given a page with a picture then removePublicationImage deletes it', async () => {
    const bytes = pictureBytes();
    const { stored, removals } = stubAuthorsApiWithPictures({
      publication: publicationItem({ image: pictureOf(bytes) }),
      pictures: [bytes],
    });

    await removePublicationImage(client(), 'us', OWN_REPORT_ID);

    expect(removals).toEqual([PICTURE_PATH]);
    expect(stored.publication?.image).toBeNull();
  });

  test('given a page without a picture then removePublicationImage counts it as done', async () => {
    stubAuthorsApiWithPictures({ publication: publicationItem() });

    await expect(removePublicationImage(client(), 'us', OWN_REPORT_ID)).resolves.toBeUndefined();
  });

  test("given a failed removal then removePublicationImage throws API v2's message", async () => {
    const message = 'Publishing needs the author or admin user type';
    stubAuthorsApiWithPictures({
      publication: publicationItem(),
      ...refusalOf(`DELETE ${PICTURE_PATH}`, 403, message),
    });

    await expect(removePublicationImage(client(), 'us', OWN_REPORT_ID)).rejects.toMatchObject({
      status: 403,
      message,
    });
  });
});
