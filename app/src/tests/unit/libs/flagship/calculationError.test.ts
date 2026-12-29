import { describe, expect, test } from 'vitest';
import { describeCalculationError } from '@/libs/flagship/calculationError';
import {
  DATASET_YEAR_UNAVAILABLE_BODY,
  DATASET_YEAR_UNAVAILABLE_MESSAGE,
  societyWideFailure,
} from '@/tests/fixtures/libs/flagship/calculationErrorMocks';

const SERVER_FAILURE =
  'Society-wide calculation failed (502): {"status": "error", "message": "Simulation entrypoint execution failed: Simulation failed (correlation_id=311da50645a847c59ed077ca60f15279)", "result": null}';

describe('describeCalculationError', () => {
  test('given a server failure then it says so plainly, offers a retry, and keeps the reference', () => {
    const summary = describeCalculationError(SERVER_FAILURE);

    expect(summary.title).toBe('The simulation did not finish');
    expect(summary.body).not.toContain('{');
    expect(summary.retryable).toBe(true);
    expect(summary.reference).toBe('311da50645a847c59ed077ca60f15279');
    expect(summary.detail).toBe(SERVER_FAILURE);
  });

  test('given no scope then a server failure says nationwide', () => {
    expect(describeCalculationError(SERVER_FAILURE).body).toContain(
      'running this reform nationwide'
    );
  });

  test('given a UK-wide or a nation scope then a server failure names it', () => {
    expect(describeCalculationError(SERVER_FAILURE, 'UK-wide').body).toContain(
      'running this reform UK-wide'
    );
    expect(describeCalculationError(SERVER_FAILURE, 'for Wales').body).toContain(
      'running this reform for Wales'
    );
  });

  test('given a rejected request then it passes on the API message and points back to the reform', () => {
    const summary = describeCalculationError(
      'Society-wide calculation failed (400): {"status": "error", "message": "Unknown parameter gov.x"}'
    );

    expect(summary.retryable).toBe(false);
    expect(summary.body).toContain('Unknown parameter gov.x');
    expect(summary.body).toMatch(/Change the reform in Build\.$/);
  });

  test('given a 400 because the API worker is not ready then it is a retryable server fault', () => {
    const summary = describeCalculationError(
      '[SOCIETY_WIDE_CALC_FAILED] Society-wide calculation failed (400): {"status": "error", "message": "Cannot validate the selected worker\'s canonical SPM capability", "result": null, "errors": [{"code": "SPM_CONFIGURATION_UNAVAILABLE", "message": "Cannot validate the selected worker\'s canonical SPM capability"}]}'
    );

    expect(summary.retryable).toBe(true);
    expect(summary.title).toBe('The API could not run this right now');
    expect(summary.body).not.toContain('Change the reform');
  });

  test('given a 400 because the year is outside the model data then the body is the API message as it came', () => {
    const summary = describeCalculationError(
      societyWideFailure(400, DATASET_YEAR_UNAVAILABLE_BODY),
      'UK-wide'
    );

    expect(summary.body).toBe(DATASET_YEAR_UNAVAILABLE_MESSAGE);
  });

  test('given a 400 because the year is outside the model data then running it again is not offered', () => {
    const summary = describeCalculationError(
      societyWideFailure(400, DATASET_YEAR_UNAVAILABLE_BODY),
      'UK-wide'
    );

    expect(summary.retryable).toBe(false);
  });

  test('given a timeout then it suggests a second try', () => {
    expect(describeCalculationError('Request timed out after 300s').title).toBe(
      'The calculation took too long'
    );
  });

  test.each([
    ['a server failure', SERVER_FAILURE],
    [
      'a worker that is not ready',
      'Society-wide calculation failed (400): {"status": "error", "message": "The worker is not ready"}',
    ],
    [
      'a rejected request',
      'Society-wide calculation failed (400): {"status": "error", "message": "Unknown region"}',
    ],
  ])(
    'given %s on a report of current law alone then its words speak of the report, not of a reform',
    (_failure, message) => {
      // When
      const summary = describeCalculationError(message, 'nationwide', { currentLawAlone: true });

      // Then
      expect(`${summary.title} ${summary.body}`).toMatch(/report/i);
      expect(`${summary.title} ${summary.body}`).not.toMatch(/reform/i);
    }
  );

  test('given no message then it still reads as a sentence', () => {
    const summary = describeCalculationError(undefined);

    expect(summary.title).toBe('Something went wrong with this report');
    expect(summary.reference).toBeNull();
  });
});
