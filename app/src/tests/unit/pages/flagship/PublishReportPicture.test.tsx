import { screen, userEvent, waitFor, within } from '@test-utils';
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
import { writeWhatIsNeeded } from '@/tests/fixtures/pages/flagship/publishReportPage';
import { renderForAuthor } from '@/tests/fixtures/pages/flagship/renderForAuthor';

vi.mock('@/components/flagship/publishedReport/PublishedReportCard', async () => ({
  PublishedReportCard: (await import('@/tests/fixtures/pages/flagship/cardStandIn')).CardStandIn,
}));

const FIRST_PICTURE = pictureBytes(16, 1);
const SECOND_PICTURE = pictureBytes(16, 2);
const PICTURE_ALT = "The page's cover image";
const ATTRIBUTION = 'Photo by the Library of Congress';

type ApiOptions = Parameters<typeof stubAuthorsApiWithPictures>[0];

/** The author's page for their report, once its form shows. */
async function openForm(options: ApiOptions = {}) {
  const api = stubAuthorsApiWithPictures(options);
  const view = renderForAuthor(
    <PublishReportPage userReportId={OWN_REPORT_ID} authors={AUTHORS} takenSlugs={[POST_ADDRESS]} />
  );
  await screen.findByLabelText('Title');
  // The picture is in the "Cover image" section, which starts closed.
  await userEvent.click(screen.getByRole('button', { name: 'Cover image' }));
  return { ...api, ...view };
}

/** The "Cover image" section of the settings. */
const coverImage = () => within(screen.getByRole('region', { name: 'Cover image' }));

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
  userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText('Image'), file);
