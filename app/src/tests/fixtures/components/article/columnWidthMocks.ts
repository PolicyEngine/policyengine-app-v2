import { createColumnWidthStore, type ColumnWidthReader } from '@/components/article/columnWidth';

/** A column this many pixels wide, as ArticleColumn provides once the browser has laid it out. */
export function columnOfWidth(width: number): ColumnWidthReader {
  const widthStore = createColumnWidthStore();
  widthStore.setWidth(width);
  return widthStore;
}
