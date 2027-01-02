import { render, screen, userEvent, waitFor } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import HouseholdReproducibility from '@/components/flagship/report/household/HouseholdReproducibility';
import {
  DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS,
  EXPECTED_CODE_SNIPPETS,
  EXPECTED_TEXT,
  MOCK_POLICYENGINE_VERSION,
  MOCK_REPORT_YEAR,
  UK_HOUSEHOLD_REPRODUCIBILITY_PROPS,
  ZERO_TRACT_REFUSED_MESSAGE,
  ZERO_TRACT_REPRODUCIBILITY_PROPS,
} from '@/tests/fixtures/components/flagship/report/household/reproducibilityMocks';
import {
  countryPackageVersionRow,
  formulatedWithRow,
} from '@/tests/fixtures/components/flagship/report/pythonCodeBlockMocks';

describe('HouseholdReproducibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('rendering', () => {
    test('given valid props then renders the instructions', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(screen.getByText(/Run the code below in a/)).toBeInTheDocument();
      expect(screen.getByText(EXPECTED_TEXT.PYTHON_LABEL)).toBeInTheDocument();
    });

    test('given valid props then no heading or sentence stands above the switches: the page heads the code', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
      expect(screen.queryByText(/separate, fresh Python notebook/)).not.toBeInTheDocument();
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

    test('given policyengine version then the card says the code was formulated with it', () => {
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
      expect(screen.getByText(formulatedWithRow(MOCK_POLICYENGINE_VERSION))).toBeInTheDocument();
      expect(
        screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.POLICYENGINE_INSTALL))
      ).toBeInTheDocument();
    });

    test('given a US model version then the card names no policyengine-us version', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(
        screen.queryByText(
          countryPackageVersionRow(DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS.countryId)
        )
      ).not.toBeInTheDocument();
    });

    test('given a UK model version then the card names no policyengine-uk version', () => {
      // When
      render(<HouseholdReproducibility {...UK_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(
        screen.queryByText(countryPackageVersionRow(UK_HOUSEHOLD_REPRODUCIBILITY_PROPS.countryId))
      ).not.toBeInTheDocument();
    });

    test("given US country then calls .py's US household calculation", () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(
        screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.US_HOUSEHOLD_CALL))
      ).toBeInTheDocument();
    });

    test("given UK country then calls .py's UK household calculation", () => {
      // When
      render(<HouseholdReproducibility {...UK_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(
        screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.UK_HOUSEHOLD_CALL))
      ).toBeInTheDocument();
    });

    test('given reform policy then passes it as the reform, with no Reform import', () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.SIDE_REFORM))).toBeInTheDocument();
      expect(
        screen.queryByText(/from policyengine_core\.reforms import Reform/)
      ).not.toBeInTheDocument();
    });
  });

  describe('given a household with a tract GEOID of 0', () => {
    test('then the reason takes the place of the code, and the switch still works', async () => {
      // Given
      const user = userEvent.setup();

      // When
      render(<HouseholdReproducibility {...ZERO_TRACT_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(screen.getByRole('heading', { name: 'Reform simulation' })).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(ZERO_TRACT_REFUSED_MESSAGE);
      expect(
        screen.queryByRole('button', { name: /Copy code to clipboard/i })
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole('switch', { name: EXPECTED_TEXT.EARNING_VARIATION_LABEL }));

      expect(screen.getByRole('status')).toHaveTextContent(ZERO_TRACT_REFUSED_MESSAGE);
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
    test("given household input then passes the household's people to the calculation", () => {
      // When
      render(<HouseholdReproducibility {...DEFAULT_HOUSEHOLD_REPRODUCIBILITY_PROPS} />);

      // Then
      expect(
        screen.getByText(new RegExp(EXPECTED_CODE_SNIPPETS.PEOPLE_ARGUMENT))
      ).toBeInTheDocument();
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