const shownPicture = () => screen.queryByRole('img', { name: PICTURE_ALT });
/** The preview's pictures with this source, apart from the field's own. */
const previewPictures = (source: string) =>
  screen
    .queryAllByRole('img')
    .filter(
      (picture) =>
        picture.getAttribute('src') === source && picture.getAttribute('alt') !== PICTURE_ALT
    );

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

  test("given a report that isn't published then a chosen picture shows in the field and the preview, and waits for the page to be published", async () => {
    const { uploads } = await openForm();

    expect(coverImage().getByRole('button', { name: 'Upload an image' })).toBeEnabled();
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));

    expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1');
    expect(previewPictures('blob:picture-1')).toHaveLength(1);
    expect(coverImage().getByRole('status')).toHaveTextContent(
      'The image is uploaded when you publish the page.'
    );
    expect(uploads).toEqual([]);
  });

  test('given a picture chosen before publishing then "Publish" publishes the page, then uploads it', async () => {
    const { uploads } = await openForm();
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));
    await writeWhatIsNeeded();

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));

    await waitFor(() =>
      expect(uploads).toEqual([{ contentType: 'image/png', bytes: FIRST_PICTURE }])
    );
    expect(await coverImage().findByText('The image is uploaded.')).toBeInTheDocument();
    expect(coverImage().getByRole('button', { name: 'Remove' })).toBeEnabled();
  });

  test('given a picture chosen before publishing, then removed, then nothing is uploaded on publishing', async () => {
    const { uploads } = await openForm();
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));
    await userEvent.click(coverImage().getByRole('button', { name: 'Remove' }));
    expect(shownPicture()).not.toBeInTheDocument();
    await writeWhatIsNeeded();

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));

    expect(await screen.findByText('Published.')).toBeInTheDocument();
    expect(uploads).toEqual([]);
  });

  test('given a picture chosen before publishing that API v2 then refuses then the field says the page is published without it', async () => {
    const message = 'The image must be a PNG, JPEG or WebP';
    await openForm({
      answers: { [`PUT ${PICTURE_PATH}`]: () => jsonResponse(v2ErrorBody(message), 415) },
    });
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));
    await writeWhatIsNeeded();

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));

    expect(await coverImage().findByRole('alert')).toHaveTextContent(
      `The page is published, but its image wasn't uploaded. ${message}`
    );
  });

  test('given a published page without a picture then it offers one, and shows and reads none', async () => {
    const { fetchStub } = await openForm({ publication: publicationItem() });

    expect(coverImage().getByLabelText('Image')).toHaveAttribute(
      'accept',
      'image/png,image/jpeg,image/webp'
    );
    const chooseButton = coverImage().getByRole('button', { name: 'Upload an image' });
    expect(chooseButton).toBeEnabled();
    // No hint of the field's limits (Anthony, 2026-12-22): a refusal names them.
    expect(chooseButton).not.toHaveAccessibleDescription();
    expect(coverImage().queryByText(/of up to 1 MB/)).not.toBeInTheDocument();
    expect(coverImage().queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(shownPicture()).not.toBeInTheDocument();
    expect(pictureReads(fetchStub)).toEqual([]);
    // Present before any change, so that screen readers announce what it says.
    expect(coverImage().getByRole('status')).toBeEmptyDOMElement();
  });

  test("given a published page with a picture then it shows it, read from the public address with the browser's cached copy revalidated", async () => {
    const { fetchStub } = await openForm(WITH_A_PICTURE);

    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));
    expect(pictureReads(fetchStub)).toEqual([{ country: 'us', cache: 'no-cache' }]);
    expect(coverImage().getByRole('button', { name: 'Remove' })).toBeEnabled();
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
    expect(coverImage().getByRole('status')).toHaveTextContent('The image is uploaded.');
  });

  test('given a picture over 1 MiB then it is refused, with its size and the limit, and nothing is sent', async () => {
    const { uploads } = await openForm({ publication: publicationItem() });

    await choose(pictureFile('large.png', 'image/png', pictureBytes(MAXIMUM_PICTURE_BYTES + 1)));

    expect(coverImage().getByRole('alert')).toHaveTextContent(
      'This image is 1.01 MB. The maximum size for uploaded cover images is 1MB.'
    );
    expect(uploads).toEqual([]);
  });

  test('given a picture of about 2 MB then its size is given in MB, rounded up so that it never reads as the limit', async () => {
    await openForm({ publication: publicationItem() });

    await choose(pictureFile('large.png', 'image/png', pictureBytes(2_101_408)));

    expect(coverImage().getByRole('alert')).toHaveTextContent(
      'This image is 2.01 MB. The maximum size for uploaded cover images is 1MB.'
    );
  });

  test('given a picture then "Upload an image" and "Remove" each take half the column, with a plus and a trash can in front', async () => {
    await openForm(WITH_A_PICTURE);
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));

    const uploadButton = coverImage().getByRole('button', { name: 'Upload an image' });
    const removeButton = coverImage().getByRole('button', { name: 'Remove' });
    const row = uploadButton.parentElement!;
    expect(removeButton.parentElement).toBe(row);
    expect(row).toHaveClass('tw:grid', 'tw:grid-cols-2');
    expect(uploadButton).toHaveClass('tw:w-full');
    expect(removeButton).toHaveClass('tw:w-full');
    expect(uploadButton.firstElementChild).toHaveClass('tabler-icon-plus');
    expect(removeButton.firstElementChild).toHaveClass('tabler-icon-trash');
  });

  test('given a change to the picture then what it did is said to screen readers only, with no note on the page', async () => {
    await openForm();
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));

    const status = coverImage().getByRole('status');
    expect(status).toHaveTextContent('The image is uploaded when you publish the page.');
    expect(status).toHaveClass('tw:sr-only');
  });

  test('given a picture of exactly 1 MiB then it is sent', async () => {
    const { uploads } = await openForm({ publication: publicationItem() });

    await choose(pictureFile('largest.png', 'image/png', pictureBytes(MAXIMUM_PICTURE_BYTES)));

    await waitFor(() => expect(uploads).toHaveLength(1));
  });

  test('given a PDF then it is refused, naming the kinds of picture taken, and nothing is sent', async () => {
    const { uploads } = await openForm({ publication: publicationItem() });

    await choose(pictureFile('report.pdf', 'application/pdf'));

    expect(coverImage().getByRole('alert')).toHaveTextContent(
      'Choose a PNG, JPEG or WebP image. “report.pdf” is not one.'
    );
    expect(uploads).toEqual([]);
  });

  test('given "Remove" then the picture is deleted, the page is read again, and no picture shows', async () => {
    const { fetchStub, removals } = await openForm(WITH_A_PICTURE);
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));
    const publicationReads = requestsTo(fetchStub, PUBLICATION_PATH).length;

    await userEvent.click(coverImage().getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(shownPicture()).not.toBeInTheDocument());
    expect(removals).toEqual([PICTURE_PATH]);
    expect(requestsTo(fetchStub, PUBLICATION_PATH).length).toBeGreaterThan(publicationReads);
    // Revoked once the field renders again, after the picture's change.
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:picture-1'));
    expect(coverImage().queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    expect(coverImage().getByRole('status')).toHaveTextContent('The image is removed.');
  });

  test('given a removal still being sent then no other picture can be chosen until it ends', async () => {
    let endRemoval = () => {};
    const removalsHeldUntil = new Promise<void>((resolve) => {
      endRemoval = resolve;
    });
    const { removals, uploads } = await openForm({ ...WITH_A_PICTURE, removalsHeldUntil });
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));

    await userEvent.click(coverImage().getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(removals).toEqual([PICTURE_PATH]));
    // The field's label opens the file dialog even while its buttons are off.
    await choose(pictureFile('chart.png', 'image/png', SECOND_PICTURE));

    expect(screen.getByLabelText('Image')).toBeDisabled();
    endRemoval();
    await waitFor(() =>
      expect(coverImage().getByRole('status')).toHaveTextContent('The image is removed.')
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

    expect(await coverImage().findByRole('alert')).toHaveTextContent(message);
    expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1');
  });

  test('given a published page with a picture then the preview shows it at the top, from the same copy, with the image attribution as its hover text', async () => {
    const { fetchStub } = await openForm({
      ...WITH_A_PICTURE,
      publication: publicationItem({ image: pictureOf(FIRST_PICTURE), image_credit: ATTRIBUTION }),
    });

    await waitFor(() => expect(previewPictures('blob:picture-1')).toHaveLength(1));
    expect(previewPictures('blob:picture-1')[0]).toHaveAttribute('title', ATTRIBUTION);
    // One read, shared by the field and the preview.
    expect(pictureReads(fetchStub)).toHaveLength(1);
  });

  test('given a new picture uploaded then the preview shows it in place of the old one', async () => {
    await openForm(WITH_A_PICTURE);
    await waitFor(() => expect(previewPictures('blob:picture-1')).toHaveLength(1));

    await choose(pictureFile('new chart.webp', 'image/webp', SECOND_PICTURE));

    await waitFor(() => expect(previewPictures('blob:picture-2')).toHaveLength(1));
    expect(previewPictures('blob:picture-1')).toHaveLength(0);
  });

  test('given "Show the picture only on the research card" ticked then the preview leaves the picture out at the top, and the field still shows it', async () => {
    await openForm(WITH_A_PICTURE);
    await waitFor(() => expect(previewPictures('blob:picture-1')).toHaveLength(1));

    await userEvent.click(
      coverImage().getByLabelText('Show the picture only on the research card')
    );

    await waitFor(() => expect(previewPictures('blob:picture-1')).toHaveLength(0));
    expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1');
  });

  test('given the section closed and opened again while an upload is out then its buttons stay unavailable, and its refusal shows when it comes', async () => {
    let endUpload = () => {};
    const uploadsHeldUntil = new Promise<void>((resolve) => {
      endUpload = resolve;
    });
    const message = 'The image must be a PNG, JPEG or WebP';
    await openForm({
      ...WITH_A_PICTURE,
      uploadsHeldUntil,
      answers: { [`PUT ${PICTURE_PATH}`]: () => jsonResponse(v2ErrorBody(message), 415) },
    });
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));
    await choose(pictureFile('chart.png', 'image/png', SECOND_PICTURE));

    await userEvent.click(screen.getByRole('button', { name: 'Cover image' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cover image' }));

    expect(coverImage().getByRole('button', { name: 'Uploading…' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(coverImage().getByRole('button', { name: 'Remove' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    endUpload();
    expect(await coverImage().findByRole('alert')).toHaveTextContent(message);
  });

  test('given "Remove" pressed from the keyboard then the focus goes to "Upload an image" once the image is removed', async () => {
    await openForm(WITH_A_PICTURE);
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1'));

    coverImage().getByRole('button', { name: 'Remove' }).focus();
    await userEvent.keyboard('{Enter}');

    await waitFor(() =>
      expect(coverImage().getByRole('status')).toHaveTextContent('The image is removed.')
    );
    expect(coverImage().getByRole('button', { name: 'Upload an image' })).toHaveFocus();
  });

  test('given an upload being sent then "Upload an image" keeps the focus, marked unavailable rather than disabled', async () => {
    let endUpload = () => {};
    const uploadsHeldUntil = new Promise<void>((resolve) => {
      endUpload = resolve;
    });
    await openForm({ publication: publicationItem(), uploadsHeldUntil });
    const uploadButton = coverImage().getByRole('button', { name: 'Upload an image' });
    uploadButton.focus();

    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));

    const sendingButton = coverImage().getByRole('button', { name: 'Uploading…' });
    expect(sendingButton).toHaveAttribute('aria-disabled', 'true');
    expect(sendingButton).not.toBeDisabled();
    endUpload();
    await waitFor(() =>
      expect(coverImage().getByRole('status')).toHaveTextContent('The image is uploaded.')
    );
  });

  test("given a picture chosen before publishing then, once uploaded, it stays shown until the page's copy is read", async () => {
    let endPictureRead = () => {};
    const pictureReadHeldUntil = new Promise<void>((resolve) => {
      endPictureRead = resolve;
    });
    const api = stubAuthorsApiWithPictures({
      handlers: {
        [PUBLIC_PICTURE_PATH]: async () => {
          await pictureReadHeldUntil;
          const image = api.stored.publication?.image;
          return image
            ? new Response(new Uint8Array(FIRST_PICTURE), {
                headers: { 'Content-Type': image.media_type },
              })
            : jsonResponse(v2ErrorBody('Not found'), 404);
        },
      },
    });
    renderForAuthor(
      <PublishReportPage
        userReportId={OWN_REPORT_ID}
        authors={AUTHORS}
        takenSlugs={[POST_ADDRESS]}
      />
    );
    await screen.findByLabelText('Title');
    await userEvent.click(screen.getByRole('button', { name: 'Cover image' }));
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));
    await writeWhatIsNeeded();

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(api.uploads).toHaveLength(1));
    expect(await coverImage().findByText('The image is uploaded.')).toBeInTheDocument();

    // The chosen file still shows, with "Remove", while the page's copy is read.
    expect(shownPicture()).toHaveAttribute('src', 'blob:picture-1');
    expect(previewPictures('blob:picture-1')).toHaveLength(1);
    expect(coverImage().getByRole('button', { name: 'Remove' })).toBeInTheDocument();
    endPictureRead();
    await waitFor(() => expect(shownPicture()).toHaveAttribute('src', 'blob:picture-2'));
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:picture-1'));
  });

  test('given a picture uploaded, then the page taken down, then the field no longer says it is uploaded', async () => {
    await openForm({ publication: publicationItem() });
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));
    await waitFor(() =>
      expect(coverImage().getByRole('status')).toHaveTextContent('The image is uploaded.')
    );

    await userEvent.click(screen.getByRole('button', { name: 'Take down the page' }));
    await userEvent.click(screen.getByRole('button', { name: 'Take down the page' }));

    expect(await screen.findByText('The public page is taken down.')).toBeInTheDocument();
    expect(coverImage().getByRole('status')).toBeEmptyDOMElement();
    expect(coverImage().queryByRole('alert')).not.toBeInTheDocument();
  });

  test('given a picture chosen before publishing, the section closed, and the upload then refused, then the section opens on the refusal', async () => {
    const message = 'The image must be a PNG, JPEG or WebP';
    await openForm({
      answers: { [`PUT ${PICTURE_PATH}`]: () => jsonResponse(v2ErrorBody(message), 415) },
    });
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));
    await userEvent.click(screen.getByRole('button', { name: 'Cover image' }));
    await writeWhatIsNeeded();

    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));

    expect(await coverImage().findByRole('alert')).toHaveTextContent(
      `The page is published, but its image wasn't uploaded. ${message}`
    );
    expect(screen.getByRole('button', { name: 'Cover image' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });

  test('given a picture chosen before publishing then leaving asks first, as it would lose it', async () => {
    await openForm();
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));

    await userEvent.click(screen.getByRole('button', { name: 'Back to the report' }));

    expect(screen.getByRole('dialog', { name: 'Leave without saving?' })).toBeInTheDocument();
  });

  test("given the page taken down while its picture is being uploaded then the upload's answer changes nothing", async () => {
    let endUpload = () => {};
    const uploadsHeldUntil = new Promise<void>((resolve) => {
      endUpload = resolve;
    });
    await openForm({ uploadsHeldUntil });
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));
    await writeWhatIsNeeded();
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await coverImage().findByRole('button', { name: 'Uploading…' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Take down the page' }));
    await userEvent.click(screen.getByRole('button', { name: 'Take down the page' }));
    expect(await screen.findByText('The public page is taken down.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cover image' }));
    endUpload();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Cover image' })).toHaveAttribute(
        'aria-expanded',
        'false'
      )
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cover image' }));
    expect(coverImage().queryByRole('alert')).not.toBeInTheDocument();
    expect(coverImage().getByRole('status')).toBeEmptyDOMElement();
  });

  test("given a picture uploaded after publishing, then removed before the page's copy is read, then it goes from the field and the preview", async () => {
    let endPictureRead = () => {};
    const pictureReadHeldUntil = new Promise<void>((resolve) => {
      endPictureRead = resolve;
    });
    const api = stubAuthorsApiWithPictures({
      handlers: {
        [PUBLIC_PICTURE_PATH]: async () => {
          await pictureReadHeldUntil;
          return jsonResponse(v2ErrorBody('Not found'), 404);
        },
      },
    });
    renderForAuthor(
      <PublishReportPage
        userReportId={OWN_REPORT_ID}
        authors={AUTHORS}
        takenSlugs={[POST_ADDRESS]}
      />
    );
    await screen.findByLabelText('Title');
    await userEvent.click(screen.getByRole('button', { name: 'Cover image' }));
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));
    await writeWhatIsNeeded();
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await coverImage().findByText('The image is uploaded.')).toBeInTheDocument();

    await userEvent.click(coverImage().getByRole('button', { name: 'Remove' }));

    expect(await coverImage().findByText('The image is removed.')).toBeInTheDocument();
    expect(api.stored.publication?.image).toBeNull();
    await waitFor(() => expect(shownPicture()).not.toBeInTheDocument());
    expect(previewPictures('blob:picture-1')).toHaveLength(0);
    expect(coverImage().queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    endPictureRead();
  });

  test('given a picture chosen before publishing, then "Remove" pressed from the keyboard, then the focus goes to "Upload an image"', async () => {
    await openForm();
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));

    coverImage().getByRole('button', { name: 'Remove' }).focus();
    await userEvent.keyboard('{Enter}');

    expect(shownPicture()).not.toBeInTheDocument();
    expect(coverImage().getByRole('button', { name: 'Upload an image' })).toHaveFocus();
  });

  test('given the full preview shown when the upload after publishing is refused then the focus goes to "Upload an image", beside the refusal', async () => {
    let endUpload = () => {};
    const uploadsHeldUntil = new Promise<void>((resolve) => {
      endUpload = resolve;
    });
    const message = 'The image must be a PNG, JPEG or WebP';
    await openForm({
      uploadsHeldUntil,
      answers: { [`PUT ${PICTURE_PATH}`]: () => jsonResponse(v2ErrorBody(message), 415) },
    });
    await choose(pictureFile('chart.png', 'image/png', FIRST_PICTURE));
    await writeWhatIsNeeded();
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await coverImage().findByRole('button', { name: 'Uploading…' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Full preview' }));

    endUpload();

    // The full preview has no settings: the refusal brings them back.
    expect(await screen.findByRole('region', { name: 'Cover image' })).toBeInTheDocument();
    expect(coverImage().getByRole('alert')).toHaveTextContent(message);
    expect(coverImage().getByRole('button', { name: 'Upload an image' })).toHaveFocus();
  });
});
