import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import HouseholdReproducibility from '@/pages/report-output/reproduce-in-python/HouseholdReproducibility';
import {
  DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS,
  EXPECTED_CODE_SNIPPETS,
  EXPECTED_TEXT,
  MOCK_POLICYENGINE_VERSION,
  MOCK_REPORT_YEAR,
  REFUSED_GEOGRAPHY_REPRODUCIBILITY_PROPS,
  UK_HOUSEHOLD_REPRODUCIBILITY_PROPS,
} from '@/tests/fixtures/pages/report-output/reproduce-in-python/reproducibilityMocks';

describe('HouseholdReproducibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('rendering', () => {
    test('given a refused tract id then shows the generation error and keeps the Python view usable without sending code', async () => {
      const user = userEvent.setup();
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      const clipboardWrite = vi.spyOn(navigator.clipboard, 'writeText');

      render(<HouseholdReproducibility {...REFUSED_GEOGRAPHY_REPRODUCIBILITY_PROPS} />);

      expect(screen.getByRole('status')).toHaveTextContent('Unable to generate Python code');
      expect(screen.getByRole('status')).toHaveTextContent('tract_geoid');
      expect(screen.getByRole('status')).toHaveTextContent('2024');
      expect(screen.getByRole('status')).toHaveTextContent(/\bnot 0\b/);
      expect(screen.getByRole('heading', { name: EXPECTED_TEXT.TITLE })).toBeVisible();
      await user.click(screen.getByRole('switch', { name: 'Include earning variation' }));
      expect(screen.getByRole('status')).toHaveTextContent('Unable to generate Python code');
      expect(screen.getByRole('heading', { name: 'Reform simulation' })).toBeVisible();
      expect(screen.queryByRole('button', { name: /Copy code to clipboard/i })).toBeNull();
      expect(screen.queryByText(/situation =/)).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(clipboardWrite).not.toHaveBeenCalled();
    });

    test('given valid props then renders title and instructions', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(screen.getByRole('heading', { name: EXPECTED_TEXT.TITLE })).toBeInTheDocument();
      expect(screen.getByText(/Run the code below in a/)).toBeInTheDocument();
      expect(screen.getByText(EXPECTED_TEXT.PYTHON_LABEL)).toBeInTheDocument();
    });

    test('given valid props then renders Python notebook link', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      const link = screen.getByRole('link', { name: /Python notebook/i });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href');
      expect(link).toHaveAttribute('target', '_blank');
    });

    test('given valid props then renders earning variation toggle', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(screen.getByText(EXPECTED_TEXT.EARNING_VARIATION_LABEL)).toBeInTheDocument();
      // Mantine Switch renders as a button with switch role
      expect(screen.getByRole('switch')).toBeInTheDocument();
    });

    test('given valid props then renders copy button', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(screen.getByRole('button', { name: /Copy code to clipboard/i })).toBeInTheDocument();
    });

    test('given policyengine version then renders resolved bundle metadata', () => {
      // When
      render(
        <HouseholdReproducibility
          {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS}
          simulations={[
            {
              ...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS.simulations[0],
              policyengineVersion: MOCK_POLICYENGINE_VERSION,
            },
          ]}
        />
      );

      // Then
      expect(
        screen.getByText(
          new RegExp(`${EXPECTED_TEXT.POLICYENGINE_VERSION_PREFIX} ${MOCK_POLICYENGINE_VERSION}`)
        )
      ).toBeInTheDocument();
      expect(
        screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.POLICYENGINE_INSTALL))
      ).toBeInTheDocument();
    });

    test('given US country then generates US-specific code', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(
        screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.US_HOUSEHOLD_IMPORT))
      ).toBeInTheDocument();
    });

    test('given UK country then generates UK-specific code', () => {
      // When
      render(<HouseholdReproducibility {...UK_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(
        screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.UK_HOUSEHOLD_IMPORT))
      ).toBeInTheDocument();
    });

    test('given reform policy then includes Reform import in code', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(
        screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.REFORM_IMPORT))
      ).toBeInTheDocument();
    });

    test('given household input then includes simulation setup in code', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(
        screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.SIMULATION_CREATE))
      ).toBeInTheDocument();
    });
  });

  describe('interactions', () => {
    test('given copy button exists then user can click it', async () => {
      // Given
      const user = userEvent.setup();
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);
      const copyButton = screen.getByRole('button', { name: /Copy code to clipboard/i });

      // When/Then - button should be clickable without error
      await user.click(copyButton);
      expect(copyButton).toBeInTheDocument();
    });

    test('given user toggles earning variation then updates generated code', async () => {
      // Given
      const user = userEvent.setup();
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);
      const toggle = screen.getByRole('switch');

      // Verify initial state doesn't include axes
      expect(screen.queryByText(/axes/)).not.toBeInTheDocument();

      // When
      await user.click(toggle);

      // Then
      await waitFor(() => {
        expect(screen.getByText(/axes/)).toBeInTheDocument();
      });
    });
  });

  describe('code generation', () => {
    test('given household input then includes household data in situation', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(screen.getByText(/situation =/)).toBeInTheDocument();
      expect(screen.getByText(/employment_income/)).toBeInTheDocument();
    });

    test('given a saved report year then uses that year in calculation', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      // The year from the mock (2024) should appear in the output
      expect(screen.getByText(new RegExp(MOCK_REPORT_YEAR))).toBeInTheDocument();
    });
  });

  describe('given the pandas DataFrame option (issue #1095)', () => {
    test('then a switch adds DataFrame code to each block', async () => {
      const user = userEvent.setup();
      render(
        <HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} offerDataFrame />
      );

      expect(screen.queryByText(/pd\.DataFrame/)).not.toBeInTheDocument();
      await user.click(screen.getByRole('switch', { name: 'Include a pandas DataFrame' }));

      expect(screen.getByText(/pd\.DataFrame/)).toBeInTheDocument();
    });

    test('then without it there is no DataFrame switch, as before', () => {
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      expect(
        screen.queryByRole('switch', { name: 'Include a pandas DataFrame' })
      ).not.toBeInTheDocument();
    });
  });
});
