import { afterEach, describe, expect, test, vi } from 'vitest';
import { createPublicApiClient } from '@/api/publicApi/client';
import {
  publishNewRun,
  publishReport,
  readPublication,
  updatePublication,
  withdrawPublication,
  type NewPublication,
} from '@/api/v2Publications';
import { jsonResponse, requestsTo } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
  v2ErrorBody,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { outputBlock } from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import {
  OWN_REPORT_ID,
  PUBLICATION_PATH,
  publicationItem,
  REPORT_ADDRESS,
  stubAuthorsApi,
  VERSIONS_PATH,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';

const NEW_PUBLICATION: NewPublication = {
  run_id: V2_REPORT_RUN_ID,
  slug: REPORT_ADDRESS,
  summary: 'What a larger credit costs.',
  author_ids: ['max-ghenis'],
  tags: ['us'],
  content: [outputBlock('poverty_impact', { caption: 'Share of people.' })],
  show_past_versions: true,
  image_credit: 'Photo by the Library of Congress',
  hide_header_image: true,
};

const client = () => createPublicApiClient({ credentials: { kind: 'none' } });

const refusalOf = (request: string, code: number, message: string) => ({
  answers: { [request]: () => jsonResponse(v2ErrorBody(message), code) },
});

describe('v2Publications', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a published report then readPublication gives its page, read for its country', async () => {
    const { fetchStub } = stubAuthorsApi({ publication: publicationItem() });

    const publication = await readPublication(client(), 'us', OWN_REPORT_ID);

    expect(publication).toEqual(publicationItem());
    expect(requestsTo(fetchStub, PUBLICATION_PATH)[0].searchParams.get('country_id')).toBe('us');
  });

  test("given a report that isn't published then readPublication gives null", async () => {
    stubAuthorsApi();

    expect(await readPublication(client(), 'us', OWN_REPORT_ID)).toBeNull();
  });

  test('given a failed read then readPublication throws it with its status', async () => {
    stubAuthorsApi(refusalOf(`GET ${PUBLICATION_PATH}`, 500, 'Something went wrong'));

    await expect(readPublication(client(), 'us', OWN_REPORT_ID)).rejects.toMatchObject({
      status: 500,
    });
  });

  test('given a new page then publishReport sends it whole and gives the published page', async () => {
    const { sent } = stubAuthorsApi();

    const publication = await publishReport(client(), 'us', OWN_REPORT_ID, NEW_PUBLICATION);

    expect(sent).toEqual([{ request: `POST ${PUBLICATION_PATH}`, body: NEW_PUBLICATION }]);
    expect(publication.slug).toBe(REPORT_ADDRESS);
    expect(publication.versions[0].run_id).toBe(V2_REPORT_RUN_ID);
  });

  test('given an address another page has then publishReport throws API v2’s message', async () => {
    const message = `Another published report has the slug ${REPORT_ADDRESS}`;
    stubAuthorsApi(refusalOf(`POST ${PUBLICATION_PATH}`, 409, message));

    await expect(
      publishReport(client(), 'us', OWN_REPORT_ID, NEW_PUBLICATION)
    ).rejects.toMatchObject({ status: 409, message });
  });

  test('given changes then updatePublication sends only those', async () => {
    const { sent } = stubAuthorsApi({ publication: publicationItem() });

    const publication = await updatePublication(client(), 'us', OWN_REPORT_ID, { tags: ['uk'] });

    expect(sent).toEqual([{ request: `PATCH ${PUBLICATION_PATH}`, body: { tags: ['uk'] } }]);
    expect(publication).toEqual(publicationItem({ tags: ['uk'] }));
  });

  test('given a user below author then updatePublication throws API v2’s message', async () => {
    const message = 'Publishing needs the author or admin user type';
    stubAuthorsApi(refusalOf(`PATCH ${PUBLICATION_PATH}`, 403, message));

    await expect(
      updatePublication(client(), 'us', OWN_REPORT_ID, { tags: [] })
    ).rejects.toMatchObject({ status: 403, message });
  });

  test('given a published report then withdrawPublication deletes its page', async () => {
    const { sent, stored } = stubAuthorsApi({ publication: publicationItem() });

    await withdrawPublication(client(), 'us', OWN_REPORT_ID);

    expect(sent).toEqual([{ request: `DELETE ${PUBLICATION_PATH}`, body: undefined }]);
    expect(stored.publication).toBeNull();
  });

  test("given a report that isn't published then withdrawPublication throws API v2's message", async () => {
    stubAuthorsApi();

    await expect(withdrawPublication(client(), 'us', OWN_REPORT_ID)).rejects.toMatchObject({
      status: 404,
      message: 'Not found',
    });
  });

  test('given another run then publishNewRun sends it and gives the page with it first', async () => {
    const { sent } = stubAuthorsApi({ publication: publicationItem() });

    const content = [outputBlock('budgetary_impact')];

    const publication = await publishNewRun(
      client(),
      'us',
      OWN_REPORT_ID,
      V2_OTHER_REPORT_RUN_ID,
      content
    );

    expect(sent).toEqual([
      { request: `POST ${VERSIONS_PATH}`, body: { run_id: V2_OTHER_REPORT_RUN_ID, content } },
    ]);
    expect(publication.content).toEqual(content);
    expect(publication.versions.map((version) => version.run_id)).toEqual([
      V2_OTHER_REPORT_RUN_ID,
      V2_REPORT_RUN_ID,
    ]);
  });

  test('given a run already shown then publishNewRun throws API v2’s message', async () => {
    const message = `The published report has shown run ${V2_REPORT_RUN_ID} already`;
    stubAuthorsApi({
      publication: publicationItem(),
      ...refusalOf(`POST ${VERSIONS_PATH}`, 409, message),
    });

    await expect(
      publishNewRun(client(), 'us', OWN_REPORT_ID, V2_REPORT_RUN_ID)
    ).rejects.toMatchObject({ status: 409, message });
  });
});
