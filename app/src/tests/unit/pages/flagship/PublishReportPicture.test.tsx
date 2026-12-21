import { screen, userEvent, waitFor } from '@test-utils';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
  type MockInstance,
} from 'vitest';
import PublishReportPage from '@/pages/flagship/PublishReport.page';
import { jsonResponse, requestsTo } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2ErrorBody } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import {
  MAXIMUM_PICTURE_BYTES,
  PICTURE_PATH,
  pictureBytes,
  pictureFile,
  pictureOf,
  PUBLIC_PICTURE_PATH,
  stubAuthorsApiWithPictures,
} from '@/tests/fixtures/pages/flagship/publicationPictureMocks';
import {
  AUTHORS,
  OWN_REPORT_ID,
  POST_ADDRESS,
  PUBLICATION_PATH,
  publicationItem,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';
import { renderForAuthor } from '@/tests/fixtures/pages/flagship/renderForAuthor';

vi.mock('@/components/flagship/publishedReport/PublishedReportCard', async () => ({
  PublishedReportCard: (await import('@/tests/fixtures/pages/flagship/cardStandIn')).CardStandIn,
}));

const FIRST_PICTURE = pictureBytes(16, 1);
const SECOND_PICTURE = pictureBytes(16, 2);
const PICTURE_ALT = "The page's picture";

type ApiOptions = Parameters<typeof stubAuthorsApiWithPictures>[0];

/** The author's page for their report, once its form shows. */
async function openForm(options: ApiOptions = {}) {
  const api = stubAuthorsApiWithPictures(options);
  const view = renderForAuthor(
    <PublishReportPage userReportId={OWN_REPORT_ID} authors={AUTHORS} takenSlugs={[POST_ADDRESS]} />
  );
  await screen.findByLabelText('Title');
  return { ...api, ...view };
}

/** A published page with the first picture. */
const WITH_A_PICTURE = {
  publication: publicationItem({ image: pictureOf(FIRST_PICTURE) }),
  pictures: [FIRST_PICTURE],
};

/** How each read of the public picture was asked to use the browser's cache. */
function pictureReads(fetchStub: ReturnType<typeof stubAuthorsApiWithPictures>['fetchStub']) {
  return fetchStub.mock.calls
    .filter(([input]) => publicApiPathOf(input) === PUBLIC_PICTURE_PATH)
    .map(([input, init]) => ({
      country: new URL(String(input), 'http://localhost').searchParams.get('country_id'),
      cache: init?.cache,
    }));
}

// A file dialog's list of types is only a suggestion: the author can still
// pick "All files", so the field checks the type itself.
const choose = (file: File) =>
  userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText('Picture'), file);
const shownPicture = () => screen.queryByRole('img', { name: PICTURE_ALT });

