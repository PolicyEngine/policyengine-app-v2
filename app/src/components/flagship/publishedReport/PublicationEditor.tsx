import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import {
  IconArrowLeft,
  IconChevronsLeft,
  IconChevronsRight,
  IconExternalLink,
} from '@tabler/icons-react';
import { hashKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { flushSync } from 'react-dom';
import { useSelector } from 'react-redux';
import { reportLinkPath, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { OwnedReportHousehold } from '@/api/reportHouseholdStore';
import {
  publicationKeys,
  publishNewRun,
  publishReport,
  updatePublication,
  withdrawPublication,
  type PublicationChanges,
  type PublicationItem,
} from '@/api/v2Publications';
import type { V2ReportItem } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { ArticleColumn } from '@/components/article/ArticleColumn';
import type { ArticleAuthor } from '@/components/article/ArticleLayout';
import ButtonHint from '@/components/flagship/publishedReport/ButtonHint';
import { findNewerResults } from '@/components/flagship/publishedReport/newerResults';
import PublicationBlocks, {
  type BlocksChange,
  type LibraryState,
  type MarkdownDraft,
} from '@/components/flagship/publishedReport/PublicationBlocks';
import PublicationField from '@/components/flagship/publishedReport/PublicationField';
import PublicationPicker, {
  type PickerGroup,
} from '@/components/flagship/publishedReport/PublicationPicker';
import PublicationPictureField, {
  useCoverImage,
} from '@/components/flagship/publishedReport/PublicationPictureField';
import PublicationPreview from '@/components/flagship/publishedReport/PublicationPreview';
import PublicationQuestion, {
  TAKE_DOWN_DESCRIPTION,
} from '@/components/flagship/publishedReport/PublicationQuestion';
import PublicationSection from '@/components/flagship/publishedReport/PublicationSection';
import type {
  PublishedReportContentProperties,
  PublishedReportShown,
} from '@/components/flagship/publishedReport/PublishedReportContent';
import type {
  LibraryHousehold,
  LibrarySource,
} from '@/components/flagship/publishedReport/useLibraryCard';
import LinkHouseholdsSwitch from '@/components/flagship/report/household/LinkHouseholdsSwitch';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import { EmptyState, ErrorState } from '@/components/flagship/states';
import {
  Button,
  Checkbox,
  Input,
  Label,
  Stack,
  Text,
  Textarea,
  Title,
  TooltipProvider,
} from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { buildAuthorFilterOptions } from '@/data/posts/authorFilterOptions';
import { getTopicLabel, locationLabels, topicLabels } from '@/data/posts/tagLabels';
import { colors, spacing, typography } from '@/designTokens';
import type { SharedReport } from '@/hooks/useFlagshipStores';
import { useRenameReport } from '@/hooks/useRenameReport';
import { useReportHouseholdCards } from '@/hooks/useReportHouseholdCards';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import { outputCardsFor, outputCardTitle, type CardHousehold } from '@/libs/flagship/outputCards';
import {
  arrangedBlocks,
  householdsOnPage,
  MAXIMUM_CONTENT_BLOCKS,
  standardBlocks,
  storedContent,
  withLinkedNames,
  withNewerRuns,
  type ArrangedBlock,
  type NewerResults,
  type OutputBlock,
} from '@/libs/flagship/publicationContent';
import {
  publishedReportPath,
  slugFromTitle,
  slugIsTaken,
} from '@/libs/flagship/publishedReportAddress';
import { validationToWire } from '@/libs/flagship/reportValidation';
import { MAX_STORE_NAME_LENGTH } from '@/libs/flagship/storeText';
import type { RootState } from '@/store';

/** API v2's limits on what a public page has beside its blocks. */
const MAXIMUM_SUMMARY_LENGTH = 300;
const MAXIMUM_AUTHORS = 10;
const MAXIMUM_TAGS = 20;
const MAXIMUM_IMAGE_CREDIT_LENGTH = 300;

/** What the address field says when the website or another public page has the address. */
const ADDRESS_IN_USE = 'A report already exists at this URL slug';

/** Why a report can't be published at its current run; null when it can be. */
export type RunRefusal = string | null;

/** A report read at one of its runs. */
export interface ReportRead {
  /** Undefined until it is read. */
  report: V2ReportItem | undefined;
  /** It could not be read, and nothing is being tried again by itself. */
  failed: boolean;
  refetch: () => Promise<unknown>;
}

export interface PublicationEditorProps {
  countryId: PublicationItem['country_id'];
  /** The session's own saved report, which names an API v2 report. */
  record: FlagshipReportRecord & { reportId: string };
  /** The saved report as anyone reads it, with the name of the reform it was compared with. */
  shared: SharedReport;
  /** The report's public page; null when it isn't published. */
  publication: PublicationItem | null;
  /** The report as first read, which its cards and its kind come from: they never change. */
  openedReport: V2ReportItem;
  /** A society-wide report's households, as its owner linked them; none for a household report. */
  linkedHouseholds: OwnedReportHousehold[];
  /** Reads the runs that the report and its households have now. */
  readCurrentRuns: () => Promise<{
    reportRunId: string | null;
    households: OwnedReportHousehold[];
  }>;
  /**
   * The report at the run the page shows: the newest published version's, or,
   * before publishing, the saved report's current run.
   */
  shown: ReportRead;
  /** Why the saved report's current run can't be published; null when it can be. */
  currentRunRefusal: RunRefusal;
  /** Everyone who can be named as an author. */
  authors: ArticleAuthor[];
  /** The addresses under /research/ that the website uses for other pages. */
  takenSlugs: readonly string[];
}

interface PageText {
  title: string;
  /** The address as its author wrote it; null until they write one. */
  writtenAddress: string | null;
  summary: string;
  authorIds: string[];
  tags: string[];
  showPastVersions: boolean;
  /** Who made the page's picture; empty for none. */
  imageCredit: string;
  /** The picture shows only on the research page's card, not at the top of the page. */
  hideHeaderImage: boolean;
  blocks: ArrangedBlock[];
}

type Action = 'publish' | 'save' | 'newerResults' | 'takeDown';

/** What a page holds: its report's title, and the rest as API v2 stores it. */
interface PageState {
  title: string;
  stored: ReturnType<typeof storedText>;
}

/** An action, with the page as it was when the author asked for it. */
interface Request extends PageState {
  action: Action;
}

/** What came of an action. */
interface Sent {
  /** The page as it then is; null when it isn't public. */
  page: PublicationItem | null;
  /** Nothing was sent: only the form changed. */
  formOnly?: boolean;
  /** The newer results that the page's households moved to, with the blocks sent for them. */
  moved?: { results: NewerResults[]; content: PublicationItem['content'] };
  /** The households that kept their earlier results, each with the reason. */
  kept?: string[];
}

const isSame = (first: unknown, second: unknown) => hashKey([first]) === hashKey([second]);

/** What the page holds, as API v2 stores it. */
function storedText(text: PageText, address: string) {
  return {
    slug: address,
    summary: text.summary.trim(),
    author_ids: text.authorIds,
    tags: text.tags,
    content: storedContent(text.blocks),
    show_past_versions: text.showPastVersions,
    // API v2 removes a credit given as null; it refuses an empty one.
    image_credit: text.imageCredit.trim() || null,
    hide_header_image: text.hideHeaderImage,
  };
}

/** The fields that differ from the published page's. */
function changedFields(
  publication: PublicationItem,
  stored: ReturnType<typeof storedText>
): PublicationChanges {
  return Object.fromEntries(
    Object.entries(stored).filter(
      ([field, value]) => !isSame(value, publication[field as keyof PublicationItem])
    )
  );
}

/** What the author has still to do before the page can be published or saved. */
function stillToDo(
  text: PageText,
  address: string,
  addressTaken: boolean,
  titleOf: (card: OutputBlock) => string,
  writing: boolean
): string[] {
  const blocks = text.blocks.map(({ block }) => block);
  return [
    writing && 'Confirm or cancel the markdown section you’re writing.',
    !text.title.trim() && 'Write a title.',
    !address && 'Write a link.',
    addressTaken && 'Choose another link.',
    !text.summary.trim() && 'Write a summary.',
    text.authorIds.length === 0 && 'Choose at least one author.',
    blocks.some((block) => block.type === 'markdown' && !block.markdown.trim()) &&
      'Write something in each text, or remove it.',
    ...blocks.map(
      (block) =>
        block.type === 'output' &&
        block.width === 'half' &&
        !block.side_text?.trim() &&
        `Write the text beside “${titleOf(block)}”, or make it full width.`
    ),
    blocks.length > MAXIMUM_CONTENT_BLOCKS &&
      `Remove a chart or text: a page can have ${MAXIMUM_CONTENT_BLOCKS}.`,
  ].filter((step) => step !== false);
}

const quietStyle = { margin: 0, color: colors.text.secondary };

/**
 * The author's form for a report's public page, with the page as readers will
 * see it beside it. Nothing is saved until they press "Publish" or "Save".
 */
export default function PublicationEditor({
  countryId,
  record,
  shared,
  publication,
  openedReport,
  linkedHouseholds,
  readCurrentRuns,
  shown: { report: shownReport, failed: shownReportFailed, refetch: readShownReportAgain },
  currentRunRefusal,
  authors,
  takenSlugs,
}: PublicationEditorProps) {
  const nav = useAppNavigate();
  const queryClient = useQueryClient();
  const client = useV2ReportClient();
  const renameReport = useRenameReport();
  const userReportId = record.id;
  const [fullPreview, setFullPreview] = useState(false);
  const [settingsShown, setSettingsShown] = useState(true);
  const [coverImageOpen, setCoverImageOpen] = useState(false);
  // Held here, for the cover image's field and the preview's picture, so
  // that a request outlives the "Cover image" section closing.
  const { coverImage, uploadChosen } = useCoverImage({
    countryId,
    userReportId,
    image: publication?.image ?? null,
    published: !!publication,
    // Its refusal is in the "Cover image" section, which may be closed or hidden.
    onRefusedAfterPublishing: () => {
      setFullPreview(false);
      setSettingsShown(true);
      setCoverImageOpen(true);
    },
  });
  const cards = useMemo(() => outputCardsFor(openedReport, countryId), [openedReport, countryId]);
  const variables = useSelector((state: RootState) => state.metadata.variables);
  const titleOf = useCallback(
    (card: OutputBlock) => outputCardTitle(card, openedReport, variables),
    [openedReport, variables]
  );

  const [text, setText] = useState<PageText>(() => ({
    title: record.title ?? '',
    writtenAddress: null,
    summary: publication?.summary ?? '',
    authorIds: publication?.author_ids ?? [],
    tags: publication?.tags ?? [],
    showPastVersions: publication?.show_past_versions ?? false,
    imageCredit: publication?.image_credit ?? '',
    hideHeaderImage: publication?.hide_header_image ?? false,
    blocks: publication ? arrangedBlocks(publication.content) : standardBlocks(cards),
  }));
  const change = (changes: Partial<PageText>) => setText((earlier) => ({ ...earlier, ...changes }));
  const changeBlocks = useCallback<BlocksChange>(
    (update) => setText((earlier) => ({ ...earlier, blocks: update(earlier.blocks) })),
    []
  );
  // The markdown being written in the preview: not part of the page until confirmed.
  const [draft, setDraft] = useState<MarkdownDraft | null>(null);
  // What is written in it, as it is typed: kept here, so that the editor, when
  // drawn again from scratch, starts from it, and typing draws nothing else again.
  const draftWritten = useRef('');
  const openDraft = useCallback((opened: MarkdownDraft | null) => {
    draftWritten.current = opened?.markdown ?? '';
    setDraft(opened);
  }, []);
  // The library of charts, kept here for the same reason.
  const library = useRef<LibraryState>({ opener: null });
  // While the library is open, only it can be used. When the preview goes, to be
  // drawn again, the library goes with it, and an author who turns to the
  // settings meanwhile doesn't want it back over them: by the keyboard, which
  // moves the focus, or by a press, which gives a button no focus in Safari.
  const keepLibraryClosed = () => {
    library.current.opener = null;
  };

  const title = text.title.trim();
  // The address follows the title until the author writes one or publishes.
  const addressText = text.writtenAddress ?? publication?.slug ?? slugFromTitle(text.title);
  const address = slugFromTitle(addressText);
  const addressTaken = slugIsTaken(address, takenSlugs);
  const stored = storedText(text, address);

  // What was last saved, or what the form opened with. A household's new name
  // is not on the public page, so it is something to save.
  const [saved, setSaved] = useState<PageState>(() => ({
    title,
    stored: publication
      ? { ...stored, content: storedContent(arrangedBlocks(publication.content)) }
      : stored,
  }));
  const savedHash = useMemo(() => hashKey([saved.title, saved.stored]), [saved]);
  const unsaved = hashKey([title, stored]) !== savedHash;
  const [openedAt] = useState(() => new Date().toISOString());
  // Markdown being written is lost on leaving, as a change not saved is.
  const wouldLoseWork = unsaved || draft !== null || coverImage.waiting;
  useEffect(() => {
    if (!wouldLoseWork) {
      return;
    }
    const askBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', askBeforeLeaving);
    return () => window.removeEventListener('beforeunload', askBeforeLeaving);
  }, [wouldLoseWork]);

  const [savedTitle, setSavedTitle] = useState(() => (record.title ?? '').trim());
  const saveTitle = async (newTitle: string) => {
    if (newTitle === savedTitle) {
      return;
    }
    // The report's page and the list of reports show the new title.
    await renameReport(userReportId, newTitle);
    setSavedTitle(newTitle);
  };

  // The households as the page has them: the form's, or, for one that the
  // author took off the form, the public page's. What is added to each is of
  // the same run.
  const householdsShown = useMemo(
    () => householdsOnPage(text.blocks.map(({ block }) => block)),
    [text.blocks]
  );
  const publishedHouseholds = useMemo(
    () => householdsOnPage(publication?.content ?? []),
    [publication]
  );
  const pageHouseholds = useMemo(
    () => [...householdsShown, ...publishedHouseholds],
    [householdsShown, publishedHouseholds]
  );
  const { households } = useReportHouseholdCards({
    countryId,
    linked: linkedHouseholds,
    report: openedReport,
    shown: pageHouseholds,
  });
  // A household renamed on the report, before the form opened or since, has its
  // new name in all its cards.
  const renamedBlocks = useMemo(
    () => withLinkedNames(text.blocks, households),
    [text.blocks, households]
  );
  if (renamedBlocks !== text.blocks) {
    changeBlocks(() => renamedBlocks);
  }
  // The run that a household report's own charts are of: the one the page
  // shows, or, while the form has any, the one they were calculated on.
  const shownRunId = publication?.versions[0]?.run_id ?? record.reportRunId;
  const [ownChartsRunId, setOwnChartsRunId] = useState(shownRunId);
  const hasOwnCharts = text.blocks.some(
    ({ block }) => block.type === 'output' && block.chart && !block.household
  );
  if (!hasOwnCharts && ownChartsRunId !== shownRunId) {
    setOwnChartsRunId(shownRunId);
  }
  const ownChartsHaveNewerRun =
    hasOwnCharts && ownChartsRunId !== record.reportRunId && currentRunRefusal === null;

  const publicationKey = publicationKeys.one(countryId, userReportId);
  /** Sends what the author asked for. */
  const send = async (request: Request): Promise<Sent> => {
    switch (request.action) {
      case 'publish': {
        // The page can have been open, or public, since before a newer run.
        const { moved, kept, linked } = await moveFormToNewerResults(request);
        if (takenOffReport(householdsOnPage(request.stored.content), linked).length > 0) {
          throw new Error(TAKEN_OFF_MESSAGE);
        }
        await saveTitle(request.title);
        const page = await publishReport(client, countryId, userReportId, {
          run_id: record.reportRunId!,
          ...request.stored,
          content: moved?.content ?? request.stored.content,
        });
        return { page, moved, kept };
      }
      case 'save': {
        await saveTitle(request.title);
        const changes = changedFields(publication!, request.stored);
        return {
          page:
            Object.keys(changes).length > 0
              ? await updatePublication(client, countryId, userReportId, changes).catch(
                  explainRefusedHousehold
                )
              : publication,
        };
      }
      case 'newerResults': {
        if (publicPageIsBehind) {
          return sendNewerResults(request);
        }
        // Only the form's own cards are behind, so nothing is sent.
        const { moved, kept } = await moveFormToNewerResults(request);
        if (!moved) {
          throw new Error(noNewerResults(kept));
        }
        return { page: publication, formOnly: true, moved, kept };
      }
      case 'takeDown':
        await withdrawPublication(client, countryId, userReportId);
        return { page: null };
    }
  };
  /** Has the households read again when API v2 refuses one, so that the form names it. */
  const explainRefusedHousehold = async (error: unknown): Promise<never> => {
    if (isV2ApiError(error, 404) && householdsShown.length > 0) {
      const current = await readCurrentRuns().catch(() => null);
      if (current && takenOffReport(householdsShown, current.households, publishedHouseholds)[0]) {
        throw new Error(TAKEN_OFF_MESSAGE, { cause: error });
      }
    }
    throw error;
  };
  /** The page's blocks on its households' newer results, whose runs are read at that moment. */
  const moveToNewerResults = async (
    request: Pick<Parameters<typeof findNewerResults>[0], 'reportRunId' | 'page' | 'unsaved'>
  ): Promise<Pick<Sent, 'moved' | 'kept'> & { linked: OwnedReportHousehold[] }> => {
    let linked: OwnedReportHousehold[] = [];
    if (householdsOnPage([...request.page, ...request.unsaved]).length > 0) {
      const current = await readCurrentRuns();
      if (current.reportRunId !== record.reportRunId) {
        // The page shows the report's earlier results: its households can't go ahead of them.
        throw new Error(RUN_AGAIN_MESSAGE);
      }
      linked = current.households;
    }
    const { results, kept } = await findNewerResults(
      { countryId, report: openedReport, linked, ...request },
      queryClient
    );
    const content = storedContent(withNewerRuns(arrangedBlocks(request.page), results));
    return { moved: results.length > 0 ? { results, content } : undefined, kept, linked };
  };
  /** The same for the page as the form has it. */
  const moveFormToNewerResults = ({ stored: { content } }: Request) =>
    moveToNewerResults({
      reportRunId: ownChartsHaveNewerRun ? record.reportRunId! : null,
      page: content,
      unsaved: [],
    });
  /**
   * Moves the public page, as it is published, to the newer results of its
   * report and of the households on it. Its blocks are sent only when a
   * household's results move: API v2 keeps them otherwise.
   */
  const sendNewerResults = async ({ stored: { content: unsavedContent } }: Request) => {
    const reportRunId = currentRunIsNewer ? record.reportRunId! : null;
    const { moved, kept } = await moveToNewerResults({
      reportRunId,
      page: publication!.content,
      unsaved: unsavedContent,
    });
    if (reportRunId) {
      const page = await publishNewRun(
        client,
        countryId,
        userReportId,
        reportRunId,
        moved?.content
      );
      return { page, moved, kept };
    }
    if (!moved) {
      throw new Error(noNewerResults(kept));
    }
    const page = await updatePublication(client, countryId, userReportId, {
      content: moved.content,
    });
    return { page, moved, kept };
  };
  const fullPreviewButton = useRef<HTMLButtonElement>(null);
  const backToEditingButton = useRef<HTMLButtonElement>(null);
  const hideSettingsButton = useRef<HTMLButtonElement>(null);
  const showSettingsButton = useRef<HTMLButtonElement>(null);
  /**
   * Shows or hides the settings or the full preview. The button pressed goes
   * with them, so the focus goes to the one that switches back, without
   * scrolling the page away from where the author was reading.
   */
  const switchView = (update: () => void, switchBack: () => HTMLButtonElement | null) => {
    flushSync(update);
    switchBack()?.focus({ preventScroll: true });
  };
  const addressField = useRef<HTMLInputElement>(null);
  const sendingNow = useRef(false);
  const sending = useMutation({
    mutationFn: send,
    onSuccess: ({ page, moved, formOnly }, { action, title: sentTitle, stored: sentText }) => {
      queryClient.setQueryData(publicationKey, page);
      if (action === 'publish' || action === 'save') {
        setSaved({ title: sentTitle, stored: sentText });
      }
      if (moved) {
        // The author's own changes stay, unsaved, on the same runs.
        if (!formOnly) {
          setSaved((earlier) => ({
            ...earlier,
            stored: { ...earlier.stored, content: moved.content },
          }));
        }
        changeBlocks((blocks) => withNewerRuns(blocks, moved.results));
        const ownCharts = moved.results.find(({ reportId }) => reportId === null);
        if (ownCharts) {
          setOwnChartsRunId(ownCharts.runId);
        }
      }
      if (action === 'publish') {
        // API v2 keeps a picture only with a published page.
        uploadChosen();
      }
      if (action === 'takeDown') {
        change({ writtenAddress: sentText.slug });
      }
    },
    onError: (error, { stored: sentText }) => {
      if (refusesAddress(error, sentText.slug)) {
        // Its message is beside the field, in the settings, which may be hidden.
        flushSync(() => {
          setFullPreview(false);
          setSettingsShown(true);
        });
        addressField.current?.focus();
      }
    },
    onSettled: () => {
      sendingNow.current = false;
      void queryClient.invalidateQueries({ queryKey: publicationKey });
    },
  });
  const ask = (action: Action) => {
    // One request at a time: a second press that arrives before the page
    // draws again, such as a double click on a closing dialog's button,
    // sends nothing.
    if (sendingNow.current) {
      return;
    }
    sendingNow.current = true;
    sending.mutate({ action, title, stored });
  };
  const pendingAction = sending.isPending ? sending.variables.action : null;
  // An address that another page has, or had, is refused beside its field,
  // until the author writes another one.
  const sentAddress = sending.variables?.stored.slug ?? '';
  const addressConflict = !!sending.error && refusesAddress(sending.error, sentAddress);
  const addressRefused = addressConflict && sentAddress === address;
  const failure = addressConflict ? null : sending.error;

  const steps = [
    ...stillToDo(text, address, addressTaken, titleOf, draft !== null),
    ...takenOffReport(householdsShown, linkedHouseholds, publishedHouseholds).map(
      ({ name }) => `Remove the cards of ${name}, which is no longer on the report.`
    ),
  ];
  // A run the page showed before can't be shown again: API v2 refuses it (409).
  const currentRunIsNewer =
    !!publication &&
    !!record.reportRunId &&
    !publication.versions.some((version) => version.run_id === record.reportRunId) &&
    currentRunRefusal === null;
  const householdsToMove = new Set(
    households.filter(({ hasNewerRun }) => hasNewerRun).map(({ card }) => card.report_id)
  );
  const canMove = (household: CardHousehold) => householdsToMove.has(household.report_id);
  const publicPageIsBehind = currentRunIsNewer || publishedHouseholds.some(canMove);
  const hasNewerResults =
    publicPageIsBehind || householdsShown.some(canMove) || (!publication && ownChartsHaveNewerRun);
  const changingRuns = pendingAction === 'newerResults' || pendingAction === 'publish';

  // What came of the last action. A household that kept its earlier results is
  // named while there is something else to save, too.
  const done = () => {
    if (sending.data?.formOnly) {
      return ['This page has the newer results.'];
    }
    return unsaved || !sending.variables ? [] : [DONE_MESSAGES[sending.variables.action]];
  };
  const outcome = sending.isSuccess ? [...done(), ...(sending.data.kept ?? [])] : [];

  const [asking, setAsking] = useState<'leave' | 'takeDown' | null>(null);
  // A disabled "Publish" or "Save" is described by what stops it.
  const refusalId = useId();
  const stepsId = useId();
  const refusalShown = !publication && currentRunRefusal !== null;
  const reasonsId =
    [refusalShown ? refusalId : null, steps.length > 0 ? stepsId : null]
      .filter(Boolean)
      .join(' ') || undefined;
  const openReport = () => nav.push(reportLinkPath(countryId, userReportId));

  const authorOptions = useMemo(
    () =>
      buildAuthorFilterOptions(Object.fromEntries(authors.map((author) => [author.id, author]))),
    [authors]
  );
  const tagGroups = useMemo<PickerGroup[]>(
    () => [
      {
        heading: 'Topics',
        options: Object.keys(topicLabels).map((tag) => ({
          key: tag,
          name: getTopicLabel(tag, countryId),
        })),
      },
      {
        heading: 'Places',
        options: Object.entries(locationLabels).map(([tag, name]) => ({ key: tag, name })),
      },
    ],
    [countryId]
  );

  // Typing stays quick: the preview, with its charts, catches up after it.
  const previewedText = useDeferredValue(text);
  const previewedAddress = useDeferredValue(address);
  const previewedTitle = previewedText.title.trim();
  // The owner's own label and description aren't the public page's. Kept apart
  // from the texts, so the charts are drawn again only when the title changes.
  const previewedReport = useMemo(
    () => shownReport && { ...shownReport, label: previewedTitle, description: null },
    [shownReport, previewedTitle]
  );
  const shown = useMemo<PublishedReportShown | null>(() => {
    if (previewedReport?.run?.status !== 'succeeded') {
      return null;
    }
    const versions = publication?.versions ?? [
      {
        run_id: previewedReport.run.id,
        country_package_version: previewedReport.run.country_package_version,
        policyengine_version: previewedReport.run.policyengine_version,
        published_at: openedAt,
      },
    ];
    return {
      id: userReportId,
      country_id: countryId,
      title: previewedTitle,
      ...storedText(previewedText, previewedAddress),
      saved_report: {
        source_note: shared.record.sourceNote,
        validation: shared.record.validation
          ? { ...validationToWire(shared.record.validation) }
          : null,
        budget_window_years: shared.record.budgetWindowYears ?? null,
        baseline_reform: shared.baselineReform,
        // As the public page reads it, so the preview says so too.
        archived: shared.record.archived ?? false,
      },
      version: versions[0],
      // Readers may open the older versions only when the author lets them.
      versions: previewedText.showPastVersions ? versions : versions.slice(0, 1),
      updated_at: publication?.updated_at ?? openedAt,
      report: previewedReport,
    };
  }, [
    previewedReport,
    previewedTitle,
    publication,
    previewedText,
    previewedAddress,
    openedAt,
    userReportId,
    countryId,
    shared,
  ]);
  // What the charts that the author can add are of. A household report's own
  // household is on the page without a name.
  const chartSource = useMemo<LibrarySource>(() => {
    const ownHousehold: LibraryHousehold[] =
      shownReport?.kind === 'household' && shownReport.run
        ? [
            {
              household: null,
              runId: ownChartsRunId ?? shownReport.run.id,
              // It has been read, so nothing reads it again from here.
              read: { report: shownReport, error: null, refetch: () => Promise.resolve() },
              hasNewerRun: currentRunIsNewer || ownChartsHaveNewerRun,
            },
          ]
        : [];
    return {
      countryId,
      queryClient,
      report: openedReport,
      households:
        openedReport.kind === 'household'
          ? ownHousehold
          : households.map(({ card, read, hasNewerRun }) => ({
              household: card,
              runId: card.run_id,
              read,
              hasNewerRun,
            })),
    };
  }, [
    countryId,
    queryClient,
    openedReport,
    households,
    shownReport,
    ownChartsRunId,
    currentRunIsNewer,
    ownChartsHaveNewerRun,
  ]);
  // The page's blocks with the author's controls around them, drawn by the
  // preview with the blocks it has.
  const drawBlocks = useCallback<NonNullable<PublishedReportContentProperties['drawBlocks']>>(
    (drawnBlocks, drawCard) => (
      <PublicationBlocks
        drawnBlocks={drawnBlocks}
        drawCard={drawCard}
        arranged={previewedText.blocks}
        titleOf={titleOf}
        source={chartSource}
        changingRuns={changingRuns}
        draft={draft}
        onDraftChange={openDraft}
        written={draftWritten}
        library={library}
        onChange={changeBlocks}
      />
    ),
    [previewedText.blocks, titleOf, chartSource, changingRuns, draft, openDraft, changeBlocks]
  );
  const previewedAuthors = useMemo(
    () => previewedText.authorIds.flatMap((id) => authors.filter((author) => author.id === id)),
    [previewedText.authorIds, authors]
  );

  const settings = (
    <Stack gap="lg">
      <PublicationField label="Title">
        {(field) => (
          <Input
            {...field}
            value={text.title}
            maxLength={MAX_STORE_NAME_LENGTH}
            onChange={(event) => change({ title: event.target.value })}
          />
        )}
      </PublicationField>
      <PublicationField
        label="Link"
        error={addressTaken || addressRefused ? ADDRESS_IN_USE : null}
        hint={publication ? 'The earlier link keeps working when you change it.' : undefined}
      >
        {(field) => (
          <div>
            <Text size="xs" style={quietStyle}>
              {`policyengine.org/${countryId}/research/`}
            </Text>
            <Input
              {...field}
              ref={addressField}
              value={addressText}
              spellCheck={false}
              onChange={(event) => change({ writtenAddress: event.target.value })}
              onBlur={() => text.writtenAddress !== null && change({ writtenAddress: address })}
            />
          </div>
        )}
      </PublicationField>
      <PublicationField
        label="Summary"
        hint={`${text.summary.length} of ${MAXIMUM_SUMMARY_LENGTH} characters`}
      >
        {(field) => (
          <Textarea
            {...field}
            rows={3}
            value={text.summary}
            maxLength={MAXIMUM_SUMMARY_LENGTH}
            onChange={(event) => change({ summary: event.target.value })}
          />
        )}
      </PublicationField>
      {/* Each section draws the rule above it; this one draws the rule below the last. */}
      <div style={{ borderBottom: `1px solid ${colors.border.light}` }}>
        <PublicationPicker
          label="Authors"
          groups={[{ options: authorOptions }]}
          selected={text.authorIds}
          maximum={MAXIMUM_AUTHORS}
          onChange={(authorIds) => change({ authorIds })}
        />
        <PublicationPicker
          label="Tags"
          groups={tagGroups}
          selected={text.tags}
          maximum={MAXIMUM_TAGS}
          onChange={(tags) => change({ tags })}
        />
        <PublicationSection
          label="Cover image"
          open={coverImageOpen}
          onOpenChange={setCoverImageOpen}
        >
          {(contentId) => (
            // The space under the upload buttons is the space between the
            // settings' fields (Anthony, 2026-12-22).
            <Stack id={contentId} gap="lg" className="tw:pt-2">
              <PublicationPictureField coverImage={coverImage} />
              <Stack gap="sm">
                <PublicationField label="Image attribution">
                  {(field) => (
                    <Input
                      {...field}
                      value={text.imageCredit}
                      maxLength={MAXIMUM_IMAGE_CREDIT_LENGTH}
                      onChange={(event) => change({ imageCredit: event.target.value })}
                    />
                  )}
                </PublicationField>
                <div className="tw:flex tw:items-center tw:gap-2">
                  <Checkbox
                    id="hide-header-image"
                    checked={text.hideHeaderImage}
                    onCheckedChange={(checked) => change({ hideHeaderImage: checked === true })}
                  />
                  <Label htmlFor="hide-header-image">
                    Show the image only on the research card
                  </Label>
                </div>
              </Stack>
            </Stack>
          )}
        </PublicationSection>
        <PublicationSection label="Other settings">
          {(contentId) => (
            <Stack id={contentId} gap="lg" className="tw:pt-2">
              <div className="tw:flex tw:items-center tw:gap-2">
                <Checkbox
                  id="show-past-versions"
                  checked={text.showPastVersions}
                  onCheckedChange={(checked) => change({ showPastVersions: checked === true })}
                />
                <Label htmlFor="show-past-versions">Let readers open older versions</Label>
              </div>
              {linkedHouseholds.length > 0 && (
                <LinkHouseholdsSwitch userReportId={userReportId} control="checkbox" />
              )}
            </Stack>
          )}
        </PublicationSection>
      </div>
    </Stack>
  );

  // What the page says about its actions, and the actions, at the bottom of the settings.
  const actions = (
    <Stack gap="sm">
      {failure && (
        <Text role="alert" size="sm" className="tw:text-red-700" style={{ margin: 0 }}>
          {failure.message}
        </Text>
      )}
      {outcome.length > 0 && (
        <Stack role="status" gap="xs">
          {outcome.map((sentence) => (
            <Text key={sentence} size="sm" style={quietStyle}>
              {sentence}
            </Text>
          ))}
        </Stack>
      )}
      {refusalShown && (
        <Text id={refusalId} size="sm" style={quietStyle}>
          {currentRunRefusal}
        </Text>
      )}
      {steps.length > 0 && (
        <div id={stepsId}>
          <Text size="sm" style={quietStyle}>
            {publication ? 'Before you can save:' : 'Before you can publish:'}
          </Text>
          <ul
            className="tw:m-0 tw:list-disc tw:pl-5 tw:text-sm"
            style={{ color: colors.text.secondary }}
          >
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </div>
      )}
      {publication && (
        <>
          <Button asChild variant="outline" className="tw:w-full">
            <a
              href={publishedReportPath(countryId, publication.slug)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <IconExternalLink aria-hidden />
              Open public page
            </a>
          </Button>
          <Button
            variant="outline"
            className="tw:w-full"
            disabled={sending.isPending}
            onClick={() => setAsking('takeDown')}
          >
            Take down the page
          </Button>
        </>
      )}
      <Button
        ref={fullPreviewButton}
        variant="outline"
        className="tw:w-full"
        onClick={() =>
          switchView(
            () => setFullPreview(true),
            () => backToEditingButton.current
          )
        }
      >
        Full preview
      </Button>
      {publication ? (
        <Button
          className="tw:w-full"
          disabled={sending.isPending || steps.length > 0 || !unsaved}
          aria-describedby={reasonsId}
          onClick={() => ask('save')}
        >
          {pendingAction === 'save' ? 'Saving…' : 'Save'}
        </Button>
      ) : (
        <Button
          className="tw:w-full"
          disabled={sending.isPending || steps.length > 0 || currentRunRefusal !== null}
          aria-describedby={reasonsId}
          onClick={() => ask('publish')}
        >
          {pendingAction === 'publish' ? 'Publishing…' : 'Publish'}
        </Button>
      )}
    </Stack>
  );

  return (
    // The page fills the workspace's content area to its edges. From 768 px
    // wide the settings stay at its left, its full height, and only the page
    // beside them scrolls; narrower, they sit above the page.
    <TooltipProvider>
      <div className="tw:-m-lg tw:flex tw:flex-col tw:sm:-m-2xl tw:sm:h-[calc(100%+48px)] tw:sm:flex-row">
        {fullPreview ? (
          // The page alone, as its readers will see it, with only the way back.
          <Button
            ref={backToEditingButton}
            variant="outline"
            className="tw:fixed tw:bottom-2xl tw:left-1/2 tw:z-30 tw:-translate-x-1/2 tw:shadow-md"
            onClick={() =>
              switchView(
                () => setFullPreview(false),
                // A markdown section being written takes the focus back itself.
                () => (draft ? null : (fullPreviewButton.current ?? showSettingsButton.current))
              )
            }
          >
            Back to editing
          </Button>
        ) : settingsShown ? (
          <aside
            aria-label="Page settings"
            onFocusCapture={keepLibraryClosed}
            onPointerDownCapture={keepLibraryClosed}
            className="tw:relative tw:flex tw:w-full tw:shrink-0 tw:flex-col tw:border-b tw:border-gray-300 tw:bg-gray-100 tw:sm:h-full tw:sm:w-96 tw:sm:border-r tw:sm:border-b-0"
          >
            {/* At the panel's top corner, by the edge it folds away to. */}
            <SettingsToggle
              ref={hideSettingsButton}
              label="Hide the settings"
              className="tw:absolute tw:top-sm tw:right-sm tw:z-10"
              onClick={() =>
                switchView(
                  () => setSettingsShown(false),
                  () => showSettingsButton.current
                )
              }
            >
              <IconChevronsLeft aria-hidden className="tw:size-3.5" />
            </SettingsToggle>
            <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-lg tw:overflow-y-auto tw:p-lg">
              <Stack gap="xs">
                <div>
                  <Button
                    variant="link"
                    size="sm"
                    style={{ paddingInline: 0 }}
                    onClick={() => (wouldLoseWork ? setAsking('leave') : openReport())}
                  >
                    <IconArrowLeft aria-hidden />
                    Back to the report
                  </Button>
                </div>
                <Title order={1} style={{ margin: 0, fontSize: typography.fontSize.xl }}>
                  {publication ? 'Edit public page' : 'Publish this report'}
                </Title>
              </Stack>
              {hasNewerResults && (
                <Stack gap="xs">
                  <Text size="sm" style={{ margin: 0 }}>
                    {publicPageIsBehind
                      ? 'The report has newer results than its public page.'
                      : 'The report has newer results than this page.'}
                  </Text>
                  <div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={sending.isPending}
                      aria-busy={pendingAction === 'newerResults' || undefined}
                      onClick={() => ask('newerResults')}
                    >
                      {pendingAction === 'newerResults'
                        ? 'Moving to the newer results…'
                        : 'Use the newer results'}
                    </Button>
                  </div>
                </Stack>
              )}
              {settings}
            </div>
            <div className="tw:border-t tw:border-gray-300 tw:p-lg">{actions}</div>
          </aside>
        ) : (
          <aside
            aria-label="Page settings"
            className="tw:flex tw:shrink-0 tw:border-b tw:border-gray-300 tw:bg-gray-100 tw:p-sm tw:sm:h-full tw:sm:flex-col tw:sm:border-r tw:sm:border-b-0"
          >
            <SettingsToggle
              ref={showSettingsButton}
              label="Show the settings"
              onClick={() =>
                switchView(
                  () => setSettingsShown(true),
                  () => hideSettingsButton.current
                )
              }
            >
              <IconChevronsRight aria-hidden className="tw:size-3.5" />
            </SettingsToggle>
          </aside>
        )}

        {/* The page takes the layout of the preview's width, its scrollbar included, as
            a reader with a window that wide sees it: the settings may take part of the window. */}
        <ArticleColumn className="tw:min-w-0 tw:flex-1 tw:sm:h-full">
          <section aria-label="Preview" className="tw:bg-white tw:sm:h-full tw:sm:overflow-y-auto">
            {shown ? (
              <PublicationPreview
                shown={shown}
                authors={previewedAuthors}
                drawBlocks={fullPreview ? undefined : drawBlocks}
                imageAddress={coverImage.shownPicture}
              />
            ) : shownReportFailed ? (
              <ErrorState title="Could not load the report" onRetry={readShownReportAgain} />
            ) : shownReport ? (
              <EmptyState title="The preview shows once the report has results" />
            ) : (
              <Stack style={{ padding: spacing['2xl'], alignItems: 'center' }}>
                <RunLoading label="Loading the report" />
              </Stack>
            )}
          </section>
        </ArticleColumn>

        <PublicationQuestion
          open={asking === 'takeDown'}
          title="Take down the page?"
          description={TAKE_DOWN_DESCRIPTION}
          cancelLabel="Cancel"
          confirmLabel="Take down the page"
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            setAsking(null);
            ask('takeDown');
          }}
        />
        <PublicationQuestion
          open={asking === 'leave'}
          title="Leave without saving?"
          description="Your changes to the public page haven't been saved."
          cancelLabel="Stay here"
          confirmLabel="Leave"
          onCancel={() => setAsking(null)}
          onConfirm={openReport}
        />
      </div>
    </TooltipProvider>
  );
}

const RUN_AGAIN_MESSAGE =
  'The report was run again while this page was open. Check its new results, then try again.';

const TAKEN_OFF_MESSAGE =
  'A household was taken off the report while this page was open. Remove its cards, then try again.';

/**
 * The households of a page that API v2 refuses: one that isn't on the report
 * can only stay on a public page that has it already.
 */
function takenOffReport(
  households: CardHousehold[],
  linked: OwnedReportHousehold[],
  published: CardHousehold[] = []
): CardHousehold[] {
  const allowed = new Set([
    ...linked.map((household) => household.reportId),
    ...published.map((household) => household.report_id),
  ]);
  return households.filter((household) => !allowed.has(household.report_id));
}

/** Why nothing moved to newer results. */
const noNewerResults = (kept: string[] = []) => kept.join(' ') || 'There are no newer results.';

const DONE_MESSAGES: Record<Action, string> = {
  publish: 'Published.',
  save: 'Saved.',
  newerResults: 'The public page shows the newer results.',
  takeDown: 'The public page is taken down.',
};

/** The small button that hides or shows the settings, named on hover. */
function SettingsToggle({
  ref,
  label,
  className = '',
  onClick,
  children,
}: {
  ref: Ref<HTMLButtonElement>;
  label: string;
  className?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <ButtonHint hint={label}>
      <Button
        ref={ref}
        variant="ghost"
        size="icon-xs"
        aria-label={label}
        className={`tw:text-gray-500 tw:hover:text-gray-900 ${className}`}
        onClick={onClick}
      >
        {children}
      </Button>
    </ButtonHint>
  );
}

/** Whether API v2 refused the address because another page has it, or had it: its message says so. */
function refusesAddress(error: Error, address: string): boolean {
  return isV2ApiError(error, 409) && error.message.includes(`slug ${address}`);
}
