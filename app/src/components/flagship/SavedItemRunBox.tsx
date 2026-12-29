import type { ReactNode } from 'react';

/** The frame every run box of a saved item draws: its title, its choices and its run button. */
export default function SavedItemRunBox(_props: {
  title: string;
  children: ReactNode;
  runLabel: string;
  running: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onRun: () => void;
}) {
  return null;
}
