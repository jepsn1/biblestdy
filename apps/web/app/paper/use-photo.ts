import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { paperApi } from "./paper-api";

const photoKey = (pageId: string) => ["paper", "photo", pageId];

/** A blob as an <img> source, let go of with the component. */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl(null);
    };
  }, [blob]);
  return url;
}

/** A page's photo: this device's copy, else the server's. An <img> can't ask
 * for it itself: in the app the session goes in a header. */
export function usePhoto(pageId: string | null, local: Blob | null = null) {
  const { data, isError, refetch } = useQuery({
    queryKey: photoKey(pageId ?? ""),
    queryFn: () => paperApi.photo(pageId!),
    enabled: !!pageId && !local,
    staleTime: Infinity,
  });
  return { url: useObjectUrl(local ?? (pageId ? data : null)), failed: !local && isError, retry: () => void refetch() };
}

/** Its small copy, for a note's row: the photo itself is fetched when opened. */
export function useThumb(pageId: string): string | null {
  const { data } = useQuery({
    // Under the photo's key: forgotten with it
    queryKey: [...photoKey(pageId), "thumb"],
    queryFn: () => paperApi.thumb(pageId),
    staleTime: Infinity,
  });
  return useObjectUrl(data);
}

/** A photo turned or taken again: the copy asked for before is out of date. */
export function forgetPhoto(qc: QueryClient, pageId: string) {
  qc.removeQueries({ queryKey: photoKey(pageId) });
}
