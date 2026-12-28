import { useCallback, useState } from 'react';
import { DownloadMenu } from '@/components/DownloadMenu';
import { downloadMapAsPng, downloadMapAsSvg } from '@/utils/mapExportUtils';

interface MapDownloadMenuProps {
  mapRef: React.RefObject<HTMLElement | null>;
  filename: string;
}

export function MapDownloadMenu({ mapRef, filename }: MapDownloadMenuProps) {
  const [loading, setLoading] = useState(false);

  const handlePng = useCallback(async () => {
    if (!mapRef.current) {
      return;
    }
    setLoading(true);
    try {
      await downloadMapAsPng(mapRef.current, { filename });
    } finally {
      setLoading(false);
    }
  }, [mapRef, filename]);

  const handleSvg = useCallback(async () => {
    if (!mapRef.current) {
      return;
    }
    setLoading(true);
    try {
      await downloadMapAsSvg(mapRef.current, { filename });
    } finally {
      setLoading(false);
    }
  }, [mapRef, filename]);

  return (
    <DownloadMenu
      label="Download map"
      disabled={loading}
      downloads={[
        { label: 'Download PNG', onDownload: handlePng },
        { label: 'Download SVG', onDownload: handleSvg },
      ]}
    />
  );
}