describe('PublishReportPage: the picture', () => {
  let objectUrlCount = 0;
  const revokeObjectURL = vi.fn();
  const setUpRevokeObjectURL = URL.revokeObjectURL;
  let createObjectUrlSpy: MockInstance<typeof URL.createObjectURL>;

  function setRevokeObjectURL(value: typeof URL.revokeObjectURL) {
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value });
  }

  // For the whole file: the form is taken down after each test's own
  // clean-up, and revokes its picture's object URL then.
  beforeAll(() => {
    setRevokeObjectURL(revokeObjectURL);
  });
  afterAll(() => {
    setRevokeObjectURL(setUpRevokeObjectURL);
  });

  beforeEach(() => {
    objectUrlCount = 0;
    revokeObjectURL.mockClear();
    createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      objectUrlCount += 1;
      return `blob:picture-${objectUrlCount}`;
    });
  });

  afterEach(() => {
    // Only this file's stand-in: vi.restoreAllMocks would also empty the
    // shared matchMedia stand-in from vitest.setup.mjs.
    createObjectUrlSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  test("given a report that isn't published then there is no picture field", async () => {
    await openForm();

    expect(screen.queryByLabelText('Picture')).not.toBeInTheDocument();
  });

  test('given a published page without a picture then it offers one, and shows and reads none', async () => {
    const { fetchStub } = await openForm({ publication: publicationItem() });

    expect(screen.getByLabelText('Picture')).toHaveAttribute(
      'accept',
      'image/png,image/jpeg,image/webp'
    );
    const chooseButton = screen.getByRole('button', { name: 'Choose a picture' });
    expect(chooseButton).toBeEnabled();
    // The button is what a keyboard reaches, so it carries the field's limits.
    expect(chooseButton).toHaveAccessibleDescription(/^A PNG, JPEG or WebP of up to 1 MB\./);
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(shownPicture()).not.toBeInTheDocument();
    expect(pictureReads(fetchStub)).toEqual([]);
    // Present before any change, so that screen readers announce what it says.
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test("given a published page with a picture then it shows it, read from the public address with the browser's cached copy revalidated", async () => {
    const { fetchStub } = await openForm(WITH_A_PICTURE);

    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));
    expect(pictureReads(fetchStub)).toEqual([{ country: 'us', cache: 'no-cache' }]);
    expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled();
  });

  test('given a chosen picture then its bytes are sent, the page is read again, and the new picture replaces the old one', async () => {
    const { fetchStub, uploads } = await openForm(WITH_A_PICTURE);
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));
    const publicationReads = requestsTo(fetchStub, PUBLICATION_PATH).length;

    await choose(pictureFile('new chart.webp', 'image/webp', SECOND_PICTURE));

    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-2'));
    expect(uploads).toEqual([{ contentType: 'image/webp', bytes: SECOND_PICTURE }]);
    expect(requestsTo(fetchStub, PUBLICATION_PATH).length).toBeGreaterThan(publicationReads);
    expect(pictureReads(fetchStub)).toEqual([
      { country: 'us', cache: 'no-cache' },
      { country: 'us', cache: 'no-cache' },
    ]);
    // Revoked once the field renders again, after the picture's change.
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:picture-1'));
    expect(screen.getByRole('status')).toHaveTextContent('The picture is saved.');
  });

  test('given a picture over 1 MiB then it is refused, with its size and the limit, and nothing is sent', async () => {
    const { uploads } = await openForm({ publication: publicationItem() });

    await choose(pictureFile('large.png', 'image/png', pictureBytes(MAXIMUM_PICTURE_BYTES + 1)));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'This picture is 1,048,577 bytes. A picture can be at most 1 MB (1,048,576 bytes).'
    );
    expect(uploads).toEqual([]);
  });

  test('given a picture of exactly 1 MiB then it is sent', async () => {
    const { uploads } = await openForm({ publication: publicationItem() });

    await choose(pictureFile('largest.png', 'image/png', pictureBytes(MAXIMUM_PICTURE_BYTES)));

    await waitFor(() => expect(uploads).toHaveLength(1));
  });

  test('given a PDF then it is refused, naming the kinds of picture taken, and nothing is sent', async () => {
    const { uploads } = await openForm({ publication: publicationItem() });

    await choose(pictureFile('report.pdf', 'application/pdf'));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Choose a PNG, JPEG or WebP picture. “report.pdf” is not one.'
    );
    expect(uploads).toEqual([]);
  });

  test('given "Remove" then the picture is deleted, the page is read again, and no picture shows', async () => {
    const { fetchStub, removals } = await openForm(WITH_A_PICTURE);
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));
    const publicationReads = requestsTo(fetchStub, PUBLICATION_PATH).length;

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(shownPicture()).not.toBeInTheDocument());
    expect(removals).toEqual([PICTURE_PATH]);
    expect(requestsTo(fetchStub, PUBLICATION_PATH).length).toBeGreaterThan(publicationReads);
    // Revoked once the field renders again, after the picture's change.
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:picture-1'));
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('The picture is removed.');
  });

  test('given a removal still being sent then no other picture can be chosen until it ends', async () => {
    let endRemoval = () => {};
    const removalsHeldUntil = new Promise<void>((resolve) => {
      endRemoval = resolve;
    });
    const { removals, uploads } = await openForm({ ...WITH_A_PICTURE, removalsHeldUntil });
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(removals).toEqual([PICTURE_PATH]));
    // The field's label opens the file dialog even while its buttons are off.
    await choose(pictureFile('chart.png', 'image/png', SECOND_PICTURE));

    expect(screen.getByLabelText('Picture')).toBeDisabled();
    endRemoval();
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('The picture is removed.')
    );
    expect(uploads).toEqual([]);
  });

  test("given a picture API v2 refuses then its message shows, and the page's picture stays", async () => {
    const message = 'The image must be a PNG, JPEG or WebP';
    await openForm({
      ...WITH_A_PICTURE,
      answers: { [`PUT ${PICTURE_PATH}`]: () => jsonResponse(v2ErrorBody(message), 415) },
    });
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));

    await choose(pictureFile('chart.png', 'image/png', SECOND_PICTURE));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1');
  });
});
