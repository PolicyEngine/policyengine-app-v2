import { ValueInterval } from './valueInterval';

export interface Parameter {
  name: string;
  values: ValueInterval[]; // Redux requires serializable state, so we use ValueInterval[] instead of ValueIntervalCollection
}
